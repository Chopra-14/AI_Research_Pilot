"use client";

import React, { useEffect, useState } from "react";
import { CheckSquare, Download, GitCompare, Loader2, Sparkles, Square } from "lucide-react";
import AppShell from "@/components/AppShell";
import MarkdownView from "@/components/MarkdownView";
import { api } from "@/lib/api";
import type { ComparisonResult, Paper } from "@/lib/types";

export default function ComparePage() {
  const [papers, setPapers] = useState<Paper[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [result, setResult] = useState<ComparisonResult | null>(null);
  const [history, setHistory] = useState<ComparisonResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api.listPapers(), api.listComparisons()])
      .then(([pList, cList]) => {
        setPapers(pList);
        setSelectedIds(pList.slice(0, 3).map((p) => p.id));
        setHistory(cList);
        if (cList.length > 0) setResult(cList[0]);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Failed to load"));
  }, []);

  const toggle = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleCompare = async () => {
    if (selectedIds.length < 2) {
      setError("Please select at least 2 research papers to compare.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await api.comparePapers(selectedIds);
      setResult(res);
      setHistory((prev) => [res, ...prev]);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Comparison failed");
    } finally {
      setLoading(false);
    }
  };

  const exportCsv = () => {
    if (!result) return;
    const cols = result.matrix.columns;
    const header = ["Dimension", ...cols.map((c) => `"${c.title.replace(/"/g, '""')}"`)].join(",");
    const lines = result.matrix.rows.map((r) => {
      const vals = cols.map((c) => `"${(r.values[c.paper_id] || "Not reported").replace(/"/g, '""')}"`);
      return [`"${r.dimension}"`, ...vals].join(",");
    });
    const blob = new Blob([[header, ...lines].join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "paper_comparison_matrix.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
        <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-950">
              Research Paper Comparison Matrix
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Compare algorithms, datasets, evaluation metrics, reported results, and limitations side-by-side.
            </p>
          </div>
          {result && (
            <button
              onClick={exportCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" /> Export CSV
            </button>
          )}
        </div>

        {error && (
          <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {error}
          </div>
        )}

        {/* Paper Selector */}
        <div className="mb-8 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Select 2+ Papers to Compare ({selectedIds.length} selected)
            </span>
            <button
              onClick={handleCompare}
              disabled={loading || selectedIds.length < 2}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:opacity-95 disabled:opacity-50"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <GitCompare className="h-4 w-4" />}
              Generate Comparison Matrix
            </button>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {papers.map((p) => {
              const active = selectedIds.includes(p.id);
              return (
                <button
                  key={p.id}
                  onClick={() => toggle(p.id)}
                  className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition ${
                    active
                      ? "border-blue-400 bg-blue-50/70"
                      : "border-slate-200 bg-slate-50/50 hover:border-slate-300"
                  }`}
                >
                  {active ? (
                    <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                  ) : (
                    <Square className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                  )}
                  <div className="min-w-0">
                    <div className="line-clamp-2 text-xs font-bold text-slate-900">{p.title}</div>
                    <div className="mt-1 text-[11px] text-slate-500">{p.year || "PDF"}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Comparison Matrix Table */}
        {result && (
          <div className="space-y-6">
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-950 text-white">
                      <th className="w-36 px-4 py-3 text-xs font-bold uppercase tracking-wider text-blue-300 sm:w-48 sm:px-5 sm:py-4">
                        Parameter
                      </th>
                      {result.matrix.columns.map((col) => (
                        <th key={col.paper_id} className="min-w-[200px] px-4 py-3 sm:min-w-[240px] sm:px-5 sm:py-4">
                          <div className="text-xs font-extrabold leading-snug text-white">
                            {col.title}
                          </div>
                          <div className="mt-1 text-[11px] font-medium text-slate-300">
                            {col.authors.slice(0, 2).join(", ")} {col.year ? `(${col.year})` : ""}
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {result.matrix.rows.map((row) => (
                      <tr key={row.key} className="hover:bg-slate-50/70">
                        <td className="bg-slate-50/80 px-5 py-4 align-top text-xs font-extrabold text-slate-800">
                          {row.dimension}
                        </td>
                        {result.matrix.columns.map((col) => {
                          const val = row.values[col.paper_id] || "Not reported";
                          const isMissing = val.toLowerCase() === "not reported";
                          return (
                            <td key={col.paper_id} className="px-5 py-4 align-top text-xs leading-relaxed">
                              {isMissing ? (
                                <span className="inline-block rounded-md bg-slate-100 px-2 py-0.5 font-medium italic text-slate-400">
                                  Not reported
                                </span>
                              ) : (
                                <span className="text-slate-700">{val}</span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {result.summary && (
              <div className="rounded-2xl border border-violet-200 bg-gradient-to-r from-white to-violet-50/50 p-6 shadow-xs">
                <div className="mb-2 flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-violet-800">
                  <Sparkles className="h-4 w-4" /> Cross-Paper Synthesis
                </div>
                <MarkdownView content={result.summary} />
              </div>
            )}
          </div>
        )}

        {history.length > 1 && (
          <div className="mt-8">
            <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">
              Saved Comparisons
            </h3>
            <div className="flex flex-wrap gap-2">
              {history.map((h) => (
                <button
                  key={h.id}
                  onClick={() => setResult(h)}
                  className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                    result?.id === h.id
                      ? "border-blue-400 bg-blue-50 text-blue-800"
                      : "border-slate-200 bg-white text-slate-600"
                  }`}
                >
                  {h.title}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
