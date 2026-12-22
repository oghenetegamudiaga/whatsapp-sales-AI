"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Database,
  LogOut,
  MessageSquare,
  Volume2,
  VolumeX,
} from "lucide-react";
import { KitchenBoard } from "@/components/kds/KitchenBoard";

export default function KitchenPage() {
  const router = useRouter();
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [mode, setMode] = useState<"supabase" | "memory" | null>(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  async function handleLogout() {
    setIsLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setIsLoggingOut(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#0B0F14] text-slate-100">
      {/* Top KDS Header */}
      <header className="sticky top-0 z-10 border-b border-slate-800/80 bg-[#0B0F14]/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#141A23] px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:border-slate-700 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Launchpad</span>
            </Link>

            <div className="flex items-center gap-2.5">
              <span className="text-lg" aria-hidden="true">
                🍔
              </span>
              <h1 className="text-sm font-semibold text-white sm:text-base">
                Patty Lane · Kitchen
              </h1>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                Live
              </span>
              {mode ? (
                <span className="hidden items-center gap-1 rounded-full border border-slate-800 bg-[#141A23] px-2.5 py-0.5 text-[11px] text-slate-400 sm:inline-flex">
                  <Database className="h-3 w-3" />
                  {mode === "supabase" ? "Supabase" : "In-Memory"}
                </span>
              ) : null}
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setSoundEnabled((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                soundEnabled
                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                  : "border-slate-800 bg-[#141A23] text-slate-400 hover:border-slate-700 hover:text-slate-200"
              }`}
            >
              {soundEnabled ? (
                <Volume2 className="h-3.5 w-3.5" />
              ) : (
                <VolumeX className="h-3.5 w-3.5" />
              )}
              <span>{soundEnabled ? "Sound On" : "Sound Off"}</span>
            </button>

            <Link
              href="/simulator"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#141A23] px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-slate-700 hover:text-white"
            >
              <MessageSquare className="h-3.5 w-3.5 text-emerald-400" />
              <span>Simulator</span>
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              disabled={isLoggingOut}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#141A23] px-2.5 py-1.5 text-xs font-medium text-slate-400 transition hover:border-slate-700 hover:text-slate-200 disabled:opacity-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Log out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <KitchenBoard soundEnabled={soundEnabled} onModeChange={setMode} />
      </main>
    </div>
  );
}
