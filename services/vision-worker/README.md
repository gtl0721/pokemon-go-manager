# Vision Worker

The Step 5 worker claims queued recognition jobs, downloads private screenshots,
validates and decodes them, runs PaddleOCR in a terminable child process, parses
visible facts, and completes results as `needs_review`.

It does not expose an OCR HTTP endpoint, confirm results, or create collection
records.

## Local setup

Use Python 3.11 64-bit:

```powershell
D:\Python\env2\Scripts\python.exe -m pip install -r services\vision-worker\requirements-dev.txt
Copy-Item services\vision-worker\.env.example services\vision-worker\.env
```

Provide `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` through the worker's
private environment. Never expose the service-role key as `NEXT_PUBLIC_*`.

The OCR default is:

```text
OCR_MODEL_PROFILE=mobile
PADDLEOCR_LANG=chinese_cht
PADDLEOCR_DEVICE=cpu
```

Set `OCR_MODEL_PROFILE=server` to opt into the PP-OCRv5 server detector and
recognizer. Explicit `OCR_TEXT_DETECTION_MODEL_NAME` and
`OCR_TEXT_RECOGNITION_MODEL_NAME` values override either profile.

Run the service:

```powershell
D:\Python\env2\Scripts\python.exe -m uvicorn app.main:app `
  --app-dir services\vision-worker --host 127.0.0.1 --port 8000
```

- `GET /health/live`: process liveness
- `GET /health/ready`: configuration and Supabase readiness
- `GET /version`: worker, parser, and pipeline versions

## Checks

```powershell
D:\Python\env2\Scripts\python.exe -m pytest services\vision-worker\tests
D:\Python\env2\Scripts\python.exe -m ruff check services\vision-worker
D:\Python\env2\Scripts\python.exe -m mypy services\vision-worker\app
```

See [the full runtime design](../../docs/vision-worker.md) for lazy variants,
acceptance policy, timeout behavior, and metadata.

Fixed-layout Detail + Appraisal parsing, geometry evidence, Level domain
validation, and the read-only sample runner are documented in
[the screenshot recognition design](../../docs/screenshot-recognition.md).
