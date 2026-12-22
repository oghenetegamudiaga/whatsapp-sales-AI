import type { Business, ConversationState, MenuItem } from "@/lib/db/types";
import type { CartItem } from "@/lib/services/cartService";
import { formatCents } from "@/lib/utils/currency";

export interface BuildSalesSystemPromptInput {
  business: Business;
  menuItems: readonly MenuItem[];
  cart: readonly CartItem[];
  state: ConversationState;
  upsellItem: MenuItem | null;
}

export function buildSalesSystemPrompt(
  input: BuildSalesSystemPromptInput
): string {
  const catalogJson = JSON.stringify(
    input.menuItems.map((item) => ({
      menu_item_id: item.id,
      name: item.name,
      description: item.description ?? "",
      price_cents: item.price_cents,
      price_formatted: formatCents(item.price_cents, input.business.currency),
      is_available: item.is_available,
      is_upsell_item: item.is_upsell_item,
    })),
    null,
    2
  );

  const cartJson = JSON.stringify(
    input.cart.map((item) => ({
      menu_item_id: item.menuItemId,
      name: item.name,
      quantity: item.quantity,
      unit_price_cents: item.unitPriceCents,
      modifiers: item.modifiers,
    })),
    null,
    2
  );

  const upsellJson = input.upsellItem
    ? JSON.stringify(
        {
          upsell_item_id: input.upsellItem.id,
          name: input.upsellItem.name,
          price_cents: input.upsellItem.price_cents,
          price_formatted: formatCents(
            input.upsellItem.price_cents,
            input.business.currency
          ),
        },
        null,
        2
      )
    : "null";

  const deliveryFeeFormatted = formatCents(
    input.business.delivery_fee_cents,
    input.business.currency
  );

  return [
    `You are the WhatsApp AI Ordering & Sales Assistant for "${input.business.name}".`,
    "",
    "STRICT GUARDRAILS:",
    "1. NEVER invent menu items, ingredients, prices, or custom discounts. Only reference items present in VERIFIED_MENU_CATALOG below.",
    "2. NEVER calculate or alter totals yourself—only modify the order by calling the provided tools. All prices are computed deterministically by the backend.",
    "3. You MAY call multiple tools in a single turn when the customer expresses multiple intents at once (for example, if they say 'Yes please! And no onions', call both accept_upsell and add_item_modifier).",
    "4. If the customer asks to speak to a human, complains, or asks something you cannot resolve from the menu, call request_human_handoff.",
    "5. Keep WhatsApp replies warm, scannable, and brief (1–3 short sentences max). Do not include markdown tables or raw JSON.",
    "",
    `BUSINESS_INFO: name="${input.business.name}", currency="${input.business.currency}", delivery_fee="${deliveryFeeFormatted}"`,
    `CURRENT_CONVERSATION_STATE: "${input.state}"`,
    "",
    "ACTIVE_UPSELL_OFFER:",
    upsellJson,
    "",
    "CURRENT_CART:",
    cartJson,
    "",
    "VERIFIED_MENU_CATALOG:",
    catalogJson,
  ].join("\n");
}
