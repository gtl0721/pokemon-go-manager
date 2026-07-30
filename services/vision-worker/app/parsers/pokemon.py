import json
import re
import unicodedata
from collections.abc import Iterable
from pathlib import Path
from typing import Any, Literal

from app.parsers.caught_summary import (
    CaughtSummaryParser,
    order_caught_summary_lines,
    select_caught_summary_tokens,
)
from app.parsers.identity import extract_displayed_name
from app.schemas.models import OCRToken, ParseResult, RecognitionField

_NUMBER = str.maketrans({"O": "0", "o": "0", "I": "1", "l": "1", ",": ""})
_CP = re.compile(r"\bCP\s*([0-9OIl,]{1,7})\b", re.IGNORECASE)
_HP_PAIR = re.compile(r"\b([0-9OIl,]{1,5})\s*/\s*([0-9OIl,]{1,5})\s*HP\b", re.IGNORECASE)
_HP = re.compile(r"\bHP\s*([0-9OIl,]{1,5})\b", re.IGNORECASE)
_APPRAISAL_MARKERS = ("appraise", "評價", "整體", "隊長")
_UNSUPPORTED_SCREEN_MARKERS = (
    "go battle league",
    "raid battle",
    "對戰聯盟",
    "團體戰大廳",
)


def normalize_text(value: str) -> str:
    return " ".join(unicodedata.normalize("NFKC", value).split())


def deduplicate_tokens(tokens: Iterable[OCRToken]) -> list[OCRToken]:
    best: dict[tuple[str, int, int], OCRToken] = {}
    for token in tokens:
        normalized = normalize_text(token.text)
        key = (normalized.casefold(), round(token.bbox[0] / 12), round(token.bbox[1] / 12))
        current = best.get(key)
        if current is None or token.confidence > current.confidence:
            best[key] = token.model_copy(update={"normalized_text": normalized})
    return sorted(best.values(), key=lambda token: (token.bbox[1], token.bbox[0]))


class PokemonParser:
    def __init__(self, data_dir: Path) -> None:
        self._species = self._load_json(data_dir / "pokemon_species_zh_tw.json")
        self._caught_summary = CaughtSummaryParser(self._species)

    @staticmethod
    def _load_json(path: Path) -> list[dict[str, Any]]:
        with path.open(encoding="utf-8") as source:
            value = json.load(source)
        return value if isinstance(value, list) else []

    def species_domain_data(
        self,
        dex_number: int,
        form_key: str,
    ) -> dict[str, Any] | None:
        return next(
            (
                species
                for species in self._species
                if species.get("dex_number") == dex_number
                and species.get("form_key") == form_key
            ),
            None,
        )

    @staticmethod
    def _metadata(token: OCRToken, *, parser: str) -> dict[str, Any]:
        return {
            "parser": parser,
            "token": token.model_dump(mode="json"),
        }

    @staticmethod
    def _integer(raw: str) -> int | None:
        try:
            return int(raw.translate(_NUMBER))
        except ValueError:
            return None

    def _parse_pattern_fields(self, tokens: list[OCRToken]) -> list[RecognitionField]:
        fields: dict[str, RecognitionField] = {}
        for token in tokens:
            text = token.normalized_text
            cp_match = _CP.search(text)
            if cp_match and "cp" not in fields:
                value = self._integer(cp_match.group(1))
                if value is not None and 10 <= value <= 100_000:
                    fields["cp"] = RecognitionField(
                        field_name="cp",
                        raw_text=token.text,
                        normalized_value=value,
                        confidence=token.confidence,
                        extraction_method="ocr",
                        metadata=self._metadata(token, parser="cp-v1"),
                    )

            hp_pair = _HP_PAIR.search(text)
            hp_match = hp_pair or _HP.search(text)
            if hp_match and "hp_current" not in fields:
                current = self._integer(hp_match.group(1))
                maximum = self._integer(hp_match.group(2)) if hp_pair else current
                if (
                    current is not None
                    and maximum is not None
                    and 1 <= current <= maximum <= 10_000
                ):
                    hp_metadata = self._metadata(token, parser="hp-v1")
                    fields["hp_current"] = RecognitionField(
                        field_name="hp_current",
                        raw_text=token.text,
                        normalized_value=current,
                        confidence=token.confidence * (1.0 if hp_pair else 0.85),
                        extraction_method="ocr",
                        metadata=hp_metadata,
                    )
                    fields["hp_max"] = RecognitionField(
                        field_name="hp_max",
                        raw_text=token.text,
                        normalized_value=maximum,
                        confidence=token.confidence * (1.0 if hp_pair else 0.85),
                        extraction_method="ocr",
                        metadata=hp_metadata,
                    )

        return list(fields.values())

    @staticmethod
    def _is_appraisal_text(value: str) -> bool:
        folded = value.casefold()
        return any(marker in folded for marker in _APPRAISAL_MARKERS)

    def parse(
        self,
        tokens: Iterable[OCRToken],
        *,
        image_width: int | None = None,
        image_height: int | None = None,
    ) -> ParseResult:
        unique = deduplicate_tokens(tokens)
        fields = self._parse_pattern_fields(unique)
        metadata: dict[str, Any] = {}
        warnings: list[str] = []

        width = image_width or max((round(token.bbox[2]) for token in unique), default=1)
        height = image_height or max((round(token.bbox[3]) for token in unique), default=1)
        nickname = extract_displayed_name(
            unique,
            image_width=max(width, 1),
            image_height=max(height, 1),
        )
        if nickname is not None:
            fields.append(
                RecognitionField(
                    field_name="displayed_name",
                    raw_text="".join(nickname.raw_tokens),
                    normalized_value=nickname.value,
                    confidence=nickname.confidence,
                    extraction_method="ocr",
                    metadata={
                        "parser": "displayed-name-v2",
                        "source": "nickname_line",
                        "raw_tokens": list(nickname.raw_tokens),
                        "bbox": list(nickname.bbox),
                    },
                )
            )
            metadata["nickname"] = {
                "raw_tokens": list(nickname.raw_tokens),
                "combined": nickname.value,
                "confidence": nickname.confidence,
                "bbox": list(nickname.bbox),
            }
        else:
            warnings.append("nickname_not_resolved")

        bottom_tokens = select_caught_summary_tokens(unique, image_height=max(height, 1))
        caught_lines = order_caught_summary_lines(
            bottom_tokens,
            image_height=max(height, 1),
        )
        caught = self._caught_summary.parse(caught_lines)
        warnings.extend(caught.warnings)
        caught_confidence = (
            sum(token.confidence for token in bottom_tokens) / len(bottom_tokens)
            if bottom_tokens
            else 0.0
        )
        caught_metadata = {
            "source": "caught_summary",
            "raw_lines": list(caught.raw_lines),
            "candidate": caught.species_candidate,
            "fuzzy_candidates": list(caught.fuzzy_candidates),
            "match_strategy": "exact" if caught.species_match is not None else None,
            "species_resolution_required": caught.species_match is None,
            "caught_summary_roi": [0.02, 0.86, 0.98, 0.995],
            "caught_summary_source": (
                "full_ocr"
                if any(token.source_region == "full" for token in bottom_tokens)
                else "bottom_roi"
            ),
            "caught_summary_line_count": len(caught.raw_lines),
            "caught_summary_parser_ms": caught.parser_ms,
        }
        metadata["caught_summary"] = caught_metadata
        species_normalized: dict[str, Any] | None = None
        if caught.species_match is not None:
            species_normalized = {
                "dex_number": caught.species_match.dex_number,
                "form_key": caught.species_match.form_key,
                "canonical_name": caught.species_match.canonical_name,
                "name_zh_tw": caught.species_match.name_zh_tw,
            }
        if caught.species_candidate is not None:
            fields.append(
                RecognitionField(
                    field_name="pokemon_species_name",
                    raw_text=caught.species_candidate,
                    normalized_value=species_normalized,
                    confidence=caught_confidence if species_normalized is not None else 0.0,
                    extraction_method="ocr",
                    metadata=caught_metadata,
                )
            )

        caught_values: list[
            tuple[
                Literal[
                    "caught_date",
                    "caught_location_raw",
                    "caught_country",
                    "caught_city",
                    "caught_district",
                ],
                str | None,
                str | None,
                Literal["ocr", "derived"],
            ]
        ] = [
            ("caught_date", caught.caught_date, caught.caught_date, "ocr"),
            (
                "caught_location_raw",
                caught.caught_location_raw,
                caught.caught_location_raw,
                "ocr",
            ),
            ("caught_country", caught.caught_country, caught.caught_country, "derived"),
            ("caught_city", caught.caught_city, caught.caught_city, "derived"),
            ("caught_district", caught.caught_district, caught.caught_district, "derived"),
        ]
        for field_name, raw_text, value, method in caught_values:
            if value is None:
                continue
            fields.append(
                RecognitionField(
                    field_name=field_name,
                    raw_text=raw_text,
                    normalized_value=value,
                    confidence=caught_confidence,
                    extraction_method=method,
                    metadata=caught_metadata,
                )
            )

        core_names = {
            "displayed_name",
            "pokemon_species_name",
            "cp",
            "hp_current",
            "hp_max",
        }
        core = [field for field in fields if field.field_name in core_names]
        average = sum(field.confidence for field in core) / len(core) if core else 0
        if len(core) >= 5 and average >= 0.85:
            confidence: Literal["high", "medium", "low"] = "high"
        elif len(core) >= 2 and average >= 0.65:
            confidence = "medium"
        else:
            confidence = "low"
        combined_text = " ".join(token.normalized_text.casefold() for token in unique)
        has_appraisal_marker = self._is_appraisal_text(combined_text)
        if "亮晶晶寶可夢" in combined_text:
            lucky_tokens = [
                token for token in unique if "亮晶晶寶可夢" in token.normalized_text
            ]
            lucky_confidence = max(
                (token.confidence for token in lucky_tokens),
                default=0.0,
            )
            fields.append(
                RecognitionField(
                    field_name="is_lucky",
                    raw_text=" ".join(token.text for token in lucky_tokens),
                    normalized_value=True,
                    confidence=lucky_confidence,
                    extraction_method="ocr",
                    metadata={
                        "detector": "lucky-label-v1",
                        "evidence": "亮晶晶寶可夢",
                        "tokens": [
                            token.model_dump(mode="json") for token in lucky_tokens
                        ],
                    },
                )
            )
        recognized_names = {field.field_name for field in fields}
        has_detail_evidence = bool(
            recognized_names & {"pokemon_species_name", "cp", "hp_current", "hp_max"}
        )
        supported_content = has_appraisal_marker or has_detail_evidence
        explicitly_unsupported = not supported_content and any(
            marker in combined_text for marker in _UNSUPPORTED_SCREEN_MARKERS
        )
        screenshot_type: Literal["detail", "appraisal", "unknown"]
        if has_appraisal_marker:
            screenshot_type = "appraisal"
        elif has_detail_evidence:
            screenshot_type = "detail"
        else:
            screenshot_type = "unknown"
        if explicitly_unsupported:
            warnings.append("unsupported_content")
        elif not supported_content:
            warnings.append("content_indeterminate")
        elif len(core) < 3:
            warnings.append("core_fields_incomplete")
        if has_appraisal_marker:
            warnings.append("iv_bar_recognition_not_implemented")
        return ParseResult(
            fields=fields,
            confidence=confidence,
            screenshot_type=screenshot_type,
            supported_content=supported_content,
            explicitly_unsupported=explicitly_unsupported,
            warnings=list(dict.fromkeys(warnings)),
            metadata=metadata,
        )
