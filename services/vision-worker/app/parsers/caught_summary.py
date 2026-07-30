import re
import unicodedata
from dataclasses import dataclass
from datetime import date
from difflib import SequenceMatcher
from time import perf_counter
from typing import Any

from app.schemas.models import OCRToken

_SPECIES = re.compile(r"這隻\s*(?P<species>.+?)\s*是在")
_DATE = re.compile(r"(?P<year>\d{4})\s*[/.-]\s*(?P<month>\d{1,2})\s*[/.-]\s*(?P<day>\d{1,2})")
_CAUGHT = re.compile(r"捉到的")
_TRAILING_CAUGHT = re.compile(r"捉到的\s*$")
_CITY = re.compile(r"(?P<city>[^，,\s]{1,8}[縣市])")
_DISTRICT = re.compile(r"(?P<district>[^，,\s]{1,8}[區鄉鎮市])")


def normalize_caught_text(value: str) -> str:
    return " ".join(unicodedata.normalize("NFKC", value).split())


def _compact_location(value: str) -> str:
    compact = re.sub(r"\s+", "", value)
    compact = compact.replace(",", "，")
    return _TRAILING_CAUGHT.sub("", compact).strip("，,。 ")


def select_caught_summary_tokens(
    tokens: list[OCRToken],
    *,
    image_height: int,
) -> list[OCRToken]:
    return sorted(
        [
            token
            for token in tokens
            if (token.bbox[1] + token.bbox[3]) / 2 / image_height >= 0.86
        ],
        key=lambda token: (token.bbox[1], token.bbox[0]),
    )


def order_caught_summary_lines(
    tokens: list[OCRToken],
    *,
    image_height: int,
) -> list[str]:
    tolerance = max(12.0, image_height * 0.012)
    grouped: list[list[OCRToken]] = []
    for token in tokens:
        center_y = (token.bbox[1] + token.bbox[3]) / 2
        for line in grouped:
            line_center = sum((item.bbox[1] + item.bbox[3]) / 2 for item in line) / len(line)
            if abs(center_y - line_center) <= tolerance:
                line.append(token)
                break
        else:
            grouped.append([token])
    return [
        " ".join(token.normalized_text for token in sorted(line, key=lambda item: item.bbox[0]))
        for line in grouped
    ]


@dataclass(frozen=True)
class SpeciesMatch:
    dex_number: int
    form_key: str
    canonical_name: str
    name_zh_tw: str


@dataclass(frozen=True)
class CaughtSummaryResult:
    raw_lines: tuple[str, ...]
    species_candidate: str | None
    species_match: SpeciesMatch | None
    fuzzy_candidates: tuple[str, ...]
    caught_date: str | None
    caught_location_raw: str | None
    caught_country: str | None
    caught_city: str | None
    caught_district: str | None
    warnings: tuple[str, ...]
    parser_ms: int


class CaughtSummaryParser:
    def __init__(self, species: list[dict[str, Any]]) -> None:
        self._species = species

    @staticmethod
    def _aliases(species: dict[str, Any]) -> set[str]:
        aliases = {
            str(species.get("canonical_name", "")),
            str(species.get("name_zh_tw", "")),
            *(str(alias) for alias in species.get("aliases", [])),
        }
        return {normalize_caught_text(alias).casefold() for alias in aliases if alias}

    def _match_species(
        self, candidate: str | None
    ) -> tuple[SpeciesMatch | None, tuple[str, ...]]:
        if not candidate:
            return None, ()
        observed = normalize_caught_text(candidate).casefold()
        exact = [
            species for species in self._species if observed in self._aliases(species)
        ]
        if exact:
            selected = next(
                (species for species in exact if species.get("form_key") == "normal"),
                exact[0],
            )
            return (
                SpeciesMatch(
                    dex_number=int(selected["dex_number"]),
                    form_key=str(selected["form_key"]),
                    canonical_name=str(selected["canonical_name"]),
                    name_zh_tw=str(selected["name_zh_tw"]),
                ),
                (),
            )

        scored: list[tuple[float, str]] = []
        for species in self._species:
            label = str(species.get("name_zh_tw", ""))
            score = max(
                (
                    SequenceMatcher(None, observed, alias).ratio()
                    for alias in self._aliases(species)
                ),
                default=0,
            )
            scored.append((score, label))
        fuzzy = tuple(
            label
            for score, label in sorted(scored, reverse=True)
            if score >= 0.45
        )
        return None, tuple(dict.fromkeys(fuzzy))[:3]

    @staticmethod
    def _parse_date(match: re.Match[str] | None) -> str | None:
        if match is None:
            return None
        try:
            parsed = date(
                int(match.group("year")),
                int(match.group("month")),
                int(match.group("day")),
            )
        except ValueError:
            return None
        return parsed.isoformat()

    def parse(self, lines: list[str]) -> CaughtSummaryResult:
        started = perf_counter()
        normalized_lines = [normalize_caught_text(line) for line in lines if line.strip()]
        combined = " ".join(normalized_lines)
        species_match = _SPECIES.search(combined)
        candidate = (
            normalize_caught_text(species_match.group("species"))
            if species_match is not None
            else None
        )
        resolved, fuzzy = self._match_species(candidate)
        date_match = _DATE.search(combined)
        caught_date = self._parse_date(date_match)

        location: str | None = None
        caught_marker = _CAUGHT.search(combined)
        if caught_marker is not None:
            location_candidate = _compact_location(combined[caught_marker.end() :])
            location = location_candidate or None
        country: str | None = None
        city: str | None = None
        district: str | None = None
        if location:
            parts = re.split(r"[，,]", location, maxsplit=1)
            if len(parts) == 2 and parts[0]:
                country = parts[0]
                local = parts[1]
            else:
                local = location
            city_match = _CITY.search(local)
            district_match = _DISTRICT.search(
                local[city_match.end() :] if city_match is not None else local
            )
            city = city_match.group("city") if city_match is not None else None
            district = (
                district_match.group("district") if district_match is not None else None
            )

        warnings: list[str] = []
        if not normalized_lines:
            warnings.append("caught_summary_not_detected")
        if candidate is None or resolved is None:
            warnings.append("species_name_not_resolved")
        if caught_date is None:
            warnings.append("caught_date_not_resolved")
        if location is None:
            warnings.append("caught_location_not_resolved")
        return CaughtSummaryResult(
            raw_lines=tuple(normalized_lines),
            species_candidate=candidate,
            species_match=resolved,
            fuzzy_candidates=fuzzy,
            caught_date=caught_date,
            caught_location_raw=location,
            caught_country=country,
            caught_city=city,
            caught_district=district,
            warnings=tuple(warnings),
            parser_ms=max(0, round((perf_counter() - started) * 1000)),
        )
