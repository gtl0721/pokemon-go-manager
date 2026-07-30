from __future__ import annotations

from typing import Any

from app.detectors.level_arc import LevelArcDetection
from app.domain.level_estimator import BaseStats, estimate_level
from app.schemas.models import ParseResult, RecognitionField


def _field_value(result: ParseResult, name: str) -> Any:
    return next(
        (
            field.normalized_value
            for field in result.fields
            if field.field_name == name
        ),
        None,
    )


def merge_level_estimate(
    result: ParseResult,
    *,
    arc: LevelArcDetection,
    species_data: dict[str, Any] | None,
) -> ParseResult:
    raw_stats = species_data.get("base_stats") if species_data is not None else None
    stats = (
        BaseStats(
            attack=int(raw_stats["attack"]),
            defense=int(raw_stats["defense"]),
            stamina=int(raw_stats["stamina"]),
        )
        if isinstance(raw_stats, dict)
        and all(name in raw_stats for name in ("attack", "defense", "stamina"))
        else None
    )
    iv_values = tuple(
        _field_value(result, name) for name in ("attack_iv", "defense_iv", "hp_iv")
    )
    ivs = (
        (int(iv_values[0]), int(iv_values[1]), int(iv_values[2]))
        if all(isinstance(value, int) for value in iv_values)
        else None
    )
    is_best_buddy = _field_value(result, "is_best_buddy")
    estimate = estimate_level(
        stats=stats,
        cp=_field_value(result, "cp"),
        hp_max=_field_value(result, "hp_max"),
        ivs=ivs,
        arc_progress=arc.arc_progress,
        is_best_buddy=(
            is_best_buddy if isinstance(is_best_buddy, bool) else None
        ),
    )
    level_metadata = (
        arc.metadata()
        | estimate.metadata()
        | {
            "base_stats": raw_stats,
            "base_stats_source": (
                species_data.get("base_stats_source")
                if species_data is not None
                else None
            ),
        }
    )
    metadata = result.metadata | {"level_estimation": level_metadata}
    warnings = list(result.warnings)
    if arc.arc_progress is None and result.supported_content:
        warnings.append("level_arc_not_resolved")
    if len(estimate.candidates) > 1:
        warnings.append("level_multiple_candidates")
    fields = list(result.fields)
    if estimate.selected_level is not None:
        fields.extend(
            (
                RecognitionField(
                    field_name="estimated_level",
                    normalized_value=estimate.selected_level,
                    confidence=estimate.confidence,
                    extraction_method="derived",
                    metadata=level_metadata,
                ),
                RecognitionField(
                    field_name="level_confidence",
                    normalized_value=estimate.confidence,
                    confidence=estimate.confidence,
                    extraction_method="derived",
                    metadata=level_metadata,
                ),
            )
        )
    return result.model_copy(
        update={
            "fields": fields,
            "warnings": list(dict.fromkeys(warnings)),
            "metadata": metadata,
        }
    )
