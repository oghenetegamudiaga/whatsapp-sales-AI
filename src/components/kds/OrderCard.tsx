"use client";

import { useState } from "react";
import {
  Bike,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  PackageCheck,
  Store,
  Truck,
} from "lucide-react";
import type { OrderStatus } from "@/lib/db/types";
import { formatCents } from "@/lib/utils/currency";
import { ModifierBadge } from "@/components/kds/ModifierBadge";
import type { KdsNextActionStatus, KdsOrder } from "@/components/kds/types";

const ETA_PRESETS = [15, 25, 40] as const;

interface OrderCardProps {
  order: KdsOrder;
  isUpdating: boolean;
  onUpdateStatus: (
    orderId: string,
    status: KdsNextActionStatus,
    etaMinutes?: number
  ) => void;
}

function formatElapsed(createdAt: string): string {
  const createdMs = new Date(createdAt).getTime();
  if (Number.isNaN(createdMs)) {
    return "";
  }
  const diffMin = Math.max(0, Math.floor((Date.now() - createdMs) / 60_000));
  if (diffMin < 1) {
    return "Just now";
  }
  if (diffMin < 60) {
    return `${diffMin}m ago`;
  }
  const hours = Math.floor(diffMin / 60);
  const mins = diffMin % 60;
  return mins > 0 ? `${hours}h ${mins}m ago` : `${hours}h ago`;
}

function getStatusPillStyle(status: OrderStatus): {
  label: string;
  className: string;
} {
  switch (status) {
    case "NEW":
      return {
        label: "NEW",
        className:
          "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
      };
    case "PREPARING":
      return {
        label: "PREPARING",
        className: "border-amber-500/40 bg-amber-500/15 text-amber-300",
      };
    case "READY":
      return {
        label: "READY",
        className: "border-sky-500/40 bg-sky-500/15 text-sky-300",
      };
    case "OUT_FOR_DELIVERY":
      return {
        label: "OUT FOR DELIVERY",
        className: "border-purple-500/40 bg-purple-500/15 text-purple-300",
      };
    case "DELIVERED":
      return {
        label: "DELIVERED",
        className: "border-slate-700 bg-slate-800/80 text-slate-300",
      };
    case "CANCELLED":
      return {
        label: "CANCELLED",
        className: "border-red-500/35 bg-red-500/15 text-red-300",
      };
    default:
      return {
        label: status,
        className: "border-slate-700 bg-slate-800 text-slate-300",
      };
  }
}

export function OrderCard({
  order,
  isUpdating,
  onUpdateStatus,
}: OrderCardProps) {
  const [selectedEta, setSelectedEta] = useState<number>(25);

  const isNew = order.status === "NEW";
  const statusPill = getStatusPillStyle(order.status);
  const isPaid = order.payment_status === "PAID";
  const isCash = order.payment_method === "CASH";

  return (
    <article
      className={`flex flex-col justify-between rounded-2xl border bg-[#141A23] p-4 shadow-lg transition ${
        isNew
          ? "border-emerald-500/60 ring-1 ring-amber-400/25"
          : "border-[#232C3B]"
      }`}
    >
      <div>
        {/* Card Header */}
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#232C3B] pb-3">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-mono text-base font-bold tabular-nums text-white">
                #{order.order_number}
              </h3>
              <span
                className={`rounded-full border px-2 py-0.5 text-[11px] font-bold tracking-wide ${statusPill.className}`}
              >
                {statusPill.label}
              </span>
            </div>

            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Clock className="h-3 w-3 text-slate-500" />
                {formatElapsed(order.created_at)}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-medium text-slate-300">
                {order.fulfillment_type === "DELIVERY" ? (
                  <>
                    <Truck className="h-3 w-3 text-sky-400" />
                    Delivery
                  </>
                ) : (
                  <>
                    <Store className="h-3 w-3 text-emerald-400" />
                    Pickup
                  </>
                )}
              </span>
            </div>
          </div>

          <span
            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide ${
              isPaid
                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                : isCash
                  ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
                  : "border-slate-700 bg-slate-800 text-slate-300"
            }`}
          >
            {isPaid ? "PAID" : isCash ? "CASH ON DELIVERY" : order.payment_status}
          </span>
        </div>

        {/* Line Items & Modifiers */}
        <ul className="my-3.5 space-y-2.5">
          {order.items.map((item) => (
            <li key={item.id} className="flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <span className="font-medium text-slate-100">
                  <span className="font-mono font-bold tabular-nums text-emerald-400">
                    {item.quantity} ×
                  </span>{" "}
                  {item.item_name_snapshot}
                </span>
                <span className="shrink-0 font-mono text-xs tabular-nums text-slate-400">
                  {formatCents(item.unit_price_cents * item.quantity)}
                </span>
              </div>

              {item.modifiers.length > 0 ? (
                <div className="flex flex-wrap gap-1.5 pl-6">
                  {item.modifiers.map((modifier) => (
                    <ModifierBadge key={modifier} label={modifier} />
                  ))}
                </div>
              ) : null}
            </li>
          ))}
        </ul>

        {/* Delivery Address & Total */}
        <div className="space-y-2 border-t border-[#232C3B] pt-3">
          {order.fulfillment_type === "DELIVERY" && order.delivery_address ? (
            <div className="flex items-start gap-2 rounded-lg bg-[#0B0F14] px-2.5 py-2 text-xs text-slate-300">
              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-400" />
              <span className="break-words">{order.delivery_address}</span>
            </div>
          ) : null}

          <div className="flex items-center justify-between text-sm font-semibold text-white">
            <span className="text-slate-400">Total</span>
            <span className="font-mono text-base tabular-nums text-white">
              {formatCents(order.total_cents)}
            </span>
          </div>
        </div>
      </div>

      {/* Footer Actions */}
      <div className="mt-4 border-t border-[#232C3B] pt-3.5">
        {order.status === "NEW" ? (
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                ETA
              </span>
              <div className="flex items-center gap-1.5">
                {ETA_PRESETS.map((minutes) => (
                  <button
                    key={minutes}
                    type="button"
                    disabled={isUpdating}
                    onClick={() => setSelectedEta(minutes)}
                    className={`rounded-md border px-2 py-1 font-mono text-xs font-semibold tabular-nums transition disabled:cursor-not-allowed disabled:opacity-50 ${
                      selectedEta === minutes
                        ? "border-emerald-500/60 bg-emerald-500/20 text-emerald-300"
                        : "border-[#232C3B] bg-[#0B0F14] text-slate-400 hover:border-slate-600 hover:text-slate-200"
                    }`}
                  >
                    {minutes}m
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isUpdating}
                onClick={() =>
                  onUpdateStatus(order.id, "PREPARING", selectedEta)
                }
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-3 py-2.5 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isUpdating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : null}
                <span className="tabular-nums">
                  Accept · ready in {selectedEta} min
                </span>
              </button>
              <button
                type="button"
                disabled={isUpdating}
                onClick={() => onUpdateStatus(order.id, "CANCELLED")}
                className="rounded-xl border border-slate-700 bg-[#0B0F14] px-3 py-2.5 text-xs font-medium text-slate-400 transition hover:border-red-500/40 hover:text-red-300 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : null}

        {order.status === "PREPARING" ? (
          <div className="flex flex-col gap-2">
            {order.eta_minutes ? (
              <p className="text-xs tabular-nums text-amber-300">
                Target ETA: ~{order.eta_minutes} min
              </p>
            ) : null}
            <button
              type="button"
              disabled={isUpdating}
              onClick={() => onUpdateStatus(order.id, "READY")}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-sky-600 px-3 py-2.5 text-xs font-semibold text-white transition hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isUpdating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <PackageCheck className="h-4 w-4" />
              )}
              <span>Mark Ready</span>
            </button>
          </div>
        ) : null}

        {order.status === "READY" ? (
          order.fulfillment_type === "DELIVERY" ? (
            <button
              type="button"
              disabled={isUpdating}
              onClick={() => onUpdateStatus(order.id, "OUT_FOR_DELIVERY")}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-purple-600 px-3 py-2.5 text-xs font-semibold text-white transition hover:bg-purple-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isUpdating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Bike className="h-4 w-4" />
              )}
              <span>Rider on the way</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={isUpdating}
              onClick={() => onUpdateStatus(order.id, "DELIVERED")}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-3 py-2.5 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isUpdating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              <span>Mark Delivered</span>
            </button>
          )
        ) : null}

        {order.status === "OUT_FOR_DELIVERY" ? (
          <button
            type="button"
            disabled={isUpdating}
            onClick={() => onUpdateStatus(order.id, "DELIVERED")}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-3 py-2.5 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isUpdating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )}
            <span>Mark Delivered</span>
          </button>
        ) : null}

        {order.status === "DELIVERED" || order.status === "CANCELLED" ? (
          <p className="text-center text-xs text-slate-500">
            {order.status === "DELIVERED"
              ? "Order completed"
              : "Order cancelled"}
          </p>
        ) : null}
      </div>
    </article>
  );
}
