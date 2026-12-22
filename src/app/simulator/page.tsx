"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  ChefHat,
  MessageSquare,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";
import type { Message } from "@/lib/db/types";
import { KitchenBoard } from "@/components/kds/KitchenBoard";
import { PhoneFrame } from "@/components/simulator/PhoneFrame";
import { SessionInspector } from "@/components/simulator/SessionInspector";
import type {
  SimulatorConversationSummary,
  SimulatorSessionResponse,
} from "@/components/simulator/types";

const QUICK_PROMPTS = [
  "Hi 👋",
  "Yes please! And no onions 🙏",
  "12 Park Avenue, Apt 4B",
] as const;

type RightPaneTab = "kds" | "inspector";

export default function SimulatorPage() {
  const [mode, setMode] = useState<"supabase" | "memory" | null>(null);
  const [conversation, setConversation] =
    useState<SimulatorConversationSummary | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isResetting, setIsResetting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [rightTab, setRightTab] = useState<RightPaneTab>("kds");
  const [kdsRefreshKey, setKdsRefreshKey] = useState(0);

  const isMutatingRef = useRef(false);
  const mutationVersionRef = useRef(0);

  const fetchSession = useCallback(async (silent: boolean) => {
    if (silent && isMutatingRef.current) {
      return;
    }

    const requestVersion = mutationVersionRef.current;

    if (!silent) {
      setIsLoading(true);
      setErrorMessage(null);
    }

    try {
      const res = await fetch("/api/simulator/session", {
        method: "GET",
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          typeof data?.error === "string"
            ? data.error
            : `Failed to load session (HTTP ${res.status})`
        );
      }

      // Discard stale background poll responses if a user send/reset started meanwhile
      if (silent && (isMutatingRef.current || requestVersion !== mutationVersionRef.current)) {
        return;
      }

      const payload = data as SimulatorSessionResponse;
      setMode(payload.mode);
      setConversation(payload.conversation);
      setMessages(payload.messages);
    } catch (error) {
      if (!silent) {
        setErrorMessage(
          error instanceof Error
            ? error.message
            : "Unable to load simulator session."
        );
      }
    } finally {
      if (!silent) {
        setIsLoading(false);
      }
    }
  }, []);

  const refreshSession = useCallback(() => {
    void fetchSession(true);
  }, [fetchSession]);

  // Initial load on mount
  useEffect(() => {
    void fetchSession(false);
  }, [fetchSession]);

  // Lightweight 4-second background sync so updates from /kitchen in another tab appear in chat
  useEffect(() => {
    const intervalId = window.setInterval(() => {
      if (!isMutatingRef.current) {
        void fetchSession(true);
      }
    }, 4000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [fetchSession]);

  async function sendPayload(body: Record<string, unknown>) {
    isMutatingRef.current = true;
    mutationVersionRef.current += 1;
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const res = await fetch("/api/simulator/message", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        const detailText =
          Array.isArray(data?.details) && data.details.length > 0
            ? ` (${data.details.map((d: { message?: string }) => d.message).filter(Boolean).join("; ")})`
            : "";
        throw new Error(
          `${typeof data?.error === "string" ? data.error : `Request failed (HTTP ${res.status})`}${detailText}`
        );
      }

      const payload = data as SimulatorSessionResponse;
      setMode(payload.mode);
      setConversation(payload.conversation);
      setMessages(payload.messages);

      if (
        payload.conversation.state === "ORDER_PLACED" ||
        body.interactiveId === "btn_pay_cash" ||
        body.interactiveId === "btn_pay_card"
      ) {
        setKdsRefreshKey((prev) => prev + 1);
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Failed to send message."
      );
    } finally {
      isMutatingRef.current = false;
      setIsLoading(false);
    }
  }

  async function handleReset() {
    isMutatingRef.current = true;
    mutationVersionRef.current += 1;
    setIsResetting(true);
    setErrorMessage(null);

    try {
      const res = await fetch("/api/simulator/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          typeof data?.error === "string"
            ? data.error
            : `Failed to reset chat (HTTP ${res.status})`
        );
      }

      const payload = data as SimulatorSessionResponse;
      setMode(payload.mode);
      setConversation(payload.conversation);
      setMessages(payload.messages);
      setKdsRefreshKey((prev) => prev + 1);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Failed to reset chat."
      );
    } finally {
      isMutatingRef.current = false;
      setIsResetting(false);
    }
  }

  function handleSendText(text: string) {
    void sendPayload({ type: "text", text });
  }

  function handleButtonReply(interactiveId: string, interactiveTitle: string) {
    void sendPayload({
      type: "button_reply",
      interactiveId,
      interactiveTitle,
    });
  }

  function handleListReply(interactiveId: string, interactiveTitle: string) {
    void sendPayload({
      type: "list_reply",
      interactiveId,
      interactiveTitle,
    });
  }

  function handleCartSubmit(
    cartItems: Array<{ menuItemId: string; quantity: number }>
  ) {
    void sendPayload({
      type: "cart_submit",
      cartItems,
    });
  }

  return (
    <div className="min-h-screen bg-[#0B0F14] text-slate-100">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-10 border-b border-slate-800/80 bg-[#0B0F14]/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#111720] px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:border-slate-700 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Launchpad</span>
            </Link>
            <div className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-emerald-400" />
              <h1 className="text-sm font-semibold text-white sm:text-base">
                WhatsApp AI Simulator
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              href="/kitchen"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#111720] px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-slate-700 hover:text-white"
            >
              <ChefHat className="h-3.5 w-3.5 text-amber-400" />
              <span>Full Kitchen KDS</span>
            </Link>
            <button
              type="button"
              onClick={handleReset}
              disabled={isLoading || isResetting}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#151D28] px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:bg-[#1C2634] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RotateCcw
                className={`h-3.5 w-3.5 ${isResetting ? "animate-spin" : ""}`}
              />
              <span>Reset Chat</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {errorMessage ? (
          <div
            role="alert"
            className="mb-6 flex items-start justify-between gap-3 rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-xs text-red-200"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
              <p className="leading-relaxed">{errorMessage}</p>
            </div>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="rounded p-0.5 text-red-300 hover:bg-red-500/20 hover:text-white"
              aria-label="Dismiss error"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : null}

        {/* Split-Screen Layout: ~42% Left (WhatsApp Phone) / ~58% Right (Live KDS + Inspector) */}
        <div className="grid items-start gap-6 lg:grid-cols-12">
          {/* Left Pane (~42%) */}
          <div className="flex flex-col gap-4 lg:col-span-5">
            <PhoneFrame
              messages={messages}
              isLoading={isLoading}
              onSendText={handleSendText}
              onButtonReply={handleButtonReply}
              onListReply={handleListReply}
              onCartSubmit={handleCartSubmit}
            />

            <div className="rounded-2xl border border-slate-800 bg-[#111720] p-4">
              <div className="mb-2.5 flex items-center gap-1.5 text-xs font-medium text-slate-400">
                <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
                <span>Quick-test prompts</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {QUICK_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={isLoading || isResetting}
                    onClick={() => handleSendText(prompt)}
                    className="rounded-full border border-slate-700/80 bg-[#0B0F14] px-3 py-1.5 text-xs text-slate-200 transition hover:border-emerald-500/40 hover:bg-[#151D28] hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right Pane (~58%) */}
          <div className="flex flex-col gap-4 lg:col-span-7">
            {/* Segmented Tab Switcher */}
            <div
              className="inline-flex w-fit items-center rounded-xl border border-slate-800 bg-[#111720] p-1"
              role="tablist"
              aria-label="Simulator side panel"
            >
              <button
                type="button"
                role="tab"
                aria-selected={rightTab === "kds"}
                onClick={() => setRightTab("kds")}
                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                  rightTab === "kds"
                    ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/35"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <ChefHat className="h-3.5 w-3.5" />
                <span>Live Kitchen (KDS)</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={rightTab === "inspector"}
                onClick={() => setRightTab("inspector")}
                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                  rightTab === "inspector"
                    ? "bg-sky-500/15 text-sky-300 ring-1 ring-sky-500/35"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Activity className="h-3.5 w-3.5" />
                <span>Session Inspector</span>
              </button>
            </div>

            {rightTab === "kds" ? (
              <div className="rounded-2xl border border-slate-800 bg-[#111720]/60 p-4 sm:p-5">
                <KitchenBoard
                  compact
                  externalRefreshTrigger={kdsRefreshKey}
                  onOrderUpdated={refreshSession}
                />
              </div>
            ) : (
              <SessionInspector mode={mode} conversation={conversation} />
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
