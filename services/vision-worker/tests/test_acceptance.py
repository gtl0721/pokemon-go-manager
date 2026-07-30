from app.core.acceptance import RecognitionAcceptancePolicy
from app.schemas.models import ParseResult


def result(*, supported: bool, unsupported: bool = False) -> ParseResult:
    return ParseResult(
        fields=[],
        confidence="low",
        screenshot_type="unknown",
        supported_content=supported,
        explicitly_unsupported=unsupported,
    )


def test_supported_content_is_sufficient_for_existing_review_flow() -> None:
    decision = RecognitionAcceptancePolicy().evaluate(result(supported=True))

    assert decision.should_stop is True
    assert decision.decision == "sufficient_for_review"
    assert decision.target_status == "needs_review"


def test_indeterminate_content_uses_fallback_then_review_when_exhausted() -> None:
    policy = RecognitionAcceptancePolicy()

    fallback = policy.evaluate(result(supported=False))
    exhausted = policy.evaluate(result(supported=False), exhausted=True)

    assert fallback.should_stop is False
    assert fallback.decision == "insufficient_continue_fallback"
    assert exhausted.should_stop is True
    assert exhausted.decision == "exhausted_needs_review"


def test_explicitly_unsupported_content_fails_without_fallback() -> None:
    decision = RecognitionAcceptancePolicy().evaluate(
        result(supported=False, unsupported=True)
    )

    assert decision.should_stop is True
    assert decision.decision == "unsupported_failed"
    assert decision.target_status == "failed"
