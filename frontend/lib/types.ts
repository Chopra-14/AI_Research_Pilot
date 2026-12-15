export interface Project {
  id: string;
  name: string;
  description: string;
  domain: string;
  paper_count?: number;
  created_at?: string;
}

export interface PaperInsights {
  paper_id: string;
  title: string;
  year?: number | null;
  objectives: string[];
  algorithms: string[];
  datasets: string[];
  evaluation_metrics: string[];
  reported_results: string;
  key_findings: string[];
  limitations: string[];
  future_scope: string[];
  evidence?: Record<string, Array<{ text: string; page_number: number; section_heading: string }>>;
}

export interface Paper {
  id: string;
  project_id?: string | null;
  filename: string;
  title: string;
  authors: string[];
  year?: number | null;
  abstract: string;
  venue: string;
  page_count: number;
  chunk_count: number;
  status: string;
  has_insights?: boolean;
  insights?: PaperInsights | null;
  created_at?: string;
  pages?: Array<{ page: number; text: string }>;
}

export interface Citation {
  index: number;
  chunk_id: string;
  paper_id: string;
  paper_title: string;
  paper_year?: number | null;
  page_number: number;
  section_heading: string;
  passage: string;
  compressed_snippet?: string;
  dense_score?: number | null;
  bm25_score?: number | null;
  rrf_score?: number | null;
  rerank_score?: number | null;
}

export interface RetrievalMeta {
  retrieval_mode?: string;
  dense_candidates?: number;
  bm25_candidates?: number;
  final_passages?: number;
  retrieval_latency_ms?: number;
  total_latency_ms?: number;
  llm_provider?: string;
  intent?: string;
  was_rewritten?: boolean;
  suggested_followups?: string[];
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  rewritten_query?: string;
  citations: Citation[];
  retrieval_meta?: RetrievalMeta;
  created_at?: string;
}

export interface ChatSession {
  id: string;
  project_id?: string | null;
  title: string;
  paper_ids: string[];
  message_count?: number;
  messages?: ChatMessage[];
  created_at?: string;
  updated_at?: string;
}

export interface ComparisonResult {
  id: string;
  title: string;
  paper_ids: string[];
  matrix: {
    columns: Array<{ paper_id: string; title: string; year?: number | null; authors: string[] }>;
    rows: Array<{ dimension: string; key: string; values: Record<string, string> }>;
  };
  summary: string;
  created_at?: string;
}

export interface LiteratureReviewResult {
  id: string;
  topic: string;
  paper_ids: string[];
  content_markdown: string;
  citations: Citation[];
  created_at?: string;
}

export interface GapAnalysisResult {
  id: string;
  paper_count: number;
  frequently_studied_techniques: Array<{ technique: string; paper_count: number; papers: string[] }>;
  datasets_used: Array<{ dataset: string; paper_count: number; papers: string[] }>;
  common_limitations: Array<{
    paper_id: string;
    paper_title: string;
    page_number: number;
    section_heading: string;
    evidence_quote: string;
  }>;
  underexplored_combinations: Array<{ technique: string; dataset: string; rationale: string }>;
  proposed_research_directions: Array<{
    title: string;
    evidence: string[];
    hypothesis: string;
    supporting_papers: string[];
  }>;
  created_at?: string;
}

export interface EvaluationRunResult {
  id: string;
  name: string;
  dataset_size: number;
  experiments: Array<{
    experiment: string;
    label: string;
    mode: string;
    context_precision: number;
    context_recall: number;
    faithfulness: number;
    answer_relevancy: number;
    citation_accuracy: number;
    avg_latency_ms: number;
  }>;
  per_question: Array<{
    question: string;
    context_precision: number;
    context_recall: number;
    faithfulness: number;
    answer_relevancy: number;
    citation_accuracy: number;
    latency_ms: number;
  }>;
  created_at?: string;
}
