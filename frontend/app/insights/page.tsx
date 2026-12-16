"use client";

import React, { useEffect, useState } from "react";
import { FileSearch, Loader2, RefreshCw } from "lucide-react";
import AppShell from "@/components/AppShell";
import { api } from "@/lib/api";
import type { PaperInsights } from "@/lib/types";

export default function InsightsPage() {
  const [insights, setInsights] = useState<PaperInsights[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshingId, setRefreshingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const list = await api.listAllInsights();
      setInsights(list);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load paper insights");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const reExtract = async (paperId: string) => {
    setRefreshingId(paperId);
    try {
      const updated = await api.extractInsights(paperId, true);
      setInsights((prev) => prev.map((x) => (x.paper_id === paperId ? updated : x)));
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Re-extraction failed");
    } finally {
      setRefreshingId(null);
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
        <div className="mb-8">
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-950">
            Structured Paper Insights
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Automatically extracted objectives, methodologies, datasets, findings, limitations, and future scope.
          </p>
        </div>

        {error && (
          <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {error}
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-16 text-sm text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Extracting structured paper insights...
          </div>
        ) : insights.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center">
            <FileSearch className="mx-auto mb-3 h-10 w-10 text-slate-300" />
            <div className="text-base font-bold text-slate-800">No papers indexed yet</div>
            <p className="mt-1 text-sm text-slate-500">
              Upload PDFs or load sample papers in the Research Library to view extracted insights.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {insights.map((ins) => (
              <div
                key={ins.paper_id}
                className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs"
              >
                <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-blue-700">
                      {ins.year || "Research Paper"}
                    </span>
                    <h2 className="mt-1.5 text-lg font-extrabold text-slate-950">{ins.title}</h2>
                  </div>
                  <button
                    onClick={() => reExtract(ins.paper_id)}
                    disabled={refreshingId === ins.paper_id}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${refreshingId === ins.paper_id ? "animate-spin" : ""}`}
                    />
                    Re-extract
                  </button>
                </div>

                {/* Metadata Chips */}
                <div className="mb-5 grid gap-4 sm:grid-cols-3">
                  <div className="rounded-xl bg-slate-50 p-3.5">
                    <div className="mb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                      Algorithms / Models
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {ins.algorithms.map((a) => (
                        <span
                          key={a}
                          className="rounded-md bg-blue-100 px-2 py-0.5 text-xs font-semibold text-blue-800"
                        >
                          {a}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3.5">
                    <div className="mb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                      Datasets
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {ins.datasets.map((d) => (
                        <span
                          key={d}
                          className="rounded-md bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800"
                        >
                          {d}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3.5">
                    <div className="mb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                      Evaluation Metrics
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {ins.evaluation_metrics.map((m) => (
                        <span
                          key={m}
                          className="rounded-md bg-violet-100 px-2 py-0.5 text-xs font-semibold text-violet-800"
                        >
                          {m}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Detailed Blocks */}
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="rounded-xl border border-slate-100 p-4">
                    <h3 className="mb-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-500">
                      Objectives
                    </h3>
                    <ul className="space-y-1 text-xs leading-relaxed text-slate-700">
                      {ins.objectives.map((o, i) => (
                        <li key={i}>• {o}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="rounded-xl border border-slate-100 p-4">
                    <h3 className="mb-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-500">
                      Key Findings & Results
                    </h3>
                    <ul className="space-y-1 text-xs leading-relaxed text-slate-700">
                      {ins.key_findings.map((f, i) => (
                        <li key={i}>• {f}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="rounded-xl border border-amber-100 bg-amber-50/30 p-4">
                    <h3 className="mb-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-800">
                      Reported Limitations
                    </h3>
                    <ul className="space-y-1 text-xs leading-relaxed text-slate-700">
                      {ins.limitations.map((l, i) => (
                        <li key={i}>• {l}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="rounded-xl border border-violet-100 bg-violet-50/30 p-4">
                    <h3 className="mb-1.5 text-xs font-extrabold uppercase tracking-wider text-violet-800">
                      Future Scope
                    </h3>
                    <ul className="space-y-1 text-xs leading-relaxed text-slate-700">
                      {ins.future_scope.map((fs, i) => (
                        <li key={i}>• {fs}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
