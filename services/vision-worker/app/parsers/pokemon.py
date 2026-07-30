import json
import re
import unicodedata
from collections.abc import Iterable
from pathlib import Path
from typing import Any, Literal

from app.schemas.models import OCRToken, ParseResult, RecognitionField

_NUMBER = str.maketrans({"O": "0", "o": "0", "I": "1", "l": "1", ",": ""})
_CP = re.compile(r"\bCP\s*([0-9OIl,]{1,7})\b", re.IGNORECASE)
_HP_PAIR = re.compile(r"\b([0-9OIl,]{1,5})\s*/\s*([0-9OIl,]{1,5})\s*HP\b", re.IGNORECASE)
_HP = re.compile(r"\bHP\s*([0-9OIl,]{1,5})\b", re.IGNORECASE)
_HAS_LETTER = re.compile(r"[A-Za-z\u3400-\u9fff]")
_MEASUREMENT_ONLY = re.compile(
    r"^[0-9OIl,]+(?:[.,][0-9]{1,3})?\s*(?:kg|m)\s*$",
    re.IGNORECASE,
)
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

    @staticmethod
    def _load_json(path: Path) -> list[dict[str, Any]]:
        with path.open(encoding="utf-8") as source:
            value = json.load(source)
        return value if isinstance(value, list) else []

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
                        metadata=hp_metadata,
                    )
                    fields["hp_max"] = RecognitionField(
                        field_name="hp_max",
                        raw_text=token.text,
                        normalized_value=maximum,
                        confidence=token.confidence * (1.0 if hp_pair else 0.85),
                        metadata=hp_metadata,
                    )

        return list(fields.values())

    @staticmethod
    def _is_appraisal_text(value: str) -> bool:
        folded = value.casefold()
        return any(marker in folded for marker in _APPRAISAL_MARKERS)

    def _find_displayed_name(
        self, tokens: list[OCRToken]
    ) -> tuple[RecognitionField, OCRToken] | None:
        for token in tokens:
            observed = token.normalized_text
            if (
                not 1 <= len(observed) <= 40
                or token.confidence < 0.5
                or not _HAS_LETTER.search(observed)
                or _CP.search(observed)
                or _HP_PAIR.search(observed)
                or _HP.search(observed)
                or _MEASUREMENT_ONLY.fullmatch(observed)
                or self._is_appraisal_text(observed)
            ):
                continue
            return (
                RecognitionField(
                    field_name="displayed_name",
                    raw_text=token.text,
                    normalized_value=observed,
                    confidence=token.confidence,
                    extraction_method="paddleocr_displayed_text",
                    metadata=self._metadata(token, parser="displayed-name-v1"),
                ),
                token,
            )
        return None

    def _match_species(self, token: OCRToken) -> RecognitionField | None:
        observed = token.normalized_text.casefold()
        candidates: list[tuple[dict[str, Any], str]] = []
        for species in self._species:
            aliases = {
                str(species.get("canonical_name", "")),
                str(species.get("name_zh_tw", "")),
                *(str(alias) for alias in species.get("aliases", [])),
            }
            for alias in aliases:
                expected = normalize_text(alias).casefold()
                if expected and observed == expected:
                    candidates.append((species, alias))
                    break
        if not candidates:
            return None

        species_identities = {
            (int(species["dex_number"]), str(species["name_zh_tw"]))
            for species, _alias in candidates
        }
        if len(species_identities) != 1:
            return None

        dex_number, name_zh_tw = species_identities.pop()
        normalized_value: dict[str, Any] = {
            "dex_number": dex_number,
            "name_zh_tw": name_zh_tw,
        }
        if len(candidates) == 1:
            species, _alias = candidates[0]
            normalized_value.update(
                {
                    "canonical_name": species["canonical_name"],
                    "form_key": species["form_key"],
                }
            )
        metadata = self._metadata(token, parser="species-exact-v1")
        metadata.update(
            {
                "matched_aliases": sorted({alias for _species, alias in candidates}),
                "match_kind": "exact",
            }
        )
        return RecognitionField(
            field_name="pokemon_species_name",
            raw_text=token.text,
            normalized_value=normalized_value,
            confidence=token.confidence,
            extraction_method="paddleocr_species_exact_match",
            metadata=metadata,
        )

    def parse(self, tokens: Iterable[OCRToken]) -> ParseResult:
        unique = deduplicate_tokens(tokens)
        fields = self._parse_pattern_fields(unique)
        displayed = self._find_displayed_name(unique)
        if displayed is not None:
            displayed_field, displayed_token = displayed
            fields.append(displayed_field)
            species = self._match_species(displayed_token)
            if species is not None:
                fields.append(species)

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
        warnings: list[str] = []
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
            warnings=warnings,
        )
