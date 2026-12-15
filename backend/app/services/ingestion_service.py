from __future__ import annotations

import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from app.database.models import Chunk, Paper
from app.embeddings.embedder import get_embedder
from app.ingestion.chunking import build_structure_aware_chunks
from app.ingestion.metadata import extract_metadata
from app.ingestion.pdf_parser import parse_pdf
from app.retrieval.vector_store import get_vector_store


def ingest_pdf_file(
    db: Session,
    file_path: Path,
    filename: str,
    project_id: Optional[str] = None,
    override_metadata: Optional[Dict[str, Any]] = None,
) -> Paper:
    """
    Full document ingestion pipeline:
    PDF -> PyMuPDF Extraction -> Metadata Extraction -> Structure-Aware Chunking ->
    Contextual Enrichment -> Embedding Generation -> Qdrant Vector Store + SQL DB.
    """
    parsed = parse_pdf(file_path)
    meta = extract_metadata(parsed, filename=filename)
    if override_metadata:
        for k, v in override_metadata.items():
            if v:
                meta[k] = v

    paper_id = str(uuid.uuid4())
    pages_payload = [{"page": p.page_number, "text": p.text} for p in parsed.pages]

    paper = Paper(
        id=paper_id,
        project_id=project_id,
        filename=filename,
        file_path=str(file_path),
        title=meta["title"],
        authors=meta["authors"],
        year=meta["year"],
        abstract=meta["abstract"],
        venue=meta["venue"],
        page_count=parsed.page_count,
        chunk_count=0,
        status="processing",
        pages_text_json=pages_payload,
    )
    db.add(paper)
    db.commit()
    db.refresh(paper)

    try:
        doc_chunks = build_structure_aware_chunks(
            parsed=parsed,
            paper_title=paper.title,
            paper_year=paper.year,
        )

        if doc_chunks:
            embedder = get_embedder()
            texts_to_embed = [f"{c.contextual_header}\n{c.content}" for c in doc_chunks]
            vectors = embedder.embed_texts(texts_to_embed, is_query=False)

            qdrant_items: List[Dict[str, Any]] = []
            db_chunks: List[Chunk] = []

            for c, vec in zip(doc_chunks, vectors):
                db_chunks.append(
                    Chunk(
                        id=c.id,
                        paper_id=paper.id,
                        chunk_index=c.chunk_index,
                        page_number=c.page_number,
                        section_heading=c.section_heading,
                        content=c.content,
                        contextual_header=c.contextual_header,
                        token_count=c.token_count,
                    )
                )
                qdrant_items.append(
                    {
                        "id": c.id,
                        "vector": vec,
                        "payload": {
                            "paper_id": paper.id,
                            "paper_title": paper.title,
                            "paper_year": paper.year,
                            "authors": paper.authors,
                            "chunk_index": c.chunk_index,
                            "page_number": c.page_number,
                            "section_heading": c.section_heading,
                            "content": c.content,
                            "contextual_header": c.contextual_header,
                        },
                    }
                )

            db.add_all(db_chunks)
            store = get_vector_store()
            store.upsert_chunks(qdrant_items)

        paper.chunk_count = len(doc_chunks)
        paper.status = "indexed"
        db.add(paper)
        db.commit()
        db.refresh(paper)
        return paper
    except Exception:
        db.rollback()
        try:
            get_vector_store().delete_paper(paper_id)
        except Exception:
            pass
        orphan = db.query(Paper).filter(Paper.id == paper_id).first()
        if orphan:
            db.delete(orphan)
            db.commit()
        raise
