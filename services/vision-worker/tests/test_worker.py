import asyncio
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import uuid4

import pytest

from app.config import Settings
from app.core.errors import WorkerError
from app.schemas.models import ClaimedJob
from app.worker import Worker


def job() -> ClaimedJob:
    return ClaimedJob(
        job_id=uuid4(),
        upload_id=uuid4(),
        owner_id=uuid4(),
        worker_id="worker-test",
        bucket="pokemon-screenshots",
        storage_path=f"{uuid4()}/{uuid4()}/image.png",
        content_type="image/png",
        expected_size_bytes=100,
        expected_width=320,
        expected_height=480,
        attempt_count=1,
        max_attempts=3,
        lease_expires_at=datetime.now(UTC) + timedelta(minutes=2),
    )


class TrackingRepository:
    def __init__(self, events: list[str]) -> None:
        self.events = events

    async def fail(self, **kwargs: Any) -> dict[str, Any]:
        self.events.append("fail_rpc")
        return {"job_status": "queued"}


class SuccessfulProcessor:
    def __init__(self, events: list[str]) -> None:
        self.events = events
        self.stopped = False

    async def process(self, job: ClaimedJob, *, before_finalize: Any) -> None:
        await asyncio.sleep(0)
        await before_finalize()
        self.events.append("complete_rpc")

    def stop(self) -> None:
        self.stopped = True


class FailingProcessor(SuccessfulProcessor):
    async def process(self, job: ClaimedJob, *, before_finalize: Any) -> None:
        await asyncio.sleep(0)
        raise WorkerError("ocr_timeout", "OCR timed out", retryable=True)


class TrackingWorker(Worker):
    def __init__(self, *, events: list[str], processor: Any) -> None:
        super().__init__(
            repository=TrackingRepository(events),  # type: ignore[arg-type]
            processor=processor,
            settings=Settings(),
        )
        self.events = events

    async def _heartbeat(self, job: ClaimedJob) -> None:
        self.events.append("heartbeat_started")
        try:
            await asyncio.Event().wait()
        finally:
            self.events.append("heartbeat_stopped")


@pytest.mark.asyncio
async def test_success_stops_heartbeat_before_completion_rpc() -> None:
    events: list[str] = []
    processor = SuccessfulProcessor(events)
    worker = TrackingWorker(events=events, processor=processor)

    await worker._handle(job())

    assert events == ["heartbeat_started", "heartbeat_stopped", "complete_rpc"]


@pytest.mark.asyncio
async def test_failure_stops_heartbeat_before_failure_rpc() -> None:
    events: list[str] = []
    processor = FailingProcessor(events)
    worker = TrackingWorker(events=events, processor=processor)

    await worker._handle(job())

    assert events == ["heartbeat_started", "heartbeat_stopped", "fail_rpc"]


def test_worker_stop_propagates_to_process_runner() -> None:
    events: list[str] = []
    processor = SuccessfulProcessor(events)
    worker = TrackingWorker(events=events, processor=processor)

    worker.stop()

    assert processor.stopped is True
