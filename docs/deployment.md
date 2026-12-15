# Cloud Deployment Guide — ResearchPilot AI

ResearchPilot AI separates its Next.js frontend (Vercel) from its FastAPI RAG backend (Render), backed by **PostgreSQL** and **Qdrant Cloud**.

---

## 1. Provision Qdrant Cloud (Vector Database)
1. Create a free cluster at [cloud.qdrant.io](https://cloud.qdrant.io).
2. Copy the cluster endpoint (`QDRANT_URL`, e.g. `https://xxxx.aws.cloud.qdrant.io:6333`) and API key (`QDRANT_API_KEY`).

---

## 2. Deploy Backend on Render (FastAPI + Managed PostgreSQL)
A Blueprint is included at [`render.yaml`](../render.yaml) along with [`backend/Dockerfile`](../backend/Dockerfile).

1. Connect your GitHub repository to **Render** as a Blueprint (`render.yaml`).
2. Render automatically provisions:
   - `researchpilot-db` (Managed PostgreSQL) and injects `DATABASE_URL`
   - `researchpilot-backend` (FastAPI web service)
3. Set the remaining secrets in Render Dashboard → Environment:
   - `QDRANT_MODE=remote`
   - `QDRANT_URL=<your-qdrant-cloud-url>`
   - `QDRANT_API_KEY=<your-qdrant-api-key>`
   - `GEMINI_API_KEY=<your-gemini-key>`
   - `CORS_ORIGINS=https://<your-frontend>.vercel.app`
4. Note: Render's `postgres://` URLs should use `postgresql+psycopg://` if SQLAlchemy requires the explicit driver (or set `DATABASE_URL` accordingly).

---

## 3. Deploy Frontend on Vercel (Next.js)
1. Import the repository in **Vercel** and set **Root Directory** to `frontend`.
2. Add Environment Variable:
   - `NEXT_PUBLIC_API_URL=https://<your-render-backend>.onrender.com`
3. Deploy — Next.js rewrites `/api/*` and direct upload/SSE calls automatically route to your Render backend.
