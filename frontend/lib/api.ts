export function getApiBase(): string {
  const raw = (process.env.NEXT_PUBLIC_API_URL || "").trim();
  if (!raw) return "";
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  return withScheme.replace(/\/+$/, "");
}

export function getApiUrl(path: string): string {
  const base = getApiBase();
  return base ? `${base}${path}` : path;
}

const API_BASE = getApiBase();

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: string;
  created_at?: string;
}

export function getStoredUser(): AuthUser | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem("rp_user");
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  } catch {
    return null;
  }
}

export function saveAuthSession(token: string, user: AuthUser) {
  if (typeof window === "undefined") return;
  localStorage.setItem("rp_token", token);
  localStorage.setItem("rp_user", JSON.stringify(user));
}

export function clearAuthSession() {
  if (typeof window === "undefined") return;
  localStorage.removeItem("rp_token");
  localStorage.removeItem("rp_user");
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = typeof window !== "undefined" ? localStorage.getItem("rp_token") : null;
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      ...(init?.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers || {}),
    },
  });
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const err = await res.json();
      msg = err.detail || err.message || msg;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  return res.json();
}

export const api = {
  health: () => request<{
    status: string;
    app: string;
    qdrant_mode: string;
    qdrant_vectors: number;
    embedding_backend: string;
    reranker_backend: string;
  }>("/api/health"),

  dashboard: () =>
    request<{
      stats: {
        papers_uploaded: number;
        questions_asked: number;
        comparisons_run: number;
        research_insights: number;
        reviews_generated: number;
        gap_analyses: number;
        vectors_indexed: number;
      };
      recent_papers: Array<{
        id: string;
        title: string;
        authors: string[];
        year?: number | null;
        venue: string;
        page_count: number;
        chunk_count: number;
        created_at?: string;
      }>;
      projects: Array<{ id: string; name: string; domain: string }>;
    }>("/api/dashboard"),

  listProjects: () => request<import("./types").Project[]>("/api/projects"),
  createProject: (data: { name: string; description?: string; domain?: string }) =>
    request<import("./types").Project>("/api/projects", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  listPapers: (projectId?: string) =>
    request<import("./types").Paper[]>(projectId ? `/api/papers?project_id=${projectId}` : "/api/papers"),

  getPaper: (paperId: string) => request<import("./types").Paper>(`/api/papers/${paperId}`),

  getPaperPage: (paperId: string, pageNumber: number) =>
    request<{
      paper_id: string;
      paper_title: string;
      page_count: number;
      page_number: number;
      text: string;
      pdf_url: string;
    }>(`/api/papers/${paperId}/pages/${pageNumber}`),

  uploadPapers: async (files: File[], projectId?: string) => {
    const fd = new FormData();
    files.forEach((f) => fd.append("files", f));
    if (projectId) fd.append("project_id", projectId);

    // Send large multipart PDFs directly to FastAPI when on localhost so Next.js rewrite proxy
    // does not truncate bodies (>10MB) or time out on multi-page PDF parsing.
    let uploadUrl = "/api/papers/upload";
    if (typeof window !== "undefined") {
      const base = getApiBase();
      if (base) {
        uploadUrl = `${base}/api/papers/upload`;
      } else if (
        window.location.hostname === "localhost" ||
        window.location.hostname === "127.0.0.1"
      ) {
        uploadUrl = `http://${window.location.hostname}:8000/api/papers/upload`;
      }
    }

    const res = await fetch(uploadUrl, { method: "POST", body: fd });
    if (!res.ok) {
      let msg = `Upload failed (${res.status})`;
      try {
        const err = await res.json();
        msg = err.detail || err.message || msg;
      } catch {
        // ignore
      }
      throw new Error(msg);
    }
    return res.json() as Promise<{
      uploaded: number;
      papers: import("./types").Paper[];
      errors?: string[];
    }>;
  },

  seedSamples: () =>
    request<{ project_id: string; seeded_count: number }>("/api/papers/seed-samples", {
      method: "POST",
    }),

  deletePaper: (paperId: string) =>
    request<{ deleted: boolean }>(`/api/papers/${paperId}`, { method: "DELETE" }),

  listSessions: () => request<import("./types").ChatSession[]>("/api/chat/sessions"),
  getSession: (id: string) => request<import("./types").ChatSession>(`/api/chat/sessions/${id}`),
  createSession: (data: { title?: string; paper_ids?: string[]; project_id?: string }) =>
    request<import("./types").ChatSession>("/api/chat/sessions", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  updateSession: (id: string, data: { title?: string; paper_ids?: string[] }) =>
    request<import("./types").ChatSession>(`/api/chat/sessions/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  deleteSession: (id: string) =>
    request<{ deleted: boolean }>(`/api/chat/sessions/${id}`, { method: "DELETE" }),

  quickAsk: (message: string, paperIds: string[] = []) =>
    request<{
      session_id: string;
      answer: string;
      citations: import("./types").Citation[];
      meta: import("./types").RetrievalMeta;
    }>("/api/chat/quick-ask", {
      method: "POST",
      body: JSON.stringify({ message, paper_ids: paperIds }),
    }),

  extractInsights: (paperId: string, force = false) =>
    request<import("./types").PaperInsights>(`/api/analysis/insights/${paperId}?force=${force}`, {
      method: "POST",
    }),
  listAllInsights: () => request<import("./types").PaperInsights[]>("/api/analysis/insights"),

  comparePapers: (paperIds: string[], title?: string) =>
    request<import("./types").ComparisonResult>("/api/analysis/compare", {
      method: "POST",
      body: JSON.stringify({ paper_ids: paperIds, title }),
    }),
  listComparisons: () => request<import("./types").ComparisonResult[]>("/api/analysis/comparisons"),

  generateLitReview: (topic: string, paperIds?: string[]) =>
    request<import("./types").LiteratureReviewResult>("/api/analysis/literature-review", {
      method: "POST",
      body: JSON.stringify({ topic, paper_ids: paperIds }),
    }),
  listLitReviews: () => request<import("./types").LiteratureReviewResult[]>("/api/analysis/literature-reviews"),

  exploreGaps: (paperIds?: string[]) =>
    request<import("./types").GapAnalysisResult>("/api/analysis/gaps", {
      method: "POST",
      body: JSON.stringify({ paper_ids: paperIds }),
    }),
  listGaps: () => request<import("./types").GapAnalysisResult[]>("/api/analysis/gaps"),

  runEvaluation: (paperIds?: string[], name?: string) =>
    request<import("./types").EvaluationRunResult>("/api/evaluation/run", {
      method: "POST",
      body: JSON.stringify({ paper_ids: paperIds, name }),
    }),
  listEvaluationRuns: () => request<import("./types").EvaluationRunResult[]>("/api/evaluation/runs"),

  getSettings: () =>
    request<{
      provider: string;
      gemini_model: string;
      gemini_api_key_set: boolean;
      gemini_api_key_masked: string;
      ollama_base_url: string;
      ollama_model: string;
      openai_model: string;
      openai_api_key_set: boolean;
      openai_api_key_masked: string;
      embedding_backend: string;
      reranker_backend: string;
      qdrant_vectors: number;
    }>("/api/settings"),
  updateSettings: (payload: Record<string, string>) =>
    request("/api/settings", { method: "PUT", body: JSON.stringify(payload) }),

  register: (data: { name: string; email: string; password: string; role?: string }) =>
    request<{ access_token: string; token_type: string; user: AuthUser }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  login: (data: { email: string; password: string }) =>
    request<{ access_token: string; token_type: string; user: AuthUser }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  demoLogin: () =>
    request<{ access_token: string; token_type: string; user: AuthUser }>("/api/auth/demo", {
      method: "POST",
    }),

  me: () => request<AuthUser>("/api/auth/me"),
};
