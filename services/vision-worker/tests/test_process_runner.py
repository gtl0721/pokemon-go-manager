import asyncio
from pathlib import Path
from typing import Any

import numpy as np
import pytest

from app.core.errors import WorkerError
from app.ocr.process_runner import OCRProcessRunner
from app.schemas.models import (
    AcceptanceDecision,
    ConfidenceSummary,
    OCRPipelineOutcome,
    ParseResult,
    VariantTiming,
)


def outcome_payload() -> dict[str, Any]:
    confidence = ConfidenceSummary(
        level="low",
        field_count=0,
        supported_content=False,
    )
    return OCRPipelineOutcome(
        result=ParseResult(
            fields=[],
            confidence="low",
            screenshot_type="unknown",
            supported_content=False,
            explicitly_unsupported=False,
        ),
        decision=AcceptanceDecision(
            should_stop=True,
            decision="exhausted_needs_review",
            target_status="needs_review",
            reason="all_variants_exhausted_content_indeterminate",
            missing_fields=[],
            confidence_summary=confidence,
        ),
        engine_name="PaddleOCR",
        engine_version="test",
        model_profile="mobile",
        detection_model="PP-OCRv5_mobile_det",
        recognition_model="PP-OCRv5_mobile_rec",
        device="cpu",
        engine_init_ms=1,
        variants_attempted=1,
        early_exit=False,
        early_exit_reason="exhausted_needs_review",
        total_ocr_ms=1,
        total_preprocess_ms=0,
        token_count=0,
        variants=[
            VariantTiming(
                name="original_full",
                region="full",
                shape=(480, 320, 3),
                preprocess_ms=0,
                ocr_ms=1,
                box_count=0,
                parsed_fields=[],
                missing_fields=[],
                decision="exhausted_needs_review",
                confidence_summary=confidence,
            )
        ],
    ).model_dump(mode="json")


class FakeConnection:
    def __init__(self, payload: Any = None) -> None:
        self.payload = payload
        self.closed = False

    def poll(self, timeout: float = 0.0) -> bool:
        return self.payload is not None

    def recv(self) -> Any:
        value = self.payload
        self.payload = None
        return value

    def close(self) -> None:
        self.closed = True


class FakeProcess:
    def __init__(self, *, alive: bool = True) -> None:
        self.alive = alive
        self.exitcode: int | None = None
        self.started = False
        self.terminated = False
        self.killed = False
        self.join_calls = 0

    def start(self) -> None:
        self.started = True

    def is_alive(self) -> bool:
        return self.alive

    def terminate(self) -> None:
        self.terminated = True
        self.alive = False
        self.exitcode = -15

    def kill(self) -> None:
        self.killed = True
        self.alive = False
        self.exitcode = -9

    def join(self, timeout: float | None = None) -> None:
        self.join_calls += 1
        self.alive = False
        if self.exitcode is None:
            self.exitcode = 0


class FakeContext:
    def __init__(self, payload: Any = None, *, alive: bool = True) -> None:
        self.parent = FakeConnection(payload)
        self.child = FakeConnection()
        self.process = FakeProcess(alive=alive)

    def Pipe(self, duplex: bool = True) -> tuple[FakeConnection, FakeConnection]:
        return self.parent, self.child

    def Process(self, **kwargs: Any) -> FakeProcess:
        return self.process


def runner(context: FakeContext, *, poll_interval: float = 0.0) -> OCRProcessRunner:
    return OCRProcessRunner(
        data_dir=Path("."),
        lang="chinese_cht",
        device="cpu",
        model_profile="mobile",
        detection_model="PP-OCRv5_mobile_det",
        recognition_model="PP-OCRv5_mobile_rec",
        context=context,
        poll_interval_seconds=poll_interval,
        terminate_grace_seconds=0,
    )


@pytest.mark.asyncio
async def test_normal_child_result_is_validated_and_joined() -> None:
    context = FakeContext({"status": "ok", "outcome": outcome_payload()})

    result = await runner(context).run(np.zeros((480, 320, 3), dtype=np.uint8), 1)

    assert result.decision.target_status == "needs_review"
    assert context.process.started is True
    assert context.process.join_calls == 1
    assert context.process.is_alive() is False


@pytest.mark.asyncio
async def test_timeout_terminates_and_joins_before_returning_retryable_error() -> None:
    context = FakeContext()

    with pytest.raises(WorkerError) as captured:
        await runner(context).run(np.zeros((480, 320, 3), dtype=np.uint8), 0)

    assert captured.value.code == "ocr_timeout"
    assert captured.value.retryable is True
    assert context.process.terminated is True
    assert context.process.join_calls >= 1
    assert context.process.is_alive() is False


@pytest.mark.asyncio
async def test_child_exception_maps_to_ocr_error_without_storage_classification() -> None:
    context = FakeContext(
        {
            "status": "error",
            "code": "ocr_inference_failed",
            "message": "OCR inference failed",
            "retryable": True,
        }
    )

    with pytest.raises(WorkerError) as captured:
        await runner(context).run(np.zeros((480, 320, 3), dtype=np.uint8), 1)

    assert captured.value.code == "ocr_inference_failed"
    assert captured.value.code != "storage_unavailable"
    assert captured.value.retryable is True


@pytest.mark.asyncio
async def test_abnormal_exit_without_payload_is_retryable_ocr_error() -> None:
    context = FakeContext(alive=False)

    with pytest.raises(WorkerError) as captured:
        await runner(context).run(np.zeros((480, 320, 3), dtype=np.uint8), 1)

    assert captured.value.code == "ocr_child_abnormal_exit"
    assert captured.value.retryable is True
    assert context.process.join_calls == 1


@pytest.mark.asyncio
async def test_malformed_child_payload_is_rejected() -> None:
    context = FakeContext({"status": "ok", "outcome": "not-an-object"})

    with pytest.raises(WorkerError) as captured:
        await runner(context).run(np.zeros((480, 320, 3), dtype=np.uint8), 1)

    assert captured.value.code == "ocr_child_malformed_response"
    assert captured.value.retryable is True


@pytest.mark.asyncio
async def test_shutdown_cancellation_terminates_active_child() -> None:
    context = FakeContext()
    process_runner = runner(context, poll_interval=0.001)
    task = asyncio.create_task(
        process_runner.run(np.zeros((480, 320, 3), dtype=np.uint8), 10)
    )
    await asyncio.sleep(0)

    process_runner.stop()

    with pytest.raises(asyncio.CancelledError):
        await task
    assert context.process.terminated is True
    assert context.process.join_calls >= 1
    assert context.process.is_alive() is False
