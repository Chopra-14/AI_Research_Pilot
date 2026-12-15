from __future__ import annotations

from typing import Any, Dict, List

from sqlalchemy.orm import Session

from app.agents.insights import extract_paper_insights
from app.database.models import ComparisonRecord, Paper
from app.generation.llm_client import generate_completion


DIMENSIONS = [
    ("algorithms", "Algorithm / Model"),
    ("datasets", "Dataset"),
    ("evaluation_metrics", "Evaluation Metrics"),
    ("reported_results", "Reported Results"),
    ("objectives", "Core Objective"),
    ("limitations", "Reported Limitations"),
    ("future_scope", "Future Scope"),
]


def _format_cell(val: Any) -> str:
    if val is None:
        return "Not reported"
    if isinstance(val, list):
        cleaned = [str(x).strip() for x in val if str(x).strip() and str(x).strip().lower() != "not reported"]
        return "; ".join(cleaned[:4]) if cleaned else "Not reported"
    s = str(val).strip()
    return s if s else "Not reported"


async def compare_papers(
    db: Session,
    paper_ids: List[str],
    title: str | None = None,
) -> Dict[str, Any]:
    papers = db.query(Paper).filter(Paper.id.in_(paper_ids)).all()
    if len(papers) < 2:
        raise ValueError("Select at least 2 papers to compare.")

    # Preserve requested order
    paper_map = {p.id: p for p in papers}
    ordered_papers = [paper_map[pid] for pid in paper_ids if pid in paper_map]

    insights_list: List[Dict[str, Any]] = []
    for p in ordered_papers:
        ins = await extract_paper_insights(db, p)
        insights_list.append(ins)

    columns = [
        {
            "paper_id": p.id,
            "title": p.title,
            "year": p.year,
            "authors": p.authors or [],
        }
        for p in ordered_papers
    ]

    rows: List[Dict[str, Any]] = []
    for key, label in DIMENSIONS:
        cells = {}
        for p, ins in zip(ordered_papers, insights_list):
            cells[p.id] = _format_cell(ins.get(key))
        rows.append({"dimension": label, "key": key, "values": cells})

    # Build grounded synthesis summary
    summary_lines = [
        f"Compared {len(ordered_papers)} papers across {len(DIMENSIONS)} research dimensions:"
    ]
    for p, ins in zip(ordered_papers, insights_list):
        alg = _format_cell(ins.get("algorithms"))
        ds = _format_cell(ins.get("datasets"))
        lim = _format_cell(ins.get("limitations"))
        summary_lines.append(f"- **{p.title}** ({p.year or 'n.d.'}): Uses {alg} on {ds}. Key limitation: {lim}")

    default_summary = "\n".join(summary_lines)
    prompt = (
        "Write a concise 1-paragraph academic comparison highlighting methodological trade-offs, "
        "dataset differences, and shared limitations based ONLY on this extracted matrix:\n\n" + default_summary
    )
    llm_summary, _ = await generate_completion(
        system_prompt="You are an academic research analyst. Do not invent facts outside the provided matrix.",
        user_prompt=prompt,
        db=db,
        passages=[],
    )
    final_summary = llm_summary if "could not find relevant passages" not in llm_summary.lower() else default_summary

    matrix = {"columns": columns, "rows": rows}
    rec = ComparisonRecord(
        title=title or " vs ".join(p.title[:28] for p in ordered_papers[:3]),
        paper_ids_json=[p.id for p in ordered_papers],
        matrix_json=matrix,
        summary=final_summary,
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)

    return {
        "id": rec.id,
        "title": rec.title,
        "paper_ids": rec.paper_ids_json,
        "matrix": rec.matrix_json,
        "summary": rec.summary,
        "created_at": rec.created_at.isoformat() if rec.created_at else None,
    }
