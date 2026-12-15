from __future__ import annotations

import re
from typing import List, Dict, Any, Optional

from rank_bm25 import BM25Okapi
from sqlalchemy.orm import Session

from app.database.models import Chunk, Paper


STOPWORDS = {
    "the", "a", "an", "and", "or", "of", "in", "on", "to", "for", "with", "is",
    "are", "was", "were", "be", "been", "by", "that", "this", "these", "those",
    "from", "as", "at", "it", "its", "which", "what", "how", "why", "when", "can",
    "do", "does", "did", "we", "our", "they", "their", "using", "used", "use",
}


def tokenize(text: str) -> List[str]:
    tokens = re.findall(r"[a-z0-9][a-z0-9\-_+.]*", text.lower())
    return [t for t in tokens if len(t) > 1 and t not in STOPWORDS]


def bm25_search(
    db: Session,
    query: str,
    top_k: int = 15,
    paper_ids: Optional[List[str]] = None,
) -> List[Dict[str, Any]]:
    q = db.query(Chunk, Paper).join(Paper, Chunk.paper_id == Paper.id)
    if paper_ids:
        q = q.filter(Chunk.paper_id.in_(paper_ids))
    rows = q.all()
    if not rows:
        return []

    corpus_tokens: List[List[str]] = []
    docs_meta: List[Dict[str, Any]] = []
    for chunk, paper in rows:
        combined = f"{chunk.section_heading} {chunk.content}"
        toks = tokenize(combined)
        if not toks:
            toks = ["empty"]
        corpus_tokens.append(toks)
        docs_meta.append(
            {
                "chunk_id": chunk.id,
                "paper_id": paper.id,
                "paper_title": paper.title,
                "paper_year": paper.year,
                "authors": paper.authors or [],
                "page_number": chunk.page_number,
                "section_heading": chunk.section_heading,
                "content": chunk.content,
                "contextual_header": chunk.contextual_header,
                "chunk_index": chunk.chunk_index,
            }
        )

    query_tokens = tokenize(query)
    if not query_tokens:
        query_tokens = re.findall(r"[a-z0-9]+", query.lower())
    if not query_tokens:
        return []

    bm25 = BM25Okapi(corpus_tokens)
    scores = bm25.get_scores(query_tokens)

    scored_indices = sorted(
        range(len(scores)),
        key=lambda i: float(scores[i]),
        reverse=True,
    )

    hits: List[Dict[str, Any]] = []
    for rank, idx in enumerate(scored_indices[:top_k], start=1):
        sc = float(scores[idx])
        if sc <= 0.0 and rank > 5:
            continue
        item = dict(docs_meta[idx])
        item["bm25_score"] = round(sc, 4)
        item["bm25_rank"] = rank
        hits.append(item)
    return hits
