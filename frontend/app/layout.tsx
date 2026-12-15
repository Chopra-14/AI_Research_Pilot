import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ResearchPilot AI — Advanced Multi-Document RAG Research Platform",
  description:
    "Upload academic research papers, run hybrid Qdrant + BM25 + RRF retrieval with reranking, compare methodologies, explore evidence-based research gaps, and evaluate RAG quality.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="font-sans antialiased text-slate-900 bg-[var(--bg-canvas)]">
        {children}
      </body>
    </html>
  );
}
