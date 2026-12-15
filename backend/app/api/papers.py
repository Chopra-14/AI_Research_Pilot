from __future__ import annotations

import os
import shutil
import uuid
from pathlib import Path
from typing import List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.config import settings
from app.database.db import get_db
from app.database.models import Chunk, Paper
from app.retrieval.vector_store import get_vector_store
from app.services.ingestion_service import ingest_pdf_file
from app.services.sample_papers import seed_sample_papers

router = APIRouter(prefix="/api/papers", tags=["papers"])


def _serialize_paper(p: Paper, include_pages: bool = False) -> dict:
    data = {
        "id": p.id,
        "project_id": p.project_id,
        "filename": p.filename,
        "title": p.title,
        "authors": p.authors or [],
        "year": p.year,
        "abstract": p.abstract or "",
        "venue": p.venue or "",
        "page_count": p.page_count,
        "chunk_count": p.chunk_count,
        "status": p.status,
        "has_insights": bool(p.insights_json),
        "insights": p.insights_json,
        "created_at": p.created_at.isoformat() if p.created_at else None,
    }
    if include_pages:
        data["pages"] = p.pages_text_json or []
    return data


@router.get("")
def list_papers(project_id: Optional[str] = None, db: Session = Depends(get_db)):
    q = db.query(Paper).order_by(Paper.created_at.desc())
    if project_id:
        q = q.filter(Paper.project_id == project_id)
    papers = q.all()
    return [_serialize_paper(p) for p in papers]


@router.post("/upload")
def upload_papers(
    files: List[UploadFile] = File(...),
    project_id: Optional[str] = Form(default=None),
    db: Session = Depends(get_db),
):
    upload_dir = Path(settings.UPLOAD_DIR)
    upload_dir.mkdir(parents=True, exist_ok=True)
    results = []
    errors = []

    for f in files:
        fname = Path(f.filename or "document.pdf").name
        if not f.filename or not f.filename.lower().endswith(".pdf"):
            errors.append(f"{fname}: Only PDF files are supported.")
            continue

        safe_name = f"{uuid.uuid4().hex[:8]}_{fname}"
        dest = upload_dir / safe_name
        try:
            with dest.open("wb") as buf:
                shutil.copyfileobj(f.file, buf)
        finally:
            try:
                f.file.close()
            except Exception:
                pass

        try:
            paper = ingest_pdf_file(
                db=db,
                file_path=dest,
                filename=fname,
                project_id=project_id or None,
            )
            results.append(_serialize_paper(paper))
        except Exception as exc:
            db.rollback()
            if dest.exists():
                dest.unlink(missing_ok=True)
            errors.append(f"{fname}: {exc}")

    if not results and errors:
        raise HTTPException(status_code=500, detail=" | ".join(errors))

    return {"uploaded": len(results), "papers": results, "errors": errors}


@router.post("/seed-samples")
def seed_samples(db: Session = Depends(get_db)):
    res = seed_sample_papers(db)
    return res


@router.get("/{paper_id}")
def get_paper(paper_id: str, db: Session = Depends(get_db)):
    paper = db.query(Paper).filter(Paper.id == paper_id).first()
    if not paper:
        raise HTTPException(status_code=404, detail="Paper not found.")
    chunks = (
        db.query(Chunk)
        .filter(Chunk.paper_id == paper_id)
        .order_by(Chunk.chunk_index.asc())
        .all()
    )
    out = _serialize_paper(paper, include_pages=True)
    out["chunks"] = [
        {
            "id": c.id,
            "chunk_index": c.chunk_index,
            "page_number": c.page_number,
            "section_heading": c.section_heading,
            "content": c.content,
            "token_count": c.token_count,
        }
        for c in chunks
    ]
    return out


@router.get("/{paper_id}/pages/{page_number}")
def get_paper_page(paper_id: str, page_number: int, db: Session = Depends(get_db)):
    paper = db.query(Paper).filter(Paper.id == paper_id).first()
    if not paper:
        raise HTTPException(status_code=404, detail="Paper not found.")
    pages = paper.pages_text_json or []
    match = next((p for p in pages if int(p.get("page", 0)) == page_number), None)
    if not match:
        raise HTTPException(status_code=404, detail=f"Page {page_number} not found.")
    return {
        "paper_id": paper.id,
        "paper_title": paper.title,
        "page_count": paper.page_count,
        "page_number": page_number,
        "text": match.get("text", ""),
        "pdf_url": f"/api/papers/{paper.id}/file#page={page_number}",
    }


@router.get("/{paper_id}/file")
def download_paper_file(paper_id: str, db: Session = Depends(get_db)):
    paper = db.query(Paper).filter(Paper.id == paper_id).first()
    if not paper or not os.path.exists(paper.file_path):
        raise HTTPException(status_code=404, detail="PDF file not found.")
    return FileResponse(
        path=paper.file_path,
        media_type="application/pdf",
        filename=paper.filename,
        headers={"Content-Disposition": f'inline; filename="{paper.filename}"'},
    )


@router.delete("/{paper_id}")
def delete_paper(paper_id: str, db: Session = Depends(get_db)):
    paper = db.query(Paper).filter(Paper.id == paper_id).first()
    if not paper:
        raise HTTPException(status_code=404, detail="Paper not found.")
    try:
        get_vector_store().delete_paper(paper_id)
    except Exception:
        pass
    if paper.file_path and os.path.exists(paper.file_path):
        try:
            os.remove(paper.file_path)
        except OSError:
            pass
    db.delete(paper)
    db.commit()
    return {"deleted": True, "id": paper_id}
