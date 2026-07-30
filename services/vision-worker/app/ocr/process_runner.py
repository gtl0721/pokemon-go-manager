import asyncio
import multiprocessing
from collections.abc import Callable
from multiprocessing.connection import Connection
from pathlib import Path
from time import perf_counter
from typing import Any, Literal, Protocol, TypedDict, cast

import numpy as np
import numpy.typing as npt

from app.core.acceptance import RecognitionAcceptancePolicy
from app.core.errors import WorkerError
from app.core.ocr_pipeline import execute_ocr_pipeline, milliseconds
from app.ocr.paddle_engine import PaddleOCREngine
from app.parsers.pokemon import PokemonParser
from app.schemas.models import OCRPipelineOutcome


class ProcessLike(Protocol):
    exitcode: int | None

    def start(self) -> None: ...

    def is_alive(self) -> bool: ...

    def terminate(self) -> None: ...

    def kill(self) -> None: ...

    def join(self, timeout: float | None = None) -> None: ...


class ReceiveConnection(Protocol):
    def poll(self, timeout: float = 0.0) -> bool: ...

    def recv(self) -> Any: ...

    def close(self) -> None: ...


class SendConnection(Protocol):
    def close(self) -> None: ...


class ProcessContext(Protocol):
    def Pipe(self, duplex: bool = True) -> tuple[ReceiveConnection, SendConnection]: ...

    def Process(
        self,
        *,
        target: Callable[..., None],
        args: tuple[Any, ...],
        name: str,
        daemon: bool,
    ) -> ProcessLike: ...


class ProcessConfig(TypedDict):
    lang: str
    device: Literal["cpu"]
    model_profile: Literal["mobile", "server"]
    detection_model: str
    recognition_model: str


def _child_entry(
    connection: Connection,
    image: npt.NDArray[np.uint8],
    config: ProcessConfig,
    data_dir: str,
) -> None:
    try:
        init_started = perf_counter()
        engine = PaddleOCREngine(
            lang=config["lang"],
            device=config["device"],
            model_profile=config["model_profile"],
            detection_model_name=config["detection_model"],
            recognition_model_name=config["recognition_model"],
        )
        outcome = execute_ocr_pipeline(
            image,
            engine=engine,
            parser=PokemonParser(Path(data_dir)),
            policy=RecognitionAcceptancePolicy(),
            model_profile=config["model_profile"],
            detection_model=config["detection_model"],
            recognition_model=config["recognition_model"],
            device=config["device"],
            engine_init_ms=milliseconds(perf_counter() - init_started),
        )
        connection.send(
            {
                "status": "ok",
                "outcome": outcome.model_dump(mode="json"),
            }
        )
    except WorkerError as error:
        connection.send(
            {
                "status": "error",
                "code": error.code,
                "message": error.safe_message,
                "retryable": error.retryable,
            }
        )
    except BaseException as error:
        connection.send(
            {
                "status": "error",
                "code": "ocr_child_failed",
                "message": f"OCR child failed: {type(error).__name__}",
                "retryable": True,
            }
        )
    finally:
        connection.close()


class OCRProcessRunner:
    def __init__(
        self,
        *,
        data_dir: Path,
        lang: str,
        device: Literal["cpu"],
        model_profile: Literal["mobile", "server"],
        detection_model: str,
        recognition_model: str,
        context: ProcessContext | None = None,
        poll_interval_seconds: float = 0.05,
        terminate_grace_seconds: float = 3.0,
    ) -> None:
        self._data_dir = data_dir
        self._config = {
            "lang": lang,
            "device": device,
            "model_profile": model_profile,
            "detection_model": detection_model,
            "recognition_model": recognition_model,
        }
        self._context: ProcessContext = (
            context
            if context is not None
            else cast(ProcessContext, multiprocessing.get_context("spawn"))
        )
        self._poll_interval_seconds = poll_interval_seconds
        self._terminate_grace_seconds = terminate_grace_seconds
        self._active_process: ProcessLike | None = None
        self._shutdown_requested = False

    def stop(self) -> None:
        self._shutdown_requested = True
        if self._active_process is not None and self._active_process.is_alive():
            self._active_process.terminate()

    async def _join(self, process: ProcessLike, timeout: float) -> None:
        await asyncio.to_thread(process.join, timeout)

    async def _terminate_and_join(self, process: ProcessLike) -> None:
        if process.is_alive():
            process.terminate()
        await self._join(process, self._terminate_grace_seconds)
        if process.is_alive():
            process.kill()
            await self._join(process, self._terminate_grace_seconds)
        if process.is_alive():
            raise WorkerError(
                "ocr_child_termination_failed",
                "OCR child process could not be terminated",
                retryable=False,
            )

    async def run(
        self, image: npt.NDArray[np.uint8], timeout_seconds: float
    ) -> OCRPipelineOutcome:
        if self._shutdown_requested:
            raise asyncio.CancelledError
        parent_connection, child_connection = self._context.Pipe(duplex=False)
        process = self._context.Process(
            target=_child_entry,
            args=(child_connection, image, self._config, str(self._data_dir)),
            name="pokemon-go-ocr-job",
            daemon=False,
        )
        self._active_process = process
        loop = asyncio.get_running_loop()
        deadline = loop.time() + timeout_seconds
        try:
            process.start()
            child_connection.close()
            while True:
                if self._shutdown_requested:
                    await self._terminate_and_join(process)
                    raise asyncio.CancelledError
                if parent_connection.poll():
                    try:
                        payload = parent_connection.recv()
                    except EOFError as error:
                        raise WorkerError(
                            "ocr_child_malformed_response",
                            "OCR child closed IPC without a result",
                            retryable=True,
                        ) from error
                    await self._join(process, self._terminate_grace_seconds)
                    if process.is_alive():
                        await self._terminate_and_join(process)
                    return self._parse_payload(payload)
                if not process.is_alive():
                    await self._join(process, self._terminate_grace_seconds)
                    if parent_connection.poll():
                        continue
                    raise WorkerError(
                        "ocr_child_abnormal_exit",
                        f"OCR child exited without a result (exit code {process.exitcode})",
                        retryable=True,
                    )
                if loop.time() >= deadline:
                    await self._terminate_and_join(process)
                    raise WorkerError(
                        "ocr_timeout",
                        "OCR inference timed out and its child process was terminated",
                        retryable=True,
                    )
                await asyncio.sleep(self._poll_interval_seconds)
        except asyncio.CancelledError:
            await self._terminate_and_join(process)
            raise
        finally:
            parent_connection.close()
            child_connection.close()
            self._active_process = None

    @staticmethod
    def _parse_payload(payload: Any) -> OCRPipelineOutcome:
        if not isinstance(payload, dict):
            raise WorkerError(
                "ocr_child_malformed_response",
                "OCR child returned malformed IPC data",
                retryable=True,
            )
        if payload.get("status") == "error":
            raise WorkerError(
                str(payload.get("code", "ocr_child_failed"))[:100],
                str(payload.get("message", "OCR child failed"))[:500],
                retryable=bool(payload.get("retryable", True)),
            )
        if payload.get("status") != "ok" or not isinstance(payload.get("outcome"), dict):
            raise WorkerError(
                "ocr_child_malformed_response",
                "OCR child returned malformed IPC data",
                retryable=True,
            )
        try:
            return OCRPipelineOutcome.model_validate(payload["outcome"])
        except ValueError as error:
            raise WorkerError(
                "ocr_child_malformed_response",
                "OCR child returned invalid recognition data",
                retryable=True,
            ) from error
