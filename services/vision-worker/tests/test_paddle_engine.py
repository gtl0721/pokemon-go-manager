from types import ModuleType, SimpleNamespace

import numpy as np
import pytest

from app.core.preprocessing import ImageVariant
from app.ocr.paddle_engine import PaddleOCREngine


class FakePaddle:
    def predict(self, image: np.ndarray) -> list[SimpleNamespace]:
        assert image.shape == (20, 30, 3)
        return [
            SimpleNamespace(
                json={
                    "res": {
                        "rec_texts": ["CP 1500"],
                        "rec_scores": [0.98],
                        "rec_polys": [[[1, 2], [10, 2], [10, 8], [1, 8]]],
                    }
                }
            )
        ]


def test_adapter_preserves_polygon_and_crop_coordinates() -> None:
    engine = PaddleOCREngine.__new__(PaddleOCREngine)
    engine._engine = FakePaddle()
    variant = ImageVariant(
        name="original",
        region="top",
        image=np.zeros((20, 30, 3), dtype=np.uint8),
        crop_origin=(100, 200),
    )

    tokens = engine.recognize(variant)

    assert len(tokens) == 1
    assert tokens[0].text == "CP 1500"
    assert tokens[0].confidence == 0.98
    assert tokens[0].polygon[0] == (101.0, 202.0)
    assert tokens[0].bbox == (101.0, 202.0, 110.0, 208.0)


def test_constructor_uses_effective_mobile_models(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    captured: dict[str, object] = {}
    fake_module = ModuleType("paddleocr")

    class FakeConstructor:
        def __init__(self, **kwargs: object) -> None:
            captured.update(kwargs)

    fake_module.PaddleOCR = FakeConstructor  # type: ignore[attr-defined]
    monkeypatch.setitem(__import__("sys").modules, "paddleocr", fake_module)

    engine = PaddleOCREngine(
        lang="chinese_cht",
        device="cpu",
        model_profile="mobile",
        detection_model_name="explicit-mobile-det",
        recognition_model_name="explicit-mobile-rec",
    )

    assert engine.model_profile == "mobile"
    assert captured == {
        "lang": "chinese_cht",
        "ocr_version": "PP-OCRv5",
        "device": "cpu",
        "use_doc_orientation_classify": False,
        "use_doc_unwarping": False,
        "use_textline_orientation": False,
        "enable_mkldnn": False,
        "text_detection_model_name": "explicit-mobile-det",
        "text_recognition_model_name": "explicit-mobile-rec",
    }
