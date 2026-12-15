# ResearchPilot AI

> **An Advanced Multi-Document RAG Research Intelligence Platform**

ResearchPilot AI enables researchers and students to upload multiple academic PDFs, query across their research library with hybrid semantic + BM25 retrieval and reranking, inspect page-level citations and PDF previews, compare methodologies side-by-side, generate literature reviews, explore evidence-based research gaps, and quantitatively evaluate RAG configurations.

---

## Architecture Highlights

### A. Document Ingestion Pipeline
`PDF Upload (PyMuPDF)` → `Metadata Extraction (Title, Authors, Year, Venue, Abstract)` → `Structure-Aware Section Chunking` → `Contextual Enrichment Headers` → `Embeddings (BAAI/bge-small-en-v1.5 / 384-d fallback)` → `Qdrant Vector Database`

### B. Advanced Retrieval & Generation Pipeline
`User Query + Chat History` → `Query Analysis & Conversational Rewriting` → `Hybrid Retrieval (Qdrant Dense + BM25Okapi)` → `Reciprocal Rank Fusion (RRF)` → `Cross-Encoder / Interaction Reranking` → `Contextual Compression` → `LLM Answer (Gemini / Ollama / OpenAI / Grounded Extractive)` → `Verifiable Page Citations`

---

## Key Features

1. **AI Research Chatbot (`/research-chat`)**: Multi-PDF conversational RAG with persistent sessions, document scope selection, real-time SSE streaming, rewritten-query transparency, suggested follow-ups, Markdown export, and clickable citation cards.
2. **Citation Verification & PDF Evidence Drawer**: Every `[1]`, `[2]` citation opens the supporting passage, dense/BM25/RRF/rerank telemetry scores, full extracted page text, and embedded PDF page viewer (`#page=N`).
3. **Research Library (`/library`)**: Multi-PDF drag-and-drop upload, project grouping, structure-aware chunk inspection, and one-click **Load Sample Crop Papers** (4 realistic multi-page academic PDFs).
4. **Paper Comparison Matrix (`/compare`)**: Side-by-side comparison across Algorithm/Model, Dataset, Evaluation Metrics, Reported Results, Objectives, Limitations, and Future Scope (marking missing fields as `Not reported`), plus CSV export.
5. **Evidence-Based Research Gap Explorer (`/gap-explorer`)**: Mines frequently studied techniques, evaluated datasets, author-reported limitations, underexplored method × dataset combinations, and proposed directions separating **Supporting Evidence** from **Research Hypotheses**.
6. **Literature Review Generator (`/literature-review`)**: Synthesizes multi-section literature review drafts with traceable citations and Markdown download.
7. **Paper Insights (`/insights`)**: Structured extraction per paper with evidence traceability.
8. **RAG Evaluation (`/evaluation`)**: Benchmarks **Experiment A (Basic Vector Search)** vs. **Experiment B (Hybrid Dense + BM25 + RRF)** vs. **Experiment C (Hybrid + Reranking)** across Context Precision, Context Recall, Faithfulness, Answer Relevancy, Citation Accuracy, and Latency.

---

## Quick Start

### 1. Backend (FastAPI + Qdrant + PyMuPDF)
```bash
cd backend
# Create venv & install requirements (or use the configured backend/.venv)
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt

# Copy .env.example to .env and optionally add GEMINI_API_KEY
copy .env.example .env

# Run FastAPI server
uvicorn app.main:app --reload --port 8000
```

### 2. Frontend (Next.js + Tailwind CSS)
```bash
cd frontend
npm install
npm run dev
```

Open **http://localhost:3000** in your browser.

### 3. Optional Production Databases (Docker)
```bash
docker compose up -d
```
Update `backend/.env` with `QDRANT_MODE=remote` and `DATABASE_URL=postgresql+psycopg://postgres:postgres@localhost:5432/researchpilot`.

---

## Running Tests
```bash
backend\.venv\Scripts\python.exe -m pytest -p no:langsmith -p no:anyio backend\tests\test_rag_pipeline.py -v
```
