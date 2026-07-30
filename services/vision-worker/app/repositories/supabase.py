from types import TracebackType
from typing import Any, Self
from urllib.parse import quote

import httpx

from app.core.errors import LeaseLostError, WorkerError
from app.schemas.models import ClaimedJob, ParseResult


class SupabaseRepository:
    def __init__(
        self,
        *,
        base_url: str,
        service_role_key: str,
        timeout_seconds: float,
        max_image_bytes: int,
    ) -> None:
        headers = {
            "apikey": service_role_key,
            "Authorization": f"Bearer {service_role_key}",
            "User-Agent": "pokemon-go-vision-worker/0.2.0",
        }
        self._client = httpx.AsyncClient(
            base_url=base_url.rstrip("/"),
            headers=headers,
            timeout=httpx.Timeout(timeout_seconds),
            follow_redirects=False,
        )
        self._max_image_bytes = max_image_bytes

    async def __aenter__(self) -> Self:
        return self

    async def __aexit__(
        self,
        exc_type: type[BaseException] | None,
        exc_value: BaseException | None,
        traceback: TracebackType | None,
    ) -> None:
        await self.aclose()

    async def aclose(self) -> None:
        await self._client.aclose()

    async def _rpc(self, name: str, payload: dict[str, Any]) -> Any:
        try:
            response = await self._client.post(f"/rest/v1/rpc/{name}", json=payload)
            response.raise_for_status()
            return response.json()
        except httpx.HTTPStatusError as exc:
            body = exc.response.text[:500]
            if "worker_lease_lost" in body:
                raise LeaseLostError() from exc
            raise WorkerError(
                "supabase_rpc_failed",
                f"Supabase RPC {name} failed with status {exc.response.status_code}",
                retryable=exc.response.status_code >= 500,
            ) from exc
        except (httpx.TransportError, ValueError) as exc:
            raise WorkerError(
                "supabase_unavailable", f"Supabase RPC {name} was unavailable", retryable=True
            ) from exc

    async def is_ready(self) -> bool:
        try:
            response = await self._client.get("/rest/v1/", timeout=5)
            return response.status_code < 500
        except httpx.HTTPError:
            return False

    async def claim(self, worker_id: str, lease_seconds: int) -> ClaimedJob | None:
        payload = await self._rpc(
            "claim_recognition_job",
            {"p_worker_id": worker_id, "p_lease_seconds": lease_seconds},
        )
        if not payload:
            return None
        if not isinstance(payload, list):
            raise WorkerError(
                "supabase_response_invalid", "Claim RPC returned invalid data", retryable=True
            )
        return ClaimedJob.model_validate(payload[0])

    async def heartbeat(self, job_id: str, worker_id: str, lease_seconds: int) -> None:
        await self._rpc(
            "heartbeat_recognition_job",
            {
                "p_job_id": job_id,
                "p_worker_id": worker_id,
                "p_lease_seconds": lease_seconds,
            },
        )

    async def requeue_stale(self) -> dict[str, int]:
        result = await self._rpc("requeue_stale_recognition_jobs", {"p_limit": 100})
        return {
            "requeued": int(result.get("requeued", 0)),
            "failed": int(result.get("failed", 0)),
        }

    async def download_image(self, job: ClaimedJob) -> bytes:
        object_path = quote(job.storage_path, safe="/")
        endpoint = f"/storage/v1/object/authenticated/{job.bucket}/{object_path}"
        chunks: list[bytes] = []
        total = 0
        try:
            async with self._client.stream("GET", endpoint) as response:
                response.raise_for_status()
                content_length = response.headers.get("content-length")
                if content_length and int(content_length) > self._max_image_bytes:
                    raise WorkerError(
                        "image_invalid_size",
                        "Storage object exceeds the allowed size",
                        retryable=False,
                    )
                async for chunk in response.aiter_bytes():
                    total += len(chunk)
                    if total > self._max_image_bytes:
                        raise WorkerError(
                            "image_invalid_size",
                            "Storage object exceeds the allowed size",
                            retryable=False,
                        )
                    chunks.append(chunk)
        except WorkerError:
            raise
        except httpx.HTTPStatusError as exc:
            status_code = exc.response.status_code
            if status_code == 404:
                code = "storage_object_missing"
            elif status_code in (401, 403):
                code = "storage_access_denied"
            elif status_code == 429:
                code = "storage_rate_limited"
            elif status_code >= 500:
                code = "storage_unavailable"
            else:
                code = "storage_download_failed"
            retryable = status_code >= 500 or status_code == 429
            raise WorkerError(
                code,
                f"Private Storage download failed with status {status_code}",
                retryable=retryable,
            ) from exc
        except (httpx.TransportError, ValueError) as exc:
            raise WorkerError(
                "storage_unavailable", "Private Storage download was unavailable", retryable=True
            ) from exc
        return b"".join(chunks)

    async def complete(
        self,
        *,
        job: ClaimedJob,
        result: ParseResult,
        engine_name: str,
        engine_version: str,
        pipeline_version: str,
        worker_version: str,
        parser_version: str,
        output_metadata: dict[str, Any],
    ) -> dict[str, Any]:
        response = await self._rpc(
            "complete_recognition_job",
            {
                "p_job_id": str(job.job_id),
                "p_worker_id": job.worker_id,
                "p_fields": [
                    field.model_dump(mode="json", exclude_none=True) for field in result.fields
                ],
                "p_engine_name": engine_name,
                "p_engine_version": engine_version,
                "p_pipeline_version": pipeline_version,
                "p_worker_version": worker_version,
                "p_parser_version": parser_version,
                "p_output_metadata": output_metadata,
                "p_screen_type": result.screenshot_type,
                "p_job_confidence": result.confidence,
            },
        )
        return dict(response)

    async def fail(
        self,
        *,
        job: ClaimedJob,
        error: WorkerError,
    ) -> dict[str, Any]:
        response = await self._rpc(
            "fail_recognition_job",
            {
                "p_job_id": str(job.job_id),
                "p_worker_id": job.worker_id,
                "p_retryable": error.retryable,
                "p_error_code": error.code,
                "p_error_message": error.safe_message,
            },
        )
        return dict(response)
