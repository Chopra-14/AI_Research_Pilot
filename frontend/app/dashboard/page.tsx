"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Compass,
  Database,
  FileText,
  GitCompare,
  Loader2,
  MessageSquareText,
  Send,
  Sparkles,
  Upload,
} from "lucide-react";
import AppShell from "@/components/AppShell";
import CitationDrawer from "@/components/CitationDrawer";
import MarkdownView from "@/components/MarkdownView";
import { api } from "@/lib/api";
import type { Citation } from "@/lib/types";

export default function DashboardPage() {
  const [data, setData] = useState<Awaited<ReturnType<typeof api.dashboard>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);

  const [quickPrompt, setQuickPrompt] = useState(
    "What are the most common limitations of CNN-based crop disease detection?"
  );
  const [asking, setAsking] = useState(false);
  const [quickResult, setQuickResult] = useState<{
    session_id: string;
    answer: string;
    citations: Citation[];
  } | null>(null);
  const [activeCitation, setActiveCitation] = useState<Citation | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = async () => {
    try {
      const res = await api.dashboard();
      setData(res);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load dashboard");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const handleSeedSamples = async () => {
    setSeeding(true);
    setError(null);
    try {
      await api.seedSamples();
      await loadDashboard();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load sample papers");
    } finally {
      setSeeding(false);
    }
  };

  const handleQuickAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickPrompt.trim()) return;
    setAsking(true);
    setError(null);
    try {
      const res = await api.quickAsk(quickPrompt.trim());
      setQuickResult({
        session_id: res.session_id,
        answer: res.answer,
        citations: res.citations,
      });
      await loadDashboard();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Query failed");
    } finally {
      setAsking(false);
    }
  };

  const stats = data?.stats || {
    papers_uploaded: 0,
    questions_asked: 0,
    comparisons_run: 0,
    research_insights: 0,
    vectors_indexed: 0,
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
        {/* Hero Greeting */}
        <div className="mb-6 flex flex-col justify-between gap-4 rounded-2xl border border-slate-200/80 bg-gradient-to-r from-slate-950 via-blue-950 to-violet-950 p-5 text-white shadow-lg sm:mb-8 sm:flex-row sm:items-center sm:p-7">
          <div>
            <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-blue-200">
              <Sparkles className="h-3.5 w-3.5" /> Your Research Workspace
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              Welcome back, Researcher
            </h1>
            <p className="mt-1 text-sm text-slate-300">
              Ask grounded questions across your papers, compare methodologies, and uncover evidence-backed research gaps.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            {stats.papers_uploaded === 0 && (
              <button
                onClick={handleSeedSamples}
                disabled={seeding}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-slate-950 shadow-md transition hover:bg-emerald-400 disabled:opacity-60"
              >
                {seeding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Database className="h-4 w-4" />}
                Load Sample Crop Papers
              </button>
            )}
            <Link
              href="/library"
              className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2.5 text-sm font-semibold text-white ring-1 ring-white/25 transition hover:bg-white/25"
            >
              <Upload className="h-4 w-4" /> Upload PDFs
            </Link>
          </div>
        </div>

        {error && (
          <div className="mb-6 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {error}
          </div>
        )}

        {/* Stats Grid */}
        <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              label: "Papers Uploaded",
              value: stats.papers_uploaded,
              sub: `${stats.vectors_indexed} Qdrant chunks`,
              icon: FileText,
              accent: "text-blue-600 bg-blue-50",
            },
            {
              label: "Questions Asked",
              value: stats.questions_asked,
              sub: "Hybrid + RRF + Rerank",
              icon: MessageSquareText,
              accent: "text-indigo-600 bg-indigo-50",
            },
            {
              label: "Comparisons Run",
              value: stats.comparisons_run,
              sub: "Cross-paper matrices",
              icon: GitCompare,
              accent: "text-violet-600 bg-violet-50",
            },
            {
              label: "Research Insights",
              value: stats.research_insights,
              sub: "Insights, gaps & reviews",
              icon: Compass,
              accent: "text-emerald-600 bg-emerald-50",
            },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.label}
                className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    {card.label}
                  </span>
                  <span className={`rounded-xl p-2 ${card.accent}`}>
                    <Icon className="h-4 w-4" />
                  </span>
                </div>
                <div className="mt-3 text-3xl font-extrabold text-slate-950">
                  {loading ? "—" : card.value}
                </div>
                <div className="mt-1 text-xs text-slate-500">{card.sub}</div>
              </div>
            );
          })}
        </div>

        {/* Ask Your Research Library */}
        <div className="mb-8 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-extrabold text-slate-950">Ask Your Research Library</h2>
              <p className="text-xs text-slate-500">
                Runs query rewriting → Qdrant semantic + BM25 hybrid retrieval → RRF → reranking
              </p>
            </div>
            <Link
              href="/research-chat"
              className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:text-blue-800"
            >
              Open Full Chatbot <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <form onSubmit={handleQuickAsk} className="flex flex-col gap-3 sm:flex-row">
            <input
              type="text"
              value={quickPrompt}
              onChange={(e) => setQuickPrompt(e.target.value)}
              placeholder="Ask anything across your uploaded research papers..."
              className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:bg-white"
            />
            <button
              type="submit"
              disabled={asking || stats.papers_uploaded === 0}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:opacity-95 disabled:opacity-50"
            >
              {asking ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Ask ResearchPilot
            </button>
          </form>

          {stats.papers_uploaded === 0 && !loading && (
            <p className="mt-3 text-xs text-amber-700">
              Your library is empty. Click <strong>Load Sample Crop Papers</strong> above or upload PDFs in{" "}
              <Link href="/library" className="underline">
                Research Library
              </Link>
              .
            </p>
          )}

          {quickResult && (
            <div className="mt-5 rounded-xl border border-blue-100 bg-blue-50/40 p-5">
              <MarkdownView
                content={quickResult.answer}
                citations={quickResult.citations}
                onCitationClick={setActiveCitation}
              />
              {quickResult.citations.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-2 border-t border-blue-100 pt-3">
                  {quickResult.citations.map((c) => (
                    <button
                      key={c.chunk_id || c.index}
                      onClick={() => setActiveCitation(c)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:border-blue-400 hover:bg-blue-50"
                    >
                      <span className="font-bold text-blue-700">[{c.index}]</span>
                      <span className="max-w-[200px] truncate">{c.paper_title}</span>
                      <span className="text-slate-400">p.{c.page_number}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Recent Papers & Quick Workflows */}
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs lg:col-span-2">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-extrabold text-slate-950">Recent Research Papers</h2>
              <Link href="/library" className="text-xs font-bold text-blue-600 hover:underline">
                Manage Library →
              </Link>
            </div>
            {data?.recent_papers?.length ? (
              <div className="space-y-3">
                {data.recent_papers.map((paper) => (
                  <div
                    key={paper.id}
                    className="flex items-start justify-between gap-4 rounded-xl border border-slate-100 bg-slate-50/70 p-4 transition hover:border-blue-200 hover:bg-white"
                  >
                    <div className="flex items-start gap-3">
                      <div className="mt-0.5 rounded-lg bg-blue-100 p-2 text-blue-700">
                        <BookOpen className="h-4 w-4" />
                      </div>
                      <div>
                        <div className="text-sm font-bold text-slate-900">{paper.title}</div>
                        <div className="mt-1 text-xs text-slate-500">
                          {paper.authors.slice(0, 3).join(", ")}
                          {paper.year ? ` · ${paper.year}` : ""}
                          {paper.venue ? ` · ${paper.venue}` : ""}
                        </div>
                      </div>
                    </div>
                    <div className="shrink-0 text-right text-xs font-semibold text-slate-500">
                      <div>{paper.page_count} pages</div>
                      <div className="text-blue-600">{paper.chunk_count} chunks</div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
                No papers indexed yet. Load the 4 sample Crop Disease Detection PDFs or upload your own.
              </div>
            )}
          </div>

          <div className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
            <h2 className="text-base font-extrabold text-slate-950">Research Intelligence Tools</h2>
            {[
              {
                href: "/compare",
                title: "Compare Methodologies",
                desc: "Build side-by-side matrices of algorithms, datasets & metrics.",
              },
              {
                href: "/gap-explorer",
                title: "Explore Research Gaps",
                desc: "Discover underexplored method × dataset combinations.",
              },
              {
                href: "/literature-review",
                title: "Draft Literature Review",
                desc: "Generate cited academic review sections in seconds.",
              },
              {
                href: "/evaluation",
                title: "Benchmark RAG Pipeline",
                desc: "Compare Vector vs Hybrid RRF vs Hybrid + Reranking.",
              },
            ].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="block rounded-xl border border-slate-100 bg-slate-50 p-3.5 transition hover:border-violet-200 hover:bg-violet-50/40"
              >
                <div className="flex items-center justify-between text-sm font-bold text-slate-900">
                  {item.title}
                  <ArrowRight className="h-3.5 w-3.5 text-violet-600" />
                </div>
                <p className="mt-1 text-xs text-slate-500">{item.desc}</p>
              </Link>
            ))}
          </div>
        </div>
      </div>

      <CitationDrawer citation={activeCitation} onClose={() => setActiveCitation(null)} />
    </AppShell>
  );
}
