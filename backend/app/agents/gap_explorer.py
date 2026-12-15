from __future__ import annotations

from collections import Counter
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from app.agents.insights import extract_paper_insights
from app.database.models import GapAnalysis, Paper


async def explore_research_gaps(
    db: Session,
    paper_ids: Optional[List[str]] = None,
    project_id: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Signature Feature 1: Evidence-Based Research Gap Explorer.
    Distinguishes verified author-reported evidence (limitations, datasets, methods)
    from synthesized underexplored combinations and research hypotheses.
    """
    q = db.query(Paper)
    if paper_ids:
        q = q.filter(Paper.id.in_(paper_ids))
    elif project_id:
        q = q.filter(Paper.project_id == project_id)
    papers = q.all()
    if not papers:
        raise ValueError("Upload at least one paper to explore research gaps.")

    insights_by_paper = []
    for p in papers:
        ins = await extract_paper_insights(db, p)
        insights_by_paper.append((p, ins))

    tech_counter: Counter[str] = Counter()
    tech_papers: Dict[str, List[str]] = {}
    dataset_counter: Counter[str] = Counter()
    dataset_papers: Dict[str, List[str]] = {}
    tested_pairs: set[tuple[str, str]] = set()
    common_limitations: List[Dict[str, Any]] = []

    for p, ins in insights_by_paper:
        algs = [a for a in ins.get("algorithms", []) if a and a.lower() != "not reported"]
        dss = [d for d in ins.get("datasets", []) if d and d.lower() != "not reported"]
        for a in algs:
            tech_counter[a] += 1
            tech_papers.setdefault(a, []).append(p.title)
        for d in dss:
            dataset_counter[d] += 1
            dataset_papers.setdefault(d, []).append(p.title)
        for a in algs:
            for d in dss:
                tested_pairs.add((a, d))

        ev_lims = ins.get("evidence", {}).get("limitations", [])
        if ev_lims:
            for h in ev_lims[:2]:
                common_limitations.append(
                    {
                        "paper_id": p.id,
                        "paper_title": p.title,
                        "page_number": h.get("page_number", 1),
                        "section_heading": h.get("section_heading", "Limitations"),
                        "evidence_quote": h.get("text", ""),
                    }
                )
        else:
            for lim_txt in ins.get("limitations", []):
                if lim_txt and lim_txt.lower() != "not reported":
                    common_limitations.append(
                        {
                            "paper_id": p.id,
                            "paper_title": p.title,
                            "page_number": 1,
                            "section_heading": "Discussion / Limitations",
                            "evidence_quote": lim_txt,
                        }
                    )

    frequently_studied = [
        {"technique": k, "paper_count": v, "papers": tech_papers[k]}
        for k, v in tech_counter.most_common(8)
    ]
    datasets_used = [
        {"dataset": k, "paper_count": v, "papers": dataset_papers[k]}
        for k, v in dataset_counter.most_common(8)
    ]

    # Identify underexplored technique × dataset combinations
    top_techs = [t["technique"] for t in frequently_studied[:5]]
    top_datasets = [d["dataset"] for d in datasets_used[:4]]
    underexplored: List[Dict[str, Any]] = []
    for t in top_techs:
        for d in top_datasets:
            if (t, d) not in tested_pairs:
                underexplored.append(
                    {
                        "technique": t,
                        "dataset": d,
                        "rationale": f"{t} appears in {tech_counter[t]} paper(s) and {d} appears in {dataset_counter[d]} paper(s), but this pair was not jointly evaluated in your library.",
                    }
                )
    underexplored = underexplored[:8]

    # Synthesize clear Evidence vs Hypothesis directions
    directions: List[Dict[str, Any]] = []
    if common_limitations:
        sample_cites = list(dict.fromkeys(f"{c['paper_title']} (p. {c['page_number']})" for c in common_limitations[:3]))
        directions.append(
            {
                "title": "Domain Generalization Beyond Lab-Controlled Datasets",
                "evidence": [
                    f"{c['paper_title']} (p. {c['page_number']}): \"{c['evidence_quote']}\""
                    for c in common_limitations[:2]
                ],
                "hypothesis": "Evaluating cross-dataset domain adaptation (e.g., training on controlled datasets and validating on in-field captures with background clutter and varying illumination) can close the lab-to-field accuracy gap.",
                "supporting_papers": sample_cites,
            }
        )
    if underexplored:
        pair = underexplored[0]
        directions.append(
            {
                "title": f"Benchmarking {pair['technique']} on {pair['dataset']}",
                "evidence": [
                    f"{pair['technique']} is reported in: {', '.join(tech_papers.get(pair['technique'], [])[:2])}",
                    f"{pair['dataset']} is evaluated in: {', '.join(dataset_papers.get(pair['dataset'], [])[:2])}",
                ],
                "hypothesis": f"Conducting a controlled ablation pairing {pair['technique']} with {pair['dataset']} could establish whether its feature representations generalize under different class distributions.",
                "supporting_papers": list(dict.fromkeys(tech_papers.get(pair["technique"], []) + dataset_papers.get(pair["dataset"], [])))[:3],
            }
        )
    directions.append(
        {
            "title": "Lightweight Edge Deployment & Model Explainability",
            "evidence": [
                f"{p.title}: {', '.join(ins.get('future_scope', ['Not reported'])[:1])}"
                for p, ins in insights_by_paper[:3]
            ],
            "hypothesis": "Combining quantized/pruned architectures with Grad-CAM or attention-map verification could enable real-time mobile inference while preserving diagnostic interpretability.",
            "supporting_papers": [p.title for p, _ in insights_by_paper[:3]],
        }
    )

    result = {
        "paper_count": len(papers),
        "frequently_studied_techniques": frequently_studied,
        "datasets_used": datasets_used,
        "common_limitations": common_limitations[:10],
        "underexplored_combinations": underexplored,
        "proposed_research_directions": directions,
    }

    rec = GapAnalysis(
        project_id=project_id,
        paper_ids_json=[p.id for p in papers],
        result_json=result,
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)

    return {"id": rec.id, **result, "created_at": rec.created_at.isoformat() if rec.created_at else None}
