from datetime import UTC, datetime, timedelta
from uuid import UUID

import httpx
import pytest

from app.core.errors import WorkerError
from app.repositories.supabase import SupabaseRepository
from app.schemas.models import ClaimedJob


def job() -> ClaimedJob:
    return ClaimedJob(
        job_id=UUID("40000000-0000-4000-8000-000000000001"),
        upload_id=UUID("30000000-0000-4000-8000-000000000001"),
        owner_id=UUID("10000000-0000-4000-8000-000000000001"),
        worker_id="worker-a",
        bucket="pokemon-screenshots",
        storage_path="user id/job/image.png",
        content_type="image/png",
        expected_size_bytes=12,
        expected_width=320,
        expected_height=480,
        attempt_count=1,
        max_attempts=3,
        lease_expires_at=datetime.now(UTC) + timedelta(minutes=2),
    )


def repository(handler: httpx.MockTransport) -> SupabaseRepository:
    value = SupabaseRepository(
        base_url="http://supabase.invalid",
        service_role_key="test-secret",
        timeout_seconds=5,
        max_image_bytes=64,
    )
    value._client = httpx.AsyncClient(
        base_url="http://supabase.invalid",
        headers={"apikey": "test-secret", "Authorization": "Bearer test-secret"},
        transport=handler,
    )
    return value


@pytest.mark.asyncio
async def test_claim_uses_service_rpc_and_validates_response() -> None:
    async def handler(request: httpx.Request) -> httpx.Response:
        assert request.url.path == "/rest/v1/rpc/claim_recognition_job"
        assert request.headers["apikey"] == "test-secret"
        return httpx.Response(
            200,
            json=[
                {
                    **job().model_dump(mode="json"),
                    "storage_path": "user/job/image.png",
                }
            ],
        )

    repo = repository(httpx.MockTransport(handler))
    claimed = await repo.claim("worker-a", 120)
    await repo.aclose()

    assert claimed is not None
    assert str(claimed.job_id) == "40000000-0000-4000-8000-000000000001"


@pytest.mark.asyncio
async def test_private_download_encodes_path_and_is_bounded() -> None:
    async def handler(request: httpx.Request) -> httpx.Response:
        assert request.url.path.endswith("/user id/job/image.png")
        return httpx.Response(200, content=b"hello world!")

    repo = repository(httpx.MockTransport(handler))
    data = await repo.download_image(job())
    await repo.aclose()

    assert data == b"hello world!"


@pytest.mark.asyncio
async def test_private_download_rejects_large_content_length() -> None:
    async def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, headers={"content-length": "65"}, content=b"x" * 65)

    repo = repository(httpx.MockTransport(handler))
    with pytest.raises(WorkerError) as error:
        await repo.download_image(job())
    await repo.aclose()

    assert error.value.code == "image_invalid_size"
    assert error.value.retryable is False


@pytest.mark.asyncio
async def test_storage_404_is_not_retryable() -> None:
    async def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(404, json={"message": "not found"})

    repo = repository(httpx.MockTransport(handler))
    with pytest.raises(WorkerError) as error:
        await repo.download_image(job())
    await repo.aclose()

    assert error.value.code == "storage_object_missing"
    assert error.value.retryable is False


@pytest.mark.asyncio
async def test_service_error_is_retryable_without_leaking_body() -> None:
    async def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(503, text="secret diagnostic")

    repo = repository(httpx.MockTransport(handler))
    with pytest.raises(WorkerError) as error:
        await repo.claim("worker-a", 120)
    await repo.aclose()

    assert error.value.retryable is True
    assert "secret diagnostic" not in error.value.safe_message
