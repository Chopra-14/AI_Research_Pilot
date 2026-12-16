"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, Cpu, Database, Loader2, Save } from "lucide-react";
import AppShell from "@/components/AppShell";
import { api } from "@/lib/api";

export default function SettingsPage() {
  const [provider, setProvider] = useState("gemini");
  const [geminiModel, setGeminiModel] = useState("gemini-2.5-flash");
  const [geminiApiKey, setGeminiApiKey] = useState("");
  const [ollamaUrl, setOllamaUrl] = useState("http://localhost:11434");
  const [ollamaModel, setOllamaModel] = useState("llama3.1");
  const [openaiModel, setOpenaiModel] = useState("gpt-4o-mini");
  const [openaiApiKey, setOpenaiApiKey] = useState("");
  const [status, setStatus] = useState<{
    embedding_backend: string;
    reranker_backend: string;
    qdrant_vectors: number;
    gemini_api_key_set: boolean;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    api.getSettings().then((s) => {
      setProvider(s.provider);
      setGeminiModel(s.gemini_model);
      setGeminiApiKey(s.gemini_api_key_masked || "");
      setOllamaUrl(s.ollama_base_url);
      setOllamaModel(s.ollama_model);
      setOpenaiModel(s.openai_model);
      setOpenaiApiKey(s.openai_api_key_masked || "");
      setStatus({
        embedding_backend: s.embedding_backend,
        reranker_backend: s.reranker_backend,
        qdrant_vectors: s.qdrant_vectors,
        gemini_api_key_set: s.gemini_api_key_set,
      });
    });
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    try {
      await api.updateSettings({
        provider,
        gemini_model: geminiModel,
        gemini_api_key: geminiApiKey,
        ollama_base_url: ollamaUrl,
        ollama_model: ollamaModel,
        openai_model: openaiModel,
        openai_api_key: openaiApiKey,
      });
      setSavedMsg("Settings saved! Active immediately for all queries.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-8">
        <div className="mb-8">
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-950">Settings</h1>
          <p className="mt-1 text-sm text-slate-600">
            Configure your LLM provider, inspect Qdrant & embedding backends, and manage retrieval settings.
          </p>
        </div>

        {/* Active Architecture Status */}
        <div className="mb-6 grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
              <Cpu className="h-4 w-4 text-blue-600" /> Embedding Backend
            </div>
            <div className="mt-2 font-mono text-xs font-bold text-slate-900">
              {status?.embedding_backend || "Loading..."}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
              <Cpu className="h-4 w-4 text-violet-600" /> Reranker Backend
            </div>
            <div className="mt-2 font-mono text-xs font-bold text-slate-900">
              {status?.reranker_backend || "Loading..."}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
              <Database className="h-4 w-4 text-emerald-600" /> Qdrant Vector Store
            </div>
            <div className="mt-2 font-mono text-xs font-bold text-slate-900">
              {status ? `${status.qdrant_vectors} vectors indexed` : "Loading..."}
            </div>
          </div>
        </div>

        <form
          onSubmit={handleSave}
          className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
        >
          <div>
            <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500">
              Active LLM Provider
            </label>
            <select
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-blue-500"
            >
              <option value="gemini">Google Gemini API (Recommended — falls back to Grounded Extractive if no key)</option>
              <option value="ollama">Ollama (Local LLM)</option>
              <option value="openai">OpenAI API</option>
              <option value="extractive">Grounded Extractive Mode (Zero-key offline synthesis)</option>
            </select>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">Gemini API Key</label>
              <input
                type="password"
                value={geminiApiKey}
                onChange={(e) => setGeminiApiKey(e.target.value)}
                placeholder="AIza..."
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">Gemini Model</label>
              <input
                type="text"
                value={geminiModel}
                onChange={(e) => setGeminiModel(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">Ollama Base URL</label>
              <input
                type="text"
                value={ollamaUrl}
                onChange={(e) => setOllamaUrl(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">Ollama Model</label>
              <input
                type="text"
                value={ollamaModel}
                onChange={(e) => setOllamaModel(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">OpenAI API Key</label>
              <input
                type="password"
                value={openaiApiKey}
                onChange={(e) => setOpenaiApiKey(e.target.value)}
                placeholder="sk-..."
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">OpenAI Model</label>
              <input
                type="text"
                value={openaiModel}
                onChange={(e) => setOpenaiModel(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-blue-500"
              />
            </div>
          </div>

          {savedMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="h-4 w-4" /> {savedMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-950 px-5 py-2.5 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save Configuration
          </button>
        </form>
      </div>
    </AppShell>
  );
}
