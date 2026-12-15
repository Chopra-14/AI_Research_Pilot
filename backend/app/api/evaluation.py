from __future__ import annotations

from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database.db import get_db
from app.database.models import EvaluationRun
from app.evaluation.evaluator import run_rag_evaluation

router = APIRouter(prefix="/api/evaluation", tags=["evaluation"])


class EvalRunRequest(BaseModel):
    name: str = "Retrieval Benchmark (A vs B vs C)"
    paper_ids: Optional[List[str]] = None
    custom_questions: Optional[List[Dict[str, Any]]] = None


@router.post("/run")
async def trigger_evaluation(payload: EvalRunRequest, db: Session = Depends(get_db)):
    try:
        return await run_rag_evaluation(
            db=db,
            paper_ids=payload.paper_ids or None,
            custom_questions=payload.custom_questions,
            name=payload.name,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/runs")
def list_evaluation_runs(db: Session = Depends(get_db)):
    runs = db.query(EvaluationRun).order_by(EvaluationRun.created_at.desc()).all()
    return [
        {
            "id": r.id,
            "name": r.name,
            "dataset_size": r.dataset_size,
            **(r.results_json or {}),
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in runs
    ]
