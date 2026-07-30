from time import perf_counter
from typing import Literal

import numpy as np
import numpy.typing as npt

from app.core.acceptance import RecognitionAcceptancePolicy
from app.core.preprocessing import ImageVariant, build_targeted_variant, iter_variants
from app.detectors.appraisal_bars import (
    detect_appraisal_bars,
    merge_appraisal_detection,
)
from app.detectors.level_arc import detect_level_arc
from app.detectors.state_indicators import (
    detect_state_indicators,
    merge_state_indicators,
)
from app.domain.level_recognition import merge_level_estimate
from app.ocr.paddle_engine import OCREngine
from app.parsers.pokemon import PokemonParser, deduplicate_tokens
from app.schemas.models import OCRPipelineOutcome, OCRToken, ParseResult, VariantTiming


def milliseconds(seconds: float) -> int:
    return max(0, round(seconds * 1000))


def execute_ocr_pipeline(
    image: npt.NDArray[np.uint8],
    *,
    engine: OCREngine,
    parser: PokemonParser,
    policy: RecognitionAcceptancePolicy,
    model_profile: Literal["mobile", "server"],
    detection_model: str,
    recognition_model: str,
    device: Literal["cpu"],
    engine_init_ms: int,
) -> OCRPipelineOutcome:
    accumulated: list[OCRToken] = []
    timings: list[VariantTiming] = []
    total_ocr_ms = 0
    total_preprocess_ms = 0
    image_height, image_width = image.shape[:2]
    appraisal_detection = detect_appraisal_bars(image)
    level_arc = detect_level_arc(image)
    state_indicators = detect_state_indicators(image)

    def parse(tokens: list[OCRToken]) -> ParseResult:
        parsed = parser.parse(
            tokens,
            image_width=image_width,
            image_height=image_height,
        )
        with_appraisal = merge_appraisal_detection(parsed, appraisal_detection)
        with_indicators = merge_state_indicators(
            with_appraisal,
            state_indicators,
        )
        species_value = next(
            (
                field.normalized_value
                for field in with_indicators.fields
                if field.field_name == "pokemon_species_name"
                and isinstance(field.normalized_value, dict)
            ),
            None,
        )
        species_data = (
            parser.species_domain_data(
                int(species_value["dex_number"]),
                str(species_value["form_key"]),
            )
            if species_value is not None
            else None
        )
        return merge_level_estimate(
            with_indicators,
            arc=level_arc,
            species_data=species_data,
        )

    final_result = parse([])
    final_decision = policy.evaluate(final_result)

    def execute_variant(variant: ImageVariant) -> None:
        nonlocal accumulated
        nonlocal final_decision
        nonlocal final_result
        nonlocal total_ocr_ms
        nonlocal total_preprocess_ms

        preprocess_ms = milliseconds(variant.preprocessing_seconds)
        total_preprocess_ms += preprocess_ms
        ocr_started = perf_counter()
        current_tokens = engine.recognize(variant)
        ocr_ms = milliseconds(perf_counter() - ocr_started)
        total_ocr_ms += ocr_ms
        accumulated.extend(current_tokens)
        unique_tokens = deduplicate_tokens(accumulated)
        final_result = parse(unique_tokens)
        final_decision = policy.evaluate(final_result)
        timings.append(
            VariantTiming(
                name=variant.key,
                region=variant.region,
                shape=(
                    int(variant.image.shape[0]),
                    int(variant.image.shape[1]),
                    int(variant.image.shape[2]),
                ),
                preprocess_ms=preprocess_ms,
                ocr_ms=ocr_ms,
                box_count=len(current_tokens),
                parsed_fields=sorted(
                    {field.field_name for field in final_result.fields}
                ),
                missing_fields=final_decision.missing_fields,
                decision=final_decision.decision,
                confidence_summary=final_decision.confidence_summary,
            )
        )

    for variant in iter_variants(image):
        execute_variant(variant)
        if variant.key == "original_full":
            present = {field.field_name for field in final_result.fields}
            if "displayed_name" not in present:
                execute_variant(build_targeted_variant(image, region="nickname"))
            if not {
                "pokemon_species_name",
                "caught_date",
                "caught_location_raw",
            }.intersection(present):
                execute_variant(build_targeted_variant(image, region="caught_summary"))
        if final_decision.should_stop:
            break

    if not final_decision.should_stop:
        final_decision = policy.evaluate(final_result, exhausted=True)
        timings[-1] = timings[-1].model_copy(
            update={
                "missing_fields": final_decision.missing_fields,
                "decision": final_decision.decision,
                "confidence_summary": final_decision.confidence_summary,
            }
        )

    return OCRPipelineOutcome(
        result=final_result,
        decision=final_decision,
        engine_name=engine.name,
        engine_version=engine.version,
        model_profile=model_profile,
        detection_model=detection_model,
        recognition_model=recognition_model,
        device=device,
        engine_init_ms=engine_init_ms,
        variants_attempted=len(timings),
        early_exit=len(timings) < 6 and final_decision.should_stop,
        early_exit_reason=final_decision.decision,
        total_ocr_ms=total_ocr_ms,
        total_preprocess_ms=total_preprocess_ms,
        token_count=len(deduplicate_tokens(accumulated)),
        variants=timings,
    )
