import asyncio
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, Request, Response, status
from pydantic import BaseModel

from app.config import settings
from app.core.logging import configure_logging
from app.core.processor import JobProcessor
from app.ocr.process_runner import OCRProcessRunner
from app.repositories.supabase import SupabaseRepository
from app.worker import Worker

configure_logging(settings.LOG_LEVEL)
logger = logging.getLogger(__name__)


class LiveResponse(BaseModel):
    status: Literal["ok"]
    service: Literal["vision-worker"]


class ReadyResponse(BaseModel):
    status: Literal["ok", "not_ready"]
    service: Literal["vision-worker"]
    configured: bool
    supabase: Literal["reachable", "unreachable", "not_configured"]
    ocr: Literal["not_initialized", "initializing", "ready", "failed"]


class VersionResponse(BaseModel):
    service: Literal["vision-worker"]
    workerVersion: str
    parserVersion: str
    pipelineVersion: str


def _build_repository() -> SupabaseRepository | None:
    if not settings.is_worker_configured:
        return None
    assert settings.SUPABASE_URL is not None
    assert settings.SUPABASE_SERVICE_ROLE_KEY is not None
    return SupabaseRepository(
        base_url=settings.SUPABASE_URL,
        service_role_key=settings.SUPABASE_SERVICE_ROLE_KEY.get_secret_value(),
        timeout_seconds=settings.HTTP_TIMEOUT_SECONDS,
        max_image_bytes=settings.MAX_IMAGE_BYTES,
    )


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    repository = _build_repository()
    processor: JobProcessor | None = None
    worker: Worker | None = None
    worker_task: asyncio.Task[None] | None = None
    app.state.repository = repository
    app.state.processor = processor
    if repository is not None and settings.RUN_WORKER:
        data_dir = Path(__file__).resolve().parents[1] / "data"
        logger.info(
            "ocr_model_configured",
            extra={
                "model_profile": settings.OCR_MODEL_PROFILE,
                "detection_model": settings.ocr_detection_model_name,
                "recognition_model": settings.ocr_recognition_model_name,
                "device": settings.PADDLEOCR_DEVICE,
            },
        )
        processor = JobProcessor(
            repository=repository,
            process_runner=OCRProcessRunner(
                data_dir=data_dir,
                lang=settings.PADDLEOCR_LANG,
                device=settings.PADDLEOCR_DEVICE,
                model_profile=settings.OCR_MODEL_PROFILE,
                detection_model=settings.ocr_detection_model_name,
                recognition_model=settings.ocr_recognition_model_name,
            ),
            settings=settings,
        )
        app.state.processor = processor
        worker = Worker(repository=repository, processor=processor, settings=settings)
        worker_task = asyncio.create_task(worker.run())
    try:
        yield
    finally:
        if worker is not None:
            worker.stop()
        if worker_task is not None:
            await worker_task
        if repository is not None:
            await repository.aclose()


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.WORKER_VERSION,
    lifespan=lifespan,
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
)


@app.get("/health", response_model=LiveResponse, include_in_schema=False)
@app.get("/health/live", response_model=LiveResponse)
def get_liveness() -> LiveResponse:
    return LiveResponse(status="ok", service="vision-worker")


@app.get("/health/ready", response_model=ReadyResponse)
async def get_readiness(request: Request, response: Response) -> ReadyResponse:
    repository: SupabaseRepository | None = request.app.state.repository
    if repository is None:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
        return ReadyResponse(
            status="not_ready",
            service="vision-worker",
            configured=False,
            supabase="not_configured",
            ocr="not_initialized",
        )
    reachable = await repository.is_ready()
    processor: JobProcessor | None = request.app.state.processor
    ocr_state = processor.engine_state if processor is not None else "not_initialized"
    if not reachable or ocr_state == "failed":
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    return ReadyResponse(
        status="ok" if reachable and ocr_state != "failed" else "not_ready",
        service="vision-worker",
        configured=True,
        supabase="reachable" if reachable else "unreachable",
        ocr=ocr_state,
    )


@app.get("/version", response_model=VersionResponse)
def get_version() -> VersionResponse:
    return VersionResponse(
        service="vision-worker",
        workerVersion=settings.WORKER_VERSION,
        parserVersion=settings.PARSER_VERSION,
        pipelineVersion=settings.PIPELINE_VERSION,
    )
