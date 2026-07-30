import re
import unicodedata
from dataclasses import dataclass

from app.schemas.models import OCRToken

_NAME_CONTENT = re.compile(r"[A-Za-z0-9\u3400-\u9fff]")
_EXCLUDED_TEXT = {
    "培養",
    "亮晶晶",
    "亮晶晶寶可夢",
    "三星",
    "meta",
}


def normalize_identity_text(value: str) -> str:
    return " ".join(unicodedata.normalize("NFKC", value).split())


@dataclass(frozen=True)
class NicknameResult:
    value: str
    raw_tokens: tuple[str, ...]
    confidence: float
    bbox: tuple[float, float, float, float]


def _union_bbox(tokens: list[OCRToken]) -> tuple[float, float, float, float]:
    return (
        min(token.bbox[0] for token in tokens),
        min(token.bbox[1] for token in tokens),
        max(token.bbox[2] for token in tokens),
        max(token.bbox[3] for token in tokens),
    )


def _group_candidate_lines(
    tokens: list[OCRToken], *, image_height: int
) -> list[list[OCRToken]]:
    tolerance = max(12.0, image_height * 0.018)
    lines: list[list[OCRToken]] = []
    for token in sorted(tokens, key=lambda item: ((item.bbox[1] + item.bbox[3]) / 2, item.bbox[0])):
        center_y = (token.bbox[1] + token.bbox[3]) / 2
        for line in lines:
            line_center = sum((item.bbox[1] + item.bbox[3]) / 2 for item in line) / len(line)
            if abs(center_y - line_center) <= tolerance:
                line.append(token)
                break
        else:
            lines.append([token])
    return [sorted(line, key=lambda item: item.bbox[0]) for line in lines]


def extract_displayed_name(
    tokens: list[OCRToken],
    *,
    image_width: int,
    image_height: int,
) -> NicknameResult | None:
    candidates: list[OCRToken] = []
    for token in tokens:
        center_x = (token.bbox[0] + token.bbox[2]) / 2 / image_width
        center_y = (token.bbox[1] + token.bbox[3]) / 2 / image_height
        normalized = normalize_identity_text(token.normalized_text)
        folded = normalized.casefold()
        if (
            not 0.34 <= center_y <= 0.49
            or not 0.14 <= center_x <= 0.86
            or token.confidence < 0.45
            or not _NAME_CONTENT.search(normalized)
            or folded in _EXCLUDED_TEXT
            or folded.startswith("cp")
            or "hp" in folded
        ):
            continue
        candidates.append(token)

    ranked: list[tuple[float, NicknameResult]] = []
    for line in _group_candidate_lines(candidates, image_height=image_height):
        raw_tokens = tuple(token.text for token in line)
        value = "".join(normalize_identity_text(token.text) for token in line)
        if not value or len(value) > 40 or not _NAME_CONTENT.search(value):
            continue
        bbox = _union_bbox(line)
        center_y = (bbox[1] + bbox[3]) / 2 / image_height
        confidence = sum(token.confidence for token in line) / len(line)
        coverage_bonus = min(len(value), 12) / 100
        rank = abs(center_y - 0.42) - coverage_bonus - confidence / 20
        ranked.append(
            (
                rank,
                NicknameResult(
                    value=value,
                    raw_tokens=raw_tokens,
                    confidence=confidence,
                    bbox=bbox,
                ),
            )
        )
    return min(ranked, key=lambda item: item[0])[1] if ranked else None
