"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BookMarked,
  Compass,
  FileSearch,
  GitCompare,
  Home,
  LayoutDashboard,
  Library,
  LogIn,
  LogOut,
  Menu,
  MessageSquareText,
  Settings,
  Sparkles,
  UserCircle2,
  X,
} from "lucide-react";
import { api, clearAuthSession, getStoredUser, type AuthUser } from "@/lib/api";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/library", label: "Research Library", icon: Library },
  { href: "/research-chat", label: "AI Research Chatbot", icon: MessageSquareText, badge: "Core" },
  { href: "/compare", label: "Paper Comparison", icon: GitCompare },
  { href: "/literature-review", label: "Literature Review", icon: BookMarked },
  { href: "/gap-explorer", label: "Research Gap Explorer", icon: Compass },
  { href: "/insights", label: "Paper Insights", icon: FileSearch },
  { href: "/evaluation", label: "RAG Evaluation", icon: Activity },
  { href: "/settings", label: "Settings", icon: Settings },
];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [status, setStatus] = useState<{ vectors: number; ok: boolean } | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    setUser(getStoredUser());
    api
      .health()
      .then((h) => setStatus({ vectors: h.qdrant_vectors, ok: h.status === "ok" }))
      .catch(() => setStatus({ vectors: 0, ok: false }));
  }, [pathname]);

  const SidebarContent = () => (
    <div className="flex h-full flex-col bg-slate-950 text-slate-100">
      {/* Brand */}
      <div className="flex items-center justify-between border-b border-slate-800/80 px-5 py-5">
        <Link href="/" className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 via-indigo-500 to-violet-600 shadow-lg shadow-blue-500/25">
            <Sparkles className="h-5 w-5 text-white" />
          </div>
          <div>
            <div className="text-sm font-extrabold tracking-tight text-white">ResearchPilot AI</div>
            <div className="text-[11px] font-medium text-blue-300/80">Advanced RAG Workspace</div>
          </div>
        </Link>
        <button
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 lg:hidden"
          onClick={() => setMobileOpen(false)}
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        <div className="mb-2 px-3 text-[10px] font-bold uppercase tracking-widest text-slate-500">
          Workspace
        </div>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={`group flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                active
                  ? "bg-gradient-to-r from-blue-600/90 to-violet-600/90 text-white shadow-md shadow-blue-900/30"
                  : "text-slate-300 hover:bg-slate-900 hover:text-white"
              }`}
            >
              <span className="flex items-center gap-3">
                <Icon
                  className={`h-4 w-4 ${
                    active ? "text-white" : "text-slate-400 group-hover:text-blue-400"
                  }`}
                />
                {item.label}
              </span>
              {item.badge && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    active
                      ? "bg-white/20 text-white"
                      : "bg-blue-500/15 text-blue-300 ring-1 ring-blue-500/30"
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* Engine & Account Footer */}
      <div className="space-y-2.5 border-t border-slate-800/80 p-4">
        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-300">Qdrant Hybrid Engine</span>
            <span className="flex items-center gap-1.5 text-[11px] font-semibold">
              <span
                className={`h-2 w-2 rounded-full ${
                  status?.ok ? "bg-emerald-400 shadow-xs shadow-emerald-400" : "bg-amber-400"
                }`}
              />
              <span className={status?.ok ? "text-emerald-300" : "text-amber-300"}>
                {status?.ok ? "Online" : "Connecting"}
              </span>
            </span>
          </div>
          <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
            <span>Indexed Vectors</span>
            <span className="font-mono font-semibold text-slate-200">
              {status ? status.vectors : "—"}
            </span>
          </div>
          <Link
            href="/"
            className="mt-2.5 flex items-center gap-1.5 text-[11px] font-medium text-slate-400 transition hover:text-blue-300"
          >
            <Home className="h-3 w-3" /> Back to Overview Page
          </Link>
        </div>

        {user ? (
          <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/60 px-3 py-2">
            <div className="flex min-w-0 items-center gap-2">
              <UserCircle2 className="h-4 w-4 shrink-0 text-blue-400" />
              <div className="min-w-0">
                <div className="truncate text-[11px] font-bold text-slate-200">{user.name}</div>
                <div className="truncate text-[10px] text-slate-400">{user.email}</div>
              </div>
            </div>
            <button
              onClick={() => {
                clearAuthSession();
                setUser(null);
              }}
              title="Sign out"
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <Link
            href="/login"
            className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/60 px-3 py-2 text-xs font-semibold text-slate-300 transition hover:bg-slate-800 hover:text-white"
          >
            <LogIn className="h-3.5 w-3.5 text-blue-400" /> Sign In / Register
          </Link>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex h-[100dvh] overflow-hidden bg-[var(--bg-canvas)]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-68 shrink-0 lg:block">
        <SidebarContent />
      </aside>

      {/* Mobile Sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 h-full w-72 max-w-[85vw]">
            <SidebarContent />
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-slate-200/80 bg-white/90 px-4 backdrop-blur-md lg:hidden">
          <button
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
            className="rounded-lg p-2 text-slate-700 hover:bg-slate-100"
          >
            <Menu className="h-5 w-5" />
          </button>
          <Link href="/dashboard" className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-blue-600 to-violet-600 text-white">
              <Sparkles className="h-4 w-4" />
            </span>
            <span className="text-sm font-extrabold text-slate-900">ResearchPilot AI</span>
          </Link>
          <Link
            href="/research-chat"
            className="rounded-lg bg-gradient-to-r from-blue-600 to-violet-600 px-3 py-1.5 text-xs font-semibold text-white"
          >
            Chat
          </Link>
        </header>

        <main className="flex-1 overflow-x-hidden overflow-y-auto">{children}</main>
      </div>
    </div>
  );
}
