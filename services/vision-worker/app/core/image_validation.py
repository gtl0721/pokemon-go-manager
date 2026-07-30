import hashlib
import io
import warnings
from dataclasses import dataclass
from typing import cast

import cv2
import numpy as np
import numpy.typing as npt
from PIL import Image, ImageOps, UnidentifiedImageError

from app.core.errors import WorkerError
from app.core.preprocessing import ImageArray
from app.schemas.models import ClaimedJob, ImageInfo

Image.MAX_IMAGE_PIXELS = 40_000_000


@dataclass(frozen=True)
class ValidatedImage:
    bgr: npt.NDArray[np.uint8]
    info: ImageInfo


def detect_mime(data: bytes) -> str | None:
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return None


def validate_image_bytes(data: bytes, job: ClaimedJob, max_pixels: int) -> ValidatedImage:
    if not data or len(data) > 10_485_760:
        raise WorkerError(
            "image_invalid_size", "Image bytes exceed the allowed size", retryable=False
        )
    if len(data) != job.expected_size_bytes:
        raise WorkerError(
            "image_size_mismatch",
            "Downloaded image size does not match reservation",
            retryable=False,
        )

    detected = detect_mime(data)
    if detected is None or detected != job.content_type:
        raise WorkerError(
            "image_type_mismatch",
            "Image magic bytes do not match reserved MIME type",
            retryable=False,
        )

    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(io.BytesIO(data)) as probe:
                if getattr(probe, "n_frames", 1) != 1:
                    raise WorkerError(
                        "image_animated_unsupported",
                        "Animated images are not supported",
                        retryable=False,
                    )
                probe.verify()
            with Image.open(io.BytesIO(data)) as decoded:
                oriented = ImageOps.exif_transpose(decoded)
                oriented.load()
                width, height = oriented.size
                if width not in range(320, 10_001) or height not in range(480, 10_001):
                    raise WorkerError(
                        "image_invalid_dimensions",
                        "Decoded image dimensions are outside allowed limits",
                        retryable=False,
                    )
                if width * height > max_pixels:
                    raise WorkerError(
                        "image_pixel_limit", "Decoded image exceeds pixel limit", retryable=False
                    )
                if (width, height) != (job.expected_width, job.expected_height):
                    raise WorkerError(
                        "image_dimension_mismatch",
                        "Decoded image dimensions do not match reservation",
                        retryable=False,
                    )
                rgb = np.asarray(oriented.convert("RGB"), dtype=np.uint8)
    except WorkerError:
        raise
    except (Image.DecompressionBombError, Image.DecompressionBombWarning) as exc:
        raise WorkerError(
            "image_decompression_bomb", "Image decompression limit exceeded", retryable=False
        ) from exc
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise WorkerError(
            "image_decode_failed", "Image could not be decoded", retryable=False
        ) from exc

    bgr = cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)
    if bgr.ndim != 3 or bgr.shape[2] != 3:
        raise WorkerError(
            "image_decode_failed", "Image decoded to an invalid shape", retryable=False
        )

    return ValidatedImage(
        bgr=cast(ImageArray, bgr),
        info=ImageInfo(
            detected_mime=detected,
            width=width,
            height=height,
            byte_size=len(data),
            sha256=hashlib.sha256(data).hexdigest(),
        ),
    )
