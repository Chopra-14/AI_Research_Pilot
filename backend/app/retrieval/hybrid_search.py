from __future__ import annotations

from typing import List, Dict, Any, Optional

from sqlalchemy.orm import Session

from app.retrieval.semantic_search import semantic_search
from app.retrieval.bm25_search import bm25_search


def reciprocal_rank_fusion(
    dense_hits: List[Dict[str, Any]],
    bm25_hits: List[Dict[str, Any]],
    k: int = 60,
    dense_weight: float = 0.55,
    bm25_weight: float = 0.45,
) -> List[Dict[str, Any]]:
    """
    Combine dense semantic results and BM25 lexical results using
    weighted Reciprocal Rank Fusion (RRF).
    """
    fused: Dict[str, Dict[str, Any]] = {}

    for rank, hit in enumerate(dense_hits, start=1):
        cid = hit["chunk_id"]
        entry = fused.setdefault(cid, dict(hit))
        entry["dense_score"] = round(float(hit.get("dense_score", hit.get("score", 0.0))), 4)
        entry["dense_rank"] = rank
        entry["rrf_score"] = entry.get("rrf_score", 0.0) + dense_weight / (k + rank)

    for rank, hit in enumerate(bm25_hits, start=1):
        cid = hit["chunk_id"]
        if cid not in fused:
            fused[cid] = dict(hit)
        entry = fused[cid]
        entry["bm25_score"] = round(float(hit.get("bm25_score", 0.0)), 4)
        entry["bm25_rank"] = rank
        entry["rrf_score"] = entry.get("rrf_score", 0.0) + bm25_weight / (k + rank)

    results = list(fused.values())
    for item in results:
        item["rrf_score"] = round(float(item.get("rrf_score", 0.0)), 6)
        item.setdefault("dense_score", None)
        item.setdefault("dense_rank", None)
        item.setdefault("bm25_score", None)
        item.setdefault("bm25_rank", None)

    results.sort(key=lambda x: x["rrf_score"], reverse=True)
    return results


def hybrid_retrieve(
    db: Session,
    query: str,
    top_k: int = 12,
    paper_ids: Optional[List[str]] = None,
    candidate_k: int = 20,
    rrf_k: int = 60,
) -> Dict[str, Any]:
    dense_hits = semantic_search(query=query, top_k=candidate_k, paper_ids=paper_ids)
    bm25_hits = bm25_search(db=db, query=query, top_k=candidate_k, paper_ids=paper_ids)
    fused = reciprocal_rank_fusion(dense_hits=dense_hits, bm25_hits=bm25_hits, k=rrf_k)
    return {
        "dense_count": len(dense_hits),
        "bm25_count": len(bm25_hits),
        "fused_count": len(fused),
        "results": fused[:top_k],
    }
