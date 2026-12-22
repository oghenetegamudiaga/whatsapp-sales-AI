import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { SimulatorAdapter } from "@/lib/channels/simulatorAdapter";
import type { InboundMessage } from "@/lib/channels/types";
import {
  draftCartToCartItems,
  handleInboundMessage,
} from "@/lib/orchestrator/stateMachine";
import { saveInboundMessage } from "@/lib/services/messageService";
import {
  DEFAULT_SIMULATOR_PHONE,
  getSimulatorRuntime,
  isSimulatorEnabled,
} from "@/lib/simulator/runtime";

export const dynamic = "force-dynamic";

const SimulatorMessageSchema = z
  .object({
    phone: z.string().trim().min(3).max(30).optional(),
    type: z.enum(["text", "button_reply", "list_reply", "cart_submit"]),
    text: z.string().max(1000).optional(),
    interactiveId: z.string().trim().min(1).max(256).optional(),
    interactiveTitle: z.string().trim().max(100).optional(),
    cartItems: z
      .array(
        z.object({
          menuItemId: z.string().min(1),
          quantity: z.number().int().min(1).max(50),
        })
      )
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (data.type === "text" && (!data.text || data.text.trim().length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["text"],
        message: "Text message body is required when type is 'text'.",
      });
    }
    if (
      (data.type === "button_reply" || data.type === "list_reply") &&
      !data.interactiveId
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["interactiveId"],
        message:
          "interactiveId is required for button_reply and list_reply messages.",
      });
    }
    if (
      data.type === "cart_submit" &&
      (!data.cartItems || data.cartItems.length === 0)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["cartItems"],
        message:
          "At least one cart item is required when type is 'cart_submit'.",
      });
    }
  });

export async function POST(request: NextRequest) {
  if (!isSimulatorEnabled()) {
    return NextResponse.json(
      { error: "Simulator is disabled in this environment." },
      { status: 403 }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400 }
    );
  }

  const parsed = SimulatorMessageSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid request payload.",
        details: parsed.error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const phone = input.phone ?? DEFAULT_SIMULATOR_PHONE;

  try {
    const runtime = getSimulatorRuntime();
    const business = await runtime.menuRepo.getBusinessConfig();
    const { customer, conversation } =
      await runtime.conversationStore.getOrCreateSession(business.id, phone);

    const inboundBody =
      input.type === "text"
        ? (input.text ?? "").trim()
        : input.type === "cart_submit"
          ? `Submitted cart (${input.cartItems?.reduce((sum, item) => sum + item.quantity, 0) ?? 0} items)`
          : input.interactiveTitle ?? input.interactiveId ?? input.type;

    const inboundMessage = await saveInboundMessage(
      {
        conversationId: conversation.id,
        contentType: input.type,
        body: inboundBody,
        payload: {
          interactiveId: input.interactiveId,
          interactiveTitle: input.interactiveTitle,
          cartItems: input.cartItems,
        },
      },
      runtime.messageStore
    );

    const inbound: InboundMessage = {
      conversationId: conversation.id,
      customerPhone: phone,
      channel: "simulator",
      type: input.type,
      text: input.text,
      interactiveId: input.interactiveId,
      interactiveTitle: input.interactiveTitle,
      cartItems: input.cartItems,
      externalMessageId: inboundMessage.id,
    };

    const adapter = new SimulatorAdapter({ repository: runtime.messageStore });

    const result = await handleInboundMessage({
      conversation,
      customer,
      business,
      inbound,
      adapter,
      menuRepository: runtime.menuRepo,
      orderRepository: runtime.orderRepo,
      sessionStore: runtime.conversationStore,
      onFreeText: runtime.getFreeTextHandler(),
      createPaymentLink: runtime.getPaymentLinkCreator(),
    });

    const latestConversation =
      (await runtime.conversationStore.getConversationById(conversation.id)) ??
      result.conversation;
    const messages = await runtime.messageStore.listMessages(
      conversation.id,
      100
    );

    return NextResponse.json(
      {
        mode: runtime.mode,
        conversation: {
          id: latestConversation.id,
          state: latestConversation.state,
          handoffActive: latestConversation.handoff_active,
          cart: draftCartToCartItems(latestConversation.draft_cart),
        },
        inboundMessage,
        outboundMessages: adapter.getSentMessages(),
        messages,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error(
      "[POST /api/simulator/message] Error:",
      error instanceof Error ? error.message : "Unknown error"
    );
    return NextResponse.json(
      { error: "Failed to process simulator message." },
      { status: 500 }
    );
  }
}
