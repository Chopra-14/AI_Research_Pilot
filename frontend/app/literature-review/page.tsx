"use client";

import React, { useEffect, useState } from "react";
import { BookMarked, CheckSquare, Download, Loader2, Sparkles, Square } from "lucide-react";
import AppShell from "@/components/AppShell";
import CitationDrawer from "@/components/CitationDrawer";
import MarkdownView from "@/components/MarkdownView";
import { api } from "@/lib/api";
import type { Citation, LiteratureReviewResult, Paper } from "@/lib/types";

export default function LiteratureReviewPage() {
  const [topic, setTopic] = useState(
    "Machine Learning and Deep Learning Approaches for Automated Crop Disease Detection"
  );
  const [papers, setPapers] = useState<Paper[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [review, setReview] = useState<LiteratureReviewResult | null>(null);
  const [history, setHistory] = useState<LiteratureReviewResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeCitation, setActiveCitation] = useState<Citation | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api.listPapers(), api.listLitReviews()])
      .then(([pList, rList]) => {
        setPapers(pList);
        setSelectedIds(pList.map((p) => p.id));
        setHistory(rList);
        if (rList.length > 0) setReview(rList[0]);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Failed to load"));
  }, []);

  const toggle = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.generateLitReview(topic.trim(), selectedIds);
      setReview(res);
      setHistory((prev) => [res, ...prev]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Generation failed");
    } finally {
      setLoading(false);
    }
  };

  const downloadMd = () => {
    if (!review) return;
    const blob = new Blob([review.content_markdown], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "literature_review.md";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
        <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-950">
              Literature Review Generator
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Synthesize structured academic literature reviews grounded in retrieved evidence with clickable citations.
            </p>
          </div>
          {review && (
            <button
              onClick={downloadMd}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" /> Download Markdown
            </button>
          )}
        </div>

        {error && (
          <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {error}
          </div>
        )}

        <form
          onSubmit={handleGenerate}
          className="mb-8 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs"
        >
          <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500">
            Research Review Topic
          </label>
          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-blue-500 focus:bg-white"
              placeholder="Enter literature review topic..."
            />
            <button
              type="submit"
              disabled={loading || selectedIds.length === 0}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:opacity-95 disabled:opacity-50"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <BookMarked className="h-4 w-4" />}
              Generate Draft
            </button>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {papers.map((p) => {
              const active = selectedIds.includes(p.id);
              return (
                <button
                  type="button"
                  key={p.id}
                  onClick={() => toggle(p.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                    active
                      ? "border-blue-300 bg-blue-50 text-blue-800"
                      : "border-slate-200 bg-slate-50 text-slate-500"
                  }`}
                >
                  {active ? <CheckSquare className="h-3.5 w-3.5" /> : <Square className="h-3.5 w-3.5" />}
                  <span className="max-w-[240px] truncate">{p.title}</span>
                </button>
              );
            })}
          </div>
        </form>

        {review && (
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-xs lg:col-span-2">
              <div className="mb-4 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-600">
                <Sparkles className="h-4 w-4" /> Generated Draft (Click citations to verify)
              </div>
              <MarkdownView
                content={review.content_markdown}
                citations={review.citations}
                onCitationClick={setActiveCitation}
              />
            </div>

            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <h3 className="mb-3 text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  Evidence Passages ({review.citations.length})
                </h3>
                <div className="space-y-2.5">
                  {review.citations.map((c) => (
                    <button
                      key={c.index}
                      onClick={() => setActiveCitation(c)}
                      className="block w-full rounded-xl border border-slate-100 bg-slate-50 p-3 text-left transition hover:border-blue-300 hover:bg-blue-50/40"
                    >
                      <div className="text-xs font-bold text-slate-900">
                        [{c.index}] {c.paper_title}
                      </div>
                      <div className="mt-0.5 text-[11px] font-medium text-blue-700">
                        Page {c.page_number} · {c.section_heading}
                      </div>
                      <p className="mt-1.5 line-clamp-2 text-[11px] text-slate-600">{c.passage}</p>
                    </button>
                  ))}
                </div>
              </div>

              {history.length > 1 && (
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                  <h3 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-slate-500">
                    Previous Drafts
                  </h3>
                  <div className="space-y-1.5">
                    {history.map((h) => (
                      <button
                        key={h.id}
                        onClick={() => setReview(h)}
                        className={`block w-full truncate rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold ${
                          review.id === h.id ? "bg-blue-50 text-blue-700" : "text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        {h.topic}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <CitationDrawer citation={activeCitation} onClose={() => setActiveCitation(null)} />
    </AppShell>
  );
}
