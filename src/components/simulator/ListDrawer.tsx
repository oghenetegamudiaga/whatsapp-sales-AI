"use client";

import { ChevronRight, X } from "lucide-react";
import type { ListRow, ListSection } from "@/lib/channels/types";

interface ListDrawerProps {
  isOpen: boolean;
  header?: string;
  sections: ListSection[];
  disabled?: boolean;
  onClose: () => void;
  onSelectRow: (row: ListRow) => void;
}

export function ListDrawer({
  isOpen,
  header,
  sections,
  disabled = false,
  onClose,
  onSelectRow,
}: ListDrawerProps) {
  if (!isOpen) {
    return null;
  }

  return (
    <div
      className="absolute inset-0 z-20 flex flex-col justify-end bg-black/65 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={header ?? "Menu Options"}
    >
      <div className="max-h-[75%] flex flex-col rounded-t-2xl border-t border-slate-700 bg-[#1F2C34] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-700/80 px-4 py-3">
          <h3 className="text-sm font-semibold text-slate-100">
            {header ?? "Select an option"}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1 text-slate-400 transition hover:bg-slate-700/60 hover:text-white"
            aria-label="Close list"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-y-auto px-3 py-2">
          {sections.map((section) => (
            <div key={section.title} className="mb-3 last:mb-1">
              <p className="px-2 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                {section.title}
              </p>
              <div className="flex flex-col divide-y divide-slate-700/60">
                {section.rows.map((row) => (
                  <button
                    key={row.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      onSelectRow(row);
                      onClose();
                    }}
                    className="flex items-center justify-between gap-3 rounded-lg px-2 py-2.5 text-left transition hover:bg-slate-700/40 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-100">
                        {row.title}
                      </p>
                      {row.description ? (
                        <p className="mt-0.5 line-clamp-2 text-xs text-slate-400">
                          {row.description}
                        </p>
                      ) : null}
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
