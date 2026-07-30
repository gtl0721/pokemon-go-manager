import io
import json
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any
from uuid import uuid4

import pytest
from PIL import Image

from app.config import Settings
from app.core.acceptance import RecognitionAcceptancePolicy
from app.core.errors import WorkerError
from app.core.processor import JobProcessor
from app.parsers.pokemon import PokemonParser
from app.schemas.models import (
    ClaimedJob,
    OCRPipelineOutcome,
    OCRToken,
    VariantTiming,
)

DATA_DIR = Path(__file__).resolve().parents[1] / "data"


def image_bytes() -> bytes:
    output = io.BytesIO()
    Image.new("RGB", (320, 480), "white").save(output, format="PNG")
    return output.getvalue()


def claimed_job(data: bytes, attempt: int = 1) -> ClaimedJob:
    return ClaimedJob(
        job_id=uuid4(),
        upload_id=uuid4(),
        owner_id=uuid4(),
        worker_id="processor-test",
        bucket="pokemon-screenshots",
        storage_path=f"{uuid4()}/{uuid4()}/test.png",
        content_type="image/png",
        expected_size_bytes=len(data),
        expected_width=320,
        expected_height=480,
        attempt_count=attempt,
        max_attempts=3,
        lease_expires_at=datetime.now(UTC) + timedelta(minutes=2),
    )


def token(text: str) -> OCRToken:
    return OCRToken(
        text=text,
        normalized_text=text,
        confidence=0.98,
        polygon=[(0, 10), (100, 10), (100, 30), (0, 30)],
        bbox=(0, 10, 100, 30),
        source_variant="original",
        source_region="full",
        source_index=0,
    )


def outcome(texts: list[str], *, exhausted: bool = False) -> OCRPipelineOutcome:
    result = PokemonParser(DATA_DIR).parse([token(text) for text in texts])
    decision = RecognitionAcceptancePolicy().evaluate(result, exhausted=exhausted)
    return OCRPipelineOutcome(
        result=result,
        decision=decision,
        engine_name="PaddleOCR",
        engine_version="3.6.0",
        model_profile="mobile",
        detection_model="PP-OCRv5_mobile_det",
        recognition_model="PP-OCRv5_mobile_rec",
        device="cpu",
        engine_init_ms=8,
        variants_attempted=1,
        early_exit=decision.decision != "exhausted_needs_review",
        early_exit_reason=decision.decision,
        total_ocr_ms=12,
        total_preprocess_ms=1,
        token_count=len(texts),
        variants=[
            VariantTiming(
                name="original_full",
                region="full",
                shape=(480, 320, 3),
                preprocess_ms=1,
                ocr_ms=12,
                box_count=len(texts),
                parsed_fields=sorted(
                    {field.field_name for field in result.fields}
                ),
                missing_fields=decision.missing_fields,
                decision=decision.decision,
                confidence_summary=decision.confidence_summary,
            )
        ],
    )


class ImageRepository:
    def __init__(self, image: bytes) -> None:
        self.image = image
        self.completed: dict[str, Any] | None = None

    async def download_image(self, job: ClaimedJob) -> bytes:
        return self.image

    async def complete(self, **kwargs: Any) -> dict[str, Any]:
        self.completed = kwargs
        return {"job_status": "needs_review"}


class FakeRunner:
    def __init__(
        self,
        result: OCRPipelineOutcome | None = None,
        error: WorkerError | None = None,
    ) -> None:
        self.result = result
        self.error = error
        self.stopped = False

    async def run(self, image: object, timeout_seconds: float) -> OCRPipelineOutcome:
        if self.error is not None:
            raise self.error
        assert self.result is not None
        return self.result

    def stop(self) -> None:
        self.stopped = True


def processor(
    data: bytes,
    runner: FakeRunner,
    repository: ImageRepository | None = None,
) -> tuple[JobProcessor, ImageRepository]:
    image_repository = repository or ImageRepository(data)
    return (
        JobProcessor(
            repository=image_repository,  # type: ignore[arg-type]
            process_runner=runner,  # type: ignore[arg-type]
            settings=Settings(),
        ),
        image_repository,
    )


@pytest.mark.asyncio
async def test_success_writes_bounded_json_timing_metadata() -> None:
    data = image_bytes()
    job_processor, repository = processor(data, FakeRunner(outcome(["CP 1500"])))
    finalized = False

    async def before_finalize() -> None:
        nonlocal finalized
        finalized = True

    await job_processor.process(
        claimed_job(data),
        before_finalize=before_finalize,
    )

    assert finalized is True
    assert repository.completed is not None
    metadata = repository.completed["output_metadata"]
    assert metadata["ocr"] == {
        "model_profile": "mobile",
        "detection_model": "PP-OCRv5_mobile_det",
        "recognition_model": "PP-OCRv5_mobile_rec",
        "device": "cpu",
        "engine_init_ms": 8,
        "variants_attempted": 1,
        "early_exit": True,
        "early_exit_reason": "sufficient_for_review",
            "total_ocr_ms": 12,
            "total_preprocess_ms": 1,
            "nickname_roi_ocr_ms": 0,
            "caught_summary_ocr_ms": 0,
            "variants": [
            {
                "name": "original_full",
                "region": "full",
                "shape": [480, 320, 3],
                "preprocess_ms": 1,
                "ocr_ms": 12,
                "box_count": 1,
                "parsed_fields": ["cp"],
                "missing_fields": [
                    "displayed_name",
                    "pokemon_species_name",
                    "hp_current",
                    "hp_max",
                ],
                "decision": "sufficient_for_review",
                "confidence_summary": {
                    "level": "low",
                    "field_count": 1,
                    "supported_content": True,
                },
            }
        ],
    }
    assert "ocr_tokens" not in metadata
    json.dumps(metadata)


@pytest.mark.asyncio
async def test_indeterminate_exhausted_result_completes_for_review() -> None:
    data = image_bytes()
    job_processor, repository = processor(
        data,
        FakeRunner(outcome([], exhausted=True)),
    )

    await job_processor.process(claimed_job(data))

    assert repository.completed is not None
    assert repository.completed["result"].fields == []
    assert (
        repository.completed["output_metadata"]["ocr"]["early_exit_reason"]
        == "exhausted_needs_review"
    )


@pytest.mark.asyncio
async def test_explicitly_unsupported_result_is_not_completed() -> None:
    data = image_bytes()
    job_processor, repository = processor(
        data,
        FakeRunner(outcome(["GO Battle League"])),
    )

    with pytest.raises(WorkerError) as captured:
        await job_processor.process(claimed_job(data))

    assert captured.value.code == "unsupported_screenshot"
    assert captured.value.retryable is False
    assert repository.completed is None


@pytest.mark.asyncio
async def test_process_timeout_remains_retryable() -> None:
    data = image_bytes()
    timeout = WorkerError("ocr_timeout", "OCR child terminated", retryable=True)
    job_processor, repository = processor(data, FakeRunner(error=timeout))

    with pytest.raises(WorkerError) as captured:
        await job_processor.process(claimed_job(data))

    assert captured.value.code == "ocr_timeout"
    assert captured.value.retryable is True
    assert repository.completed is None
