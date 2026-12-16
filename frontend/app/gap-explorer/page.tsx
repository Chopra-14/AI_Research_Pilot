"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle, Compass, Database, FlaskConical, Lightbulb, Loader2, Quote } from "lucide-react";
import AppShell from "@/components/AppShell";
import { api } from "@/lib/api";
import type { GapAnalysisResult, Paper } from "@/lib/types";

export default function GapExplorerPage() {
  const [papers, setPapers] = useState<Paper[]>([]);
  const [analysis, setAnalysis] = useState<GapAnalysisResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api.listPapers(), api.listGaps()])
      .then(([pList, gList]) => {
        setPapers(pList);
        if (gList.length > 0) setAnalysis(gList[0]);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Failed to load"));
  }, []);

  const handleAnalyze = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.exploreGaps();
      setAnalysis(res);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Gap analysis failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="mb-1 inline-flex items-center gap-1.5 rounded-full bg-violet-50 px-3 py-0.5 text-[11px] font-bold text-violet-700">
              <Compass className="h-3.5 w-3.5" /> Signature Feature
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-950">
              Evidence-Based Research Gap Explorer
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Analyzes author-reported limitations, datasets, and underexplored method × dataset combinations — separating verified evidence from hypotheses.
            </p>
          </div>
          <button
            onClick={handleAnalyze}
            disabled={loading || papers.length === 0}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:opacity-95 disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Compass className="h-4 w-4" />}
            Analyze Research Gaps ({papers.length} papers)
          </button>
        </div>

        {error && (
          <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {error}
          </div>
        )}

        {!analysis ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center">
            <Compass className="mx-auto mb-3 h-10 w-10 text-violet-300" />
            <div className="text-base font-bold text-slate-900">Ready to Map Research Opportunities</div>
            <p className="mt-1 text-sm text-slate-500">
              Click <strong>Analyze Research Gaps</strong> to mine limitations, datasets, and unexplored directions across your uploaded library.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Techniques & Datasets */}
            <div className="grid gap-6 md:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                <div className="mb-4 flex items-center gap-2 text-sm font-extrabold text-slate-950">
                  <FlaskConical className="h-4 w-4 text-blue-600" />
                  Frequently Studied Techniques
                </div>
                <div className="space-y-2.5">
                  {analysis.frequently_studied_techniques.map((t) => (
                    <div key={t.technique} className="rounded-xl bg-slate-50 p-3">
                      <div className="flex items-center justify-between text-xs font-bold text-slate-900">
                        <span>{t.technique}</span>
                        <span className="rounded-full bg-blue-100 px-2 py-0.5 text-blue-800">
                          {t.paper_count} paper(s)
                        </span>
                      </div>
                      <div className="mt-1 text-[11px] text-slate-500">{t.papers.join(" · ")}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                <div className="mb-4 flex items-center gap-2 text-sm font-extrabold text-slate-950">
                  <Database className="h-4 w-4 text-emerald-600" />
                  Datasets Evaluated Across Studies
                </div>
                <div className="space-y-2.5">
                  {analysis.datasets_used.map((d) => (
                    <div key={d.dataset} className="rounded-xl bg-slate-50 p-3">
                      <div className="flex items-center justify-between text-xs font-bold text-slate-900">
                        <span>{d.dataset}</span>
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-emerald-800">
                          {d.paper_count} paper(s)
                        </span>
                      </div>
                      <div className="mt-1 text-[11px] text-slate-500">{d.papers.join(" · ")}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Common Author-Reported Limitations */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="mb-4 flex items-center gap-2 text-sm font-extrabold text-slate-950">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                Verified Author-Reported Limitations (Evidence Quotes)
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                {analysis.common_limitations.map((lim, idx) => (
                  <div key={idx} className="rounded-xl border border-amber-100 bg-amber-50/40 p-4">
                    <div className="mb-1.5 flex items-center justify-between text-xs font-bold text-slate-900">
                      <span className="truncate pr-2">{lim.paper_title}</span>
                      <span className="shrink-0 rounded bg-amber-100 px-2 py-0.5 text-[10px] text-amber-800">
                        p. {lim.page_number}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-700">
                      <Quote className="mr-1 inline h-3 w-3 text-amber-600" />
                      {lim.evidence_quote}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Underexplored Combinations */}
            {analysis.underexplored_combinations.length > 0 && (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                <h2 className="mb-3 text-sm font-extrabold text-slate-950">
                  Underexplored Technique × Dataset Combinations
                </h2>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {analysis.underexplored_combinations.map((u, i) => (
                    <div key={i} className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                      <div className="text-xs font-extrabold text-violet-800">
                        {u.technique} × {u.dataset}
                      </div>
                      <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600">
                        {u.rationale}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Proposed Directions: Evidence vs Hypothesis */}
            <div className="rounded-2xl border border-violet-200 bg-gradient-to-br from-white to-violet-50/50 p-6 shadow-xs">
              <div className="mb-4 flex items-center gap-2 text-sm font-extrabold text-slate-950">
                <Lightbulb className="h-4 w-4 text-violet-600" />
                Proposed Research Directions (Evidence vs. Hypothesis)
              </div>
              <div className="space-y-4">
                {analysis.proposed_research_directions.map((dir, i) => (
                  <div key={i} className="rounded-xl border border-slate-200 bg-white p-5">
                    <h3 className="text-sm font-extrabold text-slate-950">{dir.title}</h3>
                    <div className="mt-3 grid gap-3 md:grid-cols-2">
                      <div className="rounded-xl border border-blue-100 bg-blue-50/60 p-3.5">
                        <div className="mb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-blue-800">
                          Supporting Evidence (From Papers)
                        </div>
                        <ul className="space-y-1 text-xs text-slate-700">
                          {dir.evidence.map((ev, j) => (
                            <li key={j}>• {ev}</li>
                          ))}
                        </ul>
                      </div>
                      <div className="rounded-xl border border-violet-100 bg-violet-50/60 p-3.5">
                        <div className="mb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-violet-800">
                          Research Hypothesis
                        </div>
                        <p className="text-xs leading-relaxed text-slate-700">{dir.hypothesis}</p>
                        <div className="mt-2 text-[10px] font-semibold text-slate-500">
                          Grounded in: {dir.supporting_papers.join(", ")}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
