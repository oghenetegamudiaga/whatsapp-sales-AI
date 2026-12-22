"use client";

import { Pencil, Sparkles } from "lucide-react";
import type { MenuCategory, MenuItem } from "@/lib/db/types";
import { formatCents } from "@/lib/utils/currency";

interface MenuTableProps {
  categories: MenuCategory[];
  items: MenuItem[];
  currency: string;
  updatingIds: Record<string, boolean>;
  onToggleAvailable: (item: MenuItem) => void;
  onToggleUpsell: (item: MenuItem) => void;
  onEditItem: (item: MenuItem) => void;
}

export function MenuTable({
  categories,
  items,
  currency,
  updatingIds,
  onToggleAvailable,
  onToggleUpsell,
  onEditItem,
}: MenuTableProps) {
  if (categories.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-[#232C3B] bg-[#141A23]/50 px-6 py-16 text-center text-sm text-slate-400">
        No menu categories found.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {categories.map((category) => {
        const categoryItems = items.filter(
          (item) => item.category_id === category.id
        );

        return (
          <section
            key={category.id}
            className="overflow-hidden rounded-2xl border border-[#232C3B] bg-[#141A23]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#232C3B] bg-[#111720] px-5 py-3.5">
              <div>
                <h2 className="text-sm font-semibold text-white">
                  {category.name}
                </h2>
                {category.description ? (
                  <p className="mt-0.5 text-xs text-slate-400">
                    {category.description}
                  </p>
                ) : null}
              </div>
              <span className="rounded-full border border-[#232C3B] bg-[#0B0F14] px-2.5 py-0.5 font-mono text-xs tabular-nums text-slate-400">
                {categoryItems.length}{" "}
                {categoryItems.length === 1 ? "item" : "items"}
              </span>
            </div>

            {categoryItems.length === 0 ? (
              <p className="px-5 py-6 text-xs text-slate-500">
                No items in this category yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#232C3B]/80 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="px-5 py-3">Item</th>
                      <th className="px-4 py-3 text-right">Price</th>
                      <th className="px-4 py-3 text-center">Availability</th>
                      <th className="px-4 py-3 text-center">AI Upsell</th>
                      <th className="px-5 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#232C3B]/70">
                    {categoryItems.map((item) => {
                      const isRowUpdating = Boolean(updatingIds[item.id]);

                      return (
                        <tr
                          key={item.id}
                          className={`transition hover:bg-[#19222F]/60 ${
                            !item.is_available ? "opacity-65" : ""
                          }`}
                        >
                          <td className="px-5 py-3.5">
                            <p className="font-medium text-slate-100">
                              {item.name}
                            </p>
                            {item.description ? (
                              <p className="mt-0.5 max-w-md line-clamp-2 text-xs text-slate-400">
                                {item.description}
                              </p>
                            ) : null}
                          </td>

                          <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono text-sm font-semibold tabular-nums text-emerald-300">
                            {formatCents(item.price_cents, currency)}
                          </td>

                          <td className="whitespace-nowrap px-4 py-3.5 text-center">
                            <button
                              type="button"
                              role="switch"
                              aria-checked={item.is_available}
                              disabled={isRowUpdating}
                              onClick={() => onToggleAvailable(item)}
                              className={`inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                                item.is_available
                                  ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25"
                                  : "border-red-500/35 bg-red-500/15 text-red-300 hover:bg-red-500/25"
                              }`}
                            >
                              <span
                                className={`h-2 w-2 rounded-full ${
                                  item.is_available
                                    ? "bg-emerald-400"
                                    : "bg-red-400"
                                }`}
                              />
                              <span>
                                {item.is_available ? "Available" : "Sold Out"}
                              </span>
                            </button>
                          </td>

                          <td className="whitespace-nowrap px-4 py-3.5 text-center">
                            <button
                              type="button"
                              disabled={isRowUpdating}
                              onClick={() => onToggleUpsell(item)}
                              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                                item.is_upsell_item
                                  ? "border-amber-500/45 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25"
                                  : "border-[#232C3B] bg-[#0B0F14] text-slate-400 hover:border-slate-600 hover:text-slate-200"
                              }`}
                            >
                              <Sparkles className="h-3 w-3" />
                              <span>
                                {item.is_upsell_item ? "Active Upsell" : "Off"}
                              </span>
                            </button>
                          </td>

                          <td className="whitespace-nowrap px-5 py-3.5 text-right">
                            <button
                              type="button"
                              disabled={isRowUpdating}
                              onClick={() => onEditItem(item)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-[#232C3B] bg-[#0B0F14] px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:border-slate-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              <span>Edit</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
