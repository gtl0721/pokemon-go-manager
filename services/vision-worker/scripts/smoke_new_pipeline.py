from __future__ import annotations

import argparse
import asyncio
import json
import sys
from datetime import UTC, datetime, timedelta
from pathlib import Path
from time import perf_counter
from uuid import uuid4

import psutil
from PIL import Image

WORKER_ROOT = Path(__file__).resolve().parents[1]
REPOSITORY_ROOT = WORKER_ROOT.parents[1]
if str(WORKER_ROOT) not in sys.path:
    sys.path.insert(0, str(WORKER_ROOT))

from app.config import Settings  # noqa: E402
from app.core.image_validation import detect_mime, validate_image_bytes  # noqa: E402
from app.ocr.process_runner import OCRProcessRunner  # noqa: E402
from app.schemas.models import ClaimedJob  # noqa: E402

DEFAULT_IMAGE = REPOSITORY_ROOT / "test_pokemon_screenshot" / "IMG_1094.png"
SUMMARY_PATH = Path(__file__).with_name("smoke_new_pipeline_summary.json")


def parse_arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Run the production OCR process pipeline without database access."
    )
    parser.add_argument("--image", type=Path, default=DEFAULT_IMAGE)
    parser.add_argument("--timeout", type=float, default=180.0)
    return parser.parse_args()


def build_job(image_path: Path, image_bytes: bytes) -> ClaimedJob:
    detected_mime = detect_mime(image_bytes)
    if detected_mime not in {"image/jpeg", "image/png", "image/webp"}:
        raise ValueError(f"Unsupported smoke image type: {detected_mime}")
    with Image.open(image_path) as image:
        width, height = image.size
    owner_id = uuid4()
    upload_id = uuid4()
    return ClaimedJob(
        job_id=uuid4(),
        upload_id=upload_id,
        owner_id=owner_id,
        worker_id="local-smoke-worker",
        bucket="pokemon-screenshots",
        storage_path=f"{owner_id}/{upload_id}/{image_path.name}",
        content_type=detected_mime,
        expected_size_bytes=len(image_bytes),
        expected_width=width,
        expected_height=height,
        attempt_count=1,
        max_attempts=3,
        lease_expires_at=datetime.now(UTC) + timedelta(minutes=10),
    )


async def run_smoke(image_path: Path, timeout_seconds: float) -> dict[str, object]:
    image_bytes = image_path.read_bytes()
    job = build_job(image_path, image_bytes)
    validation_started = perf_counter()
    validated = validate_image_bytes(image_bytes, job, max_pixels=40_000_000)
    validation_ms = round((perf_counter() - validation_started) * 1000)

    settings = Settings(
        _env_file=None,
        RUN_WORKER=False,
        OCR_MODEL_PROFILE="mobile",
        OCR_TEXT_DETECTION_MODEL_NAME=None,
        OCR_TEXT_RECOGNITION_MODEL_NAME=None,
    )
    runner = OCRProcessRunner(
        data_dir=WORKER_ROOT / "data",
        lang=settings.PADDLEOCR_LANG,
        device=settings.PADDLEOCR_DEVICE,
        model_profile=settings.OCR_MODEL_PROFILE,
        detection_model=settings.ocr_detection_model_name,
        recognition_model=settings.ocr_recognition_model_name,
    )

    started = perf_counter()
    task = asyncio.create_task(runner.run(validated.bgr, timeout_seconds))
    parent = psutil.Process()
    peak_child_rss_bytes = 0
    samples = 0
    while not task.done():
        child_rss = 0
        for child in parent.children(recursive=True):
            try:
                child_rss += child.memory_info().rss
            except (psutil.AccessDenied, psutil.NoSuchProcess):
                continue
        peak_child_rss_bytes = max(peak_child_rss_bytes, child_rss)
        samples += 1
        await asyncio.sleep(0.1)
    outcome = await task
    total_ms = round((perf_counter() - started) * 1000)

    return {
        "image": {
            "path": str(image_path.resolve()),
            "width": validated.info.width,
            "height": validated.info.height,
            "mime": validated.info.detected_mime,
            "validation_ms": validation_ms,
        },
        "model_profile": outcome.model_profile,
        "detection_model": outcome.detection_model,
        "recognition_model": outcome.recognition_model,
        "engine_init_ms": outcome.engine_init_ms,
        "variants_attempted": outcome.variants_attempted,
        "variants": [variant.model_dump(mode="json") for variant in outcome.variants],
        "early_exit": outcome.early_exit,
        "early_exit_reason": outcome.early_exit_reason,
        "total_ocr_ms": outcome.total_ocr_ms,
        "total_preprocess_ms": outcome.total_preprocess_ms,
        "total_process_ms": total_ms,
        "peak_child_rss_mb": round(peak_child_rss_bytes / (1024 * 1024), 1),
        "memory_samples": samples,
        "box_count": sum(variant.box_count for variant in outcome.variants),
        "parsed_fields": sorted(
            {field.field_name for field in outcome.result.fields}
        ),
        "final_decision": outcome.decision.decision,
        "target_status": outcome.decision.target_status,
    }


def main() -> int:
    arguments = parse_arguments()
    image_path = arguments.image.resolve()
    if not image_path.is_file():
        raise FileNotFoundError(f"Smoke image not found: {image_path}")

    print(f"smoke_image={image_path}", flush=True)
    print("model_profile=mobile", flush=True)
    summary = asyncio.run(run_smoke(image_path, arguments.timeout))
    serialized = json.dumps(summary, ensure_ascii=False, indent=2)
    SUMMARY_PATH.write_text(f"{serialized}\n", encoding="utf-8")
    print(serialized, flush=True)
    print(f"summary_path={SUMMARY_PATH}", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
