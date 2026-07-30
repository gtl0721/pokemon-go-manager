from app.config import Settings


def test_service_role_key_is_secret_and_server_configuration_is_explicit() -> None:
    settings = Settings(
        _env_file=None,
        SUPABASE_URL="http://127.0.0.1:54321",
        SUPABASE_SERVICE_ROLE_KEY="secret-value",
    )

    assert settings.is_worker_configured is True
    assert "secret-value" not in repr(settings)
    assert settings.SUPABASE_SERVICE_ROLE_KEY is not None
    assert settings.SUPABASE_SERVICE_ROLE_KEY.get_secret_value() == "secret-value"


def test_missing_service_role_key_is_not_ready() -> None:
    settings = Settings(
        _env_file=None,
        SUPABASE_URL="http://127.0.0.1:54321",
        SUPABASE_SERVICE_ROLE_KEY=None,
    )

    assert settings.is_worker_configured is False


def test_ocr_model_profile_defaults_to_mobile() -> None:
    settings = Settings(_env_file=None)

    assert settings.OCR_MODEL_PROFILE == "mobile"
    assert settings.ocr_detection_model_name == "PP-OCRv5_mobile_det"
    assert settings.ocr_recognition_model_name == "PP-OCRv5_mobile_rec"


def test_server_profile_and_explicit_model_overrides() -> None:
    server = Settings(_env_file=None, OCR_MODEL_PROFILE="server")
    overridden = Settings(
        _env_file=None,
        OCR_MODEL_PROFILE="server",
        OCR_TEXT_DETECTION_MODEL_NAME="custom-det",
        OCR_TEXT_RECOGNITION_MODEL_NAME="custom-rec",
    )

    assert server.ocr_detection_model_name == "PP-OCRv5_server_det"
    assert server.ocr_recognition_model_name == "PP-OCRv5_server_rec"
    assert overridden.ocr_detection_model_name == "custom-det"
    assert overridden.ocr_recognition_model_name == "custom-rec"
