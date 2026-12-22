import type { Message } from "@/lib/db/types";
import {
  saveOutboundMessage,
  type MessageRepository,
  type SaveMessageInput,
} from "@/lib/services/messageService";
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
      "src/lib/channels/simulatorAdapter.ts cannot be imported or used in client components."
    );
  }
}

assertServerContext();

export type SaveOutboundFn = (
  input: SaveMessageInput,
  repository?: MessageRepository
) => Promise<Message>;

export interface SimulatorAdapterOptions {
  saveOutbound?: SaveOutboundFn;
  repository?: MessageRepository;
}

export class SimulatorAdapter implements ChannelAdapter {
  private readonly sentMessages: Message[] = [];
  private readonly saveOutbound: SaveOutboundFn;
  private readonly repository?: MessageRepository;

  constructor(options: SimulatorAdapterOptions = {}) {
    assertServerContext();
    this.saveOutbound = options.saveOutbound ?? saveOutboundMessage;
    this.repository = options.repository;
  }

  getSentMessages(): Message[] {
    return [...this.sentMessages];
  }

  clearSentMessages(): void {
    this.sentMessages.length = 0;
  }

  async sendText(
    conversationId: string,
    to: string,
    body: string
  ): Promise<Message> {
    const validated = SendTextPayloadSchema.parse({ body });

    const message = await this.saveOutbound(
      {
        conversationId,
        contentType: "text",
        body: validated.body,
        payload: { to },
      },
      this.repository
    );

    this.sentMessages.push(message);
    return message;
  }

  async sendButtons(
    conversationId: string,
    to: string,
    payload: SendButtonsPayload
  ): Promise<Message> {
    const validated = SendButtonsPayloadSchema.parse(payload);

    const message = await this.saveOutbound(
      {
        conversationId,
        contentType: "interactive_buttons",
        body: validated.body,
        payload: {
          to,
          buttons: validated.buttons,
        },
      },
      this.repository
    );

    this.sentMessages.push(message);
    return message;
  }

  async sendList(
    conversationId: string,
    to: string,
    payload: SendListPayload
  ): Promise<Message> {
    const validated = SendListPayloadSchema.parse(payload);

    const message = await this.saveOutbound(
      {
        conversationId,
        contentType: "interactive_list",
        body: validated.body,
        payload: {
          to,
          header: validated.header,
          buttonLabel: validated.buttonLabel,
          sections: validated.sections,
        },
      },
      this.repository
    );

    this.sentMessages.push(message);
    return message;
  }

  async sendProductCards(
    conversationId: string,
    to: string,
    header: string,
    items: ProductCard[]
  ): Promise<Message> {
    const validated = SendProductCardsPayloadSchema.parse({ header, items });

    const message = await this.saveOutbound(
      {
        conversationId,
        contentType: "product_cards",
        body: validated.header,
        payload: {
          to,
          header: validated.header,
          items: validated.items,
        },
      },
      this.repository
    );

    this.sentMessages.push(message);
    return message;
  }
}
