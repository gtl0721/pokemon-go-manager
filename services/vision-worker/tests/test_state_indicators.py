from pathlib import Path

import cv2
import numpy as np
import pytest

from app.detectors.state_indicators import (
    detect_state_indicators,
    merge_state_indicators,
)
from app.schemas.models import ParseResult

PROJECT_ROOT = Path(__file__).resolve().parents[3]


def blank() -> np.ndarray:
    return np.full((2622, 1206, 3), 255, dtype=np.uint8)


def result() -> ParseResult:
    return ParseResult(
        fields=[],
        confidence="low",
        screenshot_type="detail",
        supported_content=True,
        explicitly_unsupported=False,
    )


def test_female_and_solid_favorite_are_positive_evidence() -> None:
    image = blank()
    height, width = image.shape[:2]
    gender_center = (round(width * 0.885), round(height * 0.47))
    color = (200, 170, 150)
    cv2.circle(image, gender_center, 22, color, 7)
    cv2.line(
        image,
        (gender_center[0], gender_center[1] + 20),
        (gender_center[0], gender_center[1] + 55),
        color,
        7,
    )
    cv2.line(
        image,
        (gender_center[0] - 15, gender_center[1] + 40),
        (gender_center[0] + 15, gender_center[1] + 40),
        color,
        7,
    )
    star = np.array(
        [
            [round(width * 0.90), round(height * 0.055)],
            [round(width * 0.91), round(height * 0.085)],
            [round(width * 0.945), round(height * 0.085)],
            [round(width * 0.917), round(height * 0.103)],
            [round(width * 0.928), round(height * 0.13)],
            [round(width * 0.90), round(height * 0.112)],
            [round(width * 0.872), round(height * 0.13)],
            [round(width * 0.883), round(height * 0.103)],
            [round(width * 0.855), round(height * 0.085)],
            [round(width * 0.89), round(height * 0.085)],
        ],
        dtype=np.int32,
    )
    cv2.fillPoly(image, [star], (0, 210, 255))

    detection = detect_state_indicators(image)
    merged = merge_state_indicators(result(), detection)
    values = {field.field_name: field.normalized_value for field in merged.fields}

    assert values["gender"] == "female"
    assert values["is_favorite"] is True


def test_absence_remains_unknown_not_false() -> None:
    detection = detect_state_indicators(blank())
    merged = merge_state_indicators(result(), detection)

    assert detection.gender is None
    assert detection.is_favorite is None
    assert not {
        "is_shiny",
        "is_lucky",
        "is_shadow",
        "is_purified",
        "is_favorite",
        "is_best_buddy",
    }.intersection(field.field_name for field in merged.fields)


def test_local_sample_state_regression_when_fixture_is_available() -> None:
    sample = PROJECT_ROOT / "test_pokemon_screenshot" / "IMG_1094.PNG"
    if not sample.is_file():
        pytest.skip("local screenshot fixture is intentionally not committed")
    image = cv2.imread(str(sample), cv2.IMREAD_COLOR)
    assert image is not None

    detection = detect_state_indicators(image)

    assert detection.gender == "female"
    assert detection.is_favorite is True
