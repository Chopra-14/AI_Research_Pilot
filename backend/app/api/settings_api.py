from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database.db import get_db
from app.database.models import AppSetting
from app.embeddings.embedder import get_embedder
from app.generation.llm_client import get_runtime_llm_config
from app.retrieval.reranker import get_reranker
from app.retrieval.vector_store import get_vector_store

router = APIRouter(prefix="/api/settings", tags=["settings"])


class SettingsUpdate(BaseModel):
    provider: Optional[str] = None
    gemini_api_key: Optional[str] = None
    gemini_model: Optional[str] = None
    ollama_base_url: Optional[str] = None
    ollama_model: Optional[str] = None
    openai_api_key: Optional[str] = None
    openai_model: Optional[str] = None


def _mask(secret: str) -> str:
    if not secret:
        return ""
    if len(secret) <= 8:
        return "••••"
    return f"{secret[:4]}••••{secret[-4:]}"


@router.get("")
def get_settings(db: Session = Depends(get_db)):
    cfg = get_runtime_llm_config(db)
    return {
        "provider": cfg["provider"],
        "gemini_model": cfg["gemini_model"],
        "gemini_api_key_set": bool(cfg["gemini_api_key"]),
        "gemini_api_key_masked": _mask(cfg["gemini_api_key"]),
        "ollama_base_url": cfg["ollama_base_url"],
        "ollama_model": cfg["ollama_model"],
        "openai_model": cfg["openai_model"],
        "openai_api_key_set": bool(cfg["openai_api_key"]),
        "openai_api_key_masked": _mask(cfg["openai_api_key"]),
        "embedding_backend": get_embedder().backend_name,
        "reranker_backend": get_reranker().backend_name,
        "qdrant_vectors": get_vector_store().count(),
    }


@router.put("")
def update_settings(payload: SettingsUpdate, db: Session = Depends(get_db)):
    updates = payload.model_dump(exclude_none=True)
    for k, v in updates.items():
        # Don't overwrite stored key with masked placeholder
        if "api_key" in k and "••••" in v:
            continue
        existing = db.query(AppSetting).filter(AppSetting.key == k).first()
        if existing:
            existing.value = v
        else:
            db.add(AppSetting(key=k, value=v))
    db.commit()
    return get_settings(db)
