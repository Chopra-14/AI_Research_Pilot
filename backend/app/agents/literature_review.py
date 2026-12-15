from __future__ import annotations

from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from app.agents.insights import extract_paper_insights
from app.database.models import LiteratureReview, Paper
from app.generation.llm_client import generate_completion, get_runtime_llm_config
from app.generation.rag_pipeline import retrieve_evidence


async def generate_literature_review(
    db: Session,
    topic: str,
    paper_ids: Optional[List[str]] = None,
    project_id: Optional[str] = None,
) -> Dict[str, Any]:
    q = db.query(Paper)
    if paper_ids:
        q = q.filter(Paper.id.in_(paper_ids))
    elif project_id:
        q = q.filter(Paper.project_id == project_id)
    papers = q.all()
    if not papers:
        raise ValueError("No papers found to generate a literature review.")

    selected_ids = [p.id for p in papers]
    insights = [await extract_paper_insights(db, p) for p in papers]
    ev = retrieve_evidence(db=db, query=topic, paper_ids=selected_ids, mode="hybrid_rerank", top_k=8)
    citations = ev["citations"]

    # Deterministic structured review draft (also serves as grounding context for LLM)
    refs_lines = []
    for idx, p in enumerate(papers, start=1):
        authors = ", ".join(p.authors or ["Research Author(s)"])
        refs_lines.append(f"[{idx}] {authors} ({p.year or 'n.d.'}). *{p.title}*. {p.venue or 'Uploaded Paper'}.")

    method_bullets = []
    dataset_bullets = []
    finding_bullets = []
    gap_bullets = []

    for idx, (p, ins) in enumerate(zip(papers, insights), start=1):
        alg = ", ".join(ins.get("algorithms", ["Not reported"]))
        ds = ", ".join(ins.get("datasets", ["Not reported"]))
        met = ", ".join(ins.get("evaluation_metrics", ["Not reported"]))
        res = ins.get("reported_results", "Not reported")
        lim = "; ".join(ins.get("limitations", ["Not reported"])[:2])
        method_bullets.append(f"- **{p.title}** [{idx}] employs **{alg}**.")
        dataset_bullets.append(f"- **{p.title}** [{idx}] evaluates on **{ds}** using {met}.")
        finding_bullets.append(f"- **{p.title}** [{idx}]: {res}")
        gap_bullets.append(f"- **{p.title}** [{idx}]: {lim}")

    draft_md = f"""# Literature Review: {topic}

## 1. Introduction & Scope
This literature review synthesizes evidence across **{len(papers)} academic papers** from your ResearchPilot library addressing **{topic}**. All findings below are traced directly to retrieved passages and extracted paper sections.

## 2. Methodological Approaches
{chr(10).join(method_bullets)}

## 3. Datasets & Evaluation Benchmarks
{chr(10).join(dataset_bullets)}

## 4. Comparative Findings
{chr(10).join(finding_bullets)}

## 5. Limitations & Open Research Challenges
{chr(10).join(gap_bullets)}

## References
{chr(10).join(refs_lines)}
"""

    cfg = get_runtime_llm_config(db)
    has_external_llm = (
        (cfg["provider"] == "gemini" and bool(cfg["gemini_api_key"]))
        or (cfg["provider"] == "openai" and bool(cfg["openai_api_key"]))
        or cfg["provider"] == "ollama"
    )
    final_md = draft_md
    if has_external_llm:
        evidence_ctx = "\n\n".join(
            f"[{c['index']}] {c['paper_title']} (p. {c['page_number']}, {c['section_heading']}): {c['passage']}"
            for c in citations
        )
        prompt = (
            f"Write a polished, cohesive academic Literature Review in Markdown on '{topic}' using ONLY the structured "
            f"paper summaries and retrieved evidence passages below. Cite inline as [1], [2], etc.\n\n"
            f"Structured Baseline:\n{draft_md}\n\nRetrieved Evidence Passages:\n{evidence_ctx}"
        )
        llm_md, _ = await generate_completion(
            system_prompt="You are an expert academic researcher writing a publication-grade literature review with strict inline citations.",
            user_prompt=prompt,
            db=db,
            passages=ev["passages"],
        )
        if llm_md and "could not find relevant passages" not in llm_md.lower():
            final_md = llm_md

    rec = LiteratureReview(
        project_id=project_id,
        topic=topic,
        paper_ids_json=selected_ids,
        content_markdown=final_md,
        citations_json=citations,
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)

    return {
        "id": rec.id,
        "topic": rec.topic,
        "paper_ids": rec.paper_ids_json,
        "content_markdown": rec.content_markdown,
        "citations": rec.citations_json,
        "created_at": rec.created_at.isoformat() if rec.created_at else None,
    }
