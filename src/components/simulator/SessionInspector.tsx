"use client";

import { Bot, Database, Hand, ShoppingBag } from "lucide-react";
import { formatCents } from "@/lib/utils/currency";
import type { SimulatorConversationSummary } from "@/components/simulator/types";

interface SessionInspectorProps {
  mode: "supabase" | "memory" | null;
  conversation: SimulatorConversationSummary | null;
}

export function SessionInspector({
  mode,
  conversation,
}: SessionInspectorProps) {
  const cart = conversation?.cart ?? [];
  const subtotalCents = cart.reduce(
    (sum, item) => sum + item.unitPriceCents * item.quantity,
    0
  );

  return (
    <aside className="flex flex-col gap-5 rounded-2xl border border-slate-800 bg-[#111720] p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-4">
        <div>
          <h2 className="text-sm font-semibold text-white">
            Session Inspector
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Live conversation state and server-verified draft cart
          </p>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
            mode === "supabase"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
              : "border-amber-500/30 bg-amber-500/10 text-amber-300"
          }`}
        >
          <Database className="h-3.5 w-3.5" />
          <span>{mode === "supabase" ? "Supabase" : "In-Memory"}</span>
        </span>
      </div>

      {/* State & Handoff Pills */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border border-slate-800 bg-[#0B0F14] p-3">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
            State
          </p>
          <p className="mt-1.5 inline-flex rounded-md border border-sky-500/25 bg-sky-500/10 px-2 py-0.5 font-mono text-xs font-semibold text-sky-300">
            {conversation?.state ?? "LOADING"}
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0B0F14] p-3">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
            Automation
          </p>
          {conversation?.handoffActive ? (
            <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-md border border-red-500/30 bg-red-500/15 px-2 py-0.5 text-xs font-semibold text-red-300">
              <Hand className="h-3.5 w-3.5" />
              <span>Handoff Active</span>
            </p>
          ) : (
            <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-xs font-semibold text-emerald-300">
              <Bot className="h-3.5 w-3.5" />
              <span>Bot Active</span>
            </p>
          )}
        </div>
      </div>

      {/* Live Draft Cart */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-[#0B0F14] p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShoppingBag className="h-4 w-4 text-slate-400" />
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
              Draft Cart
            </h3>
          </div>
          <span className="font-mono text-xs tabular-nums text-slate-400">
            {cart.reduce((sum, item) => sum + item.quantity, 0)} items
          </span>
        </div>

        {cart.length === 0 ? (
          <p className="py-4 text-center text-xs text-slate-500">
            No items in draft cart yet.
          </p>
        ) : (
          <div className="flex flex-col divide-y divide-slate-800/80">
            {cart.map((item) => (
              <div key={item.menuItemId} className="py-2.5 first:pt-0 last:pb-0">
                <div className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="font-medium text-slate-100">
                    <span className="font-mono tabular-nums text-emerald-400">
                      {item.quantity} ×
                    </span>{" "}
                    {item.name}
                  </span>
                  <span className="shrink-0 font-mono text-xs tabular-nums text-slate-300">
                    {formatCents(item.unitPriceCents * item.quantity)}
                  </span>
                </div>

                {item.modifiers.length > 0 ? (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {item.modifiers.map((modifier) => (
                      <span
                        key={modifier}
                        className="rounded-md border border-red-500/35 bg-red-500/20 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-red-300"
                      >
                        {modifier}
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}

        {cart.length > 0 ? (
          <div className="flex items-center justify-between border-t border-slate-800 pt-3 text-sm font-semibold text-white">
            <span>Subtotal</span>
            <span className="font-mono tabular-nums text-emerald-300">
              {formatCents(subtotalCents)}
            </span>
          </div>
        ) : null}
      </div>
    </aside>
  );
}
