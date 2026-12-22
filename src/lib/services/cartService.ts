import { z } from "zod";
import type { FulfillmentType, MenuItem } from "@/lib/db/types";
import { formatCents } from "@/lib/utils/currency";

export const MAX_ITEM_QUANTITY = 50;
export const MAX_MODIFIERS_PER_ITEM = 5;
export const MAX_MODIFIER_LENGTH = 40;

export const CartItemSchema = z.object({
  menuItemId: z.string().min(1),
  name: z.string().min(1),
  unitPriceCents: z.number().int().nonnegative(),
  quantity: z.number().int().min(1).max(MAX_ITEM_QUANTITY),
  modifiers: z
    .array(z.string().min(1).max(MAX_MODIFIER_LENGTH))
    .max(MAX_MODIFIERS_PER_ITEM),
});

export const CartTotalsSchema = z.object({
  subtotalCents: z.number().int().nonnegative(),
  deliveryFeeCents: z.number().int().nonnegative(),
  totalCents: z.number().int().nonnegative(),
  itemCount: z.number().int().nonnegative(),
});

export type CartItem = z.infer<typeof CartItemSchema>;
export type CartTotals = z.infer<typeof CartTotalsSchema>;

export function normalizeModifier(raw: string): string {
  const collapsed = raw.trim().replace(/\s+/g, " ");
  if (collapsed.length === 0) {
    throw new Error("Modifier cannot be empty.");
  }

  return collapsed.slice(0, MAX_MODIFIER_LENGTH).trim().toUpperCase();
}

function mergeModifiers(existing: string[], incoming: string[]): string[] {
  const merged = [...existing];
  for (const raw of incoming) {
    const normalized = normalizeModifier(raw);
    if (!merged.includes(normalized)) {
      if (merged.length >= MAX_MODIFIERS_PER_ITEM) {
        throw new Error(
          `Cannot exceed ${MAX_MODIFIERS_PER_ITEM} modifiers per cart item.`
        );
      }
      merged.push(normalized);
    }
  }
  return merged;
}

export function addItemToCart(
  cart: readonly CartItem[],
  menuItem: MenuItem,
  quantity: number,
  modifiers: readonly string[] = []
): CartItem[] {
  if (!menuItem.is_available) {
    throw new Error(`Menu item "${menuItem.name}" is currently unavailable.`);
  }

  if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_ITEM_QUANTITY) {
    throw new Error(
      `Quantity must be an integer between 1 and ${MAX_ITEM_QUANTITY}.`
    );
  }

  if (!Number.isInteger(menuItem.price_cents) || menuItem.price_cents < 0) {
    throw new Error(
      `Menu item "${menuItem.name}" has an invalid price (${menuItem.price_cents}).`
    );
  }

  const normalizedIncoming = mergeModifiers([], [...modifiers]);
  const existingIndex = cart.findIndex(
    (item) => item.menuItemId === menuItem.id
  );

  if (existingIndex === -1) {
    const newItem: CartItem = CartItemSchema.parse({
      menuItemId: menuItem.id,
      name: menuItem.name,
      unitPriceCents: menuItem.price_cents,
      quantity,
      modifiers: normalizedIncoming,
    });
    return [...cart.map((item) => ({ ...item, modifiers: [...item.modifiers] })), newItem];
  }

  return cart.map((item, idx) => {
    if (idx !== existingIndex) {
      return { ...item, modifiers: [...item.modifiers] };
    }

    const nextQuantity = item.quantity + quantity;
    if (nextQuantity > MAX_ITEM_QUANTITY) {
      throw new Error(
        `Total quantity for "${menuItem.name}" cannot exceed ${MAX_ITEM_QUANTITY}.`
      );
    }

    return CartItemSchema.parse({
      menuItemId: menuItem.id,
      name: menuItem.name,
      unitPriceCents: menuItem.price_cents,
      quantity: nextQuantity,
      modifiers: mergeModifiers(item.modifiers, normalizedIncoming),
    });
  });
}

export function removeItemFromCart(
  cart: readonly CartItem[],
  menuItemId: string
): CartItem[] {
  return cart
    .filter((item) => item.menuItemId !== menuItemId)
    .map((item) => ({ ...item, modifiers: [...item.modifiers] }));
}

export function addItemModifier(
  cart: readonly CartItem[],
  menuItemId: string,
  modifier: string
): CartItem[] {
  const normalized = normalizeModifier(modifier);
  const exists = cart.some((item) => item.menuItemId === menuItemId);

  if (!exists) {
    throw new Error(`Item "${menuItemId}" is not in the cart.`);
  }

  return cart.map((item) => {
    if (item.menuItemId !== menuItemId) {
      return { ...item, modifiers: [...item.modifiers] };
    }

    return CartItemSchema.parse({
      ...item,
      modifiers: mergeModifiers(item.modifiers, [normalized]),
    });
  });
}

export function calculateCartTotals(
  cart: readonly CartItem[],
  fulfillmentType: FulfillmentType,
  deliveryFeeCents: number
): CartTotals {
  if (!Number.isInteger(deliveryFeeCents) || deliveryFeeCents < 0) {
    throw new Error(`Invalid delivery fee cents: ${deliveryFeeCents}`);
  }

  let subtotalCents = 0;
  let itemCount = 0;

  for (const item of cart) {
    subtotalCents += item.unitPriceCents * item.quantity;
    itemCount += item.quantity;
  }

  const appliedDeliveryFee =
    fulfillmentType === "DELIVERY" && cart.length > 0 ? deliveryFeeCents : 0;

  return CartTotalsSchema.parse({
    subtotalCents,
    deliveryFeeCents: appliedDeliveryFee,
    totalCents: subtotalCents + appliedDeliveryFee,
    itemCount,
  });
}

export interface FormatCartReceiptInput {
  orderNumber?: string;
  cart: readonly CartItem[];
  totals: CartTotals;
  fulfillmentType: FulfillmentType;
  currency?: string;
}

export function formatCartReceipt(input: FormatCartReceiptInput): string {
  const currency = input.currency ?? "USD";
  const lines: string[] = [];

  if (input.orderNumber) {
    const label = input.orderNumber.startsWith("#")
      ? input.orderNumber
      : `#${input.orderNumber}`;
    lines.push(`*ORDER ${label}*`);
  } else {
    lines.push("*ORDER SUMMARY*");
  }

  for (const item of input.cart) {
    const lineTotal = formatCents(item.unitPriceCents * item.quantity, currency);
    const modifierSuffix =
      item.modifiers.length > 0 ? ` _(${item.modifiers.join(", ")})_` : "";
    lines.push(`• ${item.quantity} × ${item.name} — ${lineTotal}${modifierSuffix}`);
  }

  if (input.fulfillmentType === "DELIVERY") {
    lines.push(
      `• Delivery — ${formatCents(input.totals.deliveryFeeCents, currency)}`
    );
  } else {
    lines.push("• Pickup — Free");
  }

  lines.push(`*Total: ${formatCents(input.totals.totalCents, currency)}*`);

  return lines.join("\n");
}
