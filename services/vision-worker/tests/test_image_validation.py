import io
from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pytest
from PIL import Image

from app.core.errors import WorkerError
from app.core.image_validation import detect_mime, validate_image_bytes
from app.schemas.models import ClaimedJob


def make_image(image_format: str = "PNG", size: tuple[int, int] = (320, 480)) -> bytes:
    output = io.BytesIO()
    Image.new("RGB", size, color=(240, 245, 250)).save(output, format=image_format)
    return output.getvalue()


def make_job(data: bytes, mime: str = "image/png") -> ClaimedJob:
    return ClaimedJob(
        job_id=uuid4(),
        upload_id=uuid4(),
        owner_id=uuid4(),
        worker_id="pytest-worker",
        bucket="pokemon-screenshots",
        storage_path=f"{uuid4()}/{uuid4()}/fixture.png",
        content_type=mime,
        expected_size_bytes=len(data),
        expected_width=320,
        expected_height=480,
        attempt_count=1,
        max_attempts=3,
        lease_expires_at=datetime.now(UTC) + timedelta(minutes=2),
    )


@pytest.mark.parametrize(
    ("image_format", "mime"),
    [("JPEG", "image/jpeg"), ("PNG", "image/png"), ("WEBP", "image/webp")],
)
def test_magic_and_decode_for_allowed_formats(image_format: str, mime: str) -> None:
    data = make_image(image_format)
    result = validate_image_bytes(data, make_job(data, mime), 40_000_000)

    assert detect_mime(data) == mime
    assert result.bgr.shape == (480, 320, 3)
    assert result.info.detected_mime == mime
    assert len(result.info.sha256) == 64


def test_mime_claim_must_match_magic() -> None:
    data = make_image()
    with pytest.raises(WorkerError, match="magic bytes") as error:
        validate_image_bytes(data, make_job(data, "image/jpeg"), 40_000_000)
    assert error.value.code == "image_type_mismatch"
    assert error.value.retryable is False


def test_corrupt_image_is_rejected() -> None:
    data = b"\x89PNG\r\n\x1a\n" + b"not-an-image"
    with pytest.raises(WorkerError) as error:
        validate_image_bytes(data, make_job(data), 40_000_000)
    assert error.value.code == "image_decode_failed"


def test_reserved_dimension_mismatch_is_rejected() -> None:
    data = make_image(size=(321, 480))
    with pytest.raises(WorkerError) as error:
        validate_image_bytes(data, make_job(data), 40_000_000)
    assert error.value.code == "image_dimension_mismatch"


def test_animated_webp_is_rejected() -> None:
    output = io.BytesIO()
    frames = [
        Image.new("RGB", (320, 480), color="white"),
        Image.new("RGB", (320, 480), color="black"),
    ]
    frames[0].save(output, format="WEBP", save_all=True, append_images=frames[1:], duration=100)
    data = output.getvalue()
    with pytest.raises(WorkerError) as error:
        validate_image_bytes(data, make_job(data, "image/webp"), 40_000_000)
    assert error.value.code == "image_animated_unsupported"
