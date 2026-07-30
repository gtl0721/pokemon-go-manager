import cv2
import numpy as np
import pytest

from app.core.preprocessing import build_variants, iter_variants


def test_variants_are_lazy_and_original_does_not_precompute_fallbacks(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    image = np.full((720, 720, 3), 127, dtype=np.uint8)
    variants = iter_variants(image)
    original = next(variants)
    detail = next(variants)

    def unexpected_color_conversion(*args: object, **kwargs: object) -> object:
        raise AssertionError("CLAHE/adaptive preprocessing ran before it was requested")

    monkeypatch.setattr(cv2, "cvtColor", unexpected_color_conversion)

    assert original.key == "original_full"
    assert original.image is image
    assert detail.key == "original_detail_body"
    assert detail.image.base is image
    try:
        next(variants)
    except AssertionError as error:
        assert "before it was requested" in str(error)
    else:
        raise AssertionError("the third variant should start grayscale preprocessing")


def test_variant_order_and_image_contract() -> None:
    image = np.full((720, 720, 3), 127, dtype=np.uint8)
    variants = build_variants(image)

    assert [variant.key for variant in variants] == [
        "original_full",
        "original_detail_body",
        "clahe_full",
        "adaptive_full",
    ]
    assert [variant.image.dtype for variant in variants] == [np.uint8] * 4
    assert [variant.image.shape[2] for variant in variants] == [3] * 4
    assert variants[1].crop_origin == (0, 36)
    assert variants[1].image.shape == (576, 720, 3)
    assert all(variant.preprocessing_seconds >= 0 for variant in variants)


def test_narrow_image_uses_the_same_four_variant_order() -> None:
    image = np.full((480, 320, 3), 127, dtype=np.uint8)
    variants = build_variants(image)

    assert [variant.key for variant in variants] == [
        "original_full",
        "original_detail_body",
        "clahe_full",
        "adaptive_full",
    ]
    assert len(variants) == 4
