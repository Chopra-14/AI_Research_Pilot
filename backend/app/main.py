from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

from app.api import analysis, auth, chat, evaluation, papers, projects, settings_api
from app.config import settings
from app.database.db import SessionLocal, get_db, init_db
from app.database.models import (
    ChatMessage,
    Chunk,
    ComparisonRecord,
    GapAnalysis,
    LiteratureReview,
    Paper,
    Project,
)
from app.embeddings.embedder import get_embedder
from app.retrieval.reranker import get_reranker
from app.retrieval.vector_store import get_vector_store


def _rehydrate_qdrant_if_empty():
    store = get_vector_store()
    if store.count() > 0:
        return
    db = SessionLocal()
    try:
        rows = db.query(Chunk, Paper).join(Paper, Chunk.paper_id == Paper.id).all()
        if not rows:
            return
        embedder = get_embedder()
        texts = [f"{c.contextual_header}\n{c.content}" for c, _ in rows]
        vectors = embedder.embed_texts(texts, is_query=False)
        items = [
            {
                "id": c.id,
                "vector": vec,
                "payload": {
                    "paper_id": p.id,
                    "paper_title": p.title,
                    "paper_year": p.year,
                    "authors": p.authors or [],
                    "chunk_index": c.chunk_index,
                    "page_number": c.page_number,
                    "section_heading": c.section_heading,
                    "content": c.content,
                    "contextual_header": c.contextual_header,
                },
            }
            for (c, p), vec in zip(rows, vectors)
        ]
        store.upsert_chunks(items)
    finally:
        db.close()


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    _rehydrate_qdrant_if_empty()
    yield


app = FastAPI(
    title=settings.APP_NAME,
    description="Advanced Multi-Document RAG Research Intelligence Platform",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list + ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(projects.router)
app.include_router(papers.router)
app.include_router(chat.router)
app.include_router(analysis.router)
app.include_router(evaluation.router)
app.include_router(settings_api.router)


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "app": settings.APP_NAME,
        "qdrant_mode": settings.QDRANT_MODE,
        "qdrant_vectors": get_vector_store().count(),
        "embedding_backend": get_embedder().backend_name,
        "reranker_backend": get_reranker().backend_name,
    }


@app.get("/api/dashboard")
def dashboard_overview(db: Session = Depends(get_db)):
    paper_count = db.query(Paper).count()
    question_count = db.query(ChatMessage).filter(ChatMessage.role == "user").count()
    comparison_count = db.query(ComparisonRecord).count()
    insights_count = db.query(Paper).filter(Paper.insights_json.isnot(None)).count()
    review_count = db.query(LiteratureReview).count()
    gap_count = db.query(GapAnalysis).count()

    recent_papers = db.query(Paper).order_by(Paper.created_at.desc()).limit(6).all()
    all_projects = db.query(Project).order_by(Project.created_at.desc()).all()

    return {
        "stats": {
            "papers_uploaded": paper_count,
            "questions_asked": question_count,
            "comparisons_run": comparison_count,
            "research_insights": insights_count + gap_count + review_count,
            "reviews_generated": review_count,
            "gap_analyses": gap_count,
            "vectors_indexed": get_vector_store().count(),
        },
        "recent_papers": [
            {
                "id": p.id,
                "title": p.title,
                "authors": p.authors or [],
                "year": p.year,
                "venue": p.venue or "",
                "page_count": p.page_count,
                "chunk_count": p.chunk_count,
                "created_at": p.created_at.isoformat() if p.created_at else None,
            }
            for p in recent_papers
        ],
        "projects": [
            {
                "id": proj.id,
                "name": proj.name,
                "domain": proj.domain,
            }
            for proj in all_projects
        ],
    }
