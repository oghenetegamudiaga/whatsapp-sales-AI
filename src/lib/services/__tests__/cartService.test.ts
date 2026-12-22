import { describe, expect, it } from "vitest";
import type { MenuItem } from "@/lib/db/types";
import {
  addItemModifier,
  addItemToCart,
  calculateCartTotals,
  formatCartReceipt,
  normalizeModifier,
  removeItemFromCart,
} from "@/lib/services/cartService";
import { formatCents } from "@/lib/utils/currency";

const BEEF_BURGER: MenuItem = {
  id: "33333333-3333-4333-8333-333333333301",
  category_id: "22222222-2222-4222-8222-222222222201",
  name: "Beef Patty Burger",
  description: "Flame-grilled beef patty with cheddar and house sauce.",
  price_cents: 900,
  image_url: null,
  meta_retailer_id: "pl-burger-beef",
  is_available: true,
  is_upsell_item: false,
};

const FRIES_DRINK_COMBO: MenuItem = {
  id: "33333333-3333-4333-8333-333333333307",
  category_id: "22222222-2222-4222-8222-222222222203",
  name: "Fries & Drink Combo",
  description: "Golden seasoned fries with a chilled soft drink.",
  price_cents: 600,
  image_url: null,
  meta_retailer_id: "pl-side-fries-drink-combo",
  is_available: true,
  is_upsell_item: true,
};

const SOLD_OUT_SHAKE: MenuItem = {
  id: "33333333-3333-4333-8333-333333333312",
  category_id: "22222222-2222-4222-8222-222222222204",
  name: "Vanilla Milkshake",
  description: "Hand-spun vanilla milkshake.",
  price_cents: 500,
  image_url: null,
  meta_retailer_id: "pl-drink-shake",
  is_available: false,
  is_upsell_item: false,
};

describe("formatCents", () => {
  it("formats integer cents into USD currency strings", () => {
    expect(formatCents(900)).toBe("$9.00");
    expect(formatCents(2700, "USD")).toBe("$27.00");
    expect(formatCents(0)).toBe("$0.00");
  });
});

describe("normalizeModifier", () => {
  it("trims, collapses whitespace, uppercases, and caps at 40 chars", () => {
    expect(normalizeModifier("  no   onions  ")).toBe("NO ONIONS");
    const longInput = "a".repeat(60);
    expect(normalizeModifier(longInput)).toHaveLength(40);
  });

  it("rejects empty or whitespace-only modifiers", () => {
    expect(() => normalizeModifier("")).toThrow();
    expect(() => normalizeModifier("   ")).toThrow();
  });
});

describe("cartService", () => {
  it("computes the Patty Lane happy path: 2x Beef Patty Burger + Fries & Drink Combo + Delivery = $27.00", () => {
    let cart = addItemToCart([], BEEF_BURGER, 2);
    cart = addItemToCart(cart, FRIES_DRINK_COMBO, 1);
    cart = addItemModifier(cart, BEEF_BURGER.id, "no onions");

    expect(cart).toHaveLength(2);
    expect(cart[0]).toEqual({
      menuItemId: BEEF_BURGER.id,
      name: "Beef Patty Burger",
      unitPriceCents: 900,
      quantity: 2,
      modifiers: ["NO ONIONS"],
    });

    const totals = calculateCartTotals(cart, "DELIVERY", 300);
    expect(totals).toEqual({
      subtotalCents: 2400,
      deliveryFeeCents: 300,
      totalCents: 2700,
      itemCount: 3,
    });
  });

  it("sets delivery fee to $0 for PICKUP fulfillment", () => {
    const cart = addItemToCart([], BEEF_BURGER, 2);
    const totals = calculateCartTotals(cart, "PICKUP", 300);

    expect(totals).toEqual({
      subtotalCents: 1800,
      deliveryFeeCents: 0,
      totalCents: 1800,
      itemCount: 2,
    });
  });

  it("sets delivery fee to $0 when cart is empty even for DELIVERY", () => {
    const totals = calculateCartTotals([], "DELIVERY", 300);
    expect(totals).toEqual({
      subtotalCents: 0,
      deliveryFeeCents: 0,
      totalCents: 0,
      itemCount: 0,
    });
  });

  it("rejects unavailable items and invalid quantities", () => {
    expect(() => addItemToCart([], SOLD_OUT_SHAKE, 1)).toThrow(/unavailable/i);
    expect(() => addItemToCart([], BEEF_BURGER, 0)).toThrow();
    expect(() => addItemToCart([], BEEF_BURGER, -2)).toThrow();
    expect(() => addItemToCart([], BEEF_BURGER, 1.5)).toThrow();
    expect(() => addItemToCart([], BEEF_BURGER, 51)).toThrow();
  });

  it("deduplicates repeated modifiers case-insensitively and removes items immutably", () => {
    const initial = addItemToCart([], BEEF_BURGER, 1, ["no onions"]);
    const updated = addItemModifier(initial, BEEF_BURGER.id, "NO ONIONS");
    const withSecond = addItemModifier(updated, BEEF_BURGER.id, "extra cheese");

    expect(initial[0].modifiers).toEqual(["NO ONIONS"]);
    expect(updated[0].modifiers).toEqual(["NO ONIONS"]);
    expect(withSecond[0].modifiers).toEqual(["NO ONIONS", "EXTRA CHEESE"]);

    const emptied = removeItemFromCart(withSecond, BEEF_BURGER.id);
    expect(emptied).toEqual([]);
    expect(withSecond).toHaveLength(1);
  });

  it("throws when adding a modifier to an item not in the cart", () => {
    expect(() => addItemModifier([], BEEF_BURGER.id, "no onions")).toThrow(
      /not in the cart/i
    );
  });

  it("formats a clean WhatsApp itemized receipt with modifiers, delivery fee, and total", () => {
    let cart = addItemToCart([], BEEF_BURGER, 2, ["no onions"]);
    cart = addItemToCart(cart, FRIES_DRINK_COMBO, 1);
    const totals = calculateCartTotals(cart, "DELIVERY", 300);

    const receipt = formatCartReceipt({
      orderNumber: "PL-208",
      cart,
      totals,
      fulfillmentType: "DELIVERY",
      currency: "USD",
    });

    expect(receipt).toContain("*ORDER #PL-208*");
    expect(receipt).toContain("• 2 × Beef Patty Burger — $18.00 _(NO ONIONS)_");
    expect(receipt).toContain("• 1 × Fries & Drink Combo — $6.00");
    expect(receipt).toContain("• Delivery — $3.00");
    expect(receipt).toContain("*Total: $27.00*");
  });
});
