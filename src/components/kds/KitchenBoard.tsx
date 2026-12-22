"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, ChefHat, RefreshCw, X } from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/db/supabase-browser";
import { OrderCard } from "@/components/kds/OrderCard";
import type {
  KdsNextActionStatus,
  KdsOrder,
  KdsOrdersResponse,
  KdsStatusFilter,
} from "@/components/kds/types";

interface KitchenBoardProps {
  compact?: boolean;
  externalRefreshTrigger?: number;
  soundEnabled?: boolean;
  onModeChange?: (mode: "supabase" | "memory") => void;
  onOrderUpdated?: () => void;
}

const FILTER_TABS: Array<{ id: KdsStatusFilter; label: string }> = [
  { id: "ALL_ACTIVE", label: "All Active" },
  { id: "NEW", label: "New" },
  { id: "PREPARING", label: "Preparing" },
  { id: "READY", label: "Ready" },
  { id: "OUT_FOR_DELIVERY", label: "Out for Delivery" },
  { id: "COMPLETED", label: "Completed" },
];

function playNewOrderChime(): void {
  if (typeof window === "undefined") {
    return;
  }
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) {
    return;
  }

  try {
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [880, 1174.66];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.08, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.13);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.14);
    });

    setTimeout(() => {
      void ctx.close();
    }, 500);
  } catch {
    // Ignore browser autoplay restrictions silently
  }
}

function isOrderActive(order: KdsOrder): boolean {
  return (
    order.status === "NEW" ||
    order.status === "PREPARING" ||
    order.status === "READY" ||
    order.status === "OUT_FOR_DELIVERY"
  );
}

function isOrderCompleted(order: KdsOrder): boolean {
  return order.status === "DELIVERED" || order.status === "CANCELLED";
}

export function KitchenBoard({
  compact = false,
  externalRefreshTrigger = 0,
  soundEnabled = false,
  onModeChange,
  onOrderUpdated,
}: KitchenBoardProps) {
  const [orders, setOrders] = useState<KdsOrder[]>([]);
  const [mode, setMode] = useState<"supabase" | "memory" | null>(null);
  const [activeTab, setActiveTab] = useState<KdsStatusFilter>("ALL_ACTIVE");
  const [isLoading, setIsLoading] = useState(true);
  const [updatingIds, setUpdatingIds] = useState<Record<string, boolean>>({});
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const hasLoadedOnceRef = useRef(false);
  const knownNewOrderIdsRef = useRef<Set<string>>(new Set());
  const soundEnabledRef = useRef(soundEnabled);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  const fetchOrders = useCallback(
    async (silent = false) => {
      if (!silent) {
        setIsLoading(true);
      }

      try {
        const res = await fetch("/api/orders", {
          method: "GET",
          cache: "no-store",
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(
            typeof data?.error === "string"
              ? data.error
              : `Failed to load kitchen orders (HTTP ${res.status})`
          );
        }

        const payload = data as KdsOrdersResponse;
        setMode(payload.mode);
        onModeChange?.(payload.mode);
        setOrders(payload.orders);
        setErrorMessage(null);

        const incomingNewIds = payload.orders
          .filter((order) => order.status === "NEW")
          .map((order) => order.id);

        if (hasLoadedOnceRef.current) {
          const hasUnseenNewOrder = incomingNewIds.some(
            (id) => !knownNewOrderIdsRef.current.has(id)
          );
          if (hasUnseenNewOrder && soundEnabledRef.current) {
            playNewOrderChime();
          }
        } else {
          hasLoadedOnceRef.current = true;
        }

        knownNewOrderIdsRef.current = new Set(incomingNewIds);
      } catch (error) {
        if (!silent) {
          setErrorMessage(
            error instanceof Error
              ? error.message
              : "Failed to load kitchen orders."
          );
        }
      } finally {
        if (!silent) {
          setIsLoading(false);
        }
      }
    },
    [onModeChange]
  );

  // Initial load + external refresh trigger
  useEffect(() => {
    void fetchOrders(externalRefreshTrigger > 0);
  }, [fetchOrders, externalRefreshTrigger]);

  // Live updates: Supabase Realtime when in supabase mode, 3s polling in memory mode or fallback
  useEffect(() => {
    if (!mode) {
      return;
    }

    if (mode === "supabase") {
      try {
        const supabase = getSupabaseBrowserClient();
        const channel = supabase
          .channel("kds-orders-live")
          .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "orders" },
            () => {
              void fetchOrders(true);
            }
          )
          .subscribe();

        return () => {
          void supabase.removeChannel(channel);
        };
      } catch {
        // Fall through to polling if browser Supabase env is unavailable
      }
    }

    const intervalId = window.setInterval(() => {
      void fetchOrders(true);
    }, 3000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [mode, fetchOrders]);

  async function handleUpdateStatus(
    orderId: string,
    status: KdsNextActionStatus,
    etaMinutes?: number
  ) {
    if (updatingIds[orderId]) {
      return;
    }

    setUpdatingIds((prev) => ({ ...prev, [orderId]: true }));
    setErrorMessage(null);

    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          ...(etaMinutes !== undefined ? { etaMinutes } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          typeof data?.error === "string"
            ? data.error
            : `Failed to update order status (HTTP ${res.status})`
        );
      }

      const updatedOrder = data.order as KdsOrder;
      setOrders((prev) =>
        prev.map((order) => (order.id === updatedOrder.id ? updatedOrder : order))
      );
      onOrderUpdated?.();
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Failed to update order status."
      );
    } finally {
      setUpdatingIds((prev) => ({ ...prev, [orderId]: false }));
    }
  }

  function getTabCount(tabId: KdsStatusFilter): number {
    switch (tabId) {
      case "ALL_ACTIVE":
        return orders.filter(isOrderActive).length;
      case "COMPLETED":
        return orders.filter(isOrderCompleted).length;
      default:
        return orders.filter((order) => order.status === tabId).length;
    }
  }

  const visibleOrders = orders.filter((order) => {
    if (activeTab === "ALL_ACTIVE") {
      return isOrderActive(order);
    }
    if (activeTab === "COMPLETED") {
      return isOrderCompleted(order);
    }
    return order.status === activeTab;
  });

  return (
    <section className="flex flex-col gap-5">
      {errorMessage ? (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-xs text-red-200"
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

      {/* Filter Tabs + Manual Refresh */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="flex flex-wrap items-center gap-2"
          role="tablist"
          aria-label="Order status filters"
        >
          {FILTER_TABS.map((tab) => {
            const count = getTabCount(tab.id);
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                  selected
                    ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-200"
                    : "border-[#232C3B] bg-[#141A23] text-slate-400 hover:border-slate-600 hover:text-slate-200"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 font-mono text-[11px] tabular-nums ${
                    selected
                      ? "bg-emerald-500/25 text-emerald-200"
                      : "bg-[#0B0F14] text-slate-400"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => void fetchOrders(false)}
          disabled={isLoading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#232C3B] bg-[#141A23] px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:border-slate-600 hover:text-white disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Orders Grid */}
      {isLoading && orders.length === 0 ? (
        <div className="rounded-2xl border border-[#232C3B] bg-[#141A23] px-6 py-16 text-center text-sm text-slate-400">
          Loading kitchen orders...
        </div>
      ) : visibleOrders.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-[#232C3B] bg-[#141A23]/50 px-6 py-16 text-center">
          <ChefHat className="h-8 w-8 text-slate-600" />
          <div className="space-y-1">
            <p className="text-sm font-medium text-slate-300">
              No orders in this queue
            </p>
            <p className="text-xs text-slate-500">
              New confirmed orders will appear here automatically.
            </p>
          </div>
        </div>
      ) : (
        <div
          className={`grid gap-4 ${
            compact
              ? "grid-cols-1 xl:grid-cols-2"
              : "grid-cols-1 sm:grid-cols-2 xl:grid-cols-3"
          }`}
        >
          {visibleOrders.map((order) => (
            <OrderCard
              key={order.id}
              order={order}
              isUpdating={Boolean(updatingIds[order.id])}
              onUpdateStatus={handleUpdateStatus}
            />
          ))}
        </div>
      )}
    </section>
  );
}
