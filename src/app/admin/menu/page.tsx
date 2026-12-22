"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ChefHat,
  Database,
  LogOut,
  MessageSquare,
  Plus,
  UtensilsCrossed,
  X,
} from "lucide-react";
import type { Business, MenuCategory, MenuItem } from "@/lib/db/types";
import {
  ItemFormModal,
  type MenuItemFormValues,
} from "@/components/admin/ItemFormModal";
import { MenuTable } from "@/components/admin/MenuTable";

interface MenuApiResponse {
  mode: "supabase" | "memory";
  business: Business;
  categories: MenuCategory[];
  items: MenuItem[];
}

export default function AdminMenuPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"supabase" | "memory" | null>(null);
  const [business, setBusiness] = useState<Business | null>(null);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [updatingIds, setUpdatingIds] = useState<Record<string, boolean>>({});
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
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

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [isSubmittingModal, setIsSubmittingModal] = useState(false);

  const loadMenu = useCallback(async (silent = false) => {
    if (!silent) {
      setIsLoading(true);
    }
    try {
      const res = await fetch("/api/menu", {
        method: "GET",
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          typeof data?.error === "string"
            ? data.error
            : `Failed to load menu (HTTP ${res.status})`
        );
      }

      const payload = data as MenuApiResponse;
      setMode(payload.mode);
      setBusiness(payload.business);
      setCategories(payload.categories);
      setItems(payload.items);
      setErrorMessage(null);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Failed to load menu."
      );
    } finally {
      if (!silent) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadMenu(false);
  }, [loadMenu]);

  async function patchMenuItem(
    itemId: string,
    patch: Record<string, unknown>,
    refreshAll = false
  ) {
    if (updatingIds[itemId]) {
      return;
    }

    setUpdatingIds((prev) => ({ ...prev, [itemId]: true }));
    setErrorMessage(null);

    try {
      const res = await fetch(`/api/menu/${encodeURIComponent(itemId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          typeof data?.error === "string"
            ? data.error
            : `Failed to update item (HTTP ${res.status})`
        );
      }

      if (refreshAll) {
        await loadMenu(true);
      } else {
        const updated = data.item as MenuItem;
        setItems((prev) =>
          prev.map((item) => (item.id === updated.id ? updated : item))
        );
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Failed to update menu item."
      );
    } finally {
      setUpdatingIds((prev) => ({ ...prev, [itemId]: false }));
    }
  }

  function handleToggleAvailable(item: MenuItem) {
    void patchMenuItem(item.id, { is_available: !item.is_available }, false);
  }

  function handleToggleUpsell(item: MenuItem) {
    void patchMenuItem(item.id, { is_upsell_item: !item.is_upsell_item }, true);
  }

  function handleOpenCreate() {
    setEditingItem(null);
    setIsModalOpen(true);
  }

  function handleOpenEdit(item: MenuItem) {
    setEditingItem(item);
    setIsModalOpen(true);
  }

  async function handleModalSubmit(values: MenuItemFormValues) {
    setIsSubmittingModal(true);
    setErrorMessage(null);

    try {
      const url = editingItem
        ? `/api/menu/${encodeURIComponent(editingItem.id)}`
        : "/api/menu";
      const method = editingItem ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const data = await res.json();
      if (!res.ok) {
        const details =
          Array.isArray(data?.details) && data.details.length > 0
            ? ` (${data.details.map((d: { message?: string }) => d.message).filter(Boolean).join("; ")})`
            : "";
        throw new Error(
          `${typeof data?.error === "string" ? data.error : `Request failed (HTTP ${res.status})`}${details}`
        );
      }

      setIsModalOpen(false);
      setEditingItem(null);
      await loadMenu(true);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Failed to save menu item."
      );
    } finally {
      setIsSubmittingModal(false);
    }
  }

  const currency = business?.currency ?? "USD";

  return (
    <div className="min-h-screen bg-[#0B0F14] text-slate-100">
      {/* Top Header */}
      <header className="sticky top-0 z-10 border-b border-slate-800/80 bg-[#0B0F14]/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#141A23] px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:border-slate-700 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Launchpad</span>
            </Link>

            <div className="flex items-center gap-2">
              <UtensilsCrossed className="h-4 w-4 text-sky-400" />
              <h1 className="text-sm font-semibold text-white sm:text-base">
                {business?.name ?? "Patty Lane"} · Menu Manager
              </h1>
              {mode ? (
                <span className="hidden items-center gap-1 rounded-full border border-slate-800 bg-[#141A23] px-2.5 py-0.5 text-[11px] text-slate-400 sm:inline-flex">
                  <Database className="h-3 w-3" />
                  {mode === "supabase" ? "Supabase" : "In-Memory"}
                </span>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/simulator"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#141A23] px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-slate-700 hover:text-white"
            >
              <MessageSquare className="h-3.5 w-3.5 text-emerald-400" />
              <span>Simulator</span>
            </Link>

            <Link
              href="/kitchen"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#141A23] px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-slate-700 hover:text-white"
            >
              <ChefHat className="h-3.5 w-3.5 text-amber-400" />
              <span>Kitchen</span>
            </Link>

            <button
              type="button"
              onClick={handleOpenCreate}
              disabled={categories.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Item</span>
            </button>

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

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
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

        {isLoading ? (
          <div className="rounded-2xl border border-[#232C3B] bg-[#141A23] px-6 py-16 text-center text-sm text-slate-400">
            Loading menu items...
          </div>
        ) : (
          <MenuTable
            categories={categories}
            items={items}
            currency={currency}
            updatingIds={updatingIds}
            onToggleAvailable={handleToggleAvailable}
            onToggleUpsell={handleToggleUpsell}
            onEditItem={handleOpenEdit}
          />
        )}
      </main>

      <ItemFormModal
        isOpen={isModalOpen}
        categories={categories}
        currency={currency}
        editingItem={editingItem}
        isSubmitting={isSubmittingModal}
        onClose={() => {
          if (!isSubmittingModal) {
            setIsModalOpen(false);
            setEditingItem(null);
          }
        }}
        onSubmit={handleModalSubmit}
      />
    </div>
  );
}
