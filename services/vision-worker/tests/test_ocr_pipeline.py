from pathlib import Path

import numpy as np

from app.core.acceptance import RecognitionAcceptancePolicy
from app.core.ocr_pipeline import execute_ocr_pipeline
from app.core.preprocessing import ImageVariant
from app.parsers.pokemon import PokemonParser
from app.schemas.models import OCRPipelineOutcome, OCRToken

DATA_DIR = Path(__file__).resolve().parents[1] / "data"


def token(text: str, *, variant: str = "original", y: float = 10) -> OCRToken:
    return OCRToken(
        text=text,
        normalized_text=text,
        confidence=0.98,
        polygon=[(250, y), (350, y), (350, y + 20), (250, y + 20)],
        bbox=(250, y, 350, y + 20),
        source_variant=variant,
        source_region="full",
        source_index=0,
    )


class VariantEngine:
    name = "PaddleOCR"
    version = "test"

    def __init__(self, responses: dict[str, list[OCRToken]]) -> None:
        self.responses = responses
        self.calls: list[str] = []

    def recognize(self, variant: ImageVariant) -> list[OCRToken]:
        key = variant.key
        self.calls.append(key)
        return self.responses.get(key, [])


def run(engine: VariantEngine) -> OCRPipelineOutcome:
    image = np.full((720, 720, 3), 127, dtype=np.uint8)
    return execute_ocr_pipeline(
        image,
        engine=engine,
        parser=PokemonParser(DATA_DIR),
        policy=RecognitionAcceptancePolicy(),
        model_profile="mobile",
        detection_model="PP-OCRv5_mobile_det",
        recognition_model="PP-OCRv5_mobile_rec",
        device="cpu",
        engine_init_ms=7,
    )


def test_original_first_stops_after_supported_candidate() -> None:
    engine = VariantEngine({"original_full": [token("CP 1500")]})

    outcome = run(engine)

    assert engine.calls == [
        "original_full",
        "original_nickname",
        "original_caught_summary",
    ]
    assert outcome.variants_attempted == 3
    assert outcome.early_exit is True
    assert outcome.decision.decision == "sufficient_for_review"


def test_detail_body_is_first_fallback_and_stops_when_sufficient() -> None:
    engine = VariantEngine(
        {
            "original_full": [],
            "original_detail_body": [token("100 / 100 HP", variant="detail")],
        }
    )

    outcome = run(engine)

    assert engine.calls == [
        "original_full",
        "original_nickname",
        "original_caught_summary",
        "original_detail_body",
    ]
    assert outcome.variants_attempted == 4
    assert outcome.variants[-1].decision == "sufficient_for_review"


def test_accumulated_parse_preserves_prior_variant_fields() -> None:
    engine = VariantEngine(
        {
            "original_full": [token("MyNickname", y=290)],
            "original_detail_body": [token("CP 1500", variant="detail", y=40)],
        }
    )

    outcome = run(engine)
    fields = {
        field.field_name: field.normalized_value for field in outcome.result.fields
    }

    assert engine.calls == [
        "original_full",
        "original_caught_summary",
        "original_detail_body",
    ]
    assert fields["displayed_name"] == "MyNickname"
    assert fields["cp"] == 1500


def test_all_variants_exhaust_to_needs_review_with_json_metadata() -> None:
    engine = VariantEngine({})

    outcome = run(engine)
    serialized = outcome.model_dump(mode="json")

    assert engine.calls == [
        "original_full",
        "original_nickname",
        "original_caught_summary",
        "original_detail_body",
        "clahe_full",
        "adaptive_full",
    ]
    assert outcome.decision.decision == "exhausted_needs_review"
    assert outcome.variants_attempted == 6
    assert all(
        isinstance(variant["ocr_ms"], int) and isinstance(variant["preprocess_ms"], int)
        for variant in serialized["variants"]
    )
