"use client";

import React, { useEffect, useState } from "react";
import { BookOpen, ExternalLink, FileText, Layers, Sparkles, X } from "lucide-react";
import { api, getApiUrl } from "@/lib/api";
import type { Citation } from "@/lib/types";

interface CitationDrawerProps {
  citation: Citation | null;
  onClose: () => void;
}

export default function CitationDrawer({ citation, onClose }: CitationDrawerProps) {
  const [pageText, setPageText] = useState<string>("");
  const [pageCount, setPageCount] = useState<number>(1);
  const [activePage, setActivePage] = useState<number>(1);
  const [viewMode, setViewMode] = useState<"evidence" | "pdf">("evidence");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!citation) return;
    setActivePage(citation.page_number);
    setViewMode("evidence");
  }, [citation]);

  useEffect(() => {
    if (!citation) return;
    let cancelled = false;
    setLoading(true);
    api
      .getPaperPage(citation.paper_id, activePage)
      .then((res) => {
        if (!cancelled) {
          setPageText(res.text);
          setPageCount(res.page_count);
        }
      })
      .catch(() => {
        if (!cancelled) setPageText("Unable to load full page text.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [citation, activePage]);

  if (!citation) return null;

  const pdfUrl = getApiUrl(`/api/papers/${citation.paper_id}/file#page=${activePage}`);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/40 backdrop-blur-xs">
      <div className="flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-200 bg-gradient-to-r from-slate-900 via-blue-950 to-violet-950 px-4 py-4 text-white sm:px-6 sm:py-5">
          <div className="min-w-0 pr-3">
            <div className="mb-1.5 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center rounded-full bg-blue-500/25 px-2.5 py-0.5 text-xs font-semibold text-blue-200 ring-1 ring-blue-400/30">
                Citation [{citation.index}]
              </span>
              <span className="truncate text-xs text-slate-300">
                Page {citation.page_number} · {citation.section_heading}
              </span>
            </div>
            <h3 className="text-sm font-bold leading-snug text-white sm:text-base">
              {citation.paper_title}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="shrink-0 rounded-lg p-1.5 text-slate-300 transition hover:bg-white/10 hover:text-white"
            aria-label="Close citation drawer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Retrieval provenance telemetry */}
        <div className="grid grid-cols-2 gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3 sm:grid-cols-4 sm:px-6">
          <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Dense Score
            </div>
            <div className="text-sm font-bold text-blue-700">
              {citation.dense_score != null ? citation.dense_score.toFixed(3) : "—"}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              BM25 Score
            </div>
            <div className="text-sm font-bold text-indigo-700">
              {citation.bm25_score != null ? citation.bm25_score.toFixed(2) : "—"}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              RRF Fusion
            </div>
            <div className="text-sm font-bold text-violet-700">
              {citation.rrf_score != null ? citation.rrf_score.toFixed(4) : "—"}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Rerank Score
            </div>
            <div className="text-sm font-bold text-emerald-700">
              {citation.rerank_score != null ? citation.rerank_score.toFixed(3) : "—"}
            </div>
          </div>
        </div>

        {/* Tabs + Page switcher */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200 px-4 py-3 sm:px-6">
          <div className="flex rounded-lg bg-slate-100 p-1">
            <button
              onClick={() => setViewMode("evidence")}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                viewMode === "evidence"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Sparkles className="h-3.5 w-3.5 text-blue-600" />
              Evidence & Page Text
            </button>
            <button
              onClick={() => setViewMode("pdf")}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                viewMode === "pdf"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <FileText className="h-3.5 w-3.5 text-violet-600" />
              PDF Page View
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              disabled={activePage <= 1}
              onClick={() => setActivePage((p) => Math.max(1, p - 1))}
              className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              Prev
            </button>
            <span className="text-xs font-semibold text-slate-600">
              Page {activePage} / {pageCount}
            </span>
            <button
              disabled={activePage >= pageCount}
              onClick={() => setActivePage((p) => Math.min(pageCount, p + 1))}
              className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              Next
            </button>
            <a
              href={pdfUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Open PDF <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {viewMode === "evidence" ? (
            <div className="space-y-5">
              <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4">
                <div className="mb-1.5 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-800">
                  <Layers className="h-3.5 w-3.5" />
                  Retrieved Supporting Passage
                </div>
                <p className="text-sm leading-relaxed text-slate-800">{citation.passage}</p>
              </div>

              <div>
                <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <BookOpen className="h-3.5 w-3.5" />
                  Full Extracted Text — Page {activePage}
                </div>
                {loading ? (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-sm text-slate-500">
                    Loading page text...
                  </div>
                ) : (
                  <div className="whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50/60 p-4 font-sans text-sm leading-relaxed text-slate-700">
                    {pageText}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="h-full min-h-[540px] overflow-hidden rounded-xl border border-slate-200">
              <iframe src={pdfUrl} title="PDF Evidence Preview" className="h-full w-full min-h-[540px]" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
