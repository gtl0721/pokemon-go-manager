from typing import Literal

from fastapi import FastAPI
from pydantic import BaseModel

from app.config import settings


class HealthResponse(BaseModel):
    status: Literal["ok"]
    service: Literal["vision-worker"]
    workerVersion: str
    parserVersion: str


app = FastAPI(title=settings.APP_NAME)


@app.get("/health", response_model=HealthResponse)
def get_health() -> HealthResponse:
    return HealthResponse(
        status="ok",
        service="vision-worker",
        workerVersion=settings.WORKER_VERSION,
        parserVersion=settings.PARSER_VERSION,
    )
