from collections.abc import Iterator
from dataclasses import dataclass
from time import perf_counter
from typing import cast

import cv2
import numpy as np
import numpy.typing as npt

ImageArray = npt.NDArray[np.uint8]


@dataclass(frozen=True)
class ImageVariant:
    name: str
    region: str
    image: ImageArray
    preprocessing_seconds: float = 0.0
    crop_origin: tuple[int, int] = (0, 0)
    scale_to_source: tuple[float, float] = (1.0, 1.0)

    @property
    def key(self) -> str:
        return f"{self.name}_{self.region}"


def iter_variants(image: ImageArray) -> Iterator[ImageVariant]:
    height = image.shape[0]

    started = perf_counter()
    yield ImageVariant(
        name="original",
        region="full",
        image=image,
        preprocessing_seconds=perf_counter() - started,
    )

    region_top = max(0, round(height * 0.05))
    region_bottom = min(height, round(height * 0.85))
    started = perf_counter()
    yield ImageVariant(
        name="original",
        region="detail_body",
        image=image[region_top:region_bottom, :],
        preprocessing_seconds=perf_counter() - started,
        crop_origin=(0, region_top),
    )

    started = perf_counter()
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    denoised = cv2.medianBlur(gray, 3)
    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8)).apply(denoised)
    clahe_bgr = cv2.cvtColor(clahe, cv2.COLOR_GRAY2BGR)
    yield ImageVariant(
        name="clahe",
        region="full",
        image=cast(ImageArray, clahe_bgr),
        preprocessing_seconds=perf_counter() - started,
    )
    del gray, denoised, clahe_bgr

    started = perf_counter()
    adaptive = cv2.adaptiveThreshold(
        clahe,
        255,
        cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
        cv2.THRESH_BINARY,
        31,
        9,
    )
    adaptive_bgr = cv2.cvtColor(adaptive, cv2.COLOR_GRAY2BGR)
    yield ImageVariant(
        name="adaptive",
        region="full",
        image=cast(ImageArray, adaptive_bgr),
        preprocessing_seconds=perf_counter() - started,
    )


def build_variants(image: ImageArray) -> list[ImageVariant]:
    return list(iter_variants(image))


def build_targeted_variant(
    image: ImageArray,
    *,
    region: str,
) -> ImageVariant:
    height, width = image.shape[:2]
    if region == "nickname":
        left, top, right, bottom = 0.12, 0.34, 0.88, 0.49
    elif region == "caught_summary":
        left, top, right, bottom = 0.02, 0.86, 0.98, 0.995
    else:
        raise ValueError(f"Unsupported targeted OCR region: {region}")
    x1, y1 = round(width * left), round(height * top)
    x2, y2 = round(width * right), round(height * bottom)
    started = perf_counter()
    return ImageVariant(
        name="original",
        region=region,
        image=image[y1:y2, x1:x2],
        preprocessing_seconds=perf_counter() - started,
        crop_origin=(x1, y1),
    )
