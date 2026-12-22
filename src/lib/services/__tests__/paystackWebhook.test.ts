import { beforeEach, describe, expect, it, vi } from "vitest";
import { createOrder, listKitchenOrders } from "@/lib/services/orderService";
import { processPaystackWebhookEvent } from "@/lib/services/paystackWebhookService";
import {
  PATTY_LANE_BUSINESS,
  PATTY_LANE_ITEMS,
} from "@/lib/simulator/pattyLaneSeed";
import {
  getSimulatorRuntime,
  resetInMemorySimulatorStore,
} from "@/lib/simulator/runtime";
import { computePaystackSignature } from "@/lib/utils/paystackSignature";

const TEST_SECRET = "sk_test_paystack_webhook_secret";

async function setupPendingCardOrder() {
  resetInMemorySimulatorStore();
  const runtime = getSimulatorRuntime();
  const business = await runtime.menuRepo.getBusinessConfig();
  const { customer, conversation } =
    await runtime.conversationStore.getOrCreateSession(
      business.id,
      "+15550001234"
    );

  const beefBurger = PATTY_LANE_ITEMS[0]; // $9.00
  const upsell = PATTY_LANE_ITEMS[6]; // $6.00

  await runtime.conversationStore.updateConversation(conversation.id, {
    state: "AWAITING_PAYMENT",
    draft_cart: [
      {
        menu_item_id: beefBurger.id,
        name: beefBurger.name,
        unit_price_cents: beefBurger.price_cents,
        quantity: 2,
        modifiers: ["NO ONIONS"],
      },
      {
        menu_item_id: upsell.id,
        name: upsell.name,
        unit_price_cents: upsell.price_cents,
        quantity: 1,
        modifiers: [],
      },
    ],
  });

  const created = await createOrder(
    {
      business: PATTY_LANE_BUSINESS,
      customerId: customer.id,
      cart: [
        {
          menuItemId: beefBurger.id,
          name: beefBurger.name,
          unitPriceCents: beefBurger.price_cents,
          quantity: 2,
          modifiers: ["NO ONIONS"],
        },
        {
          menuItemId: upsell.id,
          name: upsell.name,
          unitPriceCents: upsell.price_cents,
          quantity: 1,
          modifiers: [],
        },
      ],
      fulfillmentType: "DELIVERY",
      deliveryAddress: "12 Park Avenue, Apt 4B",
      paymentMethod: "CARD",
    },
    runtime.orderRepo
  );

  const reference = `${created.order.order_number}-1700000000000`;
  await runtime.orderRepo.attachPaymentReference(created.order.id, reference);

  return {
    runtime,
    customer,
    conversation,
    order: created.order,
    reference,
  };
}

describe("paystackWebhookService", () => {
  beforeEach(() => {
    resetInMemorySimulatorStore();
  });

  it("transitions AWAITING_PAYMENT -> PAID & NEW on valid charge.success, surfaces on KDS, and notifies customer", async () => {
    const { runtime, conversation, order, reference } =
      await setupPendingCardOrder();

    // Before webhook: excluded from KDS
    expect(await listKitchenOrders(undefined, runtime.orderRepo)).toHaveLength(0);

    const payload = JSON.stringify({
      event: "charge.success",
      data: {
        reference,
        amount: 2700,
        currency: "USD",
        metadata: {
          order_id: order.id,
          order_number: order.order_number,
        },
      },
    });
    const signature = computePaystackSignature(payload, TEST_SECRET);

    const result = await processPaystackWebhookEvent(payload, signature, {
      secretKey: TEST_SECRET,
      orderRepo: runtime.orderRepo,
      conversationStore: runtime.conversationStore,
      messageStore: runtime.messageStore,
      currency: "USD",
    });

    expect(result).toEqual({
      status: 200,
      ok: true,
      orderId: order.id,
      orderNumber: order.order_number,
      notified: true,
    });

    // Order is now PAID & NEW and appears in KDS
    const kdsOrders = await listKitchenOrders(undefined, runtime.orderRepo);
    expect(kdsOrders).toHaveLength(1);
    expect(kdsOrders[0].status).toBe("NEW");
    expect(kdsOrders[0].payment_status).toBe("PAID");

    // Conversation cart cleared and state advanced to ORDER_PLACED
    const updatedConv = await runtime.conversationStore.getConversationById(
      conversation.id
    );
    expect(updatedConv?.state).toBe("ORDER_PLACED");
    expect(updatedConv?.draft_cart).toEqual([]);

    // Confirmation message sent
    const messages = await runtime.messageStore.listMessages(conversation.id);
    expect(messages).toHaveLength(1);
    expect(messages[0].body).toBe(
      `✅ $27.00 received — Order #${order.order_number} confirmed! Sending it to the kitchen now.`
    );
  });

  it("returns 401 on invalid or missing x-paystack-signature without updating the order", async () => {
    const { runtime, order, reference } = await setupPendingCardOrder();

    const payload = JSON.stringify({
      event: "charge.success",
      data: {
        reference,
        amount: 2700,
        metadata: { order_id: order.id },
      },
    });

    const missingSig = await processPaystackWebhookEvent(payload, null, {
      secretKey: TEST_SECRET,
      orderRepo: runtime.orderRepo,
      conversationStore: runtime.conversationStore,
      messageStore: runtime.messageStore,
    });
    expect(missingSig).toEqual({ status: 401, error: "Invalid signature" });

    const wrongSig = await processPaystackWebhookEvent(payload, "deadbeef", {
      secretKey: TEST_SECRET,
      orderRepo: runtime.orderRepo,
      conversationStore: runtime.conversationStore,
      messageStore: runtime.messageStore,
    });
    expect(wrongSig).toEqual({ status: 401, error: "Invalid signature" });

    const unchanged = await runtime.orderRepo.getOrderById(order.id);
    expect(unchanged?.status).toBe("AWAITING_PAYMENT");
    expect(unchanged?.payment_status).toBe("PENDING");
  });

  it("handles duplicate charge.success webhooks idempotently without sending a second message", async () => {
    const { runtime, conversation, order, reference } =
      await setupPendingCardOrder();

    const payload = JSON.stringify({
      event: "charge.success",
      data: {
        reference,
        amount: 2700,
        metadata: { order_id: order.id },
      },
    });
    const signature = computePaystackSignature(payload, TEST_SECRET);

    const first = await processPaystackWebhookEvent(payload, signature, {
      secretKey: TEST_SECRET,
      orderRepo: runtime.orderRepo,
      conversationStore: runtime.conversationStore,
      messageStore: runtime.messageStore,
      currency: "USD",
    });
    expect(first.status).toBe(200);

    const second = await processPaystackWebhookEvent(payload, signature, {
      secretKey: TEST_SECRET,
      orderRepo: runtime.orderRepo,
      conversationStore: runtime.conversationStore,
      messageStore: runtime.messageStore,
      currency: "USD",
    });
    expect(second).toEqual({
      status: 200,
      duplicate: true,
      reference,
    });

    const messages = await runtime.messageStore.listMessages(conversation.id);
    expect(messages).toHaveLength(1);
  });

  it("rejects underpaid webhooks with 400 and keeps order AWAITING_PAYMENT", async () => {
    const { runtime, order, reference } = await setupPendingCardOrder();
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    const payload = JSON.stringify({
      event: "charge.success",
      data: {
        reference,
        amount: 1500, // less than 2700
        metadata: { order_id: order.id },
      },
    });
    const signature = computePaystackSignature(payload, TEST_SECRET);

    const result = await processPaystackWebhookEvent(payload, signature, {
      secretKey: TEST_SECRET,
      orderRepo: runtime.orderRepo,
      conversationStore: runtime.conversationStore,
      messageStore: runtime.messageStore,
    });

    warnSpy.mockRestore();

    expect(result).toEqual({
      status: 400,
      error: "Payment amount mismatch",
    });

    const unchanged = await runtime.orderRepo.getOrderById(order.id);
    expect(unchanged?.status).toBe("AWAITING_PAYMENT");
    expect(unchanged?.payment_status).toBe("PENDING");
    expect(await listKitchenOrders(undefined, runtime.orderRepo)).toHaveLength(0);
  });

  it("ignores non-charge.success events with 200 { ignored: true }", async () => {
    const { runtime, reference } = await setupPendingCardOrder();

    const payload = JSON.stringify({
      event: "transfer.success",
      data: {
        reference,
        amount: 2700,
      },
    });
    const signature = computePaystackSignature(payload, TEST_SECRET);

    const result = await processPaystackWebhookEvent(payload, signature, {
      secretKey: TEST_SECRET,
      orderRepo: runtime.orderRepo,
      conversationStore: runtime.conversationStore,
      messageStore: runtime.messageStore,
    });

    expect(result).toEqual({
      status: 200,
      ignored: true,
      event: "transfer.success",
    });
  });
});
