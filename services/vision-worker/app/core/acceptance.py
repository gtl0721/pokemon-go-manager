from app.schemas.models import (
    AcceptanceDecision,
    ConfidenceSummary,
    ParseResult,
)

VISIBLE_FACT_FIELDS = (
    "displayed_name",
    "pokemon_species_name",
    "cp",
    "hp_current",
    "hp_max",
)


class RecognitionAcceptancePolicy:
    """Stop once visible output is sufficient for the existing human-review flow."""

    @staticmethod
    def _confidence_summary(result: ParseResult) -> ConfidenceSummary:
        return ConfidenceSummary(
            level=result.confidence,
            field_count=len(result.fields),
            supported_content=result.supported_content,
        )

    @staticmethod
    def _missing_fields(result: ParseResult) -> list[str]:
        present = {field.field_name for field in result.fields}
        return [field_name for field_name in VISIBLE_FACT_FIELDS if field_name not in present]

    def evaluate(self, result: ParseResult, *, exhausted: bool = False) -> AcceptanceDecision:
        confidence = self._confidence_summary(result)
        missing = self._missing_fields(result)
        if result.explicitly_unsupported:
            return AcceptanceDecision(
                should_stop=True,
                decision="unsupported_failed",
                target_status="failed",
                reason="recognized_out_of_scope_screen",
                missing_fields=missing,
                confidence_summary=confidence,
            )
        if result.supported_content:
            return AcceptanceDecision(
                should_stop=True,
                decision="sufficient_for_review",
                target_status="needs_review",
                reason="visible_pokemon_fact_requires_human_review",
                missing_fields=missing,
                confidence_summary=confidence,
            )
        if exhausted:
            return AcceptanceDecision(
                should_stop=True,
                decision="exhausted_needs_review",
                target_status="needs_review",
                reason="all_variants_exhausted_content_indeterminate",
                missing_fields=missing,
                confidence_summary=confidence,
            )
        return AcceptanceDecision(
            should_stop=False,
            decision="insufficient_continue_fallback",
            target_status="continue",
            reason="no_supported_pokemon_fact_yet",
            missing_fields=missing,
            confidence_summary=confidence,
        )
