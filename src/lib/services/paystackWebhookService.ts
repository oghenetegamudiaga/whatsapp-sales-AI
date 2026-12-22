import { z } from "zod";
import { getChannelAdapter } from "@/lib/channels/factory";
import type { ChannelAdapter } from "@/lib/channels/types";
import type { KitchenOrderRepository } from "@/lib/services/orderService";
import type {
  SimulatorConversationStore,
  SimulatorMessageStore,
} from "@/lib/simulator/runtime";
import { formatCents } from "@/lib/utils/currency";
import { verifyPaystackSignature } from "@/lib/utils/paystackSignature";

function assertServerContext(): void {
  if (typeof window !== "undefined") {
    throw new Error(
      "src/lib/services/paystackWebhookService.ts cannot be imported or used in client components."
    );
  }
}

assertServerContext();

const PaystackWebhookPayloadSchema = z.object({
  event: z.string().min(1),
  data: z.object({
    reference: z.string().min(1),
    amount: z.number().int().nonnegative(),
    currency: z.string().optional(),
    metadata: z
      .object({
        order_id: z.string().min(1).optional(),
        order_number: z.string().optional(),
        customer_phone: z.string().optional(),
      })
      .passthrough()
      .nullable()
      .optional(),
  }),
});

export interface PaystackWebhookDeps {
  secretKey: string;
  orderRepo: KitchenOrderRepository;
  conversationStore: SimulatorConversationStore;
  messageStore: SimulatorMessageStore;
  currency?: string;
  adapterFactory?: (messageStore: SimulatorMessageStore) => ChannelAdapter;
}

export type PaystackWebhookResult =
  | {
      status: 200;
      ok: true;
      orderId: string;
      orderNumber: string;
      notified: boolean;
    }
  | { status: 200; ignored: true; event: string }
  | { status: 200; duplicate: true; reference: string }
  | { status: 400; error: string }
  | { status: 401; error: string }
  | { status: 404; error: string };

export async function processPaystackWebhookEvent(
  rawBody: string,
  signatureHeader: string | null,
  deps: PaystackWebhookDeps
): Promise<PaystackWebhookResult> {
  assertServerContext();

  // 1. Verify HMAC-SHA512 signature before touching JSON or DB
  if (!verifyPaystackSignature(rawBody, signatureHeader, deps.secretKey)) {
    return { status: 401, error: "Invalid signature" };
  }

  // 2. Parse & Zod-validate JSON payload
  let rawJson: unknown;
  try {
    rawJson = JSON.parse(rawBody);
  } catch {
    return { status: 400, error: "Invalid JSON payload" };
  }

  const parsed = PaystackWebhookPayloadSchema.safeParse(rawJson);
  if (!parsed.success) {
    return { status: 400, error: "Invalid Paystack webhook payload" };
  }

  const { event, data } = parsed.data;

  // 3. Ignore non-charge.success events cleanly
  if (event !== "charge.success") {
    return { status: 200, ignored: true, event };
  }

  // 4. Idempotency check
  const eventKey = `paystack:${data.reference}`;
  const alreadyProcessed = await deps.orderRepo.hasProcessedEvent(eventKey);
  if (alreadyProcessed) {
    return { status: 200, duplicate: true, reference: data.reference };
  }

  // 5. Look up order by metadata.order_id or payment reference
  const orderIdFromMeta = data.metadata?.order_id;
  let order = orderIdFromMeta
    ? await deps.orderRepo.getOrderById(orderIdFromMeta)
    : null;

  if (!order) {
    order = await deps.orderRepo.getOrderByPaymentReference(data.reference);
  }

  if (!order) {
    return { status: 404, error: "Order not found" };
  }

  // 6. Verify paid amount covers order total
  if (data.amount < order.total_cents) {
    console.warn(
      `[PaystackWebhook] Underpaid order ${order.order_number}: expected >= ${order.total_cents}, received ${data.amount}`
    );
    return { status: 400, error: "Payment amount mismatch" };
  }

  // 7. Mark order paid (PAID + NEW) & record idempotency key
  const paidOrder = await deps.orderRepo.markOrderPaid(order.id);
  await deps.orderRepo.recordProcessedEvent(eventKey, "paystack");

  // 8. Clear draft_cart, advance conversation to ORDER_PLACED, and notify customer
  let notified = false;
  try {
    const conversation =
      await deps.conversationStore.findLatestConversationByCustomerId(
        paidOrder.customer_id
      );

    if (conversation) {
      await deps.conversationStore.updateConversation(conversation.id, {
        draft_cart: [],
        state: "ORDER_PLACED",
      });

      const currency = deps.currency ?? "USD";
      const formattedTotal = formatCents(paidOrder.total_cents, currency);
      const confirmationBody = `✅ ${formattedTotal} received — Order #${paidOrder.order_number} confirmed! Sending it to the kitchen now.`;

      const adapter = deps.adapterFactory
        ? deps.adapterFactory(deps.messageStore)
        : getChannelAdapter(conversation.channel, {
            repository: deps.messageStore,
          });

      await adapter.sendText(
        conversation.id,
        paidOrder.customer.phone_number,
        confirmationBody
      );
      notified = true;
    }
  } catch (error) {
    console.error(
      `[PaystackWebhook] Order ${paidOrder.order_number} marked PAID, but customer notification failed:`,
      error instanceof Error ? error.message : "Unknown error"
    );
  }

  return {
    status: 200,
    ok: true,
    orderId: paidOrder.id,
    orderNumber: paidOrder.order_number,
    notified,
  };
}
