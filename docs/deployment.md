# Cloud Deployment Guide — ResearchPilot AI (Vercel + Render Only)

You can deploy **ResearchPilot AI** using **only Vercel and Render** on their free tiers—no external Qdrant Cloud account required.

---

## 1. Deploy Backend on Render (FastAPI + Managed PostgreSQL + Local Qdrant)
A Blueprint is included at [`render.yaml`](../render.yaml). It uses `plan: free` and `QDRANT_MODE=local`, and automatically rehydrates Qdrant vectors from PostgreSQL if the container restarts.

1. Push your repo to GitHub.
2. Go to [dashboard.render.com](https://dashboard.render.com) → **New +** → **Blueprint** and select your repo.
3. Render creates `researchpilot-backend` + `researchpilot-db` (PostgreSQL).
4. *(Optional)* Add `GEMINI_API_KEY` in Render → Environment (or leave blank for Grounded Extractive mode).
5. Copy your live backend URL (e.g. `https://researchpilot-backend.onrender.com`).

*(Optional)* If you later want persistent remote vector storage, create a free cluster on [cloud.qdrant.io](https://cloud.qdrant.io) and set `QDRANT_MODE=remote`, `QDRANT_URL`, and `QDRANT_API_KEY` in Render.

---

## 2. Deploy Frontend on Vercel (Next.js)
1. Go to [vercel.com/new](https://vercel.com/new) and import the same GitHub repo.
2. Set **Root Directory** to `frontend`.
3. Add Environment Variable:
   - `NEXT_PUBLIC_API_URL` = `https://researchpilot-backend.onrender.com`
4. Click **Deploy**, then copy your Vercel URL (e.g. `https://researchpilot-ai.vercel.app`) into `CORS_ORIGINS` on Render.
