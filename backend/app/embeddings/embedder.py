from __future__ import annotations

import hashlib
import math
import re
from typing import List

import numpy as np

from app.config import settings


class Embedder:
    """
    Generates normalized 384-d embeddings.
    Uses BAAI/bge-small-en-v1.5 via SentenceTransformers when available locally,
    falling back to a deterministic 384-d multi-scale n-gram projection when offline
    or in lightweight test environments.
    """

    def __init__(self, model_name: str | None = None, dim: int | None = None):
        self.model_name = model_name or settings.EMBEDDING_MODEL
        self.dim = dim or settings.EMBEDDING_DIM
        self._model = None
        self._tried_load = False
        self.backend_name = "hash-projection-384"

    def _try_load_st(self):
        if self._tried_load:
            return
        self._tried_load = True
        if settings.ENV == "test":
            self._model = None
            self.backend_name = "hash-projection-384"
            return
        try:
            from pathlib import Path
            hf_slug = "models--" + self.model_name.replace("/", "--")
            cache_dir = Path.home() / ".cache" / "huggingface" / "hub" / hf_slug
            if not cache_dir.exists():
                self._model = None
                self.backend_name = "hash-projection-384"
                return

            from sentence_transformers import SentenceTransformer

            self._model = SentenceTransformer(self.model_name, local_files_only=True)
            self.dim = self._model.get_sentence_embedding_dimension() or self.dim
            self.backend_name = self.model_name
        except Exception:
            self._model = None
            self.backend_name = "hash-projection-384"

    def _fallback_embed(self, texts: List[str]) -> List[List[float]]:
        vectors: List[List[float]] = []
        for text in texts:
            vec = np.zeros(self.dim, dtype=np.float32)
            cleaned = text.lower()
            tokens = re.findall(r"[a-z0-9][a-z0-9\-_.+]*", cleaned)
            # Unigrams + bigrams + character trigrams for robust semantic/lexical overlap
            features: List[tuple[str, float]] = []
            for tok in tokens:
                features.append((f"w:{tok}", 1.5))
                if len(tok) >= 4:
                    for i in range(len(tok) - 2):
                        features.append((f"c:{tok[i:i+3]}", 0.35))
            for i in range(len(tokens) - 1):
                features.append((f"b:{tokens[i]}_{tokens[i+1]}", 1.2))

            for feat, weight in features:
                digest = hashlib.blake2b(feat.encode("utf-8"), digest_size=8).digest()
                idx1 = int.from_bytes(digest[:4], "little") % self.dim
                idx2 = int.from_bytes(digest[4:], "little") % self.dim
                sign = 1.0 if (digest[0] & 1) == 0 else -1.0
                vec[idx1] += weight * sign
                vec[idx2] += (weight * 0.5) * (-sign)

            norm = float(np.linalg.norm(vec))
            if norm > 1e-12:
                vec /= norm
            else:
                vec[0] = 1.0
            vectors.append(vec.tolist())
        return vectors

    def embed_texts(self, texts: List[str], is_query: bool = False) -> List[List[float]]:
        if not texts:
            return []
        self._try_load_st()
        if self._model is not None:
            # BGE models benefit from query prefix for retrieval queries
            prepared = (
                [f"Represent this sentence for searching relevant passages: {t}" for t in texts]
                if (is_query and "bge" in self.model_name.lower())
                else texts
            )
            arr = self._model.encode(prepared, normalize_embeddings=True, show_progress_bar=False)
            return [row.tolist() for row in arr]
        return self._fallback_embed(texts)

    def embed_query(self, query: str) -> List[float]:
        return self.embed_texts([query], is_query=True)[0]


_embedder_instance: Embedder | None = None


def get_embedder() -> Embedder:
    global _embedder_instance
    if _embedder_instance is None:
        _embedder_instance = Embedder()
    return _embedder_instance
