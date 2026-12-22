import type { Message } from "@/lib/db/types";
import { requireServerEnv } from "@/lib/env.server";
import {
  saveOutboundMessage,
  type MessageRepository,
  type SaveMessageInput,
} from "@/lib/services/messageService";
import { formatCents } from "@/lib/utils/currency";
import {
  SendButtonsPayloadSchema,
  SendListPayloadSchema,
  SendProductCardsPayloadSchema,
  SendTextPayloadSchema,
  type ChannelAdapter,
  type ProductCard,
  type SendButtonsPayload,
  type SendListPayload,
} from "@/lib/channels/types";

function assertServerContext(): void {
  if (typeof window !== "undefined") {
    throw new Error(
      "src/lib/channels/whatsappCloudAdapter.ts cannot be imported or used in client components."
    );
  }
}

assertServerContext();

const META_GRAPH_API_VERSION = "v21.0";

export type SaveOutboundFn = (
  input: SaveMessageInput,
  repository?: MessageRepository
) => Promise<Message>;

export interface WhatsAppCloudAdapterOptions {
  fetchFn?: typeof fetch;
  accessToken?: string;
  phoneNumberId?: string;
  saveOutbound?: SaveOutboundFn;
  repository?: MessageRepository;
}

interface MetaMessagesResponse {
  messages?: Array<{ id?: string }>;
  error?: {
    message?: string;
    type?: string;
    code?: number;
  };
}

export function normalizeWhatsAppPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 7) {
    throw new Error(
      "Invalid WhatsApp phone number: must contain at least 7 digits."
    );
  }
  return digits;
}

function truncateText(text: string, maxLength: number): string {
  const trimmed = text.trim();
  if (trimmed.length <= maxLength) {
    return trimmed;
  }
  return `${trimmed.slice(0, Math.max(1, maxLength - 1)).trimEnd()}…`;
}

export class WhatsAppCloudAdapter implements ChannelAdapter {
  private readonly options: WhatsAppCloudAdapterOptions;
  private readonly saveOutbound: SaveOutboundFn;

  constructor(options: WhatsAppCloudAdapterOptions = {}) {
    assertServerContext();
    this.options = options;
    this.saveOutbound = options.saveOutbound ?? saveOutboundMessage;
  }

  private async postToMetaGraph(
    body: Record<string, unknown>
  ): Promise<string | undefined> {
    const accessToken =
      this.options.accessToken ?? requireServerEnv("WHATSAPP_ACCESS_TOKEN");
    const phoneNumberId =
      this.options.phoneNumberId ??
      requireServerEnv("WHATSAPP_PHONE_NUMBER_ID");
    const fetchFn = this.options.fetchFn ?? fetch;

    const url = `https://graph.facebook.com/${META_GRAPH_API_VERSION}/${encodeURIComponent(
      phoneNumberId
    )}/messages`;

    const response = await fetchFn(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });

    let parsed: MetaMessagesResponse | null = null;
    try {
      parsed = (await response.json()) as MetaMessagesResponse;
    } catch {
      parsed = null;
    }

    if (!response.ok) {
      const metaCode =
        parsed?.error?.code !== undefined ? ` code ${parsed.error.code}` : "";
      const metaMessage =
        typeof parsed?.error?.message === "string" &&
        parsed.error.message.trim().length > 0
          ? parsed.error.message
          : "Unknown Meta API error";
      throw new Error(
        `WhatsApp Cloud API request failed (HTTP ${response.status}${metaCode}): ${metaMessage}`
      );
    }

    return parsed?.messages?.[0]?.id;
  }

  async sendText(
    conversationId: string,
    to: string,
    body: string
  ): Promise<Message> {
    const recipient = normalizeWhatsAppPhone(to);
    const validated = SendTextPayloadSchema.parse({ body });

    const metaMessageId = await this.postToMetaGraph({
      messaging_product: "whatsapp",
      to: recipient,
      type: "text",
      text: { body: validated.body },
    });

    return this.saveOutbound(
      {
        conversationId,
        contentType: "text",
        body: validated.body,
        payload: {
          to: recipient,
          ...(metaMessageId ? { metaMessageId } : {}),
        },
      },
      this.options.repository
    );
  }

  async sendButtons(
    conversationId: string,
    to: string,
    payload: SendButtonsPayload
  ): Promise<Message> {
    const recipient = normalizeWhatsAppPhone(to);
    const validated = SendButtonsPayloadSchema.parse(payload);

    const metaMessageId = await this.postToMetaGraph({
      messaging_product: "whatsapp",
      to: recipient,
      type: "interactive",
      interactive: {
        type: "button",
        body: { text: validated.body },
        action: {
          buttons: validated.buttons.map((button) => ({
            type: "reply",
            reply: {
              id: button.id,
              title: button.title,
            },
          })),
        },
      },
    });

    return this.saveOutbound(
      {
        conversationId,
        contentType: "interactive_buttons",
        body: validated.body,
        payload: {
          to: recipient,
          buttons: validated.buttons,
          ...(metaMessageId ? { metaMessageId } : {}),
        },
      },
      this.options.repository
    );
  }

  async sendList(
    conversationId: string,
    to: string,
    payload: SendListPayload
  ): Promise<Message> {
    const recipient = normalizeWhatsAppPhone(to);
    const validated = SendListPayloadSchema.parse(payload);

    const interactive: Record<string, unknown> = {
      type: "list",
      body: { text: validated.body },
      action: {
        button: validated.buttonLabel,
        sections: validated.sections.map((section) => ({
          title: section.title,
          rows: section.rows.map((row) => ({
            id: row.id,
            title: row.title,
            ...(row.description ? { description: row.description } : {}),
          })),
        })),
      },
    };

    if (validated.header) {
      interactive.header = {
        type: "text",
        text: validated.header,
      };
    }

    const metaMessageId = await this.postToMetaGraph({
      messaging_product: "whatsapp",
      to: recipient,
      type: "interactive",
      interactive,
    });

    return this.saveOutbound(
      {
        conversationId,
        contentType: "interactive_list",
        body: validated.body,
        payload: {
          to: recipient,
          header: validated.header,
          buttonLabel: validated.buttonLabel,
          sections: validated.sections,
          ...(metaMessageId ? { metaMessageId } : {}),
        },
      },
      this.options.repository
    );
  }

  async sendProductCards(
    conversationId: string,
    to: string,
    header: string,
    items: ProductCard[]
  ): Promise<Message> {
    const recipient = normalizeWhatsAppPhone(to);
    const validated = SendProductCardsPayloadSchema.parse({ header, items });

    const listHeader = truncateText(validated.header, 60);
    const sectionTitle = truncateText(validated.header, 24);
    const rows = validated.items.slice(0, 10).map((item) => {
      const priceLabel = formatCents(item.priceCents, item.currency);
      const rawDescription = item.description.trim()
        ? `${priceLabel} — ${item.description.trim()}`
        : priceLabel;

      return {
        id: `item_${item.menuItemId}`,
        title: truncateText(item.name, 24),
        description: truncateText(rawDescription, 72),
      };
    });

    const listPayload: SendListPayload = SendListPayloadSchema.parse({
      header: listHeader,
      body: `Select an item from ${listHeader} to add to your cart:`,
      buttonLabel: "Select item",
      sections: [
        {
          title: sectionTitle,
          rows,
        },
      ],
    });

    const metaMessageId = await this.postToMetaGraph({
      messaging_product: "whatsapp",
      to: recipient,
      type: "interactive",
      interactive: {
        type: "list",
        header: {
          type: "text",
          text: listPayload.header,
        },
        body: {
          text: listPayload.body,
        },
        action: {
          button: listPayload.buttonLabel,
          sections: listPayload.sections,
        },
      },
    });

    return this.saveOutbound(
      {
        conversationId,
        contentType: "product_cards",
        body: validated.header,
        payload: {
          to: recipient,
          header: validated.header,
          items: validated.items,
          ...(metaMessageId ? { metaMessageId } : {}),
        },
      },
      this.options.repository
    );
  }
}
