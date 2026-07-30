import pytest
from fastapi.testclient import TestClient

from app import main
from app.config import Settings


@pytest.fixture(autouse=True)
def isolated_settings(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(
        main,
        "settings",
        Settings(
            _env_file=None,
            RUN_WORKER=False,
            SUPABASE_URL=None,
            SUPABASE_SERVICE_ROLE_KEY=None,
        ),
    )


def test_liveness_and_version_do_not_require_secrets() -> None:
    with TestClient(main.app) as client:
        live = client.get("/health/live")
        legacy = client.get("/health")
        version = client.get("/version")

    assert live.status_code == legacy.status_code == 200
    assert live.json() == {"status": "ok", "service": "vision-worker"}
    assert version.status_code == 200
    assert version.json()["workerVersion"] == "0.2.0"
    assert version.json()["parserVersion"] == "0.2.0"
    assert version.json()["pipelineVersion"] == "opencv-paddleocr-v2"


def test_readiness_is_503_without_service_configuration() -> None:
    with TestClient(main.app) as client:
        response = client.get("/health/ready")

    assert response.status_code == 503
    assert response.json() == {
        "status": "not_ready",
        "service": "vision-worker",
        "configured": False,
        "supabase": "not_configured",
        "ocr": "not_initialized",
    }


def test_no_public_ocr_endpoint_exists() -> None:
    with TestClient(main.app) as client:
        assert client.post("/ocr", content=b"image").status_code == 404
