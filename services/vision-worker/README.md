# Vision Worker

Step 1 提供可啟動的 FastAPI 骨架與 `GET /health`。OCR、影像處理、IV 偵測與資料庫整合尚未實作。

## 本機啟動

```powershell
D:\Python\env2\Scripts\python.exe -m uvicorn app.main:app --app-dir services\vision-worker --host 127.0.0.1 --port 8000
```

## 測試

```powershell
D:\Python\env2\Scripts\python.exe -m pytest services\vision-worker\tests
```
