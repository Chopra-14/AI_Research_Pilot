from __future__ import annotations

import os
from pathlib import Path
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "ResearchPilot AI"
    ENV: str = "development"
    JWT_SECRET: str = "researchpilot-dev-secret-change-in-production"
    JWT_EXPIRE_HOURS: int = 72

    DATABASE_URL: str = f"sqlite:///{(BASE_DIR / 'researchpilot.db').as_posix()}"

    QDRANT_MODE: str = "local"  # local | remote | memory
    QDRANT_PATH: str = str(BASE_DIR / "qdrant_storage")
    QDRANT_URL: str = "http://localhost:6333"
    QDRANT_API_KEY: str = ""
    QDRANT_COLLECTION: str = "research_papers"

    EMBEDDING_MODEL: str = "BAAI/bge-small-en-v1.5"
    EMBEDDING_DIM: int = 384
    RERANKER_MODEL: str = "cross-encoder/ms-marco-MiniLM-L-6-v2"

    LLM_PROVIDER: str = "gemini"  # gemini | ollama | openai | extractive
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-2.5-flash"
    OLLAMA_BASE_URL: str = "http://localhost:11434"
    OLLAMA_MODEL: str = "llama3.1"
    OPENAI_API_KEY: str = ""
    OPENAI_MODEL: str = "gpt-4o-mini"

    UPLOAD_DIR: str = str(BASE_DIR / "uploads")
    CORS_ORIGINS: str = "http://localhost:3000,http://127.0.0.1:3000"

    @property
    def cors_origin_list(self) -> List[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]


settings = Settings()

os.makedirs(settings.UPLOAD_DIR, exist_ok=True)
if settings.QDRANT_MODE == "local":
    os.makedirs(settings.QDRANT_PATH, exist_ok=True)
