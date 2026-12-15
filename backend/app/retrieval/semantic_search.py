from __future__ import annotations

from typing import List, Dict, Any, Optional

from app.embeddings.embedder import get_embedder
from app.retrieval.vector_store import get_vector_store


def semantic_search(
    query: str,
    top_k: int = 15,
    paper_ids: Optional[List[str]] = None,
) -> List[Dict[str, Any]]:
    embedder = get_embedder()
    store = get_vector_store()
    q_vec = embedder.embed_query(query)
    hits = store.search(query_vector=q_vec, top_k=top_k, paper_ids=paper_ids)
    for hit in hits:
        hit["dense_score"] = hit.get("score", 0.0)
        hit["dense_rank"] = hit.get("rank")
    return hits
