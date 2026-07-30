from __future__ import annotations

from dataclasses import dataclass
from time import perf_counter
from typing import Any, Literal

import numpy as np
import numpy.typing as npt

from app.schemas.models import ParseResult, RecognitionField

AppraisalFieldName = Literal["attack_iv", "defense_iv", "hp_iv"]
_BAR_NAMES: tuple[AppraisalFieldName, ...] = (
    "attack_iv",
    "defense_iv",
    "hp_iv",
)
_BAR_Y_BANDS = ((0.755, 0.795), (0.800, 0.840), (0.845, 0.885))
_BAR_X_START = 0.118
_BAR_X_END = 0.466
_SEARCH_X_START = 0.100
_SEARCH_X_END = 0.490
_MIN_CHANNEL_SPREAD = 35
_MIN_CHANNEL_VALUE = 120


@dataclass(frozen=True)
class AppraisalBar:
    field_name: AppraisalFieldName
    value: int | None
    confidence: float
    bbox: tuple[int, int, int, int] | None
    fill_ratio: float | None
    peak_colored_pixels: int
    separator_positions: tuple[int, int] | None


@dataclass(frozen=True)
class AppraisalDetection:
    bars: tuple[AppraisalBar, ...]
    elapsed_ms: int = 0

    @property
    def complete(self) -> bool:
        return len(self.bars) == 3 and all(bar.value is not None for bar in self.bars)

    @property
    def detected_count(self) -> int:
        return sum(bar.value is not None for bar in self.bars)

    def metadata(self) -> dict[str, Any]:
        return {
            "detector": "fixed-layout-appraisal-bars-v1",
            "layout": "pokemon-go-detail-appraisal",
            "appraisal_panel_bbox_normalized": [0.07, 0.72, 0.52, 0.91],
            "threshold_strategy": {
                "color_channel_spread_min": _MIN_CHANNEL_SPREAD,
                "color_channel_value_min": _MIN_CHANNEL_VALUE,
                "neutral_bar_value_range": [170, 240],
            },
            "iv_bar_ms": self.elapsed_ms,
            "bars": [
                {
                    "field_name": bar.field_name,
                    "value": bar.value,
                    "confidence": bar.confidence,
                    "bbox": list(bar.bbox) if bar.bbox is not None else None,
                    "fill_ratio": bar.fill_ratio,
                    "peak_colored_pixels": bar.peak_colored_pixels,
                    "separator_positions": (
                        list(bar.separator_positions)
                        if bar.separator_positions is not None
                        else None
                    ),
                }
                for bar in self.bars
            ],
        }


def _detect_bar(
    image: npt.NDArray[np.uint8],
    *,
    field_name: AppraisalFieldName,
    y_band: tuple[float, float],
) -> AppraisalBar:
    height, width = image.shape[:2]
    search_x0 = round(width * _SEARCH_X_START)
    search_x1 = round(width * _SEARCH_X_END)
    expected_x0 = round(width * _BAR_X_START)
    expected_x1 = round(width * _BAR_X_END)
    y0 = round(height * y_band[0])
    y1 = round(height * y_band[1])
    roi = image[y0:y1, search_x0:search_x1]
    if roi.size == 0:
        return AppraisalBar(field_name, None, 0.0, None, None, 0, None)

    high = roi.max(axis=2)
    low = roi.min(axis=2)
    colored = (high - low > _MIN_CHANNEL_SPREAD) & (high > _MIN_CHANNEL_VALUE)
    neutral_bar = (
        (high - low <= 20)
        & (high >= 170)
        & (high <= 240)
    )
    total_width = max(expected_x1 - expected_x0, 1)
    expected_start = expected_x0 - search_x0
    expected_end = expected_x1 - search_x0
    bar_pixels = (colored | neutral_bar)[:, expected_start:expected_end]
    row_counts = bar_pixels.sum(axis=1)
    peak_index = int(row_counts.argmax())
    peak_bar_count = int(row_counts[peak_index])
    peak_count = int(colored[peak_index, expected_start:expected_end].sum())
    separators = (
        round(expected_x0 + total_width / 3),
        round(expected_x0 + total_width * 2 / 3),
    )
    if peak_bar_count < round(total_width * 0.55):
        return AppraisalBar(field_name, None, 0.0, None, None, peak_count, separators)

    peak_row = colored[peak_index]
    colored_x = np.flatnonzero(peak_row) + search_x0
    expected_colored_x = colored_x[
        (colored_x >= expected_x0 - round(width * 0.01))
        & (colored_x <= expected_x1 + round(width * 0.01))
    ]
    if expected_colored_x.size == 0:
        neutral_coverage = peak_bar_count / total_width
        if neutral_coverage >= 0.70:
            peak_y = y0 + peak_index
            return AppraisalBar(
                field_name,
                0,
                round(min(0.95, 0.70 + neutral_coverage * 0.25), 4),
                (expected_x0, max(y0, peak_y - 8), expected_x1, min(y1, peak_y + 9)),
                0.0,
                0,
                separators,
            )
        return AppraisalBar(
            field_name,
            None,
            0.0,
            None,
            None,
            peak_count,
            separators,
        )

    fill_start = int(expected_colored_x.min())
    fill_end = int(expected_colored_x.max())
    fill_ratio = (fill_end - expected_x0) / total_width
    quantized = int(round(fill_ratio * 15))
    quantization_error = abs(fill_ratio * 15 - quantized)
    start_error = abs(fill_start - expected_x0) / width
    aligned = start_error <= 0.015
    plausible = 1 <= quantized <= 15 and -0.03 <= fill_ratio <= 1.04

    confidence = 0.45
    confidence += 0.20 if aligned else 0.0
    confidence += max(0.0, 0.25 - quantization_error * 0.35)
    confidence += 0.10 if peak_count >= max(20, round(total_width * 0.12)) else 0.0
    confidence = min(confidence, 1.0)
    if not plausible or confidence < 0.85:
        return AppraisalBar(
            field_name,
            None,
            round(confidence, 4),
            None,
            round(fill_ratio, 4),
            peak_count,
            separators,
        )

    peak_y = y0 + peak_index
    return AppraisalBar(
        field_name,
        quantized,
        round(confidence, 4),
        (expected_x0, max(y0, peak_y - 8), expected_x1, min(y1, peak_y + 9)),
        round(fill_ratio, 4),
        peak_count,
        separators,
    )


def detect_appraisal_bars(
    image: npt.NDArray[np.uint8],
) -> AppraisalDetection:
    started = perf_counter()
    if image.ndim != 3 or image.shape[2] != 3:
        return AppraisalDetection(())
    bars = tuple(
        _detect_bar(image, field_name=name, y_band=y_band)
        for name, y_band in zip(_BAR_NAMES, _BAR_Y_BANDS, strict=True)
    )
    return AppraisalDetection(bars, elapsed_ms=max(0, round((perf_counter() - started) * 1000)))


def merge_appraisal_detection(
    result: ParseResult,
    detection: AppraisalDetection,
) -> ParseResult:
    if detection.detected_count == 0:
        return result

    metadata = result.metadata | {"appraisal_bars": detection.metadata()}
    fields = list(result.fields)
    for bar in detection.bars:
        if bar.value is None:
            continue
        fields.append(
            RecognitionField(
                field_name=bar.field_name,
                normalized_value=bar.value,
                confidence=bar.confidence,
                extraction_method="bar_geometry",
                metadata={
                    "detector": "fixed-layout-appraisal-bars-v1",
                    "bbox": list(bar.bbox) if bar.bbox is not None else None,
                    "fill_ratio": bar.fill_ratio,
                    "separator_positions": (
                        list(bar.separator_positions)
                        if bar.separator_positions is not None
                        else None
                    ),
                    "scale_max": 15,
                },
            )
        )

    warnings = [
        warning
        for warning in result.warnings
        if warning != "iv_bar_recognition_not_implemented"
    ]
    if detection.complete:
        values = [bar.value for bar in detection.bars]
        total = sum(value for value in values if value is not None)
        confidence = min(bar.confidence for bar in detection.bars)
        percentage = round(total / 45 * 100, 2)
        stars = (
            4
            if total == 45
            else 3
            if total >= 37
            else 2
            if total >= 30
            else 1
            if total >= 23
            else 0
        )
        common_metadata = {
            "detector": "fixed-layout-appraisal-bars-v1",
            "source_fields": list(_BAR_NAMES),
        }
        fields.extend(
            (
                RecognitionField(
                    field_name="iv_percentage",
                    normalized_value=percentage,
                    confidence=confidence,
                    extraction_method="derived",
                    metadata=common_metadata,
                ),
                RecognitionField(
                    field_name="appraisal_stars",
                    normalized_value=stars,
                    confidence=confidence,
                    extraction_method="derived",
                    metadata=common_metadata,
                ),
            )
        )
    else:
        warnings.append("iv_bars_incomplete")

    return result.model_copy(
        update={
            "fields": fields,
            "screenshot_type": "appraisal",
            "supported_content": True,
            "warnings": list(dict.fromkeys(warnings)),
            "metadata": metadata,
        }
    )
