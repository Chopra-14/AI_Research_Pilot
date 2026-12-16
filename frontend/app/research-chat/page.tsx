"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Bot,
  CheckSquare,
  Download,
  FileText,
  Layers,
  Loader2,
  MessageSquarePlus,
  PanelLeft,
  Send,
  Sparkles,
  Square,
  Trash2,
  User,
  X,
} from "lucide-react";
import AppShell from "@/components/AppShell";
import CitationDrawer from "@/components/CitationDrawer";
import MarkdownView from "@/components/MarkdownView";
import { api, getApiUrl } from "@/lib/api";
import type { ChatMessage, ChatSession, Citation, Paper } from "@/lib/types";

const STARTER_PROMPTS = [
  "What are the commonly used algorithms for crop disease detection in my uploaded papers?",
  "Compare CNN, Vision Transformer, and Random Forest across datasets and accuracy.",
  "Which paper used the largest dataset, what model did it use, and what limitations did the authors report?",
  "Explain Vision Transformers simply for crop disease recognition.",
];

export default function ResearchChatPage() {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSession, setActiveSession] = useState<ChatSession | null>(null);
  const [papers, setPapers] = useState<Paper[]>([]);
  const [scopedPaperIds, setScopedPaperIds] = useState<string[]>([]);
  const [mode, setMode] = useState<"hybrid_rerank" | "hybrid" | "vector">("hybrid_rerank");

  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [mobilePanelOpen, setMobilePanelOpen] = useState(false);
  const [activeCitation, setActiveCitation] = useState<Citation | null>(null);
  const [error, setError] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);

  const loadInitial = async () => {
    try {
      const [sessList, paperList] = await Promise.all([api.listSessions(), api.listPapers()]);
      setSessions(sessList);
      setPapers(paperList);
      if (sessList.length > 0) {
        const full = await api.getSession(sessList[0].id);
        setActiveSession(full);
        setScopedPaperIds(full.paper_ids || []);
      } else {
        const created = await api.createSession({ title: "New Research Session" });
        setSessions([created]);
        setActiveSession(created);
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to initialize chat");
    }
  };

  useEffect(() => {
    loadInitial();
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeSession?.messages?.length, streaming]);

  const selectSession = async (id: string) => {
    const full = await api.getSession(id);
    setActiveSession(full);
    setScopedPaperIds(full.paper_ids || []);
  };

  const handleNewSession = async () => {
    const created = await api.createSession({
      title: "New Research Session",
      paper_ids: scopedPaperIds,
    });
    setSessions((prev) => [created, ...prev]);
    setActiveSession(created);
  };

  const handleDeleteSession = async (id: string) => {
    await api.deleteSession(id);
    const remaining = sessions.filter((s) => s.id !== id);
    setSessions(remaining);
    if (activeSession?.id === id) {
      if (remaining.length > 0) {
        await selectSession(remaining[0].id);
      } else {
        await handleNewSession();
      }
    }
  };

  const togglePaperScope = async (paperId: string) => {
    const next = scopedPaperIds.includes(paperId)
      ? scopedPaperIds.filter((x) => x !== paperId)
      : [...scopedPaperIds, paperId];
    setScopedPaperIds(next);
    if (activeSession) {
      await api.updateSession(activeSession.id, { paper_ids: next });
    }
  };

  const sendMessage = async (questionText: string) => {
    const q = questionText.trim();
    if (!q || !activeSession || streaming) return;
    setError(null);
    setInput("");
    setStreaming(true);

    const tempUserMsg: ChatMessage = {
      id: `temp-u-${Date.now()}`,
      role: "user",
      content: q,
      citations: [],
    };
    const tempAsstMsg: ChatMessage = {
      id: `temp-a-${Date.now()}`,
      role: "assistant",
      content: "",
      citations: [],
    };

    setActiveSession((prev) =>
      prev
        ? {
            ...prev,
            messages: [...(prev.messages || []), tempUserMsg, tempAsstMsg],
          }
        : prev
    );

    try {
      let streamUrl = `/api/chat/sessions/${activeSession.id}/stream`;
      if (typeof window !== "undefined") {
        const directUrl = getApiUrl(`/api/chat/sessions/${activeSession.id}/stream`);
        if (directUrl !== streamUrl) {
          streamUrl = directUrl;
        } else if (
          window.location.hostname === "localhost" ||
          window.location.hostname === "127.0.0.1"
        ) {
          streamUrl = `http://${window.location.hostname}:8000/api/chat/sessions/${activeSession.id}/stream`;
        }
      }

      const response = await fetch(streamUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: q,
          paper_ids: scopedPaperIds,
          mode,
          top_k: 6,
        }),
      });

      if (!response.ok || !response.body) {
        throw new Error(`Streaming failed (${response.status})`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      const handleEventPayload = async (payload: Record<string, unknown>) => {
        if (payload.event === "error") {
          throw new Error(String(payload.detail || "Chat generation failed"));
        }
        if (payload.event === "metadata") {
          setActiveSession((prev) => {
            if (!prev) return prev;
            const msgs = [...(prev.messages || [])];
            const last = { ...msgs[msgs.length - 1] };
            last.citations = (payload.citations as Citation[]) || [];
            last.rewritten_query = payload.rewritten_query as string | undefined;
            last.retrieval_meta = payload.meta as ChatMessage["retrieval_meta"];
            msgs[msgs.length - 1] = last;
            return { ...prev, messages: msgs };
          });
        } else if (payload.event === "token") {
          setActiveSession((prev) => {
            if (!prev) return prev;
            const msgs = [...(prev.messages || [])];
            const last = { ...msgs[msgs.length - 1] };
            last.content = (last.content || "") + String(payload.delta || "");
            msgs[msgs.length - 1] = last;
            return { ...prev, messages: msgs };
          });
        } else if (payload.event === "done") {
          setActiveSession((prev) => {
            if (!prev) return prev;
            const msgs = [...(prev.messages || [])];
            const last = { ...msgs[msgs.length - 1] };
            last.id = String(payload.message_id || last.id);
            last.content = String(payload.answer || last.content);
            last.citations = (payload.citations as Citation[]) || last.citations;
            last.retrieval_meta = (payload.meta as ChatMessage["retrieval_meta"]) || last.retrieval_meta;
            msgs[msgs.length - 1] = last;
            return {
              ...prev,
              title: String(payload.session_title || prev.title),
              messages: msgs,
            };
          });
          const updatedList = await api.listSessions();
          setSessions(updatedList);
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() || "";

        for (const rawEvent of events) {
          const line = rawEvent.trim();
          if (!line.startsWith("data:")) continue;
          const payload = JSON.parse(line.slice(5).trim());
          await handleEventPayload(payload);
        }
      }
      if (buffer.trim().startsWith("data:")) {
        const payload = JSON.parse(buffer.trim().slice(5).trim());
        await handleEventPayload(payload);
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to send message");
    } finally {
      setStreaming(false);
    }
  };

  const messages = activeSession?.messages || [];

  const ControlPanel = () => (
    <div className="flex h-full flex-col bg-white">
      <div className="flex items-center gap-2 border-b border-slate-100 p-4">
        <button
          onClick={() => {
            handleNewSession();
            setMobilePanelOpen(false);
          }}
          className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:opacity-95"
        >
          <MessageSquarePlus className="h-4 w-4" /> New Research Chat
        </button>
        <button
          onClick={() => setMobilePanelOpen(false)}
          className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 lg:hidden"
          aria-label="Close sessions panel"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Sessions */}
      <div className="max-h-56 overflow-y-auto border-b border-slate-100 p-3">
        <div className="mb-2 px-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
          Chat Sessions
        </div>
        <div className="space-y-1">
          {sessions.map((s) => (
            <div
              key={s.id}
              onClick={() => {
                selectSession(s.id);
                setMobilePanelOpen(false);
              }}
              className={`group flex cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold transition ${
                activeSession?.id === s.id
                  ? "bg-blue-50 text-blue-800"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              <span className="truncate pr-2">{s.title}</span>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleDeleteSession(s.id);
                }}
                className="opacity-100 transition lg:opacity-0 lg:group-hover:opacity-100 hover:text-rose-600"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Document Scope Selector */}
      <div className="flex-1 overflow-y-auto p-3">
        <div className="mb-2 flex items-center justify-between px-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Paper Scope ({scopedPaperIds.length === 0 ? "All" : scopedPaperIds.length})
          </span>
          {scopedPaperIds.length > 0 && (
            <button
              onClick={() => setScopedPaperIds([])}
              className="text-[11px] font-bold text-blue-600 hover:underline"
            >
              Select All
            </button>
          )}
        </div>
        {papers.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
            No papers uploaded yet.{" "}
            <Link href="/library" className="font-bold text-blue-600 underline">
              Add PDFs
            </Link>
          </div>
        ) : (
          <div className="space-y-1.5">
            {papers.map((p) => {
              const selected = scopedPaperIds.includes(p.id);
              return (
                <button
                  key={p.id}
                  onClick={() => togglePaperScope(p.id)}
                  className={`flex w-full items-start gap-2 rounded-xl border p-2.5 text-left text-xs transition ${
                    selected
                      ? "border-blue-300 bg-blue-50/70 text-slate-900"
                      : "border-slate-100 bg-slate-50/50 text-slate-600 hover:border-slate-200"
                  }`}
                >
                  {selected ? (
                    <CheckSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600" />
                  ) : (
                    <Square className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                  )}
                  <div className="min-w-0">
                    <div className="line-clamp-2 font-semibold leading-snug">{p.title}</div>
                    <div className="mt-0.5 text-[10px] text-slate-400">
                      {p.year || "PDF"} · {p.page_count} pages
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <AppShell>
      <div className="flex h-full flex-col lg:flex-row">
        {/* Desktop Control Panel */}
        <aside className="hidden w-80 shrink-0 border-r border-slate-200 lg:block">
          <ControlPanel />
        </aside>

        {/* Mobile Sessions & Scope Drawer */}
        {mobilePanelOpen && (
          <div className="fixed inset-0 z-40 flex lg:hidden">
            <div
              className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
              onClick={() => setMobilePanelOpen(false)}
            />
            <div className="relative z-10 h-full w-80 max-w-[85vw] shadow-2xl">
              <ControlPanel />
            </div>
          </div>
        )}

        {/* Main Chat Area */}
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-[var(--bg-canvas)]">
          {/* Chat Header */}
          <div className="flex flex-col gap-2.5 border-b border-slate-200 bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-3.5">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMobilePanelOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100 lg:hidden"
                >
                  <PanelLeft className="h-3.5 w-3.5 text-blue-600" />
                  Sessions & Scope ({scopedPaperIds.length === 0 ? "All" : scopedPaperIds.length})
                </button>
                <h1 className="truncate text-sm font-extrabold text-slate-950 sm:text-base">
                  {activeSession?.title || "AI Research Chatbot"}
                </h1>
              </div>
              <p className="mt-0.5 hidden text-xs text-slate-500 sm:block">
                Grounded multi-document Q&A with conversational query rewriting & verifiable page citations
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as typeof mode)}
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-700 outline-none sm:flex-none sm:px-3"
              >
                <option value="hybrid_rerank">Hybrid + RRF + Reranking</option>
                <option value="hybrid">Hybrid Search (Dense + BM25)</option>
                <option value="vector">Basic Vector Search</option>
              </select>
              {activeSession && (
                <a
                  href={getApiUrl(`/api/chat/sessions/${activeSession.id}/export`)}
                  download={`${activeSession.title.replace(/\s+/g, "_")}.md`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Export MD</span>
                </a>
              )}
            </div>
          </div>

          {error && (
            <div className="mx-4 mt-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800 sm:mx-6 sm:mt-4">
              {error}
            </div>
          )}

          {/* Messages */}
          <div className="flex-1 space-y-5 overflow-y-auto px-3.5 py-4 sm:space-y-6 sm:px-6 sm:py-6">
            {messages.length === 0 ? (
              <div className="mx-auto max-w-2xl py-10 text-center">
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-violet-600 text-white shadow-lg shadow-blue-500/20">
                  <Sparkles className="h-7 w-7" />
                </div>
                <h2 className="text-xl font-extrabold text-slate-950">
                  ResearchPilot Conversational Assistant
                </h2>
                <p className="mt-2 text-sm text-slate-600">
                  Ask questions across {papers.length || "your"} research papers, request comparisons, simplify complex architectures, or ask multi-hop follow-ups.
                </p>
                <div className="mt-6 grid gap-2.5 text-left sm:grid-cols-2">
                  {STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      onClick={() => sendMessage(prompt)}
                      disabled={papers.length === 0}
                      className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs font-semibold text-slate-700 shadow-xs transition hover:border-blue-300 hover:bg-blue-50/40 disabled:opacity-50"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex gap-2.5 sm:gap-3.5 ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  {msg.role === "assistant" && (
                    <div className="mt-1 hidden h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-violet-600 text-white shadow-xs sm:flex">
                      <Bot className="h-4 w-4" />
                    </div>
                  )}
                  <div
                    className={`min-w-0 max-w-[92%] break-words rounded-2xl px-4 py-3 sm:max-w-3xl sm:px-5 sm:py-4 ${
                      msg.role === "user"
                        ? "bg-slate-950 text-white shadow-sm"
                        : "border border-slate-200/90 bg-white shadow-xs"
                    }`}
                  >
                    {msg.role === "user" ? (
                      <p className="text-sm leading-relaxed">{msg.content}</p>
                    ) : (
                      <div>
                        {/* Rewritten Query + Telemetry Badge */}
                        {msg.retrieval_meta && (
                          <div className="mb-3 flex flex-wrap items-center gap-2 border-b border-slate-100 pb-2.5 text-[11px]">
                            <span className="inline-flex items-center gap-1 rounded-md bg-violet-50 px-2 py-0.5 font-semibold text-violet-700">
                              <Layers className="h-3 w-3" />
                              {msg.retrieval_meta.retrieval_mode}
                            </span>
                            <span className="rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-600">
                              Dense {msg.retrieval_meta.dense_candidates ?? 0} + BM25{" "}
                              {msg.retrieval_meta.bm25_candidates ?? 0} → {msg.citations.length} cited
                            </span>
                            {msg.retrieval_meta.total_latency_ms && (
                              <span className="text-slate-400">
                                {msg.retrieval_meta.total_latency_ms} ms
                              </span>
                            )}
                            {msg.retrieval_meta.was_rewritten && msg.rewritten_query && (
                              <span className="w-full truncate text-[11px] italic text-slate-500">
                                Rewritten query: {msg.rewritten_query}
                              </span>
                            )}
                          </div>
                        )}

                        {msg.content ? (
                          <MarkdownView
                            content={msg.content}
                            citations={msg.citations}
                            onCitationClick={setActiveCitation}
                          />
                        ) : (
                          <div className="flex items-center gap-2 text-xs text-slate-400">
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            Retrieving passages & synthesizing grounded response...
                          </div>
                        )}

                        {/* Source Citations Cards */}
                        {msg.citations && msg.citations.length > 0 && (
                          <div className="mt-4 border-t border-slate-100 pt-3">
                            <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              Verifiable Sources (click to inspect passage & PDF page)
                            </div>
                            <div className="grid gap-2 sm:grid-cols-2">
                              {msg.citations.map((c) => (
                                <button
                                  key={`${msg.id}-${c.index}`}
                                  onClick={() => setActiveCitation(c)}
                                  className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 text-left transition hover:border-blue-300 hover:bg-blue-50/50"
                                >
                                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-blue-600 text-[10px] font-bold text-white">
                                    {c.index}
                                  </span>
                                  <div className="min-w-0">
                                    <div className="truncate text-xs font-bold text-slate-900">
                                      {c.paper_title}
                                    </div>
                                    <div className="flex items-center gap-1.5 text-[10px] text-slate-500">
                                      <FileText className="h-3 w-3" />
                                      Page {c.page_number} · {c.section_heading}
                                    </div>
                                  </div>
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Suggested Follow-ups */}
                        {msg.retrieval_meta?.suggested_followups &&
                          msg.retrieval_meta.suggested_followups.length > 0 && (
                            <div className="mt-3 flex flex-wrap gap-1.5">
                              {msg.retrieval_meta.suggested_followups.map((fq) => (
                                <button
                                  key={fq}
                                  onClick={() => sendMessage(fq)}
                                  className="rounded-full border border-blue-200 bg-blue-50/60 px-3 py-1 text-[11px] font-semibold text-blue-700 transition hover:bg-blue-100"
                                >
                                  + {fq}
                                </button>
                              ))}
                            </div>
                          )}
                      </div>
                    )}
                  </div>
                  {msg.role === "user" && (
                    <div className="mt-1 hidden h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-200 text-slate-700 sm:flex">
                      <User className="h-4 w-4" />
                    </div>
                  )}
                </div>
              ))
            )}
            <div ref={bottomRef} />
          </div>

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
            className="border-t border-slate-200 bg-white px-3.5 py-3 sm:px-6 sm:py-4"
          >
            <div className="mx-auto flex max-w-4xl items-center gap-2 sm:gap-3">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={
                  papers.length === 0
                    ? "Upload papers in Library first..."
                    : "Ask anything about your papers..."
                }
                disabled={streaming}
                className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:bg-white sm:px-4 sm:py-3"
              />
              <button
                type="submit"
                disabled={streaming || !input.trim() || papers.length === 0}
                className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-3.5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:opacity-95 disabled:opacity-50 sm:px-5 sm:py-3"
              >
                {streaming ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                <span className="hidden sm:inline">Send</span>
              </button>
            </div>
          </form>
        </div>
      </div>

      <CitationDrawer citation={activeCitation} onClose={() => setActiveCitation(null)} />
    </AppShell>
  );
}
