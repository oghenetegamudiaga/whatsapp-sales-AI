import type { ChannelAdapter, InboundMessage } from "@/lib/channels/types";
import { WhatsAppCloudAdapter } from "@/lib/channels/whatsappCloudAdapter";
import { parseWhatsAppWebhookPayload } from "@/lib/channels/whatsappParser";
import {
  handleInboundMessage,
  type CreatePaymentLinkHook,
  type FreeTextHandler,
} from "@/lib/orchestrator/stateMachine";
import type { MenuRepository } from "@/lib/services/menuService";
import { saveInboundMessage } from "@/lib/services/messageService";
import type { KitchenOrderRepository } from "@/lib/services/orderService";
import type {
  SimulatorConversationStore,
  SimulatorMessageStore,
} from "@/lib/simulator/runtime";
import { verifyWhatsAppSignature } from "@/lib/utils/whatsappSignature";

function assertServerContext(): void {
  if (typeof window !== "undefined") {
    throw new Error(
      "src/lib/services/whatsappWebhookService.ts cannot be imported or used in client components."
    );
  }
}

assertServerContext();

const UNSUPPORTED_MEDIA_REPLY =
  "I currently support text messages and menu taps—send 'Hi' or tap 'View menu' to order!";

export interface WhatsAppWebhookDeps {
  appSecret: string;
  menuRepo: MenuRepository;
  orderRepo: KitchenOrderRepository;
  conversationStore: SimulatorConversationStore;
  messageStore: SimulatorMessageStore;
  adapter?: ChannelAdapter;
  onFreeText?: FreeTextHandler;
  createPaymentLink?: CreatePaymentLinkHook;
}

export type WhatsAppWebhookResult =
  | {
      status: 200;
      received: true;
      processedCount: number;
      skippedDuplicates: number;
    }
  | { status: 400; error: string }
  | { status: 401; error: string };

export async function processWhatsAppWebhook(
  rawBody: string,
  signatureHeader: string | null,
  deps: WhatsAppWebhookDeps
): Promise<WhatsAppWebhookResult> {
  assertServerContext();

  // 1. Verify X-Hub-Signature-256 HMAC before parsing JSON
  if (!verifyWhatsAppSignature(rawBody, signatureHeader, deps.appSecret)) {
    return { status: 401, error: "Invalid signature" };
  }

  // 2. Parse JSON payload
  let rawJson: unknown;
  try {
    rawJson = JSON.parse(rawBody);
  } catch {
    return { status: 400, error: "Invalid JSON payload" };
  }

  const events = parseWhatsAppWebhookPayload(rawJson);
  if (events.length === 0) {
    return {
      status: 200,
      received: true,
      processedCount: 0,
      skippedDuplicates: 0,
    };
  }

  const business = await deps.menuRepo.getBusinessConfig();
  const adapter =
    deps.adapter ?? new WhatsAppCloudAdapter({ repository: deps.messageStore });

  let processedCount = 0;
  let skippedDuplicates = 0;

  for (const event of events) {
    const eventKey = `whatsapp:${event.externalMessageId}`;
    const alreadyProcessed = await deps.orderRepo.hasProcessedEvent(eventKey);
    if (alreadyProcessed) {
      skippedDuplicates += 1;
      continue;
    }

    // Record idempotency key before processing to guard against rapid retries
    await deps.orderRepo.recordProcessedEvent(eventKey, "whatsapp");

    const { customer, conversation } =
      await deps.conversationStore.getOrCreateSession(business.id, event.from, {
        channel: "whatsapp",
        customerName: event.customerName ?? null,
      });

    if (event.kind === "unsupported") {
      await saveInboundMessage(
        {
          conversationId: conversation.id,
          contentType: event.rawType,
          body: `[Unsupported ${event.rawType} message]`,
          payload: {
            externalMessageId: event.externalMessageId,
            rawType: event.rawType,
          },
        },
        deps.messageStore
      );

      if (!conversation.handoff_active) {
        await adapter.sendText(
          conversation.id,
          event.from,
          UNSUPPORTED_MEDIA_REPLY
        );
      }

      processedCount += 1;
      continue;
    }

    const inboundBody =
      event.messageType === "text"
        ? event.text
        : event.interactiveTitle ?? event.interactiveId;

    await saveInboundMessage(
      {
        conversationId: conversation.id,
        contentType: event.messageType,
        body: inboundBody,
        payload: {
          externalMessageId: event.externalMessageId,
          ...(event.messageType !== "text"
            ? {
                interactiveId: event.interactiveId,
                interactiveTitle: event.interactiveTitle,
              }
            : {}),
        },
      },
      deps.messageStore
    );

    const inbound: InboundMessage =
      event.messageType === "text"
        ? {
            conversationId: conversation.id,
            customerPhone: event.from,
            channel: "whatsapp",
            type: "text",
            text: event.text,
            externalMessageId: event.externalMessageId,
          }
        : {
            conversationId: conversation.id,
            customerPhone: event.from,
            channel: "whatsapp",
            type: event.messageType,
            interactiveId: event.interactiveId,
            interactiveTitle: event.interactiveTitle,
            externalMessageId: event.externalMessageId,
          };

    await handleInboundMessage({
      conversation,
      customer,
      business,
      inbound,
      adapter,
      menuRepository: deps.menuRepo,
      orderRepository: deps.orderRepo,
      sessionStore: deps.conversationStore,
      onFreeText: deps.onFreeText,
      createPaymentLink: deps.createPaymentLink,
    });

    processedCount += 1;
  }

  return {
    status: 200,
    received: true,
    processedCount,
    skippedDuplicates,
  };
}
