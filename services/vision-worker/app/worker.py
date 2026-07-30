import asyncio
import logging
from contextlib import suppress

from app.config import Settings
from app.core.errors import LeaseLostError, WorkerError
from app.core.processor import JobProcessor
from app.repositories.supabase import SupabaseRepository
from app.schemas.models import ClaimedJob

logger = logging.getLogger(__name__)


class Worker:
    def __init__(
        self,
        *,
        repository: SupabaseRepository,
        processor: JobProcessor,
        settings: Settings,
    ) -> None:
        self._repository = repository
        self._processor = processor
        self._settings = settings
        self._stop = asyncio.Event()

    def stop(self) -> None:
        self._stop.set()
        self._processor.stop()

    async def _heartbeat(self, job: ClaimedJob) -> None:
        while not self._stop.is_set():
            await asyncio.sleep(self._settings.HEARTBEAT_INTERVAL_SECONDS)
            await self._repository.heartbeat(
                str(job.job_id),
                job.worker_id,
                self._settings.LEASE_SECONDS,
            )

    async def _handle(self, job: ClaimedJob) -> None:
        heartbeat: asyncio.Task[None] | None = asyncio.create_task(self._heartbeat(job))

        async def stop_heartbeat() -> None:
            nonlocal heartbeat
            if heartbeat is None:
                return
            heartbeat.cancel()
            with suppress(asyncio.CancelledError):
                await heartbeat
            heartbeat = None

        try:
            await self._processor.process(job, before_finalize=stop_heartbeat)
        except LeaseLostError:
            await stop_heartbeat()
            logger.warning("recognition_job_lease_lost", extra={"job_id": str(job.job_id)})
        except WorkerError as worker_error:
            await stop_heartbeat()
            logger.warning(
                "recognition_job_failed",
                extra={
                    "job_id": str(job.job_id),
                    "error_code": worker_error.code,
                    "retryable": worker_error.retryable,
                },
            )
            try:
                await self._repository.fail(job=job, error=worker_error)
            except LeaseLostError:
                logger.warning(
                    "recognition_job_failure_lease_lost", extra={"job_id": str(job.job_id)}
                )
        except Exception:
            await stop_heartbeat()
            logger.exception("recognition_job_unexpected_error", extra={"job_id": str(job.job_id)})
            internal_error = WorkerError(
                "worker_internal_error", "Worker encountered an internal error", retryable=True
            )
            with suppress(LeaseLostError):
                await self._repository.fail(job=job, error=internal_error)
        finally:
            await stop_heartbeat()

    async def run(self) -> None:
        logger.info(
            "worker_started",
            extra={"worker_id": self._settings.VISION_WORKER_ID},
        )
        last_stale_scan = 0.0
        loop = asyncio.get_running_loop()
        while not self._stop.is_set():
            try:
                now = loop.time()
                if now - last_stale_scan >= 30:
                    recovered = await self._repository.requeue_stale()
                    if recovered["requeued"] or recovered["failed"]:
                        logger.info("stale_jobs_recovered", extra=recovered)
                    last_stale_scan = now
                job = await self._repository.claim(
                    self._settings.VISION_WORKER_ID,
                    self._settings.LEASE_SECONDS,
                )
                if job is None:
                    with suppress(TimeoutError):
                        await asyncio.wait_for(
                            self._stop.wait(),
                            timeout=self._settings.POLL_INTERVAL_SECONDS,
                        )
                    continue
                await self._handle(job)
            except WorkerError as error:
                logger.warning(
                    "worker_poll_failed",
                    extra={"error_code": error.code, "retryable": error.retryable},
                )
                await asyncio.sleep(self._settings.POLL_INTERVAL_SECONDS)
        logger.info(
            "worker_stopped",
            extra={"worker_id": self._settings.VISION_WORKER_ID},
        )
