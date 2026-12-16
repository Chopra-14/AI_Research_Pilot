"use client";

import React, { useEffect, useState } from "react";
import { Activity, Loader2, Play } from "lucide-react";
import AppShell from "@/components/AppShell";
import { api } from "@/lib/api";
import type { EvaluationRunResult } from "@/lib/types";

const METRICS = [
  { key: "context_precision", label: "Context Precision", color: "bg-blue-600" },
  { key: "context_recall", label: "Context Recall", color: "bg-indigo-600" },
  { key: "faithfulness", label: "Faithfulness", color: "bg-violet-600" },
  { key: "answer_relevancy", label: "Answer Relevancy", color: "bg-emerald-600" },
  { key: "citation_accuracy", label: "Citation Accuracy", color: "bg-sky-600" },
] as const;

export default function EvaluationPage() {
  const [run, setRun] = useState<EvaluationRunResult | null>(null);
  const [history, setHistory] = useState<EvaluationRunResult[]>([]);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .listEvaluationRuns()
      .then((list) => {
        setHistory(list);
        if (list.length > 0) setRun(list[0]);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Failed to load evaluation runs"));
  }, []);

  const handleRun = async () => {
    setRunning(true);
    setError(null);
    try {
      const res = await api.runEvaluation();
      setRun(res);
      setHistory((prev) => [res, ...prev]);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Evaluation failed");
    } finally {
      setRunning(false);
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-950">
              RAG Pipeline Evaluation
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Quantitatively compare Experiment A (Basic Vector Search) vs. B (Hybrid Dense + BM25 + RRF) vs. C (Hybrid + Reranking).
            </p>
          </div>
          <button
            onClick={handleRun}
            disabled={running}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:opacity-95 disabled:opacity-50"
          >
            {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
            Run Benchmark (A vs B vs C)
          </button>
        </div>

        {error && (
          <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {error}
          </div>
        )}

        {!run ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center">
            <Activity className="mx-auto mb-3 h-10 w-10 text-blue-300" />
            <div className="text-base font-bold text-slate-900">No Evaluation Runs Yet</div>
            <p className="mt-1 text-sm text-slate-500">
              Click <strong>Run Benchmark (A vs B vs C)</strong> to evaluate retrieval precision, recall, faithfulness, citation accuracy, and latency on your indexed papers.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Experiment Comparison Table */}
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
              <div className="border-b border-slate-100 px-6 py-4">
                <h2 className="text-sm font-extrabold text-slate-950">
                  {run.name} · {run.dataset_size} Benchmark Queries
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-5 py-3.5">Experiment</th>
                      <th className="px-4 py-3.5">Context Precision</th>
                      <th className="px-4 py-3.5">Context Recall</th>
                      <th className="px-4 py-3.5">Faithfulness</th>
                      <th className="px-4 py-3.5">Answer Relevancy</th>
                      <th className="px-4 py-3.5">Citation Accuracy</th>
                      <th className="px-4 py-3.5">Avg Latency</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {run.experiments.map((exp) => (
                      <tr
                        key={exp.experiment}
                        className={exp.experiment === "C" ? "bg-blue-50/40 font-semibold" : ""}
                      >
                        <td className="px-5 py-4">
                          <span className="mr-2 inline-flex h-6 w-6 items-center justify-center rounded-md bg-slate-900 text-xs font-bold text-white">
                            {exp.experiment}
                          </span>
                          <span className="text-xs font-bold text-slate-900">{exp.label}</span>
                        </td>
                        <td className="px-4 py-4 text-xs">{(exp.context_precision * 100).toFixed(1)}%</td>
                        <td className="px-4 py-4 text-xs">{(exp.context_recall * 100).toFixed(1)}%</td>
                        <td className="px-4 py-4 text-xs">{(exp.faithfulness * 100).toFixed(1)}%</td>
                        <td className="px-4 py-4 text-xs">{(exp.answer_relevancy * 100).toFixed(1)}%</td>
                        <td className="px-4 py-4 text-xs">{(exp.citation_accuracy * 100).toFixed(1)}%</td>
                        <td className="px-4 py-4 font-mono text-xs text-slate-600">
                          {exp.avg_latency_ms} ms
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Visual Bar Breakdown */}
            <div className="grid gap-6 lg:grid-cols-3">
              {run.experiments.map((exp) => (
                <div
                  key={exp.experiment}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
                >
                  <div className="mb-4 flex items-center justify-between">
                    <span className="text-xs font-extrabold text-slate-900">
                      Exp {exp.experiment}: {exp.label}
                    </span>
                    <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-600">
                      {exp.avg_latency_ms} ms
                    </span>
                  </div>
                  <div className="space-y-3">
                    {METRICS.map((m) => {
                      const val = exp[m.key];
                      const pct = Math.round(val * 100);
                      return (
                        <div key={m.key}>
                          <div className="mb-1 flex justify-between text-xs">
                            <span className="font-medium text-slate-600">{m.label}</span>
                            <span className="font-bold text-slate-900">{pct}%</span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className={`h-full rounded-full ${m.color}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            {/* Per-Question Breakdown for Exp C */}
            {run.per_question && run.per_question.length > 0 && (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                <h3 className="mb-3 text-sm font-extrabold text-slate-950">
                  Experiment C (Hybrid + Reranking) — Per-Query Breakdown
                </h3>
                <div className="space-y-2">
                  {run.per_question.map((pq, i) => (
                    <div
                      key={i}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 px-4 py-3 text-xs"
                    >
                      <span className="max-w-xl font-semibold text-slate-800">{pq.question}</span>
                      <div className="flex flex-wrap gap-3 font-mono text-[11px] text-slate-600">
                        <span>P: {(pq.context_precision * 100).toFixed(0)}%</span>
                        <span>R: {(pq.context_recall * 100).toFixed(0)}%</span>
                        <span>F: {(pq.faithfulness * 100).toFixed(0)}%</span>
                        <span>C: {(pq.citation_accuracy * 100).toFixed(0)}%</span>
                        <span>{pq.latency_ms}ms</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {history.length > 1 && (
              <div className="flex flex-wrap gap-2">
                {history.map((h) => (
                  <button
                    key={h.id}
                    onClick={() => setRun(h)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                      run.id === h.id
                        ? "border-blue-400 bg-blue-50 text-blue-800"
                        : "border-slate-200 bg-white text-slate-600"
                    }`}
                  >
                    {h.name} ({h.dataset_size}q)
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
