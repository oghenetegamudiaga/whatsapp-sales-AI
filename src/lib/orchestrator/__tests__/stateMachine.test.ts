import { describe, expect, it } from "vitest";
import { SimulatorAdapter } from "@/lib/channels/simulatorAdapter";
import type { InboundMessage } from "@/lib/channels/types";
import type {
  Business,
  Conversation,
  Customer,
  FulfillmentType,
  MenuCategory,
  MenuItem,
  Message,
  Order,
  OrderItem,
} from "@/lib/db/types";
import {
  handleInboundMessage,
  type ConversationSessionStore,
} from "@/lib/orchestrator/stateMachine";
import type { MenuRepository } from "@/lib/services/menuService";
import type {
  NewOrderItemRecord,
  NewOrderRecord,
  OrderRepository,
  OrderWithItems,
} from "@/lib/services/orderService";

const BUSINESS: Business = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Patty Lane",
  order_prefix: "PL",
  delivery_fee_cents: 300,
  currency: "USD",
  settings: {},
  created_at: "2026-12-21T00:00:00.000Z",
};

const CATEGORIES: MenuCategory[] = [
  {
    id: "22222222-2222-4222-8222-222222222201",
    business_id: BUSINESS.id,
    name: "Burgers",
    description: "Beef, chicken, smash, double",
    sort_order: 1,
    is_active: true,
  },
  {
    id: "22222222-2222-4222-8222-222222222203",
    business_id: BUSINESS.id,
    name: "Sides",
    description: "Fries, wings, onion rings",
    sort_order: 3,
    is_active: true,
  },
];

const BEEF_BURGER: MenuItem = {
  id: "33333333-3333-4333-8333-333333333301",
  category_id: CATEGORIES[0].id,
  name: "Beef Patty Burger",
  description: "Flame-grilled beef patty with cheddar.",
  price_cents: 900,
  image_url: null,
  meta_retailer_id: "pl-burger-beef",
  is_available: true,
  is_upsell_item: false,
};

const FRIES_DRINK_COMBO: MenuItem = {
  id: "33333333-3333-4333-8333-333333333307",
  category_id: CATEGORIES[1].id,
  name: "Fries & Drink Combo",
  description: "Seasoned fries with a soft drink.",
  price_cents: 600,
  image_url: null,
  meta_retailer_id: "pl-side-fries-drink-combo",
  is_available: true,
  is_upsell_item: true,
};

const ALL_ITEMS = [BEEF_BURGER, FRIES_DRINK_COMBO];

function createTestHarness() {
  let msgCounter = 1;
  let orderCounter = 1;

  let customer: Customer = {
    id: "cust-1",
    business_id: BUSINESS.id,
    phone_number: "+15551234567",
    name: "Alex",
    last_address: null,
    created_at: "2026-12-21T00:00:00.000Z",
  };

  let conversation: Conversation = {
    id: "conv-1",
    customer_id: customer.id,
    channel: "simulator",
    state: "IDLE",
    draft_cart: [],
    handoff_active: false,
    updated_at: "2026-12-21T00:00:00.000Z",
  };

  const pendingFulfillments = new Map<string, FulfillmentType>();
  const orders: OrderWithItems[] = [];

  const adapter = new SimulatorAdapter({
    saveOutbound: async (input) => {
      const saved: Message = {
        id: `msg-${msgCounter++}`,
        conversation_id: input.conversationId,
        direction: "outbound",
        content_type: input.contentType,
        body: input.body,
        payload: (input.payload ?? {}) as Message["payload"],
        created_at: new Date().toISOString(),
      };
      return saved;
    },
  });

  const menuRepository: MenuRepository = {
    async getBusinessConfig() {
      return BUSINESS;
    },
    async getCategories() {
      return CATEGORIES;
    },
    async getItemsByCategory(categoryId) {
      return ALL_ITEMS.filter(
        (item) => item.category_id === categoryId && item.is_available
      );
    },
    async getItemById(itemId) {
      return ALL_ITEMS.find((item) => item.id === itemId) ?? null;
    },
    async getUpsellItem() {
      return ALL_ITEMS.find((item) => item.is_upsell_item && item.is_available) ?? null;
    },
    async getAllAvailableItems() {
      return ALL_ITEMS.filter((item) => item.is_available);
    },
  };

  const orderRepository: OrderRepository = {
    async insertOrder(
      orderRecord: NewOrderRecord,
      itemRecords: NewOrderItemRecord[]
    ): Promise<OrderWithItems> {
      const now = new Date().toISOString();
      const order: Order = {
        ...orderRecord,
        id: `ord-${orderCounter++}`,
        created_at: now,
        updated_at: now,
      };
      const items: OrderItem[] = itemRecords.map((item, idx) => ({
        ...item,
        id: `oi-${order.id}-${idx + 1}`,
        order_id: order.id,
      }));
      const bundle = { order, items };
      orders.push(bundle);
      return bundle;
    },
    async findLatestActiveOrder(customerId: string): Promise<Order | null> {
      const active = [...orders]
        .reverse()
        .find(
          (entry) =>
            entry.order.customer_id === customerId &&
            entry.order.status !== "DELIVERED" &&
            entry.order.status !== "CANCELLED"
        );
      return active?.order ?? null;
    },
  };

  const sessionStore: ConversationSessionStore = {
    async updateConversation(_id, patch) {
      conversation = {
        ...conversation,
        ...patch,
        updated_at: new Date().toISOString(),
      };
      return conversation;
    },
    async updateCustomerAddress(_id, address) {
      customer = {
        ...customer,
        last_address: address,
      };
      return customer;
    },
    async getPendingFulfillment(conversationId) {
      return pendingFulfillments.get(conversationId);
    },
    async setPendingFulfillment(conversationId, fulfillmentType) {
      pendingFulfillments.set(conversationId, fulfillmentType);
    },
  };

  async function send(partial: Omit<InboundMessage, "conversationId" | "customerPhone" | "channel">) {
    adapter.clearSentMessages();
    const result = await handleInboundMessage({
      conversation,
      customer,
      business: BUSINESS,
      inbound: {
        conversationId: conversation.id,
        customerPhone: customer.phone_number,
        channel: "simulator",
        ...partial,
      },
      adapter,
      menuRepository,
      orderRepository,
      sessionStore,
    });
    conversation = result.conversation;
    customer = result.customer;
    return {
      result,
      sent: adapter.getSentMessages(),
    };
  }

  return {
    send,
    getConversation: () => conversation,
    getCustomer: () => customer,
    getOrders: () => orders,
  };
}

describe("stateMachine", () => {
  it("completes the full Patty Lane happy path with Cash on delivery ($27, status NEW)", async () => {
    const h = createTestHarness();

    // 1. Greeting
    const step1 = await h.send({ type: "text", text: "Hi 👋" });
    expect(h.getConversation().state).toBe("WELCOME");
    expect(step1.sent[0].content_type).toBe("interactive_buttons");

    // 2. View menu -> Category list
    const step2 = await h.send({
      type: "button_reply",
      interactiveId: "btn_view_menu",
    });
    expect(h.getConversation().state).toBe("BROWSING_MENU");
    expect(step2.sent[0].content_type).toBe("interactive_list");

    // 3. Select Burgers category -> Product cards
    const step3 = await h.send({
      type: "list_reply",
      interactiveId: `cat_${CATEGORIES[0].id}`,
    });
    expect(step3.sent[0].content_type).toBe("product_cards");

    // 4. Submit cart (2x Beef Patty Burger) -> Upsell offered
    const step4 = await h.send({
      type: "cart_submit",
      cartItems: [{ menuItemId: BEEF_BURGER.id, quantity: 2 }],
    });
    expect(h.getConversation().state).toBe("UPSELL_OFFERED");
    expect(step4.sent[0].content_type).toBe("interactive_buttons");
    expect(step4.sent[0].body).toContain("Fries & Drink Combo");

    // 5. Accept upsell -> Fulfillment prompt
    const step5 = await h.send({
      type: "button_reply",
      interactiveId: "btn_upsell_yes",
    });
    expect(h.getConversation().state).toBe("AWAITING_FULFILLMENT");
    expect(h.getConversation().draft_cart).toHaveLength(2);
    expect(step5.sent[0].content_type).toBe("interactive_buttons");

    // 6. Choose Delivery -> Ask for address
    const step6 = await h.send({
      type: "button_reply",
      interactiveId: "btn_delivery",
    });
    expect(h.getConversation().state).toBe("AWAITING_ADDRESS");
    expect(step6.sent[0].body).toMatch(/address/i);

    // 7. Provide address -> Receipt + payment buttons
    const step7 = await h.send({
      type: "text",
      text: "12 Park Avenue, Apt 4B",
    });
    expect(h.getConversation().state).toBe("AWAITING_PAYMENT");
    expect(h.getCustomer().last_address).toBe("12 Park Avenue, Apt 4B");
    expect(step7.sent[0].content_type).toBe("interactive_buttons");
    expect(step7.sent[0].body).toContain("$27.00");

    // 8. Pay cash -> Order created with status NEW & cart cleared
    const step8 = await h.send({
      type: "button_reply",
      interactiveId: "btn_pay_cash",
    });
    expect(h.getConversation().state).toBe("ORDER_PLACED");
    expect(h.getConversation().draft_cart).toEqual([]);
    expect(step8.result.createdOrder?.order.status).toBe("NEW");
    expect(step8.result.createdOrder?.order.total_cents).toBe(2700);
    expect(step8.result.createdOrder?.order.delivery_fee_cents).toBe(300);
    expect(step8.result.createdOrder?.order.payment_method).toBe("CASH");
    expect(step8.sent[0].body).toContain(
      step8.result.createdOrder?.order.order_number
    );
  });

  it("skips address and sets delivery fee to $0 for Pickup", async () => {
    const h = createTestHarness();

    await h.send({
      type: "cart_submit",
      cartItems: [{ menuItemId: BEEF_BURGER.id, quantity: 2 }],
    });
    await h.send({ type: "button_reply", interactiveId: "btn_upsell_no" });

    const pickupStep = await h.send({
      type: "button_reply",
      interactiveId: "btn_pickup",
    });
    expect(h.getConversation().state).toBe("AWAITING_PAYMENT");
    expect(pickupStep.sent[0].body).toContain("Pickup — Free");
    expect(pickupStep.sent[0].body).toContain("$18.00");

    const payStep = await h.send({
      type: "button_reply",
      interactiveId: "btn_pay_cash",
    });
    expect(payStep.result.createdOrder?.order.fulfillment_type).toBe("PICKUP");
    expect(payStep.result.createdOrder?.order.delivery_fee_cents).toBe(0);
    expect(payStep.result.createdOrder?.order.total_cents).toBe(1800);
    expect(payStep.result.createdOrder?.order.delivery_address).toBeNull();
  });

  it("creates CARD order with status AWAITING_PAYMENT and payment_status PENDING", async () => {
    const h = createTestHarness();

    await h.send({
      type: "cart_submit",
      cartItems: [{ menuItemId: BEEF_BURGER.id, quantity: 1 }],
    });
    await h.send({ type: "button_reply", interactiveId: "btn_upsell_no" });
    await h.send({ type: "button_reply", interactiveId: "btn_pickup" });

    const cardStep = await h.send({
      type: "button_reply",
      interactiveId: "btn_pay_card",
    });

    expect(cardStep.result.createdOrder?.order.status).toBe("AWAITING_PAYMENT");
    expect(cardStep.result.createdOrder?.order.payment_status).toBe("PENDING");
    expect(cardStep.result.createdOrder?.order.payment_method).toBe("CARD");
    expect(cardStep.sent[0].body).toContain("awaiting card payment");
  });

  it("activates handoff_active on Talk to our team and silences subsequent messages", async () => {
    const h = createTestHarness();

    const handoffStep = await h.send({
      type: "button_reply",
      interactiveId: "btn_talk_to_team",
    });
    expect(h.getConversation().handoff_active).toBe(true);
    expect(h.getConversation().state).toBe("HANDOFF");
    expect(handoffStep.sent).toHaveLength(1);

    const followUp = await h.send({
      type: "text",
      text: "Hello? Anyone there?",
    });
    expect(followUp.result.handoffSilenced).toBe(true);
    expect(followUp.sent).toHaveLength(0);
  });

  it("returns the latest active order status on Track my order", async () => {
    const h = createTestHarness();

    await h.send({
      type: "cart_submit",
      cartItems: [{ menuItemId: BEEF_BURGER.id, quantity: 1 }],
    });
    await h.send({ type: "button_reply", interactiveId: "btn_upsell_no" });
    await h.send({ type: "button_reply", interactiveId: "btn_pickup" });
    const placed = await h.send({
      type: "button_reply",
      interactiveId: "btn_pay_cash",
    });

    const trackStep = await h.send({
      type: "button_reply",
      interactiveId: "btn_track_order",
    });
    expect(trackStep.sent).toHaveLength(1);
    expect(trackStep.sent[0].body).toContain(
      placed.result.createdOrder?.order.order_number
    );
    expect(trackStep.sent[0].body).toContain("Confirmed");
  });
});
