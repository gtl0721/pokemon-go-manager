from __future__ import annotations

from dataclasses import dataclass
from time import perf_counter
from typing import Any, Literal

import cv2
import numpy as np
import numpy.typing as npt

from app.schemas.models import ParseResult, RecognitionField


@dataclass(frozen=True)
class StateIndicatorDetection:
    gender: Literal["male", "female"] | None
    gender_confidence: float
    gender_bbox: tuple[int, int, int, int] | None
    is_favorite: bool | None
    favorite_confidence: float
    favorite_bbox: tuple[int, int, int, int] | None
    elapsed_ms: int

    def metadata(self) -> dict[str, Any]:
        return {
            "detector": "fixed-layout-state-indicators-v1",
            "icon_detection_ms": self.elapsed_ms,
            "gender": {
                "value": self.gender,
                "confidence": self.gender_confidence,
                "bbox": list(self.gender_bbox) if self.gender_bbox else None,
                "strategy": "normalized-roi-edge-geometry",
            },
            "is_favorite": {
                "value": self.is_favorite,
                "confidence": self.favorite_confidence,
                "bbox": list(self.favorite_bbox) if self.favorite_bbox else None,
                "strategy": "normalized-roi-hsv-solid-yellow",
            },
            "is_shiny": {"value": None, "reason": "no_reliable_icon_evidence"},
            "is_shadow": {"value": None, "reason": "no_reliable_status_evidence"},
            "is_purified": {"value": None, "reason": "no_reliable_status_evidence"},
            "is_best_buddy": {"value": None, "reason": "ribbon_region_may_be_occluded"},
        }


def _gender(
    image: npt.NDArray[np.uint8],
) -> tuple[Literal["male", "female"] | None, float, tuple[int, int, int, int] | None]:
    height, width = image.shape[:2]
    x0, x1 = round(width * 0.84), round(width * 0.94)
    y0, y1 = round(height * 0.44), round(height * 0.51)
    crop = image[y0:y1, x0:x1]
    if crop.size == 0:
        return None, 0.0, None
    gray = cv2.cvtColor(crop, cv2.COLOR_BGR2GRAY)
    edges = cv2.Canny(gray, 30, 90)
    connected = cv2.dilate(edges, np.ones((3, 3), dtype=np.uint8))
    count, _, stats, _ = cv2.connectedComponentsWithStats(connected)
    candidates = [
        stats[index]
        for index in range(1, count)
        if stats[index, cv2.CC_STAT_AREA] >= max(30, round(width * height * 0.00005))
    ]
    if not candidates:
        return None, 0.0, None
    left, top, box_width, box_height, area = max(
        candidates,
        key=lambda item: int(item[cv2.CC_STAT_AREA]),
    )
    if box_width < width * 0.018 or box_height < width * 0.018:
        return None, 0.0, None
    aspect = box_height / max(box_width, 1)
    density = area / max(box_width * box_height, 1)
    bbox = (
        x0 + int(left),
        y0 + int(top),
        x0 + int(left + box_width),
        y0 + int(top + box_height),
    )
    if aspect >= 1.30 and density >= 0.18:
        confidence = float(
            round(min(0.96, 0.72 + (aspect - 1.3) * 0.2), 4)
        )
        return "female", confidence, bbox
    if 0.72 <= aspect <= 1.28 and density >= 0.18:
        confidence = float(round(min(0.93, 0.72 + density * 0.25), 4))
        return "male", confidence, bbox
    return None, 0.0, bbox


def _favorite(
    image: npt.NDArray[np.uint8],
) -> tuple[bool | None, float, tuple[int, int, int, int] | None]:
    height, width = image.shape[:2]
    x0, x1 = round(width * 0.80), round(width * 0.99)
    y0, y1 = round(height * 0.02), round(height * 0.13)
    crop = image[y0:y1, x0:x1]
    if crop.size == 0:
        return None, 0.0, None
    hsv = cv2.cvtColor(crop, cv2.COLOR_BGR2HSV)
    yellow = (
        (hsv[:, :, 0] >= 15)
        & (hsv[:, :, 0] <= 45)
        & (hsv[:, :, 1] >= 100)
        & (hsv[:, :, 2] >= 140)
    ).astype(np.uint8)
    count, _, stats, _ = cv2.connectedComponentsWithStats(yellow)
    candidates = [
        stats[index]
        for index in range(1, count)
        if stats[index, cv2.CC_STAT_AREA] >= width * height * 0.0005
    ]
    if not candidates:
        return None, 0.0, None
    left, top, box_width, box_height, area = max(
        candidates,
        key=lambda item: int(item[cv2.CC_STAT_AREA]),
    )
    fill = area / max(box_width * box_height, 1)
    bbox = (
        x0 + int(left),
        y0 + int(top),
        x0 + int(left + box_width),
        y0 + int(top + box_height),
    )
    if fill >= 0.30 and 0.70 <= box_width / max(box_height, 1) <= 1.35:
        confidence = float(round(min(0.99, 0.75 + fill * 0.4), 4))
        return True, confidence, bbox
    return None, 0.0, bbox


def detect_state_indicators(
    image: npt.NDArray[np.uint8],
) -> StateIndicatorDetection:
    started = perf_counter()
    gender, gender_confidence, gender_bbox = _gender(image)
    favorite, favorite_confidence, favorite_bbox = _favorite(image)
    return StateIndicatorDetection(
        gender=gender,
        gender_confidence=gender_confidence,
        gender_bbox=gender_bbox,
        is_favorite=favorite,
        favorite_confidence=favorite_confidence,
        favorite_bbox=favorite_bbox,
        elapsed_ms=max(0, round((perf_counter() - started) * 1000)),
    )


def merge_state_indicators(
    result: ParseResult,
    detection: StateIndicatorDetection,
) -> ParseResult:
    fields = list(result.fields)
    detector_metadata = detection.metadata()
    if detection.gender is not None:
        fields.append(
            RecognitionField(
                field_name="gender",
                normalized_value=detection.gender,
                confidence=detection.gender_confidence,
                extraction_method="icon_detection",
                metadata=detector_metadata["gender"],
            )
        )
    if detection.is_favorite is not None:
        fields.append(
            RecognitionField(
                field_name="is_favorite",
                normalized_value=detection.is_favorite,
                confidence=detection.favorite_confidence,
                extraction_method="color_analysis",
                metadata=detector_metadata["is_favorite"],
            )
        )
    warnings = list(result.warnings)
    if result.supported_content and any(
        value is None
        for value in (
            detector_metadata["is_shiny"]["value"],
            detector_metadata["is_shadow"]["value"],
            detector_metadata["is_purified"]["value"],
            detector_metadata["is_best_buddy"]["value"],
        )
    ):
        warnings.append("status_evidence_insufficient")
    return result.model_copy(
        update={
            "fields": fields,
            "warnings": list(dict.fromkeys(warnings)),
            "metadata": result.metadata | {"state_indicators": detector_metadata},
        }
    )
