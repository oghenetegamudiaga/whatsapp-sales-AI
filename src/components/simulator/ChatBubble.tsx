"use client";

import { Fragment, useState } from "react";
import { List, Minus, Plus, ShoppingCart } from "lucide-react";
import type { Message } from "@/lib/db/types";
import { formatCents } from "@/lib/utils/currency";
import {
  extractListPayload,
  extractProductCards,
  extractReplyButtons,
  type ActiveListSheet,
} from "@/components/simulator/types";

interface ChatBubbleProps {
  message: Message;
  isLatestInteractive: boolean;
  isLoading: boolean;
  onButtonReply: (interactiveId: string, interactiveTitle: string) => void;
  onOpenList: (sheet: ActiveListSheet) => void;
  onCartSubmit: (
    cartItems: Array<{ menuItemId: string; quantity: number }>
  ) => void;
}

function formatMessageTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

const HTTPS_URL_PATTERN = /(https:\/\/[^\s]+)/g;

function renderTextWithHttpsLinks(text: string) {
  const segments = text.split(HTTPS_URL_PATTERN);
  return segments.map((segment, index) => {
    if (!segment.startsWith("https://")) {
      return <Fragment key={index}>{segment}</Fragment>;
    }

    const match = segment.match(/^(https:\/\/[^\s]+?)([.,!?;:)\]]*)$/);
    const url = match ? match[1] : segment;
    const trailing = match ? match[2] : "";

    return (
      <Fragment key={index}>
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="break-all font-medium text-emerald-300 underline decoration-emerald-400/60 underline-offset-2 transition hover:text-emerald-200"
        >
          {url}
        </a>
        {trailing}
      </Fragment>
    );
  });
}

export function ChatBubble({
  message,
  isLatestInteractive,
  isLoading,
  onButtonReply,
  onOpenList,
  onCartSubmit,
}: ChatBubbleProps) {
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [submittedCart, setSubmittedCart] = useState(false);

  const isInbound = message.direction === "inbound";
  const interactiveDisabled = !isLatestInteractive || isLoading;

  const buttons =
    message.content_type === "interactive_buttons"
      ? extractReplyButtons(message)
      : [];
  const listData =
    message.content_type === "interactive_list"
      ? extractListPayload(message)
      : null;
  const productCards =
    message.content_type === "product_cards"
      ? extractProductCards(message)
      : null;

  const selectedEntries = productCards
    ? productCards.items
        .map((item) => ({
          item,
          quantity: quantities[item.menuItemId] ?? 0,
        }))
        .filter((entry) => entry.quantity > 0)
    : [];

  const totalSelectedCount = selectedEntries.reduce(
    (sum, entry) => sum + entry.quantity,
    0
  );
  const totalSelectedCents = selectedEntries.reduce(
    (sum, entry) => sum + entry.item.priceCents * entry.quantity,
    0
  );
  const cardCurrency = productCards?.items[0]?.currency ?? "USD";

  function adjustQty(menuItemId: string, delta: number) {
    setQuantities((prev) => {
      const current = prev[menuItemId] ?? 0;
      const next = Math.max(0, Math.min(50, current + delta));
      return { ...prev, [menuItemId]: next };
    });
  }

  function handleSubmitCart() {
    if (selectedEntries.length === 0 || interactiveDisabled || submittedCart) {
      return;
    }
    setSubmittedCart(true);
    onCartSubmit(
      selectedEntries.map((entry) => ({
        menuItemId: entry.item.menuItemId,
        quantity: entry.quantity,
      }))
    );
  }

  return (
    <div
      className={`flex flex-col ${isInbound ? "items-end" : "items-start"}`}
    >
      <div
        className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm shadow-sm ${
          isInbound
            ? "rounded-tr-sm bg-[#005C4B] text-slate-50"
            : "rounded-tl-sm bg-[#202C33] text-slate-100"
        }`}
      >
        {productCards ? (
          <div className="flex flex-col gap-2.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
              {productCards.header}
            </p>
            <div className="flex flex-col gap-2">
              {productCards.items.map((item) => {
                const qty = quantities[item.menuItemId] ?? 0;
                return (
                  <div
                    key={item.menuItemId}
                    className="rounded-xl border border-slate-700/70 bg-[#111B21] p-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-white">
                          {item.name}
                        </p>
                        {item.description ? (
                          <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-slate-400">
                            {item.description}
                          </p>
                        ) : null}
                      </div>
                      <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-emerald-300">
                        {formatCents(item.priceCents, item.currency)}
                      </span>
                    </div>

                    <div className="mt-2 flex items-center justify-end gap-2">
                      <button
                        type="button"
                        disabled={interactiveDisabled || submittedCart || qty === 0}
                        onClick={() => adjustQty(item.menuItemId, -1)}
                        className="flex h-6 w-6 items-center justify-center rounded-md border border-slate-700 bg-[#202C33] text-slate-200 transition hover:border-slate-500 disabled:cursor-not-allowed disabled:opacity-40"
                        aria-label={`Decrease quantity of ${item.name}`}
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="w-5 text-center font-mono text-xs tabular-nums text-white">
                        {qty}
                      </span>
                      <button
                        type="button"
                        disabled={interactiveDisabled || submittedCart}
                        onClick={() => adjustQty(item.menuItemId, 1)}
                        className="flex h-6 w-6 items-center justify-center rounded-md border border-emerald-500/40 bg-emerald-500/15 text-emerald-300 transition hover:bg-emerald-500/25 disabled:cursor-not-allowed disabled:opacity-40"
                        aria-label={`Increase quantity of ${item.name}`}
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {totalSelectedCount > 0 ? (
              <button
                type="button"
                disabled={interactiveDisabled || submittedCart}
                onClick={handleSubmitCart}
                className="mt-1 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <ShoppingCart className="h-3.5 w-3.5" />
                <span className="tabular-nums">
                  🛒 Send Cart ({totalSelectedCount}{" "}
                  {totalSelectedCount === 1 ? "item" : "items"} ·{" "}
                  {formatCents(totalSelectedCents, cardCurrency)})
                </span>
              </button>
            ) : null}
          </div>
        ) : (
          <p className="whitespace-pre-wrap break-words leading-relaxed">
            {renderTextWithHttpsLinks(message.body ?? "")}
          </p>
        )}

        <div className="mt-1 flex justify-end">
          <span className="text-[10px] tabular-nums text-slate-300/65">
            {formatMessageTime(message.created_at)}
          </span>
        </div>
      </div>

      {!isInbound && buttons.length > 0 ? (
        <div className="mt-1.5 flex w-[88%] flex-col gap-1.5">
          {buttons.map((btn) => (
            <button
              key={btn.id}
              type="button"
              disabled={interactiveDisabled}
              onClick={() => onButtonReply(btn.id, btn.title)}
              className={`w-full rounded-xl border px-3 py-2 text-center text-xs font-medium transition ${
                interactiveDisabled
                  ? "cursor-not-allowed border-slate-800 bg-[#182229] text-slate-500"
                  : "border-emerald-500/30 bg-[#182229] text-emerald-300 hover:border-emerald-400/60 hover:bg-[#1F2E36]"
              }`}
            >
              {btn.title}
            </button>
          ))}
        </div>
      ) : null}

      {!isInbound && listData ? (
        <div className="mt-1.5 w-[88%]">
          <button
            type="button"
            disabled={interactiveDisabled}
            onClick={() =>
              onOpenList({
                header: listData.header,
                sections: listData.sections,
              })
            }
            className={`flex w-full items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition ${
              interactiveDisabled
                ? "cursor-not-allowed border-slate-800 bg-[#182229] text-slate-500"
                : "border-emerald-500/30 bg-[#182229] text-emerald-300 hover:border-emerald-400/60 hover:bg-[#1F2E36]"
            }`}
          >
            <List className="h-3.5 w-3.5" />
            <span>{listData.buttonLabel}</span>
          </button>
        </div>
      ) : null}
    </div>
  );
}
