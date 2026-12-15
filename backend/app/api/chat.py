from __future__ import annotations

import json
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import PlainTextResponse, StreamingResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session, sessionmaker

from app.database.db import get_db
from app.database.models import ChatMessage, ChatSession
from app.generation.rag_pipeline import run_rag_query, stream_rag_query

router = APIRouter(prefix="/api/chat", tags=["chat"])


class SessionCreate(BaseModel):
    title: str = "New Research Session"
    project_id: Optional[str] = None
    paper_ids: List[str] = []


class SessionUpdate(BaseModel):
    title: Optional[str] = None
    paper_ids: Optional[List[str]] = None


class ChatAskRequest(BaseModel):
    message: str
    paper_ids: Optional[List[str]] = None
    mode: str = "hybrid_rerank"
    top_k: int = 6


class QuickAskRequest(BaseModel):
    message: str
    paper_ids: List[str] = []
    mode: str = "hybrid_rerank"


def _serialize_session(s: ChatSession, include_messages: bool = False) -> dict:
    data = {
        "id": s.id,
        "project_id": s.project_id,
        "title": s.title,
        "paper_ids": s.paper_ids_json or [],
        "message_count": len(s.messages),
        "created_at": s.created_at.isoformat() if s.created_at else None,
        "updated_at": s.updated_at.isoformat() if s.updated_at else None,
    }
    if include_messages:
        data["messages"] = [
            {
                "id": m.id,
                "role": m.role,
                "content": m.content,
                "rewritten_query": m.rewritten_query,
                "citations": m.citations_json or [],
                "retrieval_meta": m.retrieval_meta_json or {},
                "created_at": m.created_at.isoformat() if m.created_at else None,
            }
            for m in s.messages
        ]
    return data


@router.get("/sessions")
def list_sessions(db: Session = Depends(get_db)):
    sessions = db.query(ChatSession).order_by(ChatSession.updated_at.desc()).all()
    return [_serialize_session(s) for s in sessions]


@router.post("/sessions")
def create_session(payload: SessionCreate, db: Session = Depends(get_db)):
    session = ChatSession(
        title=payload.title.strip() or "New Research Session",
        project_id=payload.project_id,
        paper_ids_json=payload.paper_ids,
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return _serialize_session(session, include_messages=True)


@router.get("/sessions/{session_id}")
def get_session(session_id: str, db: Session = Depends(get_db)):
    session = db.query(ChatSession).filter(ChatSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Chat session not found.")
    return _serialize_session(session, include_messages=True)


@router.patch("/sessions/{session_id}")
def update_session(session_id: str, payload: SessionUpdate, db: Session = Depends(get_db)):
    session = db.query(ChatSession).filter(ChatSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Chat session not found.")
    if payload.title is not None:
        session.title = payload.title.strip() or session.title
    if payload.paper_ids is not None:
        session.paper_ids_json = payload.paper_ids
    db.add(session)
    db.commit()
    db.refresh(session)
    return _serialize_session(session, include_messages=True)


@router.delete("/sessions/{session_id}")
def delete_session(session_id: str, db: Session = Depends(get_db)):
    session = db.query(ChatSession).filter(ChatSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Chat session not found.")
    db.delete(session)
    db.commit()
    return {"deleted": True, "id": session_id}


@router.get("/sessions/{session_id}/export")
def export_session_markdown(session_id: str, db: Session = Depends(get_db)):
    session = db.query(ChatSession).filter(ChatSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Chat session not found.")
    lines = [f"# {session.title}\n", "*Exported from ResearchPilot AI*\n"]
    for m in session.messages:
        speaker = "Researcher" if m.role == "user" else "ResearchPilot AI"
        lines.append(f"## {speaker}\n\n{m.content}\n")
        if m.role == "assistant" and m.citations_json:
            lines.append("### Supporting Citations")
            for c in m.citations_json:
                lines.append(
                    f"- **[{c['index']}] {c['paper_title']}** (p. {c['page_number']}, *{c['section_heading']}*): "
                    f"\"{c['passage'][:260]}...\""
                )
            lines.append("")
    return PlainTextResponse("\n".join(lines), media_type="text/markdown")


@router.post("/sessions/{session_id}/message")
async def send_chat_message(session_id: str, payload: ChatAskRequest, db: Session = Depends(get_db)):
    session = db.query(ChatSession).filter(ChatSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Chat session not found.")
    if not payload.message.strip():
        raise HTTPException(status_code=400, detail="Message cannot be empty.")

    history = [{"role": m.role, "content": m.content} for m in session.messages]
    scoped_ids = payload.paper_ids if payload.paper_ids is not None else (session.paper_ids_json or None)
    if scoped_ids == []:
        scoped_ids = None

    user_msg = ChatMessage(session_id=session.id, role="user", content=payload.message.strip())
    db.add(user_msg)
    if session.title == "New Research Session" and not history:
        session.title = payload.message.strip()[:60]
    db.commit()

    rag_res = await run_rag_query(
        db=db,
        query=payload.message.strip(),
        chat_history=history,
        paper_ids=scoped_ids,
        mode=payload.mode,
        top_k=payload.top_k,
    )

    asst_msg = ChatMessage(
        session_id=session.id,
        role="assistant",
        content=rag_res["answer"],
        rewritten_query=rag_res["rewritten_query"],
        citations_json=rag_res["citations"],
        retrieval_meta_json=rag_res["meta"],
    )
    db.add(asst_msg)
    db.add(session)
    db.commit()
    db.refresh(asst_msg)

    return {
        "session_id": session.id,
        "session_title": session.title,
        "message": {
            "id": asst_msg.id,
            "role": "assistant",
            "content": asst_msg.content,
            "rewritten_query": asst_msg.rewritten_query,
            "citations": asst_msg.citations_json,
            "retrieval_meta": asst_msg.retrieval_meta_json,
            "created_at": asst_msg.created_at.isoformat() if asst_msg.created_at else None,
        },
    }


@router.post("/sessions/{session_id}/stream")
async def stream_chat_message(session_id: str, payload: ChatAskRequest, db: Session = Depends(get_db)):
    session = db.query(ChatSession).filter(ChatSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Chat session not found.")
    if not payload.message.strip():
        raise HTTPException(status_code=400, detail="Message cannot be empty.")

    history = [{"role": m.role, "content": m.content} for m in session.messages]
    scoped_ids = payload.paper_ids if payload.paper_ids is not None else (session.paper_ids_json or None)
    if scoped_ids == []:
        scoped_ids = None

    user_msg = ChatMessage(session_id=session.id, role="user", content=payload.message.strip())
    db.add(user_msg)
    if session.title == "New Research Session" and not history:
        session.title = payload.message.strip()[:60]
    db.commit()

    session_title = session.title
    session_id_val = session.id
    query_text = payload.message.strip()
    mode_val = payload.mode
    top_k_val = payload.top_k
    StreamSessionFactory = sessionmaker(autocommit=False, autoflush=False, bind=db.get_bind(), future=True)

    async def event_generator():
        stream_db = StreamSessionFactory()
        try:
            async for ev in stream_rag_query(
                db=stream_db,
                query=query_text,
                chat_history=history,
                paper_ids=scoped_ids,
                mode=mode_val,
                top_k=top_k_val,
            ):
                if ev["event"] == "done":
                    asst_msg = ChatMessage(
                        session_id=session_id_val,
                        role="assistant",
                        content=ev["answer"],
                        rewritten_query=ev["rewritten_query"],
                        citations_json=ev["citations"],
                        retrieval_meta_json=ev["meta"],
                    )
                    stream_db.add(asst_msg)
                    sess_obj = stream_db.query(ChatSession).filter(ChatSession.id == session_id_val).first()
                    if sess_obj:
                        sess_obj.title = session_title
                        stream_db.add(sess_obj)
                    stream_db.commit()
                    stream_db.refresh(asst_msg)
                    ev["message_id"] = asst_msg.id
                    ev["session_title"] = session_title
                yield f"data: {json.dumps(ev)}\n\n"
        except Exception as exc:
            stream_db.rollback()
            yield f"data: {json.dumps({'event': 'error', 'detail': str(exc)})}\n\n"
        finally:
            stream_db.close()

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.post("/quick-ask")
async def quick_ask(payload: QuickAskRequest, db: Session = Depends(get_db)):
    if not payload.message.strip():
        raise HTTPException(status_code=400, detail="Question cannot be empty.")
    session = ChatSession(
        title=payload.message.strip()[:60],
        paper_ids_json=payload.paper_ids,
    )
    db.add(session)
    db.commit()
    db.refresh(session)

    user_msg = ChatMessage(session_id=session.id, role="user", content=payload.message.strip())
    db.add(user_msg)
    db.commit()

    rag_res = await run_rag_query(
        db=db,
        query=payload.message.strip(),
        chat_history=[],
        paper_ids=payload.paper_ids or None,
        mode=payload.mode,
    )
    asst_msg = ChatMessage(
        session_id=session.id,
        role="assistant",
        content=rag_res["answer"],
        rewritten_query=rag_res["rewritten_query"],
        citations_json=rag_res["citations"],
        retrieval_meta_json=rag_res["meta"],
    )
    db.add(asst_msg)
    db.commit()

    return {
        "session_id": session.id,
        "answer": rag_res["answer"],
        "citations": rag_res["citations"],
        "meta": rag_res["meta"],
    }
