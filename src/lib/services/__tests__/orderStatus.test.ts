import { describe, expect, it, vi } from "vitest";
import { SimulatorAdapter } from "@/lib/channels/simulatorAdapter";
import type { Message, OrderStatus } from "@/lib/db/types";
import {
  formatOrderStatusMessage,
  notifyCustomerOrderStatus,
} from "@/lib/services/notificationService";
import {
  InvalidOrderTransitionError,
  listKitchenOrders,
  OrderNotFoundError,
  updateOrderStatus,
  type KitchenOrder,
  type KitchenOrderRepository,
} from "@/lib/services/orderService";

function makeKitchenOrder(overrides: Partial<KitchenOrder> = {}): KitchenOrder {
  return {
    id: overrides.id ?? "ord-1",
    business_id: "11111111-1111-4111-8111-111111111111",
    customer_id: "cust-1",
    order_number: overrides.order_number ?? "PL-208",
    status: overrides.status ?? "NEW",
    fulfillment_type: overrides.fulfillment_type ?? "DELIVERY",
    delivery_address:
      overrides.delivery_address !== undefined
        ? overrides.delivery_address
        : "12 Park Avenue, Apt 4B",
    payment_method: overrides.payment_method ?? "CASH",
    payment_status: overrides.payment_status ?? "PENDING",
    stripe_session_id: null,
    subtotal_cents: 2400,
    delivery_fee_cents: 300,
    total_cents: 2700,
    eta_minutes: overrides.eta_minutes ?? null,
    created_at: overrides.created_at ?? "2026-12-21T19:00:00.000Z",
    updated_at: overrides.updated_at ?? "2026-12-21T19:00:00.000Z",
    items: overrides.items ?? [
      {
        id: "oi-1",
        order_id: overrides.id ?? "ord-1",
        menu_item_id: "33333333-3333-4333-8333-333333333301",
        item_name_snapshot: "Beef Patty Burger",
        unit_price_cents: 900,
        quantity: 2,
        modifiers: ["NO ONIONS"],
      },
    ],
    customer: overrides.customer ?? {
      id: "cust-1",
      phone_number: "+15550001234",
      name: "Alex",
    },
  };
}

function createMockKitchenOrderRepo(
  initialOrders: KitchenOrder[]
): KitchenOrderRepository {
  const store = new Map<string, KitchenOrder>(
    initialOrders.map((order) => [order.id, { ...order }])
  );

  return {
    async insertOrder() {
      throw new Error("Not used in orderStatus tests");
    },
    async findLatestActiveOrder() {
      return null;
    },
    async listKitchenOrders(filter?: { status?: OrderStatus }) {
      return [...store.values()].filter((order) => {
        if (order.status === "AWAITING_PAYMENT") {
          return false;
        }
        if (filter?.status && order.status !== filter.status) {
          return false;
        }
        return true;
      });
    },
    async findKitchenOrderById(orderId: string) {
      return store.get(orderId) ?? null;
    },
    async getOrderById(orderId: string) {
      return store.get(orderId) ?? null;
    },
    async getOrderByPaymentReference(reference: string) {
      return (
        [...store.values()].find((o) => o.stripe_session_id === reference) ??
        null
      );
    },
    async updateOrderStatusRecord(orderId, patch) {
      const existing = store.get(orderId);
      if (!existing) {
        throw new Error("Not found");
      }
      const updated: KitchenOrder = {
        ...existing,
        status: patch.status,
        eta_minutes:
          patch.eta_minutes !== undefined
            ? patch.eta_minutes
            : existing.eta_minutes,
        updated_at: new Date().toISOString(),
      };
      store.set(orderId, updated);
      return updated;
    },
    async attachPaymentReference() {},
    async markOrderPaid(orderId: string) {
      const existing = store.get(orderId);
      if (!existing) {
        throw new Error("Not found");
      }
      const updated: KitchenOrder = {
        ...existing,
        payment_status: "PAID",
        status: "NEW",
      };
      store.set(orderId, updated);
      return updated;
    },
    async hasProcessedEvent() {
      return false;
    },
    async recordProcessedEvent() {},
  };
}

describe("orderStatus & notificationService", () => {
  it("excludes AWAITING_PAYMENT orders from listKitchenOrders and sorts newest first", async () => {
    const repo = createMockKitchenOrderRepo([
      makeKitchenOrder({
        id: "ord-unpaid",
        order_number: "PL-201",
        status: "AWAITING_PAYMENT",
        created_at: "2026-12-21T19:05:00.000Z",
      }),
      makeKitchenOrder({
        id: "ord-older",
        order_number: "PL-202",
        status: "NEW",
        created_at: "2026-12-21T19:01:00.000Z",
      }),
      makeKitchenOrder({
        id: "ord-newer",
        order_number: "PL-203",
        status: "PREPARING",
        created_at: "2026-12-21T19:04:00.000Z",
      }),
    ]);

    const orders = await listKitchenOrders(undefined, repo);
    expect(orders.map((o) => o.id)).toEqual(["ord-newer", "ord-older"]);

    const awaitingOnly = await listKitchenOrders(
      { status: "AWAITING_PAYMENT" },
      repo
    );
    expect(awaitingOnly).toEqual([]);
  });

  it("supports valid transitions NEW -> PREPARING -> READY -> OUT_FOR_DELIVERY -> DELIVERED and formats customer messages", async () => {
    const repo = createMockKitchenOrderRepo([
      makeKitchenOrder({ id: "ord-208", order_number: "PL-208", status: "NEW" }),
    ]);

    const preparing = await updateOrderStatus(
      "ord-208",
      { status: "PREPARING", etaMinutes: 25 },
      repo
    );
    expect(preparing.status).toBe("PREPARING");
    expect(preparing.eta_minutes).toBe(25);
    expect(formatOrderStatusMessage(preparing)).toBe(
      "👨‍🍳 The kitchen has your order #PL-208! Ready in about 25 min."
    );

    const ready = await updateOrderStatus("ord-208", { status: "READY" }, repo);
    expect(ready.status).toBe("READY");
    expect(formatOrderStatusMessage(ready)).toBe(
      "🛍️ Your order #PL-208 is ready!"
    );

    const out = await updateOrderStatus(
      "ord-208",
      { status: "OUT_FOR_DELIVERY" },
      repo
    );
    expect(out.status).toBe("OUT_FOR_DELIVERY");
    expect(formatOrderStatusMessage(out)).toBe(
      "🛵 Your rider is on the way to 12 Park Avenue, Apt 4B!"
    );

    const delivered = await updateOrderStatus(
      "ord-208",
      { status: "DELIVERED" },
      repo
    );
    expect(delivered.status).toBe("DELIVERED");
    expect(formatOrderStatusMessage(delivered)).toBe(
      "✅ Order #PL-208 delivered. Enjoy your meal!"
    );
  });

  it("rejects invalid transitions (DELIVERED -> NEW, AWAITING_PAYMENT -> PREPARING) and missing orders", async () => {
    const repo = createMockKitchenOrderRepo([
      makeKitchenOrder({ id: "ord-delivered", status: "DELIVERED" }),
      makeKitchenOrder({ id: "ord-unpaid", status: "AWAITING_PAYMENT" }),
    ]);

    await expect(
      updateOrderStatus("ord-delivered", { status: "NEW" }, repo)
    ).rejects.toBeInstanceOf(InvalidOrderTransitionError);

    await expect(
      updateOrderStatus("ord-unpaid", { status: "PREPARING", etaMinutes: 20 }, repo)
    ).rejects.toBeInstanceOf(InvalidOrderTransitionError);

    await expect(
      updateOrderStatus("does-not-exist", { status: "PREPARING" }, repo)
    ).rejects.toBeInstanceOf(OrderNotFoundError);
  });

  it("notifies customer via adapter and catches adapter errors without throwing", async () => {
    const order = makeKitchenOrder({
      order_number: "PL-208",
      status: "PREPARING",
      eta_minutes: 25,
    });

    const adapter = new SimulatorAdapter({
      saveOutbound: async (input) => {
        const msg: Message = {
          id: "msg-1",
          conversation_id: input.conversationId,
          direction: "outbound",
          content_type: input.contentType,
          body: input.body,
          payload: {},
          created_at: new Date().toISOString(),
        };
        return msg;
      },
    });

    const ok = await notifyCustomerOrderStatus(order, adapter, "conv-1");
    expect(ok).toBe(true);
    expect(adapter.getSentMessages()[0].body).toContain("#PL-208");
    expect(adapter.getSentMessages()[0].body).toContain("25 min");

    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const brokenAdapter = new SimulatorAdapter({
      saveOutbound: async () => {
        throw new Error("Simulated transport failure");
      },
    });
    const failed = await notifyCustomerOrderStatus(
      order,
      brokenAdapter,
      "conv-1"
    );
    expect(failed).toBe(false);
    errSpy.mockRestore();
  });
});
