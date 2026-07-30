import importlib.metadata
from collections.abc import Iterable
from typing import Any, Protocol

import numpy as np

from app.core.errors import WorkerError
from app.core.preprocessing import ImageVariant
from app.schemas.models import OCRToken


class OCREngine(Protocol):
    @property
    def name(self) -> str: ...

    @property
    def version(self) -> str: ...

    def recognize(self, variant: ImageVariant) -> list[OCRToken]: ...


def _as_mapping(result: Any) -> dict[str, Any]:
    if isinstance(result, dict):
        payload: Any = result
    else:
        payload = getattr(result, "json", None)
        if callable(payload):
            payload = payload()
        if not isinstance(payload, dict):
            payload = getattr(result, "res", None)
    if not isinstance(payload, dict):
        raise WorkerError(
            "ocr_result_invalid", "OCR engine returned an unsupported result", retryable=False
        )
    nested = payload.get("res")
    return nested if isinstance(nested, dict) else payload


def _bbox_from_polygon(polygon: list[tuple[float, float]]) -> tuple[float, float, float, float]:
    xs = [point[0] for point in polygon]
    ys = [point[1] for point in polygon]
    return min(xs), min(ys), max(xs), max(ys)


class PaddleOCREngine:
    def __init__(
        self,
        *,
        lang: str,
        device: str = "cpu",
        model_profile: str = "mobile",
        detection_model_name: str | None = None,
        recognition_model_name: str | None = None,
    ) -> None:
        self.model_profile = model_profile
        self.detection_model_name = (
            detection_model_name or f"PP-OCRv5_{model_profile}_det"
        )
        self.recognition_model_name = (
            recognition_model_name or f"PP-OCRv5_{model_profile}_rec"
        )
        self.device = device
        try:
            from paddleocr import PaddleOCR  # type: ignore[import-untyped]

            self._engine = PaddleOCR(
                lang=lang,
                ocr_version="PP-OCRv5",
                device=device,
                use_doc_orientation_classify=False,
                use_doc_unwarping=False,
                use_textline_orientation=False,
                enable_mkldnn=False,
                text_detection_model_name=self.detection_model_name,
                text_recognition_model_name=self.recognition_model_name,
            )
        except Exception as exc:
            raise WorkerError(
                "ocr_initialization_failed",
                "PaddleOCR could not be initialized",
                retryable=True,
            ) from exc

    @property
    def name(self) -> str:
        return "PaddleOCR"

    @property
    def version(self) -> str:
        return importlib.metadata.version("paddleocr")

    def recognize(self, variant: ImageVariant) -> list[OCRToken]:
        try:
            results = self._engine.predict(variant.image)
        except Exception as exc:
            raise WorkerError(
                "ocr_inference_failed", "PaddleOCR inference failed", retryable=True
            ) from exc

        if not isinstance(results, Iterable):
            raise WorkerError(
                "ocr_result_invalid", "PaddleOCR returned no iterable result", retryable=False
            )

        tokens: list[OCRToken] = []
        for result in results:
            payload = _as_mapping(result)
            texts = payload.get("rec_texts", [])
            scores = payload.get("rec_scores", [])
            polygons = payload.get("rec_polys", payload.get("dt_polys", []))
            if not isinstance(texts, list):
                continue
            for index, raw_text in enumerate(texts):
                text = str(raw_text).strip()
                if not text:
                    continue
                raw_polygon = polygons[index] if index < len(polygons) else None
                if raw_polygon is None:
                    continue
                array = np.asarray(raw_polygon, dtype=float).reshape(-1, 2)
                if len(array) < 4:
                    continue
                polygon = [
                    (
                        float(point[0]) * variant.scale_to_source[0] + variant.crop_origin[0],
                        float(point[1]) * variant.scale_to_source[1] + variant.crop_origin[1],
                    )
                    for point in array
                ]
                score = float(scores[index]) if index < len(scores) else 0.0
                tokens.append(
                    OCRToken(
                        text=text[:500],
                        normalized_text=" ".join(text.split())[:500],
                        confidence=max(0.0, min(1.0, score)),
                        polygon=polygon,
                        bbox=_bbox_from_polygon(polygon),
                        source_variant=variant.name,
                        source_region=variant.region,
                        source_index=index,
                        crop_origin=variant.crop_origin,
                    )
                )
        return tokens
