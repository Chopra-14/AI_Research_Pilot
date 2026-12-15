from __future__ import annotations

import asyncio
import os
import sys
from pathlib import Path

os.environ["ENV"] = "test"
os.environ["QDRANT_MODE"] = "memory"

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import httpx  # noqa: E402
from sqlalchemy import create_engine  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402
from sqlalchemy.pool import StaticPool  # noqa: E402

from app.database.db import Base, get_db  # noqa: E402
from app.main import app  # noqa: E402


TEST_ENGINE = create_engine(
    "sqlite://",
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=TEST_ENGINE)
Base.metadata.create_all(bind=TEST_ENGINE)


def override_get_db():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[get_db] = override_get_db


def test_end_to_end_research_pilot_workflow():
    async def _run():
        async with httpx.AsyncClient(app=app, base_url="http://test") as client:
            # 1. Health check & Auth (Register / Login / Demo / Me)
            r = await client.get("/api/health")
            assert r.status_code == 200
            assert r.json()["status"] == "ok"

            reg = await client.post(
                "/api/auth/register",
                json={
                    "name": "Priya Researcher",
                    "email": "priya@lab.edu",
                    "password": "secret123",
                },
            )
            assert reg.status_code == 200
            token = reg.json()["access_token"]

            me = await client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
            assert me.status_code == 200
            assert me.json()["email"] == "priya@lab.edu"

            login_resp = await client.post(
                "/api/auth/login",
                json={"email": "priya@lab.edu", "password": "secret123"},
            )
            assert login_resp.status_code == 200

            demo_resp = await client.post("/api/auth/demo")
            assert demo_resp.status_code == 200

            # 2. Seed 4 realistic sample PDFs (PyMuPDF render + parse + chunk + Qdrant index)
            r = await client.post("/api/papers/seed-samples")
            assert r.status_code == 200
            seeded = r.json()
            assert seeded["seeded_count"] == 4

            # 2b. Multi-PDF multipart upload endpoint
            import pymupdf as fitz
            pdf_bytes_list = []
            for idx in (1, 2):
                doc = fitz.open()
                page = doc.new_page()
                page.insert_text((72, 72), f"Carbon Footprinting Study {idx}\n\nAbstract\nEmission factor analysis {idx}.")
                pdf_bytes_list.append((f"study_{idx}.pdf", doc.tobytes(), "application/pdf"))
                doc.close()

            up_resp = await client.post(
                "/api/papers/upload",
                files=[("files", item) for item in pdf_bytes_list],
            )
            assert up_resp.status_code == 200
            up_data = up_resp.json()
            assert up_data["uploaded"] == 2
            for p in up_data["papers"]:
                await client.delete(f"/api/papers/{p['id']}")

            # 3. List papers & inspect PDF page + binary serving
            papers_resp = await client.get("/api/papers")
            assert papers_resp.status_code == 200
            papers = papers_resp.json()
            assert len(papers) == 4
            paper_ids = [p["id"] for p in papers]

            page_resp = await client.get(f"/api/papers/{paper_ids[0]}/pages/1")
            assert page_resp.status_code == 200
            assert len(page_resp.json()["text"]) > 50

            pdf_resp = await client.get(f"/api/papers/{paper_ids[0]}/file")
            assert pdf_resp.status_code == 200
            assert pdf_resp.headers["content-type"] == "application/pdf"

            # 4. Create chat session & ask multi-doc + follow-up question
            sess = (await client.post("/api/chat/sessions", json={"title": "Crop Disease Study"})).json()
            sid = sess["id"]

            q1 = await client.post(
                f"/api/chat/sessions/{sid}/message",
                json={
                    "message": "What CNN and Vision Transformer models are used for crop disease detection?",
                    "mode": "hybrid_rerank",
                },
            )
            assert q1.status_code == 200
            msg1 = q1.json()["message"]
            assert len(msg1["citations"]) > 0
            assert msg1["retrieval_meta"]["retrieval_mode"] == "hybrid_rerank"

            # Follow-up question testing conversational query rewriting
            q2 = await client.post(
                f"/api/chat/sessions/{sid}/message",
                json={"message": "What limitations do they report in field conditions?"},
            )
            assert q2.status_code == 200
            msg2 = q2.json()["message"]
            assert "Context:" in msg2["rewritten_query"]
            assert len(msg2["citations"]) > 0

            # Streaming SSE chat endpoint
            stream_events = []
            async with client.stream(
                "POST",
                f"/api/chat/sessions/{sid}/stream",
                json={"message": "Summarize the datasets used.", "mode": "hybrid_rerank"},
            ) as sresp:
                assert sresp.status_code == 200
                async for line in sresp.aiter_lines():
                    if line.startswith("data:"):
                        import json as _json
                        stream_events.append(_json.loads(line[5:].strip()))
            assert any(e.get("event") == "metadata" for e in stream_events)
            assert any(e.get("event") == "token" for e in stream_events)
            done_events = [e for e in stream_events if e.get("event") == "done"]
            assert len(done_events) == 1
            assert done_events[0].get("message_id")

            # 5. Paper Comparison Matrix
            cmp_resp = await client.post("/api/analysis/compare", json={"paper_ids": paper_ids[:3]})
            assert cmp_resp.status_code == 200
            cmp_data = cmp_resp.json()
            assert len(cmp_data["matrix"]["columns"]) == 3
            assert len(cmp_data["matrix"]["rows"]) >= 5

            # 6. Literature Review Generator
            lit_resp = await client.post(
                "/api/analysis/literature-review",
                json={
                    "topic": "Machine Learning Approaches for Crop Disease Detection",
                    "paper_ids": paper_ids,
                },
            )
            assert lit_resp.status_code == 200
            assert "Literature Review" in lit_resp.json()["content_markdown"]
            assert len(lit_resp.json()["citations"]) > 0

            # 7. Evidence-Based Research Gap Explorer
            gap_resp = await client.post("/api/analysis/gaps", json={"paper_ids": paper_ids})
            assert gap_resp.status_code == 200
            gap_data = gap_resp.json()
            assert len(gap_data["common_limitations"]) > 0
            assert len(gap_data["proposed_research_directions"]) > 0

            # 8. RAG Evaluation (Experiment A vs B vs C)
            eval_resp = await client.post("/api/evaluation/run", json={"paper_ids": paper_ids})
            assert eval_resp.status_code == 200
            exps = eval_resp.json()["experiments"]
            assert [e["experiment"] for e in exps] == ["A", "B", "C"]

    asyncio.run(_run())
