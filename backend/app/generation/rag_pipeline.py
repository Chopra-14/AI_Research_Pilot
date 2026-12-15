from __future__ import annotations

import time
from typing import Any, AsyncGenerator, Dict, List, Optional

from sqlalchemy.orm import Session

from app.generation.contextual_compression import compress_passages
from app.generation.llm_client import generate_completion, stream_completion
from app.retrieval.hybrid_search import hybrid_retrieve
from app.retrieval.query_rewriter import rewrite_query
from app.retrieval.reranker import get_reranker
from app.retrieval.semantic_search import semantic_search


SYSTEM_PROMPT = """You are ResearchPilot AI, a rigorous academic research assistant.
Answer the user's question using ONLY the provided evidence passages from their uploaded research papers.

Rules:
1. Cite supporting passages inline using bracketed numbers like [1], [2], matching the evidence list.
2. When comparing papers or answering multi-hop questions, explicitly name the paper title and page number.
3. If the provided evidence does not contain a requested detail, clearly state "Not reported in the retrieved passages." Never fabricate metrics, datasets, or citations.
4. Keep your structure clear with concise headings or bullet points when helpful."""


def _build_prompt(
    query: str,
    rewritten_query: str,
    intent: str,
    passages: List[Dict[str, Any]],
    chat_history: List[Dict[str, str]] | None = None,
) -> str:
    history_block = ""
    if chat_history:
        recent = chat_history[-6:]
        hist_lines = [f"{m['role'].capitalize()}: {m['content'][:400]}" for m in recent]
        history_block = "Recent Conversation:\n" + "\n".join(hist_lines) + "\n\n"

    evidence_blocks: List[str] = []
    for idx, p in enumerate(passages, start=1):
        txt = p.get("compressed_content") or p.get("content", "")
        evidence_blocks.append(
            f"[{idx}] Paper: {p.get('paper_title', 'Unknown')} ({p.get('paper_year') or 'n.d.'}) | "
            f"Section: {p.get('section_heading', 'Body')} | Page {p.get('page_number', 1)}\n"
            f"Evidence: {txt}"
        )

    intent_hint = {
        "explain_simply": "Style instruction: Explain the concepts clearly in beginner-friendly language while retaining accurate citations.",
        "comparison": "Style instruction: Structure your answer as a clear comparison across papers (methods, datasets, metrics, limitations).",
        "research_gap": "Style instruction: Distinguish verified author-reported limitations [cited] from synthesized research hypotheses.",
        "summarization": "Style instruction: Provide a structured academic summary covering objectives, methods, key results, and limitations.",
        "multi_hop": "Style instruction: Synthesize evidence across multiple papers step-by-step to answer all parts of the question.",
    }.get(intent, "")

    return (
        f"{history_block}"
        f"User Question: {query}\n"
        f"Resolved Search Query: {rewritten_query}\n"
        f"{intent_hint}\n\n"
        f"Retrieved Evidence Passages:\n" + "\n\n".join(evidence_blocks)
    )


def _format_citations(passages: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    citations: List[Dict[str, Any]] = []
    for idx, p in enumerate(passages, start=1):
        citations.append(
            {
                "index": idx,
                "chunk_id": p.get("chunk_id"),
                "paper_id": p.get("paper_id"),
                "paper_title": p.get("paper_title", "Unknown Paper"),
                "paper_year": p.get("paper_year"),
                "page_number": int(p.get("page_number", 1)),
                "section_heading": p.get("section_heading", "Body"),
                "passage": p.get("content", ""),
                "compressed_snippet": p.get("compressed_content", ""),
                "dense_score": p.get("dense_score"),
                "bm25_score": p.get("bm25_score"),
                "rrf_score": p.get("rrf_score"),
                "rerank_score": p.get("rerank_score"),
            }
        )
    return citations


def _suggest_followups(intent: str, passages: List[Dict[str, Any]]) -> List[str]:
    titles = list(dict.fromkeys(p.get("paper_title", "") for p in passages if p.get("paper_title")))
    if intent == "comparison":
        return [
            "What limitations do these papers report?",
            "Which dataset achieved the strongest results?",
            "What research gaps emerge from comparing these studies?",
        ]
    if intent == "research_gap":
        return [
            "Propose a novel methodology addressing these gaps",
            "Compare the datasets used across these papers",
            "Summarize the strongest baseline models",
        ]
    if len(titles) >= 2:
        return [
            "Compare the methodologies across these papers",
            "Explain the core technique simply",
            "What limitations and future work are reported?",
        ]
    return [
        "Summarize the key findings and metrics",
        "Explain this approach in simple terms",
        "What limitations did the authors report?",
    ]


def retrieve_evidence(
    db: Session,
    query: str,
    chat_history: List[Dict[str, str]] | None = None,
    paper_ids: Optional[List[str]] = None,
    mode: str = "hybrid_rerank",  # vector | hybrid | hybrid_rerank
    top_k: int = 6,
) -> Dict[str, Any]:
    t0 = time.perf_counter()
    rw = rewrite_query(query, chat_history=chat_history)
    search_q = rw["retrieval_query"]

    dense_count = 0
    bm25_count = 0

    if mode == "vector":
        raw_hits = semantic_search(query=search_q, top_k=top_k, paper_ids=paper_ids)
        dense_count = len(raw_hits)
        selected = raw_hits
    elif mode == "hybrid":
        hres = hybrid_retrieve(db=db, query=search_q, top_k=top_k, paper_ids=paper_ids)
        dense_count = hres["dense_count"]
        bm25_count = hres["bm25_count"]
        selected = hres["results"]
    else:
        hres = hybrid_retrieve(db=db, query=search_q, top_k=max(14, top_k * 3), paper_ids=paper_ids)
        dense_count = hres["dense_count"]
        bm25_count = hres["bm25_count"]
        reranker = get_reranker()
        selected = reranker.rerank(query=rw["rewritten_query"], candidates=hres["results"], top_k=top_k)

    compressed = compress_passages(rw["rewritten_query"], selected)
    latency_ms = round((time.perf_counter() - t0) * 1000, 1)

    return {
        "rewrite": rw,
        "passages": compressed,
        "citations": _format_citations(compressed),
        "meta": {
            "retrieval_mode": mode,
            "dense_candidates": dense_count,
            "bm25_candidates": bm25_count,
            "final_passages": len(compressed),
            "retrieval_latency_ms": latency_ms,
            "intent": rw["intent"],
            "was_rewritten": rw["was_rewritten"],
            "suggested_followups": _suggest_followups(rw["intent"], compressed),
        },
    }


async def run_rag_query(
    db: Session,
    query: str,
    chat_history: List[Dict[str, str]] | None = None,
    paper_ids: Optional[List[str]] = None,
    mode: str = "hybrid_rerank",
    top_k: int = 6,
) -> Dict[str, Any]:
    t0 = time.perf_counter()
    ev = retrieve_evidence(
        db=db,
        query=query,
        chat_history=chat_history,
        paper_ids=paper_ids,
        mode=mode,
        top_k=top_k,
    )
    prompt = _build_prompt(
        query=query,
        rewritten_query=ev["rewrite"]["rewritten_query"],
        intent=ev["rewrite"]["intent"],
        passages=ev["passages"],
        chat_history=chat_history,
    )
    answer, provider = await generate_completion(
        system_prompt=SYSTEM_PROMPT,
        user_prompt=prompt,
        db=db,
        passages=ev["passages"],
        intent=ev["rewrite"]["intent"],
    )
    total_ms = round((time.perf_counter() - t0) * 1000, 1)
    ev["meta"]["total_latency_ms"] = total_ms
    ev["meta"]["llm_provider"] = provider

    return {
        "answer": answer,
        "rewritten_query": ev["rewrite"]["rewritten_query"],
        "citations": ev["citations"],
        "meta": ev["meta"],
    }


async def stream_rag_query(
    db: Session,
    query: str,
    chat_history: List[Dict[str, str]] | None = None,
    paper_ids: Optional[List[str]] = None,
    mode: str = "hybrid_rerank",
    top_k: int = 6,
) -> AsyncGenerator[Dict[str, Any], None]:
    t0 = time.perf_counter()
    ev = retrieve_evidence(
        db=db,
        query=query,
        chat_history=chat_history,
        paper_ids=paper_ids,
        mode=mode,
        top_k=top_k,
    )
    yield {
        "event": "metadata",
        "rewritten_query": ev["rewrite"]["rewritten_query"],
        "citations": ev["citations"],
        "meta": ev["meta"],
    }

    prompt = _build_prompt(
        query=query,
        rewritten_query=ev["rewrite"]["rewritten_query"],
        intent=ev["rewrite"]["intent"],
        passages=ev["passages"],
        chat_history=chat_history,
    )

    full_parts: List[str] = []
    provider_used = "grounded-extractive"
    async for chunk in stream_completion(
        system_prompt=SYSTEM_PROMPT,
        user_prompt=prompt,
        db=db,
        passages=ev["passages"],
        intent=ev["rewrite"]["intent"],
    ):
        provider_used = chunk.get("provider", provider_used)
        delta = chunk.get("delta", "")
        if delta:
            full_parts.append(delta)
            yield {"event": "token", "delta": delta}

    total_ms = round((time.perf_counter() - t0) * 1000, 1)
    ev["meta"]["total_latency_ms"] = total_ms
    ev["meta"]["llm_provider"] = provider_used

    yield {
        "event": "done",
        "answer": "".join(full_parts),
        "rewritten_query": ev["rewrite"]["rewritten_query"],
        "citations": ev["citations"],
        "meta": ev["meta"],
    }
