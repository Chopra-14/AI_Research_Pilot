from __future__ import annotations

import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, Text, JSON
from sqlalchemy.orm import relationship

from app.database.db import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def new_id() -> str:
    return str(uuid.uuid4())


class Project(Base):
    __tablename__ = "projects"

    id = Column(String(36), primary_key=True, default=new_id)
    name = Column(String(200), nullable=False)
    description = Column(Text, default="")
    domain = Column(String(120), default="General Research")
    created_at = Column(DateTime(timezone=True), default=utcnow)

    papers = relationship("Paper", back_populates="project", cascade="all, delete-orphan")


class Paper(Base):
    __tablename__ = "papers"

    id = Column(String(36), primary_key=True, default=new_id)
    project_id = Column(String(36), ForeignKey("projects.id", ondelete="SET NULL"), nullable=True)
    filename = Column(String(300), nullable=False)
    file_path = Column(String(500), nullable=False)
    title = Column(String(500), nullable=False)
    authors = Column(JSON, default=list)
    year = Column(Integer, nullable=True)
    abstract = Column(Text, default="")
    venue = Column(String(300), default="")
    page_count = Column(Integer, default=0)
    chunk_count = Column(Integer, default=0)
    status = Column(String(40), default="indexed")  # processing | indexed | failed
    insights_json = Column(JSON, nullable=True)
    pages_text_json = Column(JSON, default=list)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    project = relationship("Project", back_populates="papers")
    chunks = relationship("Chunk", back_populates="paper", cascade="all, delete-orphan")


class Chunk(Base):
    __tablename__ = "chunks"

    id = Column(String(36), primary_key=True, default=new_id)
    paper_id = Column(String(36), ForeignKey("papers.id", ondelete="CASCADE"), nullable=False, index=True)
    chunk_index = Column(Integer, nullable=False)
    page_number = Column(Integer, nullable=False, default=1)
    section_heading = Column(String(300), default="Body")
    content = Column(Text, nullable=False)
    contextual_header = Column(Text, default="")
    token_count = Column(Integer, default=0)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    paper = relationship("Paper", back_populates="chunks")


class ChatSession(Base):
    __tablename__ = "chat_sessions"

    id = Column(String(36), primary_key=True, default=new_id)
    project_id = Column(String(36), nullable=True)
    title = Column(String(300), default="New Research Session")
    paper_ids_json = Column(JSON, default=list)
    created_at = Column(DateTime(timezone=True), default=utcnow)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    messages = relationship(
        "ChatMessage",
        back_populates="session",
        cascade="all, delete-orphan",
        order_by="ChatMessage.created_at",
    )


class ChatMessage(Base):
    __tablename__ = "chat_messages"

    id = Column(String(36), primary_key=True, default=new_id)
    session_id = Column(String(36), ForeignKey("chat_sessions.id", ondelete="CASCADE"), nullable=False, index=True)
    role = Column(String(20), nullable=False)  # user | assistant
    content = Column(Text, nullable=False)
    rewritten_query = Column(Text, default="")
    citations_json = Column(JSON, default=list)
    retrieval_meta_json = Column(JSON, default=dict)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    session = relationship("ChatSession", back_populates="messages")


class ComparisonRecord(Base):
    __tablename__ = "comparison_records"

    id = Column(String(36), primary_key=True, default=new_id)
    title = Column(String(300), default="Paper Comparison")
    paper_ids_json = Column(JSON, default=list)
    matrix_json = Column(JSON, default=dict)
    summary = Column(Text, default="")
    created_at = Column(DateTime(timezone=True), default=utcnow)


class LiteratureReview(Base):
    __tablename__ = "literature_reviews"

    id = Column(String(36), primary_key=True, default=new_id)
    project_id = Column(String(36), nullable=True)
    topic = Column(String(400), nullable=False)
    paper_ids_json = Column(JSON, default=list)
    content_markdown = Column(Text, default="")
    citations_json = Column(JSON, default=list)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class GapAnalysis(Base):
    __tablename__ = "gap_analyses"

    id = Column(String(36), primary_key=True, default=new_id)
    project_id = Column(String(36), nullable=True)
    paper_ids_json = Column(JSON, default=list)
    result_json = Column(JSON, default=dict)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class EvaluationRun(Base):
    __tablename__ = "evaluation_runs"

    id = Column(String(36), primary_key=True, default=new_id)
    name = Column(String(200), default="RAG Evaluation")
    dataset_size = Column(Integer, default=0)
    results_json = Column(JSON, default=dict)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class AppSetting(Base):
    __tablename__ = "app_settings"

    key = Column(String(100), primary_key=True)
    value = Column(Text, default="")


class User(Base):
    __tablename__ = "users"

    id = Column(String(36), primary_key=True, default=new_id)
    name = Column(String(150), nullable=False)
    email = Column(String(255), nullable=False, unique=True, index=True)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(50), default="Researcher")
    created_at = Column(DateTime(timezone=True), default=utcnow)
