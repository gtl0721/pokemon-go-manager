from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, Field

Point = tuple[float, float]


class ClaimedJob(BaseModel):
    job_id: UUID
    upload_id: UUID
    owner_id: UUID
    worker_id: str
    bucket: Literal["pokemon-screenshots"]
    storage_path: str
    content_type: Literal["image/jpeg", "image/png", "image/webp"]
    expected_size_bytes: int = Field(ge=1, le=10_485_760)
    expected_width: int = Field(ge=320, le=10_000)
    expected_height: int = Field(ge=480, le=10_000)
    attempt_count: int = Field(ge=1)
    max_attempts: int = Field(ge=1, le=10)
    lease_expires_at: datetime


class OCRToken(BaseModel):
    text: str = Field(min_length=1, max_length=500)
    normalized_text: str = Field(min_length=1, max_length=500)
    confidence: float = Field(ge=0, le=1)
    polygon: list[Point] = Field(min_length=4, max_length=16)
    bbox: tuple[float, float, float, float]
    source_variant: str
    source_region: str
    source_index: int = Field(ge=0)
    crop_origin: tuple[int, int] = (0, 0)


class RecognitionField(BaseModel):
    field_name: Literal[
        "displayed_name",
        "pokemon_species_name",
        "cp",
        "hp_current",
        "hp_max",
        "estimated_level",
        "level_confidence",
        "gender",
        "attack_iv",
        "defense_iv",
        "hp_iv",
        "iv_percentage",
        "appraisal_stars",
        "caught_date",
        "caught_location_raw",
        "caught_country",
        "caught_city",
        "caught_district",
        "is_shiny",
        "is_lucky",
        "is_shadow",
        "is_purified",
        "is_favorite",
        "is_best_buddy",
    ]
    raw_text: str | None = Field(default=None, max_length=500)
    normalized_value: Any
    confidence: float = Field(ge=0, le=1)
    extraction_method: str = "paddleocr"
    metadata: dict[str, Any] = Field(default_factory=dict)


class ParseResult(BaseModel):
    fields: list[RecognitionField] = Field(max_length=32)
    confidence: Literal["high", "medium", "low"]
    screenshot_type: Literal["detail", "appraisal", "unknown"]
    supported_content: bool
    explicitly_unsupported: bool
    warnings: list[str] = Field(default_factory=list, max_length=20)
    metadata: dict[str, Any] = Field(default_factory=dict)


class ConfidenceSummary(BaseModel):
    level: Literal["high", "medium", "low"]
    field_count: int = Field(ge=0, le=32)
    supported_content: bool


class AcceptanceDecision(BaseModel):
    should_stop: bool
    decision: Literal[
        "sufficient_for_review",
        "sufficient_for_auto_accept",
        "insufficient_continue_fallback",
        "exhausted_needs_review",
        "unsupported_failed",
    ]
    target_status: Literal["continue", "needs_review", "failed"]
    reason: str
    missing_fields: list[str] = Field(default_factory=list, max_length=10)
    confidence_summary: ConfidenceSummary


class VariantTiming(BaseModel):
    name: str
    region: str
    shape: tuple[int, int, int]
    preprocess_ms: int = Field(ge=0)
    ocr_ms: int = Field(ge=0)
    box_count: int = Field(ge=0)
    parsed_fields: list[str]
    missing_fields: list[str]
    decision: str
    confidence_summary: ConfidenceSummary


class OCRPipelineOutcome(BaseModel):
    result: ParseResult
    decision: AcceptanceDecision
    engine_name: str
    engine_version: str
    model_profile: Literal["mobile", "server"]
    detection_model: str
    recognition_model: str
    device: Literal["cpu"]
    engine_init_ms: int = Field(ge=0)
    variants_attempted: int = Field(ge=1, le=6)
    early_exit: bool
    early_exit_reason: str
    total_ocr_ms: int = Field(ge=0)
    total_preprocess_ms: int = Field(ge=0)
    token_count: int = Field(ge=0)
    variants: list[VariantTiming]


class ImageInfo(BaseModel):
    detected_mime: Literal["image/jpeg", "image/png", "image/webp"]
    width: int
    height: int
    byte_size: int
    sha256: str
