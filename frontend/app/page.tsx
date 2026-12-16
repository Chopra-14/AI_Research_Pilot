import Link from "next/link";
import {
  Activity,
  ArrowRight,
  BookMarked,
  CheckCircle2,
  Compass,
  Database,
  FileSearch,
  GitCompare,
  Layers,
  MessageSquareText,
  Sparkles,
  Zap,
} from "lucide-react";

const FEATURES = [
  {
    icon: MessageSquareText,
    title: "Multi-Document Research Chat",
    desc: "Ask cross-paper and multi-hop questions with conversational memory, query rewriting, streaming responses, and page-level citation verification.",
    href: "/research-chat",
    color: "from-blue-600 to-indigo-600",
  },
  {
    icon: GitCompare,
    title: "Research Comparison Matrix",
    desc: "Automatically compare algorithms, datasets, evaluation metrics, reported results, and limitations side-by-side—marking missing fields as Not reported.",
    href: "/compare",
    color: "from-indigo-600 to-violet-600",
  },
  {
    icon: Compass,
    title: "Evidence-Based Gap Explorer",
    desc: "Mine recurring limitations, datasets, and underexplored method × dataset pairs across papers while separating cited evidence from hypotheses.",
    href: "/gap-explorer",
    color: "from-violet-600 to-purple-600",
  },
  {
    icon: BookMarked,
    title: "Literature Review Generator",
    desc: "Synthesize structured multi-section literature review drafts with traceable inline citations and one-click Markdown export.",
    href: "/literature-review",
    color: "from-sky-600 to-blue-600",
  },
  {
    icon: FileSearch,
    title: "Structured Paper Insights",
    desc: "Extract objectives, methodologies, datasets, quantitative findings, limitations, and future scope from every uploaded PDF.",
    href: "/insights",
    color: "from-emerald-600 to-teal-600",
  },
  {
    icon: Activity,
    title: "RAG Evaluation Suite",
    desc: "Benchmark Basic Vector Search vs. Hybrid Search (RRF) vs. Hybrid + Reranking across precision, recall, faithfulness, and citation accuracy.",
    href: "/evaluation",
    color: "from-amber-600 to-orange-600",
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[#f6f8fc] text-slate-900">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="flex items-center gap-2.5 sm:gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-violet-600 shadow-md shadow-blue-500/20 sm:h-9 sm:w-9">
              <Sparkles className="h-4 w-4 text-white sm:h-5 sm:w-5" />
            </div>
            <span className="text-base font-extrabold tracking-tight text-slate-950 sm:text-lg">
              ResearchPilot <span className="text-blue-600">AI</span>
            </span>
          </div>
          <nav className="hidden items-center gap-7 text-sm font-medium text-slate-600 md:flex">
            <Link href="/dashboard" className="hover:text-slate-950">
              Dashboard
            </Link>
            <Link href="/library" className="hover:text-slate-950">
              Library
            </Link>
            <Link href="/research-chat" className="hover:text-slate-950">
              Research Chat
            </Link>
            <Link href="/compare" className="hover:text-slate-950">
              Compare
            </Link>
            <Link href="/evaluation" className="hover:text-slate-950">
              Evaluation
            </Link>
          </nav>
          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/login"
              className="rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 sm:px-3.5 sm:text-sm"
            >
              Sign In
            </Link>
            <Link
              href="/research-chat"
              className="hidden rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-800 transition hover:border-slate-300 hover:bg-slate-50 sm:inline-flex"
            >
              Open Chatbot
            </Link>
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-3 py-2 text-xs font-semibold text-white shadow-md shadow-blue-600/20 transition hover:opacity-95 sm:px-4 sm:text-sm"
            >
              <span className="sm:hidden">Launch</span>
              <span className="hidden sm:inline">Launch Workspace</span>
              <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden border-b border-slate-200/70 bg-gradient-to-b from-white via-[#f8faff] to-[#f1f5fe]">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-20 lg:py-24">
          <div className="mx-auto max-w-3xl text-center">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50/80 px-3.5 py-1.5 text-[11px] font-bold text-blue-700 sm:px-4 sm:text-xs">
              <Zap className="h-3.5 w-3.5 shrink-0 text-violet-600" />
              Hybrid Qdrant + BM25 + RRF + Cross-Encoder Reranking
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight text-slate-950 sm:text-5xl lg:text-6xl">
              Multi-Document{" "}
              <span className="bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 bg-clip-text text-transparent">
                Research Intelligence
              </span>{" "}
              with Verifiable Citations
            </h1>
            <p className="mt-6 text-lg leading-relaxed text-slate-600">
              Go beyond basic PDF chat. Upload academic papers, retrieve evidence with structure-aware chunking and hybrid ranking, compare methodologies side-by-side, discover evidence-backed research gaps, and prove retrieval quality quantitatively.
            </p>
            <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-2 rounded-xl bg-slate-950 px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-slate-900/15 transition hover:bg-slate-800"
              >
                Enter Research Dashboard <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/research-chat"
                className="inline-flex items-center gap-2 rounded-xl border border-blue-200 bg-white px-6 py-3.5 text-sm font-bold text-blue-700 shadow-xs transition hover:border-blue-300 hover:bg-blue-50"
              >
                <MessageSquareText className="h-4 w-4" /> Try AI Research Chatbot
              </Link>
            </div>
          </div>

          {/* Pipeline Architecture Strip */}
          <div className="mt-16 grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm">
              <div className="mb-4 flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                  <Database className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">A. Document Ingestion Pipeline</h3>
                  <p className="text-xs text-slate-500">Structure-aware academic PDF indexing</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                {[
                  "PDF (PyMuPDF)",
                  "Metadata Extraction",
                  "Section Chunking",
                  "Contextual Headers",
                  "BGE Embeddings",
                  "Qdrant Vector DB",
                ].map((step, i, arr) => (
                  <div key={step} className="flex items-center gap-2">
                    <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-slate-700">
                      {step}
                    </span>
                    {i < arr.length - 1 && <span className="text-blue-400">→</span>}
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm">
              <div className="mb-4 flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-50 text-violet-600">
                  <Layers className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">B. Advanced Retrieval & Generation</h3>
                  <p className="text-xs text-slate-500">Multi-stage ranking with evidence mapping</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                {[
                  "Query Rewriting",
                  "Dense + BM25 Search",
                  "RRF Fusion",
                  "Cross-Encoder Rerank",
                  "Contextual Compression",
                  "Page Citations",
                ].map((step, i, arr) => (
                  <div key={step} className="flex items-center gap-2">
                    <span className="rounded-lg border border-violet-100 bg-violet-50/70 px-2.5 py-1.5 text-violet-800">
                      {step}
                    </span>
                    {i < arr.length - 1 && <span className="text-violet-400">→</span>}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Capabilities Grid */}
      <section className="mx-auto max-w-7xl px-6 py-16">
        <div className="mb-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h2 className="text-2xl font-extrabold tracking-tight text-slate-950">
              Complete Research Intelligence Suite
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Every module is grounded directly in retrieved passages from your uploaded PDF library.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
            <CheckCircle2 className="h-4 w-4" /> Pre-loaded Crop Disease sample PDFs ready to test
          </div>
        </div>

        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => {
            const Icon = f.icon;
            return (
              <Link
                key={f.title}
                href={f.href}
                className="group rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md"
              >
                <div
                  className={`mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br ${f.color} text-white shadow-sm`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="text-base font-bold text-slate-950 group-hover:text-blue-700">
                  {f.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{f.desc}</p>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
