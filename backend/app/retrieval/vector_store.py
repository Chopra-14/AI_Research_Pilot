from __future__ import annotations

import threading
from typing import List, Dict, Any, Optional

from qdrant_client import QdrantClient
from qdrant_client.models import (
    Distance,
    VectorParams,
    PointStruct,
    Filter,
    FieldCondition,
    MatchAny,
    MatchValue,
)

from app.config import settings


class VectorStore:
    """Qdrant vector database wrapper supporting local disk, remote server, and in-memory modes."""

    def __init__(
        self,
        mode: str | None = None,
        path: str | None = None,
        url: str | None = None,
        collection_name: str | None = None,
        dim: int | None = None,
    ):
        self.mode = mode or settings.QDRANT_MODE
        self.path = path or settings.QDRANT_PATH
        self.url = url or settings.QDRANT_URL
        self.collection_name = collection_name or settings.QDRANT_COLLECTION
        self.dim = dim or settings.EMBEDDING_DIM
        self._lock = threading.RLock()

        if self.mode == "memory":
            self.client = QdrantClient(":memory:")
        elif self.mode == "remote":
            self.client = QdrantClient(url=self.url, api_key=settings.QDRANT_API_KEY or None)
        else:
            self.client = QdrantClient(path=self.path)

        self.ensure_collection()

    def ensure_collection(self):
        with self._lock:
            existing = [c.name for c in self.client.get_collections().collections]
            if self.collection_name not in existing:
                self.client.create_collection(
                    collection_name=self.collection_name,
                    vectors_config=VectorParams(size=self.dim, distance=Distance.COSINE),
                )

    def upsert_chunks(self, items: List[Dict[str, Any]]):
        """
        Upsert chunk vectors and payloads into Qdrant.
        Each item has keys: id, vector, payload.
        """
        if not items:
            return
        points = [
            PointStruct(id=item["id"], vector=item["vector"], payload=item["payload"])
            for item in items
        ]
        batch_size = 64
        with self._lock:
            for start in range(0, len(points), batch_size):
                self.client.upsert(
                    collection_name=self.collection_name,
                    points=points[start : start + batch_size],
                )

    def delete_paper(self, paper_id: str):
        with self._lock:
            self.client.delete(
                collection_name=self.collection_name,
                points_selector=Filter(
                    must=[FieldCondition(key="paper_id", match=MatchValue(value=paper_id))]
                ),
            )

    def search(
        self,
        query_vector: List[float],
        top_k: int = 15,
        paper_ids: Optional[List[str]] = None,
    ) -> List[Dict[str, Any]]:
        query_filter = None
        if paper_ids:
            query_filter = Filter(
                must=[FieldCondition(key="paper_id", match=MatchAny(any=paper_ids))]
            )

        with self._lock:
            results = self.client.query_points(
                collection_name=self.collection_name,
                query=query_vector,
                query_filter=query_filter,
                limit=top_k,
                with_payload=True,
            )
        hits: List[Dict[str, Any]] = []
        for rank, pt in enumerate(results.points, start=1):
            payload = dict(pt.payload or {})
            hits.append(
                {
                    "chunk_id": str(pt.id),
                    "score": float(pt.score),
                    "rank": rank,
                    **payload,
                }
            )
        return hits

    def count(self) -> int:
        with self._lock:
            info = self.client.get_collection(self.collection_name)
            return int(info.points_count or 0)


_vector_store: VectorStore | None = None


def get_vector_store() -> VectorStore:
    global _vector_store
    if _vector_store is None:
        _vector_store = VectorStore()
    return _vector_store
