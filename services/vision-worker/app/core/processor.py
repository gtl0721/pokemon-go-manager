import logging
from collections.abc import Awaitable, Callable
from typing import Any, Literal

from app.config import Settings
from app.core.errors import WorkerError
from app.core.image_validation import validate_image_bytes
from app.ocr.process_runner import OCRProcessRunner
from app.repositories.supabase import SupabaseRepository
from app.schemas.models import ClaimedJob

logger = logging.getLogger(__name__)


class JobProcessor:
    def __init__(
        self,
        *,
        repository: SupabaseRepository,
        process_runner: OCRProcessRunner,
        settings: Settings,
    ) -> None:
        self._repository = repository
        self._process_runner = process_runner
        self._settings = settings
        self.engine_state: Literal["not_initialized", "initializing", "ready", "failed"] = (
            "not_initialized"
        )

    def stop(self) -> None:
        self._process_runner.stop()

    async def process(
        self,
        job: ClaimedJob,
        *,
        before_finalize: Callable[[], Awaitable[None]] | None = None,
    ) -> None:
        logger.info(
            "recognition_job_started",
            extra={
                "job_id": str(job.job_id),
                "upload_id": str(job.upload_id),
                "attempt_count": job.attempt_count,
                "worker_id": job.worker_id,
            },
        )
        image_bytes = await self._repository.download_image(job)
        validated = validate_image_bytes(image_bytes, job, self._settings.MAX_PIXELS)
        self.engine_state = "initializing"
        try:
            outcome = await self._process_runner.run(
                validated.bgr,
                self._settings.OCR_TIMEOUT_SECONDS,
            )
        except WorkerError as error:
            if error.code == "ocr_initialization_failed":
                self.engine_state = "failed"
            raise
        self.engine_state = "ready"

        if outcome.decision.target_status == "failed":
            raise WorkerError(
                "unsupported_screenshot",
                "Image does not contain supported Pokémon GO screenshot content",
                retryable=False,
            )

        output_metadata: dict[str, Any] = {
            "image": validated.info.model_dump(mode="json"),
            "token_count": outcome.token_count,
            "screenshot_type": outcome.result.screenshot_type,
            "supported_content": outcome.result.supported_content,
            "explicitly_unsupported": outcome.result.explicitly_unsupported,
            "warnings": outcome.result.warnings,
            "recognition": outcome.result.metadata,
            "ocr": {
                "model_profile": outcome.model_profile,
                "detection_model": outcome.detection_model,
                "recognition_model": outcome.recognition_model,
                "device": outcome.device,
                "engine_init_ms": outcome.engine_init_ms,
                "variants_attempted": outcome.variants_attempted,
                "early_exit": outcome.early_exit,
                "early_exit_reason": outcome.early_exit_reason,
                "total_ocr_ms": outcome.total_ocr_ms,
                "total_preprocess_ms": outcome.total_preprocess_ms,
                "variants": [
                    timing.model_dump(mode="json") for timing in outcome.variants
                ],
                "nickname_roi_ocr_ms": sum(
                    timing.ocr_ms
                    for timing in outcome.variants
                    if timing.region == "nickname"
                ),
                "caught_summary_ocr_ms": sum(
                    timing.ocr_ms
                    for timing in outcome.variants
                    if timing.region == "caught_summary"
                ),
            },
        }
        if before_finalize is not None:
            await before_finalize()
        await self._repository.complete(
            job=job,
            result=outcome.result,
            engine_name=outcome.engine_name,
            engine_version=outcome.engine_version,
            pipeline_version=self._settings.PIPELINE_VERSION,
            worker_version=self._settings.WORKER_VERSION,
            parser_version=self._settings.PARSER_VERSION,
            output_metadata=output_metadata,
        )
        logger.info(
            "recognition_job_completed",
            extra={
                "job_id": str(job.job_id),
                "upload_id": str(job.upload_id),
                "field_count": len(outcome.result.fields),
                "token_count": outcome.token_count,
                "job_confidence": outcome.result.confidence,
                "variants_attempted": outcome.variants_attempted,
                "early_exit_reason": outcome.early_exit_reason,
            },
        )
