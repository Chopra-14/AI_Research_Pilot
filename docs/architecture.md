# ResearchPilot AI — System Architecture

## 1. Ingestion & Indexing (`backend/app/ingestion/`)
- **`pdf_parser.py`**: Uses PyMuPDF (`pymupdf`) `get_text("dict")` to extract page-by-page text blocks along with font sizes and bold flags, detecting academic section headings (`Abstract`, `1. Introduction`, `2. Methodology`, `Results`, `Limitations`, `Future Work`).
- **`metadata.py`**: Extracts paper title, authors, publication year, abstract, and venue/journal hints.
- **`chunking.py`**: Splits text within section boundaries using sentence-aligned sliding windows (~240 words, 45-word overlap), preserving exact `page_number` and `section_heading`, and enriches each chunk with a `contextual_header`: `[Paper: Title (Year) | Section: Heading | Page N]`.
- **`vector_store.py`**: Stores 384-d embeddings and structured payloads in Qdrant (`local`, `remote`, or `memory`).

## 2. Retrieval & Ranking (`backend/app/retrieval/`)
- **`query_rewriter.py`**: Resolves conversational pronouns (`it`, `they`, `these algorithms`) from recent turns, classifies query intent (`comparison`, `research_gap`, `explain_simply`, `summarization`, `multi_hop`, `research_qa`), and expands academic terms.
- **`semantic_search.py`**: Dense cosine similarity search via Qdrant with optional `paper_id` payload filters.
- **`bm25_search.py`**: Exact lexical retrieval via `BM25Okapi` preserving technical acronyms (`CNN`, `ViT`, `F1-score`, `ResNet-50`).
- **`hybrid_search.py`**: Combines dense and BM25 rankings using weighted **Reciprocal Rank Fusion (RRF)** (`k = 60`).
- **`reranker.py`**: Promotes top passages using `CrossEncoder` (when locally cached) or a deterministic query-passage interaction scorer combining RRF prior, term coverage, bigram overlap, exact technical token matches, and section priors.

## 3. Generation & Agents (`backend/app/generation/`, `backend/app/agents/`)
- **`contextual_compression.py`**: Selects highest-signal sentences per passage before LLM prompting while keeping full passages intact for the Citation Verification drawer.
- **`llm_client.py`**: Unified interface for **Google Gemini API**, **Ollama**, **OpenAI**, and a deterministic **Grounded Extractive** synthesizer when no external key is configured.
- **`evaluation/evaluator.py`**: Runs controlled A/B/C experiments comparing Dense Vector Search, Hybrid Search (RRF), and Hybrid + Reranking.
