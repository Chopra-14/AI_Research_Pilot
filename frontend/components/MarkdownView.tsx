"use client";

import React from "react";
import type { Citation } from "@/lib/types";

interface MarkdownViewProps {
  content: string;
  citations?: Citation[];
  onCitationClick?: (citation: Citation) => void;
}

function renderInline(
  text: string,
  citations?: Citation[],
  onCitationClick?: (citation: Citation) => void
) {
  // Split on bold (**...**), italic (*...*), inline code (`...`), and citation tokens ([1])
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\[\d+\])/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={idx} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={idx}
          className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-violet-700"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    const citeMatch = part.match(/^\[(\d+)\]$/);
    if (citeMatch) {
      const num = parseInt(citeMatch[1], 10);
      const found = citations?.find((c) => c.index === num);
      if (found && onCitationClick) {
        return (
          <button
            key={idx}
            type="button"
            onClick={() => onCitationClick(found)}
            title={`${found.paper_title} — Page ${found.page_number}`}
            className="mx-0.5 inline-flex items-center rounded-md border border-blue-200 bg-blue-50 px-1.5 py-0.5 text-[11px] font-semibold text-blue-700 transition hover:border-blue-400 hover:bg-blue-100"
          >
            [{num}]
          </button>
        );
      }
      return (
        <span
          key={idx}
          className="mx-0.5 inline-flex items-center rounded bg-slate-100 px-1 text-[11px] font-semibold text-slate-700"
        >
          [{num}]
        </span>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export default function MarkdownView({ content, citations, onCitationClick }: MarkdownViewProps) {
  const lines = content.split("\n");
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];

  const flushList = (keyPrefix: string) => {
    if (!listItems.length) return;
    blocks.push(
      <ul key={`${keyPrefix}-ul`} className="my-2 space-y-1.5 pl-4">
        {listItems.map((item, i) => (
          <li key={i} className="relative pl-2 text-sm leading-relaxed text-slate-700 before:absolute before:-left-3 before:top-2 before:h-1.5 before:w-1.5 before:rounded-full before:bg-blue-500">
            {renderInline(item, citations, onCitationClick)}
          </li>
        ))}
      </ul>
    );
    listItems = [];
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(`empty-${idx}`);
      return;
    }
    if (line.startsWith("### ")) {
      flushList(`h3-${idx}`);
      blocks.push(
        <h3 key={idx} className="mt-4 mb-1.5 text-sm font-bold tracking-tight text-slate-900">
          {renderInline(line.slice(4), citations, onCitationClick)}
        </h3>
      );
      return;
    }
    if (line.startsWith("## ")) {
      flushList(`h2-${idx}`);
      blocks.push(
        <h2 key={idx} className="mt-5 mb-2 border-b border-slate-100 pb-1 text-base font-bold text-slate-900">
          {renderInline(line.slice(3), citations, onCitationClick)}
        </h2>
      );
      return;
    }
    if (line.startsWith("# ")) {
      flushList(`h1-${idx}`);
      blocks.push(
        <h1 key={idx} className="mt-2 mb-3 text-lg font-extrabold text-slate-950">
          {renderInline(line.slice(2), citations, onCitationClick)}
        </h1>
      );
      return;
    }
    if (line.startsWith("- ") || line.startsWith("* ")) {
      listItems.push(line.slice(2));
      return;
    }
    flushList(`p-${idx}`);
    blocks.push(
      <p key={idx} className="my-1.5 text-sm leading-relaxed text-slate-700">
        {renderInline(line, citations, onCitationClick)}
      </p>
    );
  });
  flushList("end");

  return <div className="space-y-0.5">{blocks}</div>;
}
