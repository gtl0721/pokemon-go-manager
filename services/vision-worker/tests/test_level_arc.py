from pathlib import Path

import cv2
import numpy as np
import pytest

from app.detectors.level_arc import detect_level_arc

PROJECT_ROOT = Path(__file__).resolve().parents[3]


def synthetic_arc(progress: float, *, height: int = 2622, width: int = 1206) -> np.ndarray:
    image = np.zeros((height, width, 3), dtype=np.uint8)
    center = (round(width * 0.5), round(height * 0.283))
    radius = round(width * 0.407)
    cv2.ellipse(image, center, (radius, radius), 0, 180, 360, (255, 255, 255), 7)
    angle = np.radians(180 - progress * 180)
    marker = (
        round(center[0] + radius * np.cos(angle)),
        round(center[1] - radius * np.sin(angle)),
    )
    cv2.circle(image, marker, max(7, round(width * 0.009)), (255, 255, 255), -1)
    return image


@pytest.mark.parametrize("progress", [0.0, 0.5, 1.0])
def test_arc_progress_normalization(progress: float) -> None:
    result = detect_level_arc(synthetic_arc(progress))

    assert result.arc_progress == pytest.approx(progress, abs=0.015)
    assert result.confidence >= 0.75


def test_arc_supports_scaled_layout() -> None:
    result = detect_level_arc(synthetic_arc(0.72, height=2400, width=1080))

    assert result.arc_progress == pytest.approx(0.72, abs=0.015)


def test_missing_marker_returns_unknown() -> None:
    image = np.zeros((2622, 1206, 3), dtype=np.uint8)
    result = detect_level_arc(image)

    assert result.arc_progress is None
    assert result.marker_center is None


def test_local_sample_arc_regression_when_fixture_is_available() -> None:
    sample = PROJECT_ROOT / "test_pokemon_screenshot" / "IMG_1094.PNG"
    if not sample.is_file():
        pytest.skip("local screenshot fixture is intentionally not committed")
    image = cv2.imread(str(sample), cv2.IMREAD_COLOR)
    assert image is not None

    result = detect_level_arc(image)

    assert result.arc_progress == pytest.approx(0.8639, abs=0.01)
    assert result.marker_angle == pytest.approx(24.49, abs=1.0)
