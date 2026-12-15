from __future__ import annotations

from typing import Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database.db import get_db
from app.database.models import Paper, Project

router = APIRouter(prefix="/api/projects", tags=["projects"])


class ProjectCreate(BaseModel):
    name: str
    description: str = ""
    domain: str = "General Research"


@router.get("")
def list_projects(db: Session = Depends(get_db)):
    projects = db.query(Project).order_by(Project.created_at.desc()).all()
    out = []
    for p in projects:
        count = db.query(Paper).filter(Paper.project_id == p.id).count()
        out.append(
            {
                "id": p.id,
                "name": p.name,
                "description": p.description,
                "domain": p.domain,
                "paper_count": count,
                "created_at": p.created_at.isoformat() if p.created_at else None,
            }
        )
    return out


@router.post("")
def create_project(payload: ProjectCreate, db: Session = Depends(get_db)):
    if not payload.name.strip():
        raise HTTPException(status_code=400, detail="Project name is required.")
    proj = Project(
        name=payload.name.strip(),
        description=payload.description.strip(),
        domain=payload.domain.strip() or "General Research",
    )
    db.add(proj)
    db.commit()
    db.refresh(proj)
    return {
        "id": proj.id,
        "name": proj.name,
        "description": proj.description,
        "domain": proj.domain,
        "paper_count": 0,
        "created_at": proj.created_at.isoformat() if proj.created_at else None,
    }


@router.delete("/{project_id}")
def delete_project(project_id: str, db: Session = Depends(get_db)):
    proj = db.query(Project).filter(Project.id == project_id).first()
    if not proj:
        raise HTTPException(status_code=404, detail="Project not found.")
    db.delete(proj)
    db.commit()
    return {"deleted": True, "id": project_id}
