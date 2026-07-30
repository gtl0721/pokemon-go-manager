from __future__ import annotations

import argparse
import asyncio
import json
import sys
from pathlib import Path
from typing import Any

import cv2

WORKER_ROOT = Path(__file__).resolve().parents[1]
PROJECT_ROOT = (
    WORKER_ROOT.parents[1] if len(WORKER_ROOT.parents) > 1 else WORKER_ROOT
)
sys.path.insert(0, str(WORKER_ROOT))

from app.ocr.process_runner import OCRProcessRunner  # noqa: E402


def arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Run the production OCR pipeline without database writes.",
    )
    parser.add_argument(
        "image",
        nargs="?",
        type=Path,
        default=PROJECT_ROOT / "docs" / "samples" / "IMG_1094.PNG",
    )
    parser.add_argument("--timeout", type=float, default=600.0)
    return parser.parse_args()


def field_summary(field: Any) -> dict[str, Any]:
    metadata = field.metadata
    return {
        "field_name": field.field_name,
        "raw_value": field.raw_text,
        "normalized_value": field.normalized_value,
        "confidence": field.confidence,
        "extraction_method": field.extraction_method,
        "geometry": {
            key: metadata.get(key)
            for key in (
                "bbox",
                "fill_ratio",
                "separator_positions",
                "arc_progress",
                "marker_angle",
                "candidate_levels",
                "selection_reason",
            )
            if metadata.get(key) is not None
        },
    }


async def run(image_path: Path, timeout: float) -> dict[str, Any]:
    image = cv2.imread(str(image_path), cv2.IMREAD_COLOR)
    if image is None:
        raise FileNotFoundError(f"Image could not be decoded: {image_path}")
    runner = OCRProcessRunner(
        data_dir=WORKER_ROOT / "data",
        lang="chinese_cht",
        device="cpu",
        model_profile="mobile",
        detection_model="PP-OCRv5_mobile_det",
        recognition_model="PP-OCRv5_mobile_rec",
    )
    try:
        outcome = await runner.run(image, timeout)
    finally:
        runner.stop()
    recognition = outcome.result.metadata
    return {
        "image": str(image_path.resolve()),
        "fields": [field_summary(field) for field in outcome.result.fields],
        "warnings": outcome.result.warnings,
        "screenshot_type": outcome.result.screenshot_type,
        "job_confidence": outcome.result.confidence,
        "nickname": recognition.get("nickname"),
        "caught_summary": recognition.get("caught_summary"),
        "appraisal_bars": recognition.get("appraisal_bars"),
        "level_estimation": recognition.get("level_estimation"),
        "state_indicators": recognition.get("state_indicators"),
        "timing": {
            "engine_init_ms": outcome.engine_init_ms,
            "total_ocr_ms": outcome.total_ocr_ms,
            "total_preprocess_ms": outcome.total_preprocess_ms,
            "variants_attempted": outcome.variants_attempted,
            "variants": [
                timing.model_dump(mode="json") for timing in outcome.variants
            ],
        },
    }


def main() -> int:
    options = arguments()
    if not options.image.is_file():
        raise FileNotFoundError(f"Sample does not exist: {options.image}")
    summary = asyncio.run(run(options.image, options.timeout))
    print(json.dumps(summary, ensure_ascii=False, indent=2, default=str))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
