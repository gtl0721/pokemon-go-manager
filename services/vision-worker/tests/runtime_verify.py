"""Local-only Step 5 smoke test.

Creates a disposable confirmed Auth user, uploads a generated image through the
private Storage policy, finalizes it, runs the real PaddleOCR worker once, verifies
needs_review persistence, and removes the object and user through supported APIs.
"""

import asyncio
import io
import os
from pathlib import Path
from urllib.parse import quote

import httpx
from PIL import Image, ImageDraw, ImageFont

from app.config import Settings
from app.core.processor import JobProcessor
from app.ocr.process_runner import OCRProcessRunner
from app.repositories.supabase import SupabaseRepository


async def storage_paths_for_user(
    client: httpx.AsyncClient, headers: dict[str, str], user_id: str
) -> list[str]:
    folders = await client.post(
        "/storage/v1/object/list/pokemon-screenshots",
        headers=headers,
        json={"prefix": user_id, "limit": 100},
    )
    folders.raise_for_status()
    paths: list[str] = []
    for folder in folders.json():
        folder_name = str(folder["name"])
        objects = await client.post(
            "/storage/v1/object/list/pokemon-screenshots",
            headers=headers,
            json={"prefix": f"{user_id}/{folder_name}", "limit": 100},
        )
        objects.raise_for_status()
        paths.extend(
            f"{user_id}/{folder_name}/{item['name']}" for item in objects.json() if item.get("name")
        )
    return paths


def build_fixture() -> bytes:
    image = Image.new("RGB", (720, 1280), "white")
    draw = ImageDraw.Draw(image)
    font_path = Path("C:/Windows/Fonts/msjh.ttc")
    font = (
        ImageFont.truetype(str(font_path), 64)
        if font_path.exists()
        else ImageFont.load_default(size=64)
    )
    lines = ["超夢", "CP 1500", "100 / 100 HP"]
    for index, line in enumerate(lines):
        draw.text((70, 130 + index * 150), line, fill="black", font=font)
    output = io.BytesIO()
    image.save(output, format="PNG", optimize=True)
    return output.getvalue()


async def main() -> None:
    base_url = os.environ["SUPABASE_URL"].rstrip("/")
    service_key = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
    anon_key = os.environ["SUPABASE_ANON_KEY"]
    email = "step5-runtime@example.invalid"
    password = "Step5-runtime-only-Password-42!"
    user_id: str | None = None
    storage_path: str | None = None

    service_headers = {
        "apikey": service_key,
        "Authorization": f"Bearer {service_key}",
    }
    async with httpx.AsyncClient(base_url=base_url, timeout=60) as client:
        existing_users = await client.get(
            "/auth/v1/admin/users",
            headers=service_headers,
            params={"page": 1, "per_page": 1000},
        )
        existing_users.raise_for_status()
        for existing in existing_users.json().get("users", []):
            if existing.get("email") == email:
                old_user_id = str(existing["id"])
                prefixes = await storage_paths_for_user(client, service_headers, old_user_id)
                if prefixes:
                    await client.request(
                        "DELETE",
                        "/storage/v1/object/pokemon-screenshots",
                        headers={**service_headers, "content-type": "application/json"},
                        json={"prefixes": prefixes},
                    )
                await client.delete(f"/auth/v1/admin/users/{old_user_id}", headers=service_headers)
        try:
            created = await client.post(
                "/auth/v1/admin/users",
                headers=service_headers,
                json={"email": email, "password": password, "email_confirm": True},
            )
            created.raise_for_status()
            user_id = str(created.json()["id"])

            signed_in = await client.post(
                "/auth/v1/token?grant_type=password",
                headers={"apikey": anon_key},
                json={"email": email, "password": password},
            )
            signed_in.raise_for_status()
            access_token = str(signed_in.json()["access_token"])
            user_headers = {
                "apikey": anon_key,
                "Authorization": f"Bearer {access_token}",
            }

            image_bytes = build_fixture()
            reserved = await client.post(
                "/rest/v1/rpc/reserve_upload",
                headers=user_headers,
                json={
                    "p_original_filename": "step5-runtime.png",
                    "p_sanitized_filename": "step5-runtime.png",
                    "p_content_type": "image/png",
                    "p_file_size_bytes": len(image_bytes),
                    "p_width": 720,
                    "p_height": 1280,
                },
            )
            reserved.raise_for_status()
            reservation = reserved.json()
            storage_path = str(reservation["storage_path"])

            uploaded = await client.post(
                f"/storage/v1/object/pokemon-screenshots/{quote(storage_path, safe='/')}",
                headers={**user_headers, "content-type": "image/png", "x-upsert": "false"},
                content=image_bytes,
            )
            uploaded.raise_for_status()

            finalized = await client.post(
                "/rest/v1/rpc/finalize_upload",
                headers=user_headers,
                json={"p_upload_id": reservation["upload_id"]},
            )
            finalized.raise_for_status()
            assert finalized.json()["job_status"] == "queued"

            settings = Settings(
                SUPABASE_URL=base_url,
                SUPABASE_SERVICE_ROLE_KEY=service_key,
                RUN_WORKER=False,
                LEASE_SECONDS=int(os.getenv("LEASE_SECONDS", "120")),
                OCR_TIMEOUT_SECONDS=180,
            )
            async with SupabaseRepository(
                base_url=base_url,
                service_role_key=service_key,
                timeout_seconds=60,
                max_image_bytes=settings.MAX_IMAGE_BYTES,
            ) as repository:
                job = await repository.claim("step5-runtime-worker", settings.LEASE_SECONDS)
                assert job is not None
                processor = JobProcessor(
                    repository=repository,
                    process_runner=OCRProcessRunner(
                        data_dir=(
                            Path(os.environ["VISION_WORKER_DATA_DIR"])
                            if "VISION_WORKER_DATA_DIR" in os.environ
                            else Path(__file__).resolve().parents[1] / "data"
                        ),
                        lang=settings.PADDLEOCR_LANG,
                        device=settings.PADDLEOCR_DEVICE,
                        model_profile=settings.OCR_MODEL_PROFILE,
                        detection_model=settings.ocr_detection_model_name,
                        recognition_model=settings.ocr_recognition_model_name,
                    ),
                    settings=settings,
                )
                await processor.process(job)

            checked = await client.get(
                "/rest/v1/recognition_jobs",
                headers=user_headers,
                params={
                    "id": f"eq.{finalized.json()['job_id']}",
                    "select": (
                        "status,engine_name,engine_version,job_confidence,"
                        "recognition_fields(field_name,normalized_value,confidence,roi)"
                    ),
                },
            )
            checked.raise_for_status()
            job_row = checked.json()[0]
            fields = {field["field_name"]: field for field in job_row["recognition_fields"]}
            assert job_row["status"] == "needs_review"
            assert job_row["engine_name"] == "PaddleOCR"
            assert fields
            assert set(fields).isdisjoint(
                {
                    "weight_kg",
                    "height_m",
                    "fast_move",
                    "charged_move_1",
                    "charged_move_2",
                    "level",
                }
            )
            assert any(field["roi"].get("token", {}).get("polygon") for field in fields.values())
            print(
                {
                    "runtime": "PASS",
                    "job_status": job_row["status"],
                    "engine": f"{job_row['engine_name']} {job_row['engine_version']}",
                    "field_names": sorted(fields),
                }
            )
        finally:
            if storage_path is not None:
                await client.request(
                    "DELETE",
                    "/storage/v1/object/pokemon-screenshots",
                    headers={**service_headers, "content-type": "application/json"},
                    json={"prefixes": [storage_path]},
                )
            if user_id is not None:
                await client.delete(f"/auth/v1/admin/users/{user_id}", headers=service_headers)


if __name__ == "__main__":
    asyncio.run(main())
