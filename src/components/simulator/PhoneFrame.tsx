"use client";

import { useEffect, useRef, useState } from "react";
import { Send } from "lucide-react";
import type { ListRow } from "@/lib/channels/types";
import type { Message } from "@/lib/db/types";
import { ChatBubble } from "@/components/simulator/ChatBubble";
import { ListDrawer } from "@/components/simulator/ListDrawer";
import type { ActiveListSheet } from "@/components/simulator/types";

interface PhoneFrameProps {
  messages: Message[];
  isLoading: boolean;
  onSendText: (text: string) => void;
  onButtonReply: (interactiveId: string, interactiveTitle: string) => void;
  onListReply: (interactiveId: string, interactiveTitle: string) => void;
  onCartSubmit: (
    cartItems: Array<{ menuItemId: string; quantity: number }>
  ) => void;
}

export function PhoneFrame({
  messages,
  isLoading,
  onSendText,
  onButtonReply,
  onListReply,
  onCartSubmit,
}: PhoneFrameProps) {
  const [draft, setDraft] = useState("");
  const [activeList, setActiveList] = useState<ActiveListSheet | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, isLoading]);

  let latestInteractiveIndex = -1;
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const m = messages[i];
    if (
      m.direction === "outbound" &&
      (m.content_type === "interactive_buttons" ||
        m.content_type === "interactive_list" ||
        m.content_type === "product_cards")
    ) {
      latestInteractiveIndex = i;
      break;
    }
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || isLoading) {
      return;
    }
    setDraft("");
    onSendText(trimmed);
  }

  function handleSelectListRow(row: ListRow) {
    onListReply(row.id, row.title);
  }

  return (
    <div className="relative flex h-[640px] w-full flex-col overflow-hidden rounded-[2rem] border border-slate-800 bg-[#0B141A] shadow-2xl">
      {/* WhatsApp Header */}
      <div className="flex items-center gap-3 border-b border-slate-800/90 bg-[#202C33] px-4 py-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-600/20 text-lg ring-1 ring-emerald-500/40">
          <span aria-hidden="true">🍔</span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h2 className="truncate text-sm font-semibold text-white">
              Patty Lane
            </h2>
            <span
              className="h-2 w-2 rounded-full bg-emerald-400"
              aria-label="Online"
            />
          </div>
          <p className="text-xs text-slate-400">Replies in seconds</p>
        </div>
      </div>

      {/* Scrollable Message Thread */}
      <div className="flex-1 space-y-3 overflow-y-auto px-3.5 py-4">
        {messages.length === 0 && !isLoading ? (
          <div className="flex h-full flex-col items-center justify-center px-6 text-center">
            <div className="rounded-xl border border-slate-800 bg-[#111B21] px-4 py-3 text-xs leading-relaxed text-slate-400">
              Send <span className="font-semibold text-slate-200">Hi 👋</span> or
              tap a quick-test prompt below to start a simulated WhatsApp order.
            </div>
          </div>
        ) : null}

        {messages.map((message, index) => (
          <ChatBubble
            key={message.id}
            message={message}
            isLatestInteractive={index === latestInteractiveIndex}
            isLoading={isLoading}
            onButtonReply={onButtonReply}
            onOpenList={setActiveList}
            onCartSubmit={onCartSubmit}
          />
        ))}

        {isLoading ? (
          <div className="flex items-start">
            <div className="inline-flex items-center gap-2 rounded-2xl rounded-tl-sm bg-[#202C33] px-3.5 py-2 text-xs text-slate-300">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
              <span>AI is typing...</span>
            </div>
          </div>
        ) : null}

        <div ref={bottomRef} />
      </div>

      {/* Slide-up Interactive List Sheet */}
      <ListDrawer
        isOpen={activeList !== null}
        header={activeList?.header}
        sections={activeList?.sections ?? []}
        disabled={isLoading}
        onClose={() => setActiveList(null)}
        onSelectRow={handleSelectListRow}
      />

      {/* Bottom Message Composer */}
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2 border-t border-slate-800/90 bg-[#202C33] px-3 py-2.5"
      >
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          disabled={isLoading}
          maxLength={1000}
          placeholder="Type a message..."
          className="flex-1 rounded-full border border-slate-700/80 bg-[#2A3942] px-4 py-2 text-sm text-slate-100 placeholder:text-slate-400 focus:border-emerald-500/60 focus:outline-none disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={isLoading || draft.trim().length === 0}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
          aria-label="Send message"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
