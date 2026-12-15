from __future__ import annotations

import re
import time
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from app.database.models import Chunk, EvaluationRun, Paper
from app.generation.rag_pipeline import run_rag_query
from app.retrieval.bm25_search import tokenize


DEFAULT_EVAL_QUERIES = [
    {
        "question": "What CNN architectures and transfer learning models were used for crop disease detection?",
        "expected_keywords": ["cnn", "resnet", "efficientnet", "transfer learning", "mobilenet", "vgg"],
    },
    {
        "question": "Which datasets were evaluated and how many plant disease images or classes did they contain?",
        "expected_keywords": ["plantvillage", "plantdoc", "fieldplant", "images", "classes", "dataset"],
    },
    {
        "question": "How do Vision Transformers compare to Random Forest or traditional feature-based classifiers?",
        "expected_keywords": ["vision transformer", "vit", "random forest", "svm", "accuracy", "f1"],
    },
    {
        "question": "What limitations and domain generalization challenges did the authors report in field conditions?",
        "expected_keywords": ["limitation", "field", "background", "lighting", "generalization", "drop"],
    },
    {
        "question": "What future research directions were proposed for mobile or edge deployment?",
        "expected_keywords": ["future", "mobile", "edge", "lightweight", "explainable", "grad-cam"],
    },
]


def _build_dynamic_eval_set(db: Session, paper_ids: Optional[List[str]] = None) -> List[Dict[str, Any]]:
    """
    Construct evaluation test cases dynamically from uploaded papers if user papers
    are different from the crop-disease sample domain, or supplement with defaults.
    """
    q = db.query(Paper)
    if paper_ids:
        q = q.filter(Paper.id.in_(paper_ids))
    papers = q.all()
    if not papers:
        return []

    corpus_sample = " ".join((p.title + " " + (p.abstract or "")) for p in papers).lower()
    if any(k in corpus_sample for k in ["crop", "plant", "leaf", "plantvillage"]):
        return DEFAULT_EVAL_QUERIES

    # Generic scholarly evaluation questions derived from the actual uploaded chunks
    chunks = (
        db.query(Chunk)
        .filter(Chunk.paper_id.in_([p.id for p in papers]))
        .limit(20)
        .all()
    )
    dynamic_cases: List[Dict[str, Any]] = []
    for p in papers[:4]:
        p_chunks = [c for c in chunks if c.paper_id == p.id]
        top_terms = tokenize((p.abstract or "") + " " + " ".join(c.content[:200] for c in p_chunks[:2]))
        kws = list(dict.fromkeys(top_terms))[:6] or ["method", "dataset", "result"]
        dynamic_cases.append(
            {
                "question": f"What methodology, dataset, and key findings are reported in {p.title}?",
                "expected_keywords": kws,
            }
        )
    dynamic_cases.append(
        {
            "question": "What common limitations and future research directions are reported across the papers?",
            "expected_keywords": ["limitation", "future", "challenge", "dataset", "generalization"],
        }
    )
    return dynamic_cases


def _score_context_precision(passages: List[Dict[str, Any]], expected_kws: List[str]) -> float:
    if not passages:
        return 0.0
    relevant = 0
    for p in passages:
        text = f"{p.get('section_heading', '')} {p.get('passage', p.get('content', ''))}".lower()
        hits = sum(1 for kw in expected_kws if kw in text)
        if hits >= 2 or (len(expected_kws) <= 2 and hits >= 1):
            relevant += 1
    return round(relevant / len(passages), 4)


def _score_context_recall(passages: List[Dict[str, Any]], expected_kws: List[str]) -> float:
    if not expected_kws:
        return 1.0
    combined = " ".join(
        f"{p.get('section_heading', '')} {p.get('passage', p.get('content', ''))}".lower()
        for p in passages
    )
    covered = sum(1 for kw in expected_kws if kw in combined)
    return round(covered / len(expected_kws), 4)


def _score_faithfulness(answer: str, citations: List[Dict[str, Any]]) -> float:
    if not answer.strip() or not citations:
        return 0.0
    ev_tokens = set(tokenize(" ".join(c.get("passage", "") for c in citations)))
    ans_sents = [s.strip() for s in re.split(r"(?<=[.!?])\s+", answer) if len(s.strip()) > 20]
    if not ans_sents:
        return 0.5
    supported = 0
    for s in ans_sents:
        s_toks = set(tokenize(s))
        if not s_toks:
            continue
        overlap = len(s_toks & ev_tokens) / len(s_toks)
        if overlap >= 0.28:
            supported += 1
    return round(supported / max(len(ans_sents), 1), 4)


def _score_answer_relevancy(question: str, answer: str) -> float:
    q_toks = set(tokenize(question))
    a_toks = set(tokenize(answer))
    if not q_toks or not a_toks:
        return 0.0
    cov = len(q_toks & a_toks) / len(q_toks)
    length_bonus = 0.25 if len(answer.split()) >= 25 else 0.1
    return round(min(1.0, cov * 0.85 + length_bonus), 4)


def _score_citation_accuracy(answer: str, citations: List[Dict[str, Any]]) -> float:
    cited_nums = {int(n) for n in re.findall(r"\[(\d+)\]", answer)}
    if not citations:
        return 0.0
    if not cited_nums:
        return 0.4
    valid = sum(1 for n in cited_nums if 1 <= n <= len(citations))
    return round(valid / len(cited_nums), 4)


async def run_rag_evaluation(
    db: Session,
    paper_ids: Optional[List[str]] = None,
    custom_questions: Optional[List[Dict[str, Any]]] = None,
    name: str = "Retrieval Benchmark (A vs B vs C)",
) -> Dict[str, Any]:
    """
    Compare Experiment A (Vector Search), Experiment B (Hybrid Search),
    and Experiment C (Hybrid Search + Reranking) across key RAG metrics.
    """
    cases = custom_questions or _build_dynamic_eval_set(db, paper_ids=paper_ids)
    if not cases:
        raise ValueError("Upload or load papers first before running RAG evaluation.")

    configs = [
        ("A", "Basic Vector Search", "vector"),
        ("B", "Hybrid Search (Dense + BM25 + RRF)", "hybrid"),
        ("C", "Hybrid Search + Reranking", "hybrid_rerank"),
    ]

    experiments: List[Dict[str, Any]] = []
    per_question_details: List[Dict[str, Any]] = []

    for exp_id, label, mode in configs:
        precisions, recalls, faiths, relevs, cites, latencies = [], [], [], [], [], []

        for case in cases:
            q_text = case["question"]
            expected_kws = [k.lower() for k in case.get("expected_keywords", [])]
            t0 = time.perf_counter()
            res = await run_rag_query(
                db=db,
                query=q_text,
                paper_ids=paper_ids,
                mode=mode,
                top_k=5,
            )
            lat_ms = round((time.perf_counter() - t0) * 1000, 1)

            citations = res["citations"]
            answer = res["answer"]

            p_sc = _score_context_precision(citations, expected_kws)
            r_sc = _score_context_recall(citations, expected_kws)
            f_sc = _score_faithfulness(answer, citations)
            rel_sc = _score_answer_relevancy(q_text, answer)
            cit_sc = _score_citation_accuracy(answer, citations)

            precisions.append(p_sc)
            recalls.append(r_sc)
            faiths.append(f_sc)
            relevs.append(rel_sc)
            cites.append(cit_sc)
            latencies.append(lat_ms)

            if exp_id == "C":
                per_question_details.append(
                    {
                        "question": q_text,
                        "context_precision": p_sc,
                        "context_recall": r_sc,
                        "faithfulness": f_sc,
                        "answer_relevancy": rel_sc,
                        "citation_accuracy": cit_sc,
                        "latency_ms": lat_ms,
                    }
                )

        n = len(cases)
        experiments.append(
            {
                "experiment": exp_id,
                "label": label,
                "mode": mode,
                "context_precision": round(sum(precisions) / n, 3),
                "context_recall": round(sum(recalls) / n, 3),
                "faithfulness": round(sum(faiths) / n, 3),
                "answer_relevancy": round(sum(relevs) / n, 3),
                "citation_accuracy": round(sum(cites) / n, 3),
                "avg_latency_ms": round(sum(latencies) / n, 1),
            }
        )

    payload = {
        "name": name,
        "dataset_size": len(cases),
        "experiments": experiments,
        "per_question": per_question_details,
    }

    rec = EvaluationRun(name=name, dataset_size=len(cases), results_json=payload)
    db.add(rec)
    db.commit()
    db.refresh(rec)

    return {"id": rec.id, **payload, "created_at": rec.created_at.isoformat() if rec.created_at else None}
