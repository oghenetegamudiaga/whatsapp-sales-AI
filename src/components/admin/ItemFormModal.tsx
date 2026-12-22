"use client";

import { useEffect, useState } from "react";
import { Loader2, X } from "lucide-react";
import type { MenuCategory, MenuItem } from "@/lib/db/types";

export interface MenuItemFormValues {
  category_id: string;
  name: string;
  description: string;
  price_cents: number;
  image_url: string | null;
  is_available: boolean;
  is_upsell_item: boolean;
}

interface ItemFormModalProps {
  isOpen: boolean;
  categories: MenuCategory[];
  currency: string;
  editingItem: MenuItem | null;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (values: MenuItemFormValues) => void;
}

export function ItemFormModal({
  isOpen,
  categories,
  currency,
  editingItem,
  isSubmitting,
  onClose,
  onSubmit,
}: ItemFormModalProps) {
  const [categoryId, setCategoryId] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [priceInput, setPriceInput] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [isAvailable, setIsAvailable] = useState(true);
  const [isUpsellItem, setIsUpsellItem] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    if (editingItem) {
      setCategoryId(editingItem.category_id);
      setName(editingItem.name);
      setDescription(editingItem.description ?? "");
      setPriceInput((editingItem.price_cents / 100).toFixed(2));
      setImageUrl(editingItem.image_url ?? "");
      setIsAvailable(editingItem.is_available);
      setIsUpsellItem(editingItem.is_upsell_item);
    } else {
      setCategoryId(categories[0]?.id ?? "");
      setName("");
      setDescription("");
      setPriceInput("");
      setImageUrl("");
      setIsAvailable(true);
      setIsUpsellItem(false);
    }
    setValidationError(null);
  }, [isOpen, editingItem, categories]);

  if (!isOpen) {
    return null;
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setValidationError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setValidationError("Item name is required.");
      return;
    }

    if (!categoryId) {
      setValidationError("Please select a category.");
      return;
    }

    const parsedPrice = Number(priceInput);
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setValidationError("Price must be a valid non-negative number.");
      return;
    }

    const priceCents = Math.round(parsedPrice * 100);
    if (priceCents > 10_000_000) {
      setValidationError("Price exceeds maximum allowed value.");
      return;
    }

    const trimmedImageUrl = imageUrl.trim();
    if (trimmedImageUrl.length > 0 && !trimmedImageUrl.startsWith("https://")) {
      setValidationError("Image URL must start with https://");
      return;
    }

    onSubmit({
      category_id: categoryId,
      name: trimmedName,
      description: description.trim(),
      price_cents: priceCents,
      image_url: trimmedImageUrl.length > 0 ? trimmedImageUrl : null,
      is_available: isAvailable,
      is_upsell_item: isUpsellItem,
    });
  }

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={editingItem ? "Edit Menu Item" : "Add Menu Item"}
    >
      <div className="w-full max-w-lg rounded-2xl border border-[#232C3B] bg-[#141A23] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#232C3B] px-5 py-4">
          <h2 className="text-base font-semibold text-white">
            {editingItem ? "Edit Menu Item" : "Add Menu Item"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-800 hover:text-white disabled:opacity-50"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {validationError ? (
            <div className="rounded-xl border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
              {validationError}
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="item-category"
                className="mb-1.5 block text-xs font-medium text-slate-300"
              >
                Category
              </label>
              <select
                id="item-category"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                disabled={isSubmitting}
                className="w-full rounded-xl border border-[#232C3B] bg-[#0B0F14] px-3 py-2 text-sm text-slate-100 focus:border-emerald-500/60 focus:outline-none"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="item-price"
                className="mb-1.5 block text-xs font-medium text-slate-300"
              >
                Price ({currency})
              </label>
              <input
                id="item-price"
                type="number"
                step="0.01"
                min="0"
                required
                value={priceInput}
                onChange={(e) => setPriceInput(e.target.value)}
                disabled={isSubmitting}
                placeholder="9.00"
                className="w-full rounded-xl border border-[#232C3B] bg-[#0B0F14] px-3 py-2 font-mono text-sm tabular-nums text-slate-100 placeholder:text-slate-500 focus:border-emerald-500/60 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="item-name"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              Item Name
            </label>
            <input
              id="item-name"
              type="text"
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={isSubmitting}
              placeholder="e.g. Beef Patty Burger"
              className="w-full rounded-xl border border-[#232C3B] bg-[#0B0F14] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-emerald-500/60 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="item-description"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              Description
            </label>
            <textarea
              id="item-description"
              rows={2}
              maxLength={200}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={isSubmitting}
              placeholder="Short description shown to customers..."
              className="w-full rounded-xl border border-[#232C3B] bg-[#0B0F14] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-emerald-500/60 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="item-image-url"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              Image URL (optional, https:// only)
            </label>
            <input
              id="item-image-url"
              type="url"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              disabled={isSubmitting}
              placeholder="https://example.com/burger.jpg"
              className="w-full rounded-xl border border-[#232C3B] bg-[#0B0F14] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-emerald-500/60 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-6 pt-1">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-200">
              <input
                type="checkbox"
                checked={isAvailable}
                onChange={(e) => setIsAvailable(e.target.checked)}
                disabled={isSubmitting}
                className="h-4 w-4 rounded border-slate-600 bg-[#0B0F14] accent-emerald-500"
              />
              <span>Available for ordering</span>
            </label>

            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-200">
              <input
                type="checkbox"
                checked={isUpsellItem}
                onChange={(e) => setIsUpsellItem(e.target.checked)}
                disabled={isSubmitting}
                className="h-4 w-4 rounded border-slate-600 bg-[#0B0F14] accent-amber-500"
              />
              <span>Featured AI Upsell offer</span>
            </label>
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-[#232C3B] pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="rounded-xl border border-[#232C3B] bg-[#0B0F14] px-4 py-2 text-xs font-medium text-slate-300 transition hover:border-slate-600 hover:text-white disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSubmitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : null}
              <span>{editingItem ? "Save Changes" : "Create Item"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
