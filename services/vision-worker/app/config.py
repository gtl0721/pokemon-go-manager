from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore",
    )

    APP_NAME: str = "pokemon-go-vision-worker"
    APP_ENV: str = "development"
    LOG_LEVEL: str = "INFO"
    WORKER_VERSION: str = "0.1.0"
    PARSER_VERSION: str = "0.1.0"


settings = Settings()
