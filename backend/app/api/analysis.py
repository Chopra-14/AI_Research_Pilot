from __future__ import annotations

from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.agents.comparison import compare_papers
from app.agents.gap_explorer import explore_research_gaps
from app.agents.insights import extract_paper_insights
from app.agents.literature_review import generate_literature_review
from app.database.db import get_db
from app.database.models import ComparisonRecord, GapAnalysis, LiteratureReview, Paper

router = APIRouter(prefix="/api/analysis", tags=["analysis"])


class CompareRequest(BaseModel):
    paper_ids: List[str]
    title: Optional[str] = None


class LitReviewRequest(BaseModel):
    topic: str
    paper_ids: Optional[List[str]] = None
    project_id: Optional[str] = None


class GapRequest(BaseModel):
    paper_ids: Optional[List[str]] = None
    project_id: Optional[str] = None


@router.post("/insights/{paper_id}")
async def generate_insights(paper_id: str, force: bool = False, db: Session = Depends(get_db)):
    paper = db.query(Paper).filter(Paper.id == paper_id).first()
    if not paper:
        raise HTTPException(status_code=404, detail="Paper not found.")
    return await extract_paper_insights(db, paper, force=force)


@router.get("/insights")
async def list_all_insights(db: Session = Depends(get_db)):
    papers = db.query(Paper).order_by(Paper.created_at.desc()).all()
    results = []
    for p in papers:
        ins = p.insights_json or await extract_paper_insights(db, p)
        results.append(ins)
    return results


@router.post("/compare")
async def run_comparison(payload: CompareRequest, db: Session = Depends(get_db)):
    try:
        return await compare_papers(db=db, paper_ids=payload.paper_ids, title=payload.title)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/comparisons")
def list_comparisons(db: Session = Depends(get_db)):
    recs = db.query(ComparisonRecord).order_by(ComparisonRecord.created_at.desc()).all()
    return [
        {
            "id": r.id,
            "title": r.title,
            "paper_ids": r.paper_ids_json,
            "matrix": r.matrix_json,
            "summary": r.summary,
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in recs
    ]


@router.post("/literature-review")
async def create_literature_review(payload: LitReviewRequest, db: Session = Depends(get_db)):
    if not payload.topic.strip():
        raise HTTPException(status_code=400, detail="Topic is required.")
    try:
        return await generate_literature_review(
            db=db,
            topic=payload.topic.strip(),
            paper_ids=payload.paper_ids or None,
            project_id=payload.project_id,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/literature-reviews")
def list_literature_reviews(db: Session = Depends(get_db)):
    recs = db.query(LiteratureReview).order_by(LiteratureReview.created_at.desc()).all()
    return [
        {
            "id": r.id,
            "topic": r.topic,
            "paper_ids": r.paper_ids_json,
            "content_markdown": r.content_markdown,
            "citations": r.citations_json,
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in recs
    ]


@router.post("/gaps")
async def run_gap_explorer(payload: GapRequest, db: Session = Depends(get_db)):
    try:
        return await explore_research_gaps(
            db=db,
            paper_ids=payload.paper_ids or None,
            project_id=payload.project_id,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/gaps")
def list_gap_analyses(db: Session = Depends(get_db)):
    recs = db.query(GapAnalysis).order_by(GapAnalysis.created_at.desc()).all()
    return [
        {
            "id": r.id,
            "paper_ids": r.paper_ids_json,
            **(r.result_json or {}),
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in recs
    ]
