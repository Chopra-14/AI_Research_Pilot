from __future__ import annotations

import json
import re
from typing import AsyncGenerator, Dict, Any, List, Optional

import httpx
from sqlalchemy.orm import Session

from app.config import settings
from app.database.models import AppSetting


def get_runtime_llm_config(db: Optional[Session] = None) -> Dict[str, str]:
    cfg = {
        "provider": settings.LLM_PROVIDER,
        "gemini_api_key": settings.GEMINI_API_KEY,
        "gemini_model": settings.GEMINI_MODEL,
        "ollama_base_url": settings.OLLAMA_BASE_URL,
        "ollama_model": settings.OLLAMA_MODEL,
        "openai_api_key": settings.OPENAI_API_KEY,
        "openai_model": settings.OPENAI_MODEL,
    }
    if db is not None:
        rows = db.query(AppSetting).all()
        mapping = {r.key: r.value for r in rows}
        for k in list(cfg.keys()):
            if k in mapping and mapping[k]:
                cfg[k] = mapping[k]
    return cfg


def _extractive_synthesize(
    prompt: str,
    passages: List[Dict[str, Any]] | None = None,
    intent: str = "research_qa",
) -> str:
    """
    Deterministic, strictly grounded synthesis used when no external LLM API key is configured
    or an external provider is unavailable. Never fabricates facts outside retrieved passages.
    """
    if not passages:
        return (
            "I could not find relevant passages in your uploaded research papers to answer this question. "
            "Try uploading related PDFs or broadening your document scope."
        )

    lines: List[str] = []
    if intent == "explain_simply":
        lines.append("### Plain-Language Research Explanation\n")
        lines.append(
            "In simple terms, here is what your uploaded papers establish based on the retrieved sections:\n"
        )
    elif intent == "comparison":
        lines.append("### Evidence-Based Cross-Paper Comparison\n")
    elif intent == "research_gap":
        lines.append("### Evidence-Backed Limitations & Research Gaps\n")
    elif intent == "summarization":
        lines.append("### Grounded Research Summary\n")
    else:
        lines.append("### Research Findings from Your Library\n")

    seen_papers: List[str] = []
    for idx, p in enumerate(passages[:5], start=1):
        title = p.get("paper_title", "Uploaded Paper")
        page = p.get("page_number", 1)
        sec = p.get("section_heading", "Body")
        snippet = p.get("compressed_content") or p.get("content", "")
        # Trim nicely at sentence boundary
        if len(snippet) > 420:
            cut = snippet[:420].rfind(". ")
            snippet = snippet[: cut + 1] if cut > 150 else snippet[:420] + "..."
        if title not in seen_papers:
            seen_papers.append(title)
        lines.append(f"- **{title}** (*{sec}*, p. {page}) [{idx}]: {snippet}")

    lines.append(
        f"\n**Synthesis:** Across {len(seen_papers)} retrieved paper(s), the evidence above directly addresses your query "
        "with page-level traceability. Click any citation badge (`[1]`, `[2]`, ...) to inspect the full passage and PDF page."
    )
    return "\n".join(lines)


async def generate_completion(
    system_prompt: str,
    user_prompt: str,
    db: Optional[Session] = None,
    passages: List[Dict[str, Any]] | None = None,
    intent: str = "research_qa",
    temperature: float = 0.2,
) -> tuple[str, str]:
    """
    Generate text using configured LLM provider (Gemini, Ollama, OpenAI) or grounded extractive fallback.
    Returns (text, provider_used).
    """
    cfg = get_runtime_llm_config(db)
    provider = cfg["provider"].lower()

    if provider == "gemini" and cfg["gemini_api_key"]:
        try:
            from google import genai
            from google.genai import types

            client = genai.Client(api_key=cfg["gemini_api_key"])
            resp = client.models.generate_content(
                model=cfg["gemini_model"],
                contents=user_prompt,
                config=types.GenerateContentConfig(
                    system_instruction=system_prompt,
                    temperature=temperature,
                ),
            )
            text = (resp.text or "").strip()
            if text:
                return text, f"gemini:{cfg['gemini_model']}"
        except Exception:
            pass

    if provider == "ollama":
        try:
            async with httpx.AsyncClient(timeout=45.0) as client:
                r = await client.post(
                    f"{cfg['ollama_base_url'].rstrip('/')}/api/chat",
                    json={
                        "model": cfg["ollama_model"],
                        "messages": [
                            {"role": "system", "content": system_prompt},
                            {"role": "user", "content": user_prompt},
                        ],
                        "stream": False,
                        "options": {"temperature": temperature},
                    },
                )
                r.raise_for_status()
                text = r.json().get("message", {}).get("content", "").strip()
                if text:
                    return text, f"ollama:{cfg['ollama_model']}"
        except Exception:
            pass

    if provider == "openai" and cfg["openai_api_key"]:
        try:
            async with httpx.AsyncClient(timeout=45.0) as client:
                r = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={"Authorization": f"Bearer {cfg['openai_api_key']}"},
                    json={
                        "model": cfg["openai_model"],
                        "messages": [
                            {"role": "system", "content": system_prompt},
                            {"role": "user", "content": user_prompt},
                        ],
                        "temperature": temperature,
                    },
                )
                r.raise_for_status()
                text = r.json()["choices"][0]["message"]["content"].strip()
                if text:
                    return text, f"openai:{cfg['openai_model']}"
        except Exception:
            pass

    return _extractive_synthesize(user_prompt, passages=passages, intent=intent), "grounded-extractive"


async def stream_completion(
    system_prompt: str,
    user_prompt: str,
    db: Optional[Session] = None,
    passages: List[Dict[str, Any]] | None = None,
    intent: str = "research_qa",
) -> AsyncGenerator[Dict[str, str], None]:
    """Stream tokens/chunks from configured LLM or stream grounded synthesis smoothly."""
    cfg = get_runtime_llm_config(db)
    provider = cfg["provider"].lower()

    if provider == "gemini" and cfg["gemini_api_key"]:
        try:
            from google import genai
            from google.genai import types

            client = genai.Client(api_key=cfg["gemini_api_key"])
            yielded = False
            for chunk in client.models.generate_content_stream(
                model=cfg["gemini_model"],
                contents=user_prompt,
                config=types.GenerateContentConfig(
                    system_instruction=system_prompt,
                    temperature=0.2,
                ),
            ):
                delta = chunk.text or ""
                if delta:
                    yielded = True
                    yield {"type": "token", "delta": delta, "provider": f"gemini:{cfg['gemini_model']}"}
            if yielded:
                return
        except Exception:
            pass

    # Fallback / non-streaming providers streamed in clean word groups
    text, used_provider = await generate_completion(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        db=db,
        passages=passages,
        intent=intent,
    )
    tokens = re.findall(r"\S+\s*", text)
    batch: List[str] = []
    for tok in tokens:
        batch.append(tok)
        if len(batch) >= 5:
            yield {"type": "token", "delta": "".join(batch), "provider": used_provider}
            batch = []
    if batch:
        yield {"type": "token", "delta": "".join(batch), "provider": used_provider}
