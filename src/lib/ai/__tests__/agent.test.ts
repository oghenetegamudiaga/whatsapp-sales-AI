import { describe, expect, it, vi } from "vitest";
import { createAIFreeTextHandler } from "@/lib/ai/agent";
import type { AIModelClient } from "@/lib/ai/client";
import { SimulatorAdapter } from "@/lib/channels/simulatorAdapter";
import type {
  Business,
  Conversation,
  Customer,
  MenuCategory,
  MenuItem,
  Message,
} from "@/lib/db/types";
import {
  draftCartToCartItems,
  handleInboundMessage,
  type ConversationSessionStore,
} from "@/lib/orchestrator/stateMachine";
import { calculateCartTotals } from "@/lib/services/cartService";
import type { MenuRepository } from "@/lib/services/menuService";
import type { OrderRepository } from "@/lib/services/orderService";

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
  description: "Golden seasoned fries with a chilled soft drink.",
  price_cents: 600,
  image_url: null,
  meta_retailer_id: "pl-side-fries-drink-combo",
  is_available: true,
  is_upsell_item: true,
};

const ALL_ITEMS = [BEEF_BURGER, FRIES_DRINK_COMBO];

function createAgentTestHarness(initialState: Conversation["state"] = "UPSELL_OFFERED") {
  let msgCounter = 1;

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
    state: initialState,
    draft_cart: [
      {
        menu_item_id: BEEF_BURGER.id,
        name: BEEF_BURGER.name,
        unit_price_cents: BEEF_BURGER.price_cents,
        quantity: 2,
        modifiers: [],
      },
    ],
    handoff_active: false,
    updated_at: "2026-12-21T00:00:00.000Z",
  };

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
      return FRIES_DRINK_COMBO;
    },
    async getAllAvailableItems() {
      return ALL_ITEMS;
    },
  };

  const orderRepository: OrderRepository = {
    async insertOrder() {
      throw new Error("Not expected in AI agent unit tests");
    },
    async findLatestActiveOrder() {
      return null;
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
  };

  return {
    adapter,
    menuRepository,
    orderRepository,
    sessionStore,
    getConversation: () => conversation,
    getCustomer: () => customer,
  };
}

describe("AI free-text agent", () => {
  it("handles the Patty Lane reel scenario: accept_upsell + add_item_modifier('NO ONIONS') -> $24 cart + Delivery/Pickup buttons", async () => {
    const h = createAgentTestHarness("UPSELL_OFFERED");

    const mockClient: AIModelClient = {
      async generateTurn() {
        return {
          replyText:
            "Done ✅ Fries & Drink Combo added, and no onions on both Beef Patty Burgers.",
          toolCalls: [
            {
              name: "accept_upsell",
              args: { upsell_item_id: FRIES_DRINK_COMBO.id },
            },
            {
              name: "add_item_modifier",
              args: {
                menu_item_id: BEEF_BURGER.id,
                modifier: "no onions",
              },
            },
          ],
        };
      },
    };

    const onFreeText = createAIFreeTextHandler(mockClient);

    await handleInboundMessage({
      conversation: h.getConversation(),
      customer: h.getCustomer(),
      business: BUSINESS,
      inbound: {
        conversationId: h.getConversation().id,
        customerPhone: h.getCustomer().phone_number,
        channel: "simulator",
        type: "text",
        text: "Yes please! And no onions 🙏",
      },
      adapter: h.adapter,
      menuRepository: h.menuRepository,
      orderRepository: h.orderRepository,
      sessionStore: h.sessionStore,
      onFreeText,
    });

    const updatedConv = h.getConversation();
    expect(updatedConv.state).toBe("AWAITING_FULFILLMENT");
    expect(updatedConv.draft_cart).toHaveLength(2);

    const beefLine = updatedConv.draft_cart.find(
      (item) => item.menu_item_id === BEEF_BURGER.id
    );
    expect(beefLine?.modifiers).toEqual(["NO ONIONS"]);

    const totals = calculateCartTotals(
      draftCartToCartItems(updatedConv.draft_cart),
      "PICKUP",
      BUSINESS.delivery_fee_cents
    );
    expect(totals.subtotalCents).toBe(2400);

    const sent = h.adapter.getSentMessages();
    expect(sent).toHaveLength(2);
    expect(sent[0].content_type).toBe("text");
    expect(sent[0].body).toContain("no onions");
    expect(sent[1].content_type).toBe("interactive_buttons");
    expect(sent[1].body).toContain("How would you like to get your order?");
  });

  it("safely rejects a hallucinated menu_item_id without throwing or corrupting the cart", async () => {
    const h = createAgentTestHarness("BROWSING_MENU");

    const mockClient: AIModelClient = {
      async generateTurn() {
        return {
          replyText: "I checked our menu for you.",
          toolCalls: [
            {
              name: "add_item_to_cart",
              args: {
                menu_item_id: "00000000-0000-4000-8000-999999999999",
                quantity: 3,
              },
            },
            {
              name: "add_item_modifier",
              args: {
                menu_item_id: "non-existent-id",
                modifier: "extra spicy",
              },
            },
          ],
        };
      },
    };

    const onFreeText = createAIFreeTextHandler(mockClient);

    await handleInboundMessage({
      conversation: h.getConversation(),
      customer: h.getCustomer(),
      business: BUSINESS,
      inbound: {
        conversationId: h.getConversation().id,
        customerPhone: h.getCustomer().phone_number,
        channel: "simulator",
        type: "text",
        text: "Add 3 truffle lobster burgers",
      },
      adapter: h.adapter,
      menuRepository: h.menuRepository,
      orderRepository: h.orderRepository,
      sessionStore: h.sessionStore,
      onFreeText,
    });

    // Original cart (2x Beef Patty Burger) remains completely intact
    expect(h.getConversation().draft_cart).toHaveLength(1);
    expect(h.getConversation().draft_cart[0].menu_item_id).toBe(BEEF_BURGER.id);
    expect(h.getConversation().draft_cart[0].quantity).toBe(2);
    expect(h.getConversation().draft_cart[0].modifiers).toEqual([]);
  });

  it("activates handoff_active and moves state to HANDOFF on request_human_handoff", async () => {
    const h = createAgentTestHarness("BROWSING_MENU");

    const mockClient: AIModelClient = {
      async generateTurn() {
        return {
          replyText: "Connecting you to our team right away.",
          toolCalls: [
            {
              name: "request_human_handoff",
              args: { reason: "Customer asked for a manager regarding an allergy" },
            },
          ],
        };
      },
    };

    const onFreeText = createAIFreeTextHandler(mockClient);

    await handleInboundMessage({
      conversation: h.getConversation(),
      customer: h.getCustomer(),
      business: BUSINESS,
      inbound: {
        conversationId: h.getConversation().id,
        customerPhone: h.getCustomer().phone_number,
        channel: "simulator",
        type: "text",
        text: "Can I talk to a manager about a peanut allergy?",
      },
      adapter: h.adapter,
      menuRepository: h.menuRepository,
      orderRepository: h.orderRepository,
      sessionStore: h.sessionStore,
      onFreeText,
    });

    expect(h.getConversation().handoff_active).toBe(true);
    expect(h.getConversation().state).toBe("HANDOFF");
    expect(h.adapter.getSentMessages()).toHaveLength(1);
  });

  it("returns false on AI error/timeout so stateMachine falls back to deterministic buttons", async () => {
    const h = createAgentTestHarness("UPSELL_OFFERED");
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const failingClient: AIModelClient = {
      async generateTurn() {
        throw new Error("Gemini request timed out after 10000ms");
      },
    };

    const onFreeText = createAIFreeTextHandler(failingClient);

    await handleInboundMessage({
      conversation: h.getConversation(),
      customer: h.getCustomer(),
      business: BUSINESS,
      inbound: {
        conversationId: h.getConversation().id,
        customerPhone: h.getCustomer().phone_number,
        channel: "simulator",
        type: "text",
        text: "Yes please!",
      },
      adapter: h.adapter,
      menuRepository: h.menuRepository,
      orderRepository: h.orderRepository,
      sessionStore: h.sessionStore,
      onFreeText,
    });

    errorSpy.mockRestore();

    // stateMachine fell back to re-sending the UPSELL_OFFERED buttons
    const sent = h.adapter.getSentMessages();
    expect(sent).toHaveLength(1);
    expect(sent[0].content_type).toBe("interactive_buttons");
    expect(sent[0].body).toContain("Fries & Drink Combo");
  });
});
