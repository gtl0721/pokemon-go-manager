from pathlib import Path

import cv2
import numpy as np
import pytest

from app.detectors.appraisal_bars import (
    detect_appraisal_bars,
    merge_appraisal_detection,
)
from app.schemas.models import ParseResult

PROJECT_ROOT = Path(__file__).resolve().parents[3]


def synthetic_appraisal(
    values: tuple[int, int, int],
    *,
    height: int = 2622,
    width: int = 1206,
) -> np.ndarray:
    image = np.full((height, width, 3), 255, dtype=np.uint8)
    x0 = round(width * 0.118)
    x1 = round(width * 0.466)
    centers = (0.773, 0.817, 0.861)
    colors = ((45, 170, 245), (135, 105, 225), (135, 105, 225))
    for value, center, color in zip(values, centers, colors, strict=True):
        y = round(height * center)
        fill_end = round(x0 + (x1 - x0) * value / 15)
        image[y - 8 : y + 9, x0:fill_end] = color
        image[y - 8 : y + 9, fill_end:x1] = (215, 215, 215)
        for separator in (x0 + (x1 - x0) // 3, x0 + 2 * (x1 - x0) // 3):
            image[y - 8 : y + 9, separator - 2 : separator + 3] = 255
    return image


def empty_result() -> ParseResult:
    return ParseResult(
        fields=[],
        confidence="low",
        screenshot_type="unknown",
        supported_content=False,
        explicitly_unsupported=False,
    )


def test_detects_quantized_iv_bars_and_derives_appraisal() -> None:
    detection = detect_appraisal_bars(synthetic_appraisal((14, 15, 15)))
    result = merge_appraisal_detection(empty_result(), detection)
    fields = {field.field_name: field.normalized_value for field in result.fields}

    assert [bar.value for bar in detection.bars] == [14, 15, 15]
    assert fields["attack_iv"] == 14
    assert fields["defense_iv"] == 15
    assert fields["hp_iv"] == 15
    assert fields["iv_percentage"] == 97.78
    assert fields["appraisal_stars"] == 3
    assert result.screenshot_type == "appraisal"


@pytest.mark.parametrize(
    ("values", "height", "width"),
    [
        ((0, 0, 0), 2622, 1206),
        ((5, 10, 15), 2400, 1080),
        ((15, 15, 15), 2960, 1440),
    ],
)
def test_detects_iv_scale_at_different_resolutions(
    values: tuple[int, int, int],
    height: int,
    width: int,
) -> None:
    detection = detect_appraisal_bars(
        synthetic_appraisal(values, height=height, width=width)
    )

    assert tuple(bar.value for bar in detection.bars) == values


def test_partial_obstruction_is_not_guessed() -> None:
    image = synthetic_appraisal((14, 15, 15))
    height, width = image.shape[:2]
    image[
        round(height * 0.765) : round(height * 0.782),
        round(width * 0.118) : round(width * 0.20),
    ] = 255

    detection = detect_appraisal_bars(image)

    assert detection.bars[0].value is None


def test_no_geometry_does_not_invent_iv_values() -> None:
    detection = detect_appraisal_bars(np.full((720, 720, 3), 127, dtype=np.uint8))
    result = merge_appraisal_detection(empty_result(), detection)

    assert detection.detected_count == 0
    assert result.fields == []
    assert result.screenshot_type == "unknown"


def test_local_sample_regression_when_fixture_is_available() -> None:
    sample = PROJECT_ROOT / "test_pokemon_screenshot" / "IMG_1094.PNG"
    if not sample.is_file():
        pytest.skip("local screenshot fixture is intentionally not committed")
    image = cv2.imread(str(sample), cv2.IMREAD_COLOR)
    assert image is not None

    detection = detect_appraisal_bars(image)

    assert [bar.value for bar in detection.bars] == [14, 15, 15]
