import type {
  ListSection,
  ProductCard,
  ReplyButton,
} from "@/lib/channels/types";
import type { ConversationState, Message } from "@/lib/db/types";

export interface SimulatorCartItem {
  menuItemId: string;
  name: string;
  unitPriceCents: number;
  quantity: number;
  modifiers: string[];
}

export interface SimulatorConversationSummary {
  id: string;
  state: ConversationState;
  handoffActive: boolean;
  cart: SimulatorCartItem[];
}

export interface SimulatorSessionResponse {
  mode: "supabase" | "memory";
  conversation: SimulatorConversationSummary;
  messages: Message[];
}

export interface ActiveListSheet {
  header?: string;
  sections: ListSection[];
}

export function extractReplyButtons(message: Message): ReplyButton[] {
  const raw = message.payload?.buttons;
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.filter(
    (b): b is ReplyButton =>
      typeof b === "object" &&
      b !== null &&
      typeof (b as Record<string, unknown>).id === "string" &&
      typeof (b as Record<string, unknown>).title === "string"
  );
}

export function extractListPayload(message: Message): {
  header?: string;
  buttonLabel: string;
  sections: ListSection[];
} | null {
  const payload = message.payload;
  if (!payload || !Array.isArray(payload.sections)) {
    return null;
  }

  const buttonLabel =
    typeof payload.buttonLabel === "string" && payload.buttonLabel.trim()
      ? payload.buttonLabel
      : "View options";

  const header =
    typeof payload.header === "string" ? payload.header : undefined;

  const sections = (payload.sections as unknown[]).filter(
    (s): s is ListSection =>
      typeof s === "object" &&
      s !== null &&
      typeof (s as Record<string, unknown>).title === "string" &&
      Array.isArray((s as Record<string, unknown>).rows)
  );

  return { header, buttonLabel, sections };
}

export function extractProductCards(message: Message): {
  header: string;
  items: ProductCard[];
} | null {
  const payload = message.payload;
  if (!payload || !Array.isArray(payload.items)) {
    return null;
  }

  const header =
    typeof payload.header === "string"
      ? payload.header
      : message.body ?? "Menu";

  const items = (payload.items as unknown[]).filter(
    (item): item is ProductCard =>
      typeof item === "object" &&
      item !== null &&
      typeof (item as Record<string, unknown>).menuItemId === "string" &&
      typeof (item as Record<string, unknown>).name === "string" &&
      typeof (item as Record<string, unknown>).priceCents === "number"
  );

  return { header, items };
}
