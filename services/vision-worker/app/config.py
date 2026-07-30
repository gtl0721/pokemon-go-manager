import os
import secrets
import socket
from functools import lru_cache
from typing import Literal

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


def default_worker_id() -> str:
    return f"{socket.gethostname()}-{os.getpid()}-{secrets.token_hex(4)}"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore",
    )

    APP_NAME: str = "pokemon-go-vision-worker"
    APP_ENV: str = "development"
    LOG_LEVEL: str = "INFO"
    WORKER_VERSION: str = "0.2.0"
    PARSER_VERSION: str = "0.2.0"
    PIPELINE_VERSION: str = "opencv-paddleocr-v2"
    VISION_WORKER_ID: str = Field(default_factory=default_worker_id)
    RUN_WORKER: bool = True
    SUPABASE_URL: str | None = None
    SUPABASE_SERVICE_ROLE_KEY: SecretStr | None = None
    POLL_INTERVAL_SECONDS: float = Field(default=2, ge=0.25, le=60)
    LEASE_SECONDS: int = Field(default=120, ge=30, le=900)
    HEARTBEAT_INTERVAL_SECONDS: float = Field(default=30, ge=5, le=300)
    OCR_TIMEOUT_SECONDS: float = Field(default=90, ge=10, le=600)
    HTTP_TIMEOUT_SECONDS: float = Field(default=30, ge=5, le=120)
    MAX_IMAGE_BYTES: int = Field(default=10_485_760, ge=1, le=10_485_760)
    MAX_PIXELS: int = Field(default=40_000_000, ge=1, le=40_000_000)
    PADDLEOCR_LANG: str = "chinese_cht"
    PADDLEOCR_DEVICE: Literal["cpu"] = "cpu"
    OCR_MODEL_PROFILE: Literal["mobile", "server"] = "mobile"
    OCR_TEXT_DETECTION_MODEL_NAME: str | None = None
    OCR_TEXT_RECOGNITION_MODEL_NAME: str | None = None

    @property
    def ocr_detection_model_name(self) -> str:
        if self.OCR_TEXT_DETECTION_MODEL_NAME:
            return self.OCR_TEXT_DETECTION_MODEL_NAME
        return f"PP-OCRv5_{self.OCR_MODEL_PROFILE}_det"

    @property
    def ocr_recognition_model_name(self) -> str:
        if self.OCR_TEXT_RECOGNITION_MODEL_NAME:
            return self.OCR_TEXT_RECOGNITION_MODEL_NAME
        return f"PP-OCRv5_{self.OCR_MODEL_PROFILE}_rec"

    @property
    def is_worker_configured(self) -> bool:
        return bool(self.SUPABASE_URL and self.SUPABASE_SERVICE_ROLE_KEY)


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
