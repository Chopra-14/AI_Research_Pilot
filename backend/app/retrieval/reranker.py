from __future__ import annotations

import re
from typing import List, Dict, Any

from app.config import settings
from app.retrieval.bm25_search import tokenize


class CrossEncoderReranker:
    """
    Reranks retrieved candidate passages.
    Uses sentence-transformers CrossEncoder if cached locally, and falls back to
    a fast deterministic query-passage interaction scorer (exact term coverage,
    bigram phrase overlap, section relevance, and normalized RRF prior).
    """

    def __init__(self, model_name: str | None = None):
        self.model_name = model_name or settings.RERANKER_MODEL
        self._model = None
        self._tried_load = False
        self.backend_name = "interaction-reranker"

    def _try_load(self):
        if self._tried_load:
            return
        self._tried_load = True
        if settings.ENV == "test":
            self._model = None
            return
        try:
            from pathlib import Path
            hf_slug = "models--" + self.model_name.replace("/", "--")
            cache_dir = Path.home() / ".cache" / "huggingface" / "hub" / hf_slug
            if not cache_dir.exists():
                self._model = None
                return

            from sentence_transformers import CrossEncoder

            self._model = CrossEncoder(self.model_name, local_files_only=True)
            self.backend_name = self.model_name
        except Exception:
            self._model = None

    def rerank(
        self,
        query: str,
        candidates: List[Dict[str, Any]],
        top_k: int = 6,
    ) -> List[Dict[str, Any]]:
        if not candidates:
            return []

        self._try_load()

        if self._model is not None:
            pairs = [(query, f"{c.get('section_heading', '')}: {c.get('content', '')}") for c in candidates]
            scores = self._model.predict(pairs)
            scored = []
            for cand, sc in zip(candidates, scores):
                item = dict(cand)
                item["rerank_score"] = round(float(sc), 4)
                scored.append(item)
            scored.sort(key=lambda x: x["rerank_score"], reverse=True)
            return scored[:top_k]

        # Deterministic query-passage interaction reranker
        q_tokens = tokenize(query)
        q_set = set(q_tokens)
        q_bigrams = {f"{q_tokens[i]}_{q_tokens[i+1]}" for i in range(len(q_tokens) - 1)}
        max_rrf = max((float(c.get("rrf_score", 0.0)) for c in candidates), default=1e-6) or 1e-6

        q_lower = query.lower()
        wants_limitations = any(w in q_lower for w in ["limitation", "gap", "weakness", "drawback", "future", "challenge"])
        wants_methods = any(w in q_lower for w in ["method", "algorithm", "model", "architecture", "cnn", "dataset", "train"])
        wants_results = any(w in q_lower for w in ["accuracy", "f1", "metric", "result", "performance", "score", "compare"])

        scored: List[Dict[str, Any]] = []
        for cand in candidates:
            text = f"{cand.get('section_heading', '')} {cand.get('content', '')}"
            p_tokens = tokenize(text)
            p_set = set(p_tokens)
            p_bigrams = {f"{p_tokens[i]}_{p_tokens[i+1]}" for i in range(len(p_tokens) - 1)}

            term_cov = (len(q_set & p_set) / len(q_set)) if q_set else 0.0
            bigram_cov = (len(q_bigrams & p_bigrams) / len(q_bigrams)) if q_bigrams else 0.0
            rrf_norm = float(cand.get("rrf_score", 0.0)) / max_rrf

            # Exact technical acronym / number match boost
            exact_hits = 0
            for raw_tok in re.findall(r"[A-Za-z0-9\-]{2,}", query):
                if raw_tok.isupper() or any(ch.isdigit() for ch in raw_tok):
                    if raw_tok.lower() in text.lower():
                        exact_hits += 1
            exact_boost = min(0.2, exact_hits * 0.06)

            sec = str(cand.get("section_heading", "")).lower()
            sec_boost = 0.0
            if any(k in sec for k in ["reference", "bibliography"]) and "reference" not in q_lower:
                sec_boost -= 0.20
            if wants_limitations and any(k in sec for k in ["limit", "discuss", "conclu", "future"]):
                sec_boost += 0.12
            if wants_methods and any(k in sec for k in ["method", "approach", "model", "dataset", "experiment"]):
                sec_boost += 0.10
            if wants_results and any(k in sec for k in ["result", "eval", "experiment", "discuss"]):
                sec_boost += 0.10

            final_score = 0.42 * rrf_norm + 0.34 * term_cov + 0.14 * bigram_cov + exact_boost + sec_boost
            item = dict(cand)
            item["rerank_score"] = round(float(final_score), 4)
            scored.append(item)

        scored.sort(key=lambda x: x["rerank_score"], reverse=True)
        return scored[:top_k]


_reranker: CrossEncoderReranker | None = None


def get_reranker() -> CrossEncoderReranker:
    global _reranker
    if _reranker is None:
        _reranker = CrossEncoderReranker()
    return _reranker
