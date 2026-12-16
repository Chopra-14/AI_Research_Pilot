"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  BookOpen,
  Database,
  ExternalLink,
  FileText,
  FolderPlus,
  Loader2,
  Sparkles,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import AppShell from "@/components/AppShell";
import { api, getApiUrl } from "@/lib/api";
import type { Paper, Project } from "@/lib/types";

export default function LibraryPage() {
  const [papers, setPapers] = useState<Paper[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProject, setSelectedProject] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<string>("");
  const [seeding, setSeeding] = useState(false);
  const [newProjName, setNewProjName] = useState("");
  const [showProjModal, setShowProjModal] = useState(false);
  const [inspectPaper, setInspectPaper] = useState<Paper | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadData = async (projId = selectedProject) => {
    setLoading(true);
    try {
      const [pList, projList] = await Promise.all([
        api.listPapers(projId || undefined),
        api.listProjects(),
      ]);
      setPapers(pList);
      setProjects(projList);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load library");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedProject]);

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || !fileList.length) return;
    const files = Array.from(fileList);
    setUploading(true);
    setError(null);
    const failed: string[] = [];

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        setUploadProgress(`Uploading ${i + 1} of ${files.length}: ${file.name}`);
        try {
          const res = await api.uploadPapers([file], selectedProject || undefined);
          if (res.errors && res.errors.length) {
            failed.push(...res.errors);
          }
        } catch (e: unknown) {
          failed.push(`${file.name}: ${e instanceof Error ? e.message : "Upload failed"}`);
        }
      }
      await loadData();
      if (failed.length) {
        setError(`Some files failed to upload: ${failed.join(" | ")}`);
      }
    } finally {
      setUploading(false);
      setUploadProgress("");
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleSeed = async () => {
    setSeeding(true);
    setError(null);
    try {
      await api.seedSamples();
      await loadData();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to seed sample papers");
    } finally {
      setSeeding(false);
    }
  };

  const handleDelete = async (paperId: string) => {
    try {
      await api.deletePaper(paperId);
      if (inspectPaper?.id === paperId) setInspectPaper(null);
      await loadData();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to delete paper");
    }
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjName.trim()) return;
    await api.createProject({ name: newProjName.trim() });
    setNewProjName("");
    setShowProjModal(false);
    await loadData();
  };

  const openInspector = async (paperId: string) => {
    const full = await api.getPaper(paperId);
    setInspectPaper(full);
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
        <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-950">Research Library</h1>
            <p className="mt-1 text-sm text-slate-600">
              Upload academic PDFs, extract metadata, and index structure-aware chunks into Qdrant.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => setShowProjModal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <FolderPlus className="h-4 w-4 text-blue-600" /> New Project
            </button>
            <button
              onClick={handleSeed}
              disabled={seeding}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
            >
              {seeding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Database className="h-4 w-4" />}
              Load Sample Crop Papers
            </button>
          </div>
        </div>

        {error && (
          <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {error}
          </div>
        )}

        {/* Project Pills */}
        <div className="mb-6 flex flex-wrap items-center gap-2">
          <button
            onClick={() => setSelectedProject("")}
            className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
              selectedProject === ""
                ? "bg-slate-900 text-white"
                : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            All Projects
          </button>
          {projects.map((proj) => (
            <button
              key={proj.id}
              onClick={() => setSelectedProject(proj.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                selectedProject === proj.id
                  ? "bg-blue-600 text-white"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {proj.name} ({proj.paper_count ?? 0})
            </button>
          ))}
        </div>

        {/* Upload Dropzone */}
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            handleFiles(e.dataTransfer.files);
          }}
          onClick={() => fileInputRef.current?.click()}
          className="mb-8 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-blue-200 bg-gradient-to-b from-white to-blue-50/40 p-8 text-center transition hover:border-blue-400 hover:bg-blue-50/60"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,application/pdf"
            multiple
            className="hidden"
            onChange={(e) => handleFiles(e.target.files)}
          />
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-md shadow-blue-500/20">
            {uploading ? (
              <Loader2 className="h-6 w-6 animate-spin" />
            ) : (
              <UploadCloud className="h-6 w-6" />
            )}
          </div>
          <div className="text-sm font-bold text-slate-900">
            {uploading
              ? uploadProgress || "Parsing PDF, chunking sections & indexing vectors..."
              : "Drag & drop research paper PDFs here, or click to browse"}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Extracts title, authors, abstract, section headings, and page-level embeddings automatically.
          </p>
        </div>

        {/* Papers Grid */}
        {loading ? (
          <div className="flex items-center justify-center py-16 text-sm text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading research papers...
          </div>
        ) : papers.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center">
            <BookOpen className="mx-auto mb-3 h-10 w-10 text-slate-300" />
            <div className="text-base font-bold text-slate-800">No papers in this view</div>
            <p className="mt-1 text-sm text-slate-500">
              Upload PDFs above or click <strong>Load Sample Crop Papers</strong> to explore 4 pre-built academic papers.
            </p>
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2">
            {papers.map((paper) => (
              <div
                key={paper.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs transition hover:border-blue-300 hover:shadow-md"
              >
                <div>
                  <div className="mb-2 flex items-start justify-between gap-3">
                    <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-blue-700">
                      <FileText className="h-3 w-3" /> {paper.year || "PDF"} · {paper.page_count}p
                    </span>
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                      {paper.chunk_count} chunks indexed
                    </span>
                  </div>
                  <h3 className="text-base font-extrabold leading-snug text-slate-950">
                    {paper.title}
                  </h3>
                  <div className="mt-1 text-xs font-medium text-slate-500">
                    {paper.authors.join(", ")} {paper.venue ? `· ${paper.venue}` : ""}
                  </div>
                  <p className="mt-3 line-clamp-3 text-xs leading-relaxed text-slate-600">
                    {paper.abstract || "No abstract detected."}
                  </p>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => openInspector(paper.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-blue-300" /> Inspect Chunks
                    </button>
                    <a
                      href={getApiUrl(`/api/papers/${paper.id}/file`)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      PDF <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                  <button
                    onClick={() => handleDelete(paper.id)}
                    className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                    title="Delete paper"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* New Project Modal */}
      {showProjModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleCreateProject}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-950">Create Research Project</h3>
              <button type="button" onClick={() => setShowProjModal(false)}>
                <X className="h-4 w-4 text-slate-400" />
              </button>
            </div>
            <input
              type="text"
              required
              value={newProjName}
              onChange={(e) => setNewProjName(e.target.value)}
              placeholder="e.g., Multimodal Plant Pathology"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-blue-500"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowProjModal(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white"
              >
                Create Project
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Paper Chunk Inspector Drawer */}
      {inspectPaper && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/40 backdrop-blur-xs">
          <div className="flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-200 bg-slate-950 px-6 py-5 text-white">
              <div>
                <div className="text-xs font-semibold text-blue-300">
                  Structure-Aware Chunks ({inspectPaper.chunk_count})
                </div>
                <h3 className="mt-1 text-base font-bold">{inspectPaper.title}</h3>
              </div>
              <button onClick={() => setInspectPaper(null)} className="p-1 text-slate-300 hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto p-6">
              {(inspectPaper as Paper & { chunks?: Array<{ id: string; page_number: number; section_heading: string; content: string; token_count: number }> }).chunks?.map(
                (chunk, i) => (
                  <div key={chunk.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                    <div className="mb-1.5 flex items-center justify-between text-xs font-bold">
                      <span className="text-blue-700">
                        Chunk #{i + 1} · {chunk.section_heading}
                      </span>
                      <span className="text-slate-500">
                        Page {chunk.page_number} · {chunk.token_count} words
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-700">{chunk.content}</p>
                  </div>
                )
              )}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
