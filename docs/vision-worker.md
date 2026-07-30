# Step 5 Vision Worker and OCR Foundation

## Scope

The Vision Worker claims a queued recognition job, downloads its private
Storage object, validates and decodes the image, runs OCR, writes conservative
recognition fields, and moves the job to the existing `needs_review` state.

It does not confirm results, create collection records, expose a public OCR
endpoint, or change the existing database, RPC, RLS, Storage, or Web contracts.

## Queue lifecycle

`recognition_jobs.status` uses `queued`, `processing`, `needs_review`,
`confirmed`, and `failed`. Waiting uploads may use
`uploads.upload_status = pending`; recognition jobs do not use `pending`.

The existing service-role-only RPCs remain unchanged:

- `claim_recognition_job`
- `heartbeat_recognition_job`
- `complete_recognition_job`
- `fail_recognition_job`
- `requeue_stale_recognition_jobs`

Transient Storage, database, OCR initialization, OCR inference, abnormal child
exit, and OCR timeout failures are retryable. A child is terminated and joined
before a timeout is returned, so a retry cannot overlap an orphaned OCR process.
Valid but sparse or indeterminate screenshots finish once as `needs_review`.
Only explicitly recognized unsupported content finishes as `failed`.

The heartbeat task runs in the parent event loop while OCR runs in a child
process. It is cancelled and awaited before the success or failure RPC, avoiding
a late heartbeat racing with job finalization.

## Image safety

The worker accepts only the fixed bucket and server-owned path returned by the
claim RPC. It verifies the reserved byte size, JPEG/PNG/WebP magic, MIME type,
single-frame image, decoded dimensions, EXIF orientation, and pixel limit. Image
bytes never pass through Next.js, and the worker does not persist a signed URL.

Decoded images and every OCR variant use `uint8` BGR channel order. OCR polygons
are mapped back to original-image pixel coordinates before leaving the engine
boundary.

## OCR model configuration

The production default is PP-OCRv5 mobile on CPU:

```text
OCR_MODEL_PROFILE=mobile
PP-OCRv5_mobile_det
PP-OCRv5_mobile_rec
```

`OCR_MODEL_PROFILE=server` selects `PP-OCRv5_server_det` and
`PP-OCRv5_server_rec`. Optional
`OCR_TEXT_DETECTION_MODEL_NAME` and
`OCR_TEXT_RECOGNITION_MODEL_NAME` values override the selected profile.
The effective profile and model names are logged at worker startup.

The shared PaddleOCR constructor keeps:

```python
PaddleOCR(
    lang="chinese_cht",
    ocr_version="PP-OCRv5",
    device="cpu",
    use_doc_orientation_classify=False,
    use_doc_unwarping=False,
    use_textline_orientation=False,
    enable_mkldnn=False,
    text_detection_model_name=effective_detection_model,
    text_recognition_model_name=effective_recognition_model,
)
```

The installed runtime baseline is Python 3.11, PaddlePaddle 3.3.1, PaddleOCR
3.6.0, and CPU inference. Server models remain available as an explicit profile,
but are not the default because the measured test image required much more time
and memory.

## Lazy original-first pipeline

Variants are generated and evaluated in this fixed order:

1. `original_full`
2. `original_detail_body`
3. `clahe_full`
4. `adaptive_full`

The iterator generates only the requested variant. CLAHE and adaptive threshold
work does not run when an earlier candidate is sufficient.

After each OCR call, new tokens are merged with tokens from earlier variants,
deduplicated, parsed again, and evaluated by
`RecognitionAcceptancePolicy`. The first supported Pokémon GO fact exits early
to the existing human-review flow. If evidence remains insufficient, the next
fallback runs. Exhausting all four variants with indeterminate content results
in `needs_review`; explicit unsupported-screen evidence results in `failed`.
There is no automatic `confirmed` path.

The engine is created once inside each per-job child process and reused for all
variants attempted by that job. Worker concurrency remains one job at a time.

## Terminable OCR process

PaddleOCR inference no longer runs in `asyncio.to_thread`. On Windows the parent
uses a `spawn` multiprocessing context and sends only JSON-compatible results
through a one-way pipe. The child creates its own PaddleOCR instance.

The parent handles:

- normal validated results;
- bounded child error codes;
- malformed IPC payloads;
- abnormal exit codes;
- timeout via terminate, kill fallback, and join;
- shutdown cancellation via the same terminate-and-join path.

Paddle model objects are never pickled. A timeout cannot leave the old OCR
inference running while the same job is retried.

## Parsing and review policy

Automatic fields are limited to:

- `displayed_name`
- `pokemon_species_name`
- `cp`
- `hp_current`
- `hp_max`
- existing boolean visual flags when a dedicated parser supports them

The worker does not emit `weight_kg`, `height_m`, `fast_move`,
`charged_move_1`, `charged_move_2`, or `level`.

`displayed_name` preserves the visible text, including a nickname.
`pokemon_species_name` is filled only for an exact, unambiguous match in the
versioned species data; a nickname is not promoted to a species.

Appraisal classification is supported, but IV-bar recognition is not.
`iv_attack`, `iv_defense`, and `iv_stamina` remain null, and numbers in names or
OCR text are not used to infer IVs.

## Timing metadata

Successful `needs_review` completion stores bounded, JSON-serializable timing
data in the existing `recognition_jobs.output_metadata`:

```json
{
  "ocr": {
    "model_profile": "mobile",
    "detection_model": "PP-OCRv5_mobile_det",
    "recognition_model": "PP-OCRv5_mobile_rec",
    "device": "cpu",
    "engine_init_ms": 1234,
    "variants_attempted": 1,
    "early_exit": true,
    "early_exit_reason": "sufficient_for_review",
    "total_ocr_ms": 12194,
    "total_preprocess_ms": 0,
    "variants": [
      {
        "name": "original_full",
        "region": "full",
        "shape": [2622, 1206, 3],
        "preprocess_ms": 0,
        "ocr_ms": 12194,
        "box_count": 25,
        "parsed_fields": ["cp", "displayed_name", "hp_current", "hp_max"],
        "missing_fields": ["pokemon_species_name"],
        "decision": "sufficient_for_review",
        "confidence_summary": {
          "level": "medium",
          "field_count": 4,
          "supported_content": true
        }
      }
    ]
  }
}
```

Durations are integer milliseconds. Full OCR text and Paddle result objects are
not stored in `output_metadata`.

The unchanged `fail_recognition_job` RPC has no `output_metadata` parameter, so
timeout and child-failure timings can be logged but cannot be persisted on a
failed/requeued job without a future RPC contract change. This implementation
does not change that contract.

## Validation

```powershell
D:\Python\env2\Scripts\python.exe -m pip check
D:\Python\env2\Scripts\python.exe -m pytest services\vision-worker\tests
D:\Python\env2\Scripts\python.exe -m ruff check services\vision-worker
D:\Python\env2\Scripts\python.exe -m mypy services\vision-worker\app

npm test
npm run build
docker build -t pokemon-go-vision-worker:step5 services\vision-worker
```

`scripts/smoke_new_pipeline.py` runs the production process runner against
`test_pokemon_screenshot/IMG_1094.png` without Supabase or database access. Its
text and JSON outputs are local diagnostic artifacts and are not source files.

Real-world OCR accuracy remains limited until a consented, versioned screenshot
corpus is evaluated.
