from __future__ import annotations

from dataclasses import dataclass
from time import perf_counter
from typing import Any

import cv2
import numpy as np
import numpy.typing as npt


@dataclass(frozen=True)
class LevelArcDetection:
    arc_progress: float | None
    marker_angle: float | None
    confidence: float
    center: tuple[int, int]
    radius: int
    marker_center: tuple[int, int] | None
    elapsed_ms: int

    def metadata(self) -> dict[str, Any]:
        return {
            "detector": "fixed-layout-level-arc-v1",
            "arc_progress": self.arc_progress,
            "marker_angle": self.marker_angle,
            "arc_confidence": self.confidence,
            "arc_geometry": {
                "center": list(self.center),
                "radius": self.radius,
                "start_angle": 180.0,
                "end_angle": 0.0,
            },
            "marker_center": (
                list(self.marker_center) if self.marker_center is not None else None
            ),
            "level_arc_ms": self.elapsed_ms,
        }


def detect_level_arc(image: npt.NDArray[np.uint8]) -> LevelArcDetection:
    started = perf_counter()
    height, width = image.shape[:2]
    center = (round(width * 0.5), round(height * 0.283))
    radius = round(width * 0.407)
    empty = LevelArcDetection(
        None,
        None,
        0.0,
        center,
        radius,
        None,
        max(0, round((perf_counter() - started) * 1000)),
    )
    if image.ndim != 3 or image.shape[2] != 3 or width < 320 or height < 480:
        return empty

    high = image.max(axis=2)
    low = image.min(axis=2)
    white = ((low >= 225) & (high - low <= 28)).astype(np.uint8)
    distance = cv2.distanceTransform(white, cv2.DIST_L2, 5)

    yy, xx = np.indices((height, width))
    dx = xx - center[0]
    dy = yy - center[1]
    radial_distance = np.sqrt(dx * dx + dy * dy)
    annulus = (
        (dy <= 0)
        & (np.abs(radial_distance - radius) <= width * 0.035)
        & (yy >= height * 0.08)
        & (yy <= height * 0.30)
    )
    scores = np.where(annulus, distance, 0.0)
    flat_index = int(scores.argmax())
    marker_distance = float(scores.flat[flat_index])
    minimum_marker_radius = max(3.0, width * 0.0055)
    if marker_distance < minimum_marker_radius:
        return empty

    marker_y, marker_x = np.unravel_index(flat_index, scores.shape)
    marker_radius = float(
        np.hypot(marker_x - center[0], marker_y - center[1])
    )
    radial_error = abs(marker_radius - radius) / max(radius, 1)
    angle = float(
        np.degrees(
            np.arctan2(center[1] - marker_y, marker_x - center[0])
        )
    )
    if not 0.0 <= angle <= 180.0 or radial_error > 0.05:
        return empty

    progress = (180.0 - angle) / 180.0
    thickness_score = min(marker_distance / max(width * 0.009, 1.0), 1.0)
    geometry_score = max(0.0, 1.0 - radial_error / 0.05)
    confidence = round(0.55 * thickness_score + 0.45 * geometry_score, 4)
    if confidence < 0.75:
        return empty
    return LevelArcDetection(
        arc_progress=round(progress, 4),
        marker_angle=round(angle, 2),
        confidence=confidence,
        center=center,
        radius=radius,
        marker_center=(int(marker_x), int(marker_y)),
        elapsed_ms=max(0, round((perf_counter() - started) * 1000)),
    )
