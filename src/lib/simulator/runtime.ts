import crypto from "node:crypto";
import { createAIFreeTextHandler } from "@/lib/ai/agent";
import { createGeminiClient } from "@/lib/ai/client";
import { getSupabaseServerClient } from "@/lib/db/supabase-server";
import type {
  ChannelType,
  Conversation,
  Customer,
  FulfillmentType,
  MenuItem,
  Message,
  Order,
  OrderItem,
  OrderStatus,
} from "@/lib/db/types";
import { getIntegrationStatus } from "@/lib/env.server";
import type {
  ConversationSessionStore,
  CreatePaymentLinkHook,
  FreeTextHandler,
} from "@/lib/orchestrator/stateMachine";
import {
  createSupabaseMenuRepository,
  MenuItemNotFoundError,
  type AdminMenuRepository,
  type CreateMenuItemInput,
  type UpdateMenuItemPatch,
} from "@/lib/services/menuService";
import {
  createSupabaseMessageRepository,
  type InsertMessageRecord,
  type MessageRepository,
} from "@/lib/services/messageService";
import {
  createSupabaseOrderRepository,
  type KitchenOrder,
  type KitchenOrderRepository,
  type NewOrderItemRecord,
  type NewOrderRecord,
  type OrderWithItems,
} from "@/lib/services/orderService";
import { initializePaystackTransaction } from "@/lib/services/paymentService";
import {
  PATTY_LANE_BUSINESS,
  PATTY_LANE_CATEGORIES,
  PATTY_LANE_ITEMS,
} from "@/lib/simulator/pattyLaneSeed";

function assertServerContext(): void {
  if (typeof window !== "undefined") {
    throw new Error(
      "src/lib/simulator/runtime.ts cannot be imported or used in client components."
    );
  }
}

assertServerContext();

export const DEFAULT_SIMULATOR_PHONE = "+15550001234";

export function isSimulatorEnabled(): boolean {
  assertServerContext();
  return (
    process.env.NODE_ENV !== "production" ||
    process.env.ENABLE_SIMULATOR === "true"
  );
}

export interface SimulatorSession {
  customer: Customer;
  conversation: Conversation;
}

export interface GetOrCreateSessionOptions {
  channel?: ChannelType;
  customerName?: string | null;
}

export interface SimulatorConversationStore extends ConversationSessionStore {
  getOrCreateSession(
    businessId: string,
    phone: string,
    options?: GetOrCreateSessionOptions
  ): Promise<SimulatorSession>;
  getConversationById(conversationId: string): Promise<Conversation | null>;
  findLatestConversationByCustomerId(
    customerId: string
  ): Promise<Conversation | null>;
  resetSession(businessId: string, phone: string): Promise<SimulatorSession>;
}

export interface SimulatorMessageStore extends MessageRepository {
  listMessages(conversationId: string, limit?: number): Promise<Message[]>;
  clearMessages(conversationId: string): Promise<void>;
}

export interface SimulatorRuntime {
  mode: "supabase" | "memory";
  menuRepo: AdminMenuRepository;
  orderRepo: KitchenOrderRepository;
  conversationStore: SimulatorConversationStore;
  messageStore: SimulatorMessageStore;
  getFreeTextHandler(): FreeTextHandler | undefined;
  getPaymentLinkCreator(): CreatePaymentLinkHook | undefined;
}

interface InMemoryState {
  menuItems: MenuItem[];
  customersByKey: Map<string, Customer>;
  customersById: Map<string, Customer>;
  conversationsByCustomerId: Map<string, Conversation>;
  conversationsById: Map<string, Conversation>;
  pendingFulfillments: Map<string, FulfillmentType>;
  messagesByConversationId: Map<string, Message[]>;
  orders: OrderWithItems[];
  processedEvents: Set<string>;
}

const globalForSimulator = globalThis as typeof globalThis & {
  __pattyLaneSimulatorState?: InMemoryState;
  __pattyLaneSupabaseFulfillments?: Map<string, FulfillmentType>;
};

function getInMemoryState(): InMemoryState {
  if (!globalForSimulator.__pattyLaneSimulatorState) {
    globalForSimulator.__pattyLaneSimulatorState = {
      menuItems: PATTY_LANE_ITEMS.map((item) => ({ ...item })),
      customersByKey: new Map(),
      customersById: new Map(),
      conversationsByCustomerId: new Map(),
      conversationsById: new Map(),
      pendingFulfillments: new Map(),
      messagesByConversationId: new Map(),
      orders: [],
      processedEvents: new Set(),
    };
  }
  return globalForSimulator.__pattyLaneSimulatorState;
}

export function resetInMemorySimulatorStore(): void {
  assertServerContext();
  globalForSimulator.__pattyLaneSimulatorState = undefined;
}

function createInMemoryRuntime(): SimulatorRuntime {
  const state = getInMemoryState();

  const menuRepo: AdminMenuRepository = {
    async getBusinessConfig() {
      return { ...PATTY_LANE_BUSINESS };
    },
    async getCategories(businessId) {
      return PATTY_LANE_CATEGORIES.filter(
        (cat) => cat.business_id === businessId && cat.is_active
      ).sort((a, b) => a.sort_order - b.sort_order);
    },
    async getItemsByCategory(categoryId) {
      return state.menuItems
        .filter((item) => item.category_id === categoryId && item.is_available)
        .map((item) => ({ ...item }));
    },
    async getItemById(itemId) {
      const found = state.menuItems.find((item) => item.id === itemId);
      return found ? { ...found } : null;
    },
    async getUpsellItem(businessId) {
      const categoryIds = new Set(
        PATTY_LANE_CATEGORIES.filter(
          (cat) => cat.business_id === businessId && cat.is_active
        ).map((cat) => cat.id)
      );
      const found = state.menuItems.find(
        (item) =>
          categoryIds.has(item.category_id) &&
          item.is_available &&
          item.is_upsell_item
      );
      return found ? { ...found } : null;
    },
    async getAllAvailableItems(businessId) {
      const categoryIds = new Set(
        PATTY_LANE_CATEGORIES.filter(
          (cat) => cat.business_id === businessId && cat.is_active
        ).map((cat) => cat.id)
      );
      return state.menuItems
        .filter((item) => categoryIds.has(item.category_id) && item.is_available)
        .map((item) => ({ ...item }));
    },
    async listAllMenuWithCategories() {
      return {
        business: { ...PATTY_LANE_BUSINESS },
        categories: [...PATTY_LANE_CATEGORIES].sort(
          (a, b) => a.sort_order - b.sort_order
        ),
        items: state.menuItems.map((item) => ({ ...item })),
      };
    },
    async createMenuItem(input: CreateMenuItemInput): Promise<MenuItem> {
      if (input.is_upsell_item) {
        for (const existing of state.menuItems) {
          existing.is_upsell_item = false;
        }
      }
      const created: MenuItem = {
        id: crypto.randomUUID(),
        category_id: input.category_id,
        name: input.name,
        description: input.description,
        price_cents: input.price_cents,
        image_url: input.image_url ?? null,
        meta_retailer_id: null,
        is_available: input.is_available ?? true,
        is_upsell_item: input.is_upsell_item ?? false,
      };
      state.menuItems.push(created);
      return { ...created };
    },
    async updateMenuItem(
      id: string,
      patch: UpdateMenuItemPatch
    ): Promise<MenuItem> {
      const index = state.menuItems.findIndex((item) => item.id === id);
      if (index === -1) {
        throw new MenuItemNotFoundError(id);
      }
      if (patch.is_upsell_item === true) {
        for (const existing of state.menuItems) {
          if (existing.id !== id) {
            existing.is_upsell_item = false;
          }
        }
      }
      const updated: MenuItem = {
        ...state.menuItems[index],
        ...patch,
      };
      state.menuItems[index] = updated;
      return { ...updated };
    },
  };

  const toKitchenOrder = (bundle: OrderWithItems): KitchenOrder => {
    const customer = state.customersById.get(bundle.order.customer_id);
    return {
      ...bundle.order,
      items: bundle.items.map((item) => ({
        ...item,
        modifiers: [...item.modifiers],
      })),
      customer: customer
        ? {
            id: customer.id,
            phone_number: customer.phone_number,
            name: customer.name,
          }
        : {
            id: bundle.order.customer_id,
            phone_number: "",
            name: null,
          },
    };
  };

  const orderRepo: KitchenOrderRepository = {
    async insertOrder(
      orderRecord: NewOrderRecord,
      itemRecords: NewOrderItemRecord[]
    ): Promise<OrderWithItems> {
      const now = new Date().toISOString();
      const order: Order = {
        ...orderRecord,
        id: crypto.randomUUID(),
        created_at: now,
        updated_at: now,
      };
      const items: OrderItem[] = itemRecords.map((item) => ({
        ...item,
        id: crypto.randomUUID(),
        order_id: order.id,
      }));
      const bundle = { order, items };
      state.orders.push(bundle);
      return bundle;
    },

    async findLatestActiveOrder(customerId: string): Promise<Order | null> {
      const match = [...state.orders]
        .reverse()
        .find(
          (entry) =>
            entry.order.customer_id === customerId &&
            entry.order.status !== "DELIVERED" &&
            entry.order.status !== "CANCELLED"
        );
      return match?.order ?? null;
    },

    async listKitchenOrders(filter?: {
      status?: OrderStatus;
    }): Promise<KitchenOrder[]> {
      if (filter?.status === "AWAITING_PAYMENT") {
        return [];
      }
      return state.orders
        .filter((entry) => {
          if (entry.order.status === "AWAITING_PAYMENT") {
            return false;
          }
          if (filter?.status && entry.order.status !== filter.status) {
            return false;
          }
          return true;
        })
        .map(toKitchenOrder)
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
    },

    async findKitchenOrderById(orderId: string): Promise<KitchenOrder | null> {
      const found = state.orders.find((entry) => entry.order.id === orderId);
      return found ? toKitchenOrder(found) : null;
    },

    async getOrderById(orderId: string): Promise<KitchenOrder | null> {
      return this.findKitchenOrderById(orderId);
    },

    async getOrderByPaymentReference(
      reference: string
    ): Promise<KitchenOrder | null> {
      const found = state.orders.find(
        (entry) => entry.order.stripe_session_id === reference
      );
      return found ? toKitchenOrder(found) : null;
    },

    async updateOrderStatusRecord(
      orderId: string,
      patch: { status: OrderStatus; eta_minutes?: number | null }
    ): Promise<KitchenOrder> {
      const found = state.orders.find((entry) => entry.order.id === orderId);
      if (!found) {
        throw new Error(`Order "${orderId}" not found.`);
      }
      found.order = {
        ...found.order,
        status: patch.status,
        eta_minutes:
          patch.eta_minutes !== undefined
            ? patch.eta_minutes
            : found.order.eta_minutes,
        updated_at: new Date().toISOString(),
      };
      return toKitchenOrder(found);
    },

    async attachPaymentReference(
      orderId: string,
      reference: string
    ): Promise<void> {
      const found = state.orders.find((entry) => entry.order.id === orderId);
      if (!found) {
        throw new Error(`Order "${orderId}" not found.`);
      }
      found.order = {
        ...found.order,
        stripe_session_id: reference,
        updated_at: new Date().toISOString(),
      };
    },

    async markOrderPaid(orderId: string): Promise<KitchenOrder> {
      const found = state.orders.find((entry) => entry.order.id === orderId);
      if (!found) {
        throw new Error(`Order "${orderId}" not found.`);
      }
      if (
        found.order.status === "AWAITING_PAYMENT" &&
        found.order.payment_status === "PENDING"
      ) {
        found.order = {
          ...found.order,
          payment_status: "PAID",
          status: "NEW",
          updated_at: new Date().toISOString(),
        };
      }
      return toKitchenOrder(found);
    },

    async hasProcessedEvent(eventId: string): Promise<boolean> {
      return state.processedEvents.has(eventId);
    },

    async recordProcessedEvent(eventId: string): Promise<void> {
      state.processedEvents.add(eventId);
    },
  };

  const conversationStore: SimulatorConversationStore = {
    async getOrCreateSession(
      businessId: string,
      phone: string,
      options: GetOrCreateSessionOptions = {}
    ): Promise<SimulatorSession> {
      const channel: ChannelType = options.channel ?? "simulator";
      const key = `${businessId}::${phone}`;
      let customer = state.customersByKey.get(key);
      if (!customer) {
        customer = {
          id: crypto.randomUUID(),
          business_id: businessId,
          phone_number: phone,
          name:
            options.customerName ??
            (channel === "simulator" ? "Simulator Customer" : null),
          last_address: null,
          created_at: new Date().toISOString(),
        };
        state.customersByKey.set(key, customer);
        state.customersById.set(customer.id, customer);
      } else if (options.customerName && !customer.name) {
        customer = { ...customer, name: options.customerName };
        state.customersByKey.set(key, customer);
        state.customersById.set(customer.id, customer);
      }

      const convKey = `${customer.id}::${channel}`;
      let conversation = state.conversationsByCustomerId.get(convKey);
      if (!conversation) {
        conversation = {
          id: crypto.randomUUID(),
          customer_id: customer.id,
          channel,
          state: "IDLE",
          draft_cart: [],
          handoff_active: false,
          updated_at: new Date().toISOString(),
        };
        state.conversationsByCustomerId.set(convKey, conversation);
        state.conversationsById.set(conversation.id, conversation);
      }

      return { customer, conversation };
    },

    async getConversationById(
      conversationId: string
    ): Promise<Conversation | null> {
      return state.conversationsById.get(conversationId) ?? null;
    },

    async findLatestConversationByCustomerId(
      customerId: string
    ): Promise<Conversation | null> {
      let latest: Conversation | null = null;
      for (const conv of state.conversationsById.values()) {
        if (conv.customer_id !== customerId) {
          continue;
        }
        if (!latest || conv.updated_at >= latest.updated_at) {
          latest = conv;
        }
      }
      return latest;
    },

    async updateConversation(conversationId, patch) {
      const existing = state.conversationsById.get(conversationId);
      if (!existing) {
        throw new Error(`Conversation "${conversationId}" not found.`);
      }
      const updated: Conversation = {
        ...existing,
        ...patch,
        updated_at: new Date().toISOString(),
      };
      state.conversationsById.set(conversationId, updated);
      state.conversationsByCustomerId.set(
        `${updated.customer_id}::${updated.channel}`,
        updated
      );
      return updated;
    },

    async updateCustomerAddress(customerId, address) {
      const existing = state.customersById.get(customerId);
      if (!existing) {
        throw new Error(`Customer "${customerId}" not found.`);
      }
      const updated: Customer = {
        ...existing,
        last_address: address,
      };
      state.customersById.set(customerId, updated);
      state.customersByKey.set(
        `${updated.business_id}::${updated.phone_number}`,
        updated
      );
      return updated;
    },

    async getPendingFulfillment(conversationId) {
      return state.pendingFulfillments.get(conversationId);
    },

    async setPendingFulfillment(conversationId, fulfillmentType) {
      state.pendingFulfillments.set(conversationId, fulfillmentType);
    },

    async resetSession(businessId: string, phone: string) {
      const { customer, conversation } = await this.getOrCreateSession(
        businessId,
        phone
      );
      state.pendingFulfillments.delete(conversation.id);
      const resetConversation = await this.updateConversation(conversation.id, {
        state: "IDLE",
        draft_cart: [],
        handoff_active: false,
      });
      return { customer, conversation: resetConversation };
    },
  };

  const messageStore: SimulatorMessageStore = {
    async insertMessage(record: InsertMessageRecord): Promise<Message> {
      const saved: Message = {
        id: crypto.randomUUID(),
        conversation_id: record.conversation_id,
        direction: record.direction,
        content_type: record.content_type,
        body: record.body,
        payload: record.payload,
        created_at: new Date().toISOString(),
      };
      const existing =
        state.messagesByConversationId.get(record.conversation_id) ?? [];
      existing.push(saved);
      state.messagesByConversationId.set(record.conversation_id, existing);
      return saved;
    },

    async fetchRecentMessages(
      conversationId: string,
      limit: number
    ): Promise<Message[]> {
      const existing = state.messagesByConversationId.get(conversationId) ?? [];
      return existing.slice(-Math.max(1, limit));
    },

    async listMessages(
      conversationId: string,
      limit = 100
    ): Promise<Message[]> {
      const existing = state.messagesByConversationId.get(conversationId) ?? [];
      return existing.slice(-Math.max(1, limit));
    },

    async clearMessages(conversationId: string): Promise<void> {
      state.messagesByConversationId.set(conversationId, []);
    },
  };

  return {
    mode: "memory",
    menuRepo,
    orderRepo,
    conversationStore,
    messageStore,
    getFreeTextHandler: () => buildFreeTextHandler(messageStore),
    getPaymentLinkCreator: () => buildPaymentLinkCreator(orderRepo),
  };
}

function createSupabaseRuntime(): SimulatorRuntime {
  const menuRepo = createSupabaseMenuRepository();
  const orderRepo = createSupabaseOrderRepository();
  const baseMessageRepo = createSupabaseMessageRepository();

  if (!globalForSimulator.__pattyLaneSupabaseFulfillments) {
    globalForSimulator.__pattyLaneSupabaseFulfillments = new Map();
  }
  const pendingFulfillments =
    globalForSimulator.__pattyLaneSupabaseFulfillments;

  const conversationStore: SimulatorConversationStore = {
    async getOrCreateSession(
      businessId: string,
      phone: string,
      options: GetOrCreateSessionOptions = {}
    ): Promise<SimulatorSession> {
      const channel: ChannelType = options.channel ?? "simulator";
      const supabase = getSupabaseServerClient();

      const { data: customerData, error: customerError } = await supabase
        .from("customers")
        .upsert(
          {
            business_id: businessId,
            phone_number: phone,
            ...(options.customerName
              ? { name: options.customerName }
              : channel === "simulator"
                ? { name: "Simulator Customer" }
                : {}),
          },
          { onConflict: "business_id,phone_number" }
        )
        .select("*")
        .single();

      if (customerError || !customerData) {
        throw new Error(
          `Failed to upsert customer: ${customerError?.message ?? "No row returned"}`
        );
      }

      const customer = customerData as Customer;

      const { data: existingConv, error: findConvError } = await supabase
        .from("conversations")
        .select("*")
        .eq("customer_id", customer.id)
        .eq("channel", channel)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (findConvError) {
        throw new Error(
          `Failed to load ${channel} conversation: ${findConvError.message}`
        );
      }

      if (existingConv) {
        return { customer, conversation: existingConv as Conversation };
      }

      const { data: newConv, error: createConvError } = await supabase
        .from("conversations")
        .insert({
          customer_id: customer.id,
          channel,
          state: "IDLE",
          draft_cart: [],
          handoff_active: false,
        })
        .select("*")
        .single();

      if (createConvError || !newConv) {
        throw new Error(
          `Failed to create ${channel} conversation: ${createConvError?.message ?? "No row returned"}`
        );
      }

      return { customer, conversation: newConv as Conversation };
    },

    async getConversationById(
      conversationId: string
    ): Promise<Conversation | null> {
      const supabase = getSupabaseServerClient();
      const { data, error } = await supabase
        .from("conversations")
        .select("*")
        .eq("id", conversationId)
        .maybeSingle();

      if (error) {
        throw new Error(`Failed to fetch conversation: ${error.message}`);
      }

      return (data as Conversation | null) ?? null;
    },

    async findLatestConversationByCustomerId(
      customerId: string
    ): Promise<Conversation | null> {
      const supabase = getSupabaseServerClient();
      const { data, error } = await supabase
        .from("conversations")
        .select("*")
        .eq("customer_id", customerId)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) {
        throw new Error(
          `Failed to fetch customer conversation: ${error.message}`
        );
      }

      return (data as Conversation | null) ?? null;
    },

    async updateConversation(conversationId, patch) {
      const supabase = getSupabaseServerClient();
      const { data, error } = await supabase
        .from("conversations")
        .update(patch)
        .eq("id", conversationId)
        .select("*")
        .single();

      if (error || !data) {
        throw new Error(
          `Failed to update conversation: ${error?.message ?? "No row returned"}`
        );
      }

      return data as Conversation;
    },

    async updateCustomerAddress(customerId, address) {
      const supabase = getSupabaseServerClient();
      const { data, error } = await supabase
        .from("customers")
        .update({ last_address: address })
        .eq("id", customerId)
        .select("*")
        .single();

      if (error || !data) {
        throw new Error(
          `Failed to update customer address: ${error?.message ?? "No row returned"}`
        );
      }

      return data as Customer;
    },

    async getPendingFulfillment(conversationId) {
      return pendingFulfillments.get(conversationId);
    },

    async setPendingFulfillment(conversationId, fulfillmentType) {
      pendingFulfillments.set(conversationId, fulfillmentType);
    },

    async resetSession(businessId: string, phone: string) {
      const { customer, conversation } = await this.getOrCreateSession(
        businessId,
        phone
      );
      pendingFulfillments.delete(conversation.id);
      const resetConversation = await this.updateConversation(conversation.id, {
        state: "IDLE",
        draft_cart: [],
        handoff_active: false,
      });
      return { customer, conversation: resetConversation };
    },
  };

  const messageStore: SimulatorMessageStore = {
    insertMessage: baseMessageRepo.insertMessage,
    fetchRecentMessages: baseMessageRepo.fetchRecentMessages,

    async listMessages(conversationId: string, limit = 100) {
      return baseMessageRepo.fetchRecentMessages(conversationId, limit);
    },

    async clearMessages(conversationId: string) {
      const supabase = getSupabaseServerClient();
      const { error } = await supabase
        .from("messages")
        .delete()
        .eq("conversation_id", conversationId);

      if (error) {
        throw new Error(`Failed to clear simulator messages: ${error.message}`);
      }
    },
  };

  return {
    mode: "supabase",
    menuRepo,
    orderRepo,
    conversationStore,
    messageStore,
    getFreeTextHandler: () => buildFreeTextHandler(messageStore),
    getPaymentLinkCreator: () => buildPaymentLinkCreator(orderRepo),
  };
}

function buildPaymentLinkCreator(
  orderRepo: KitchenOrderRepository
): CreatePaymentLinkHook | undefined {
  if (!getIntegrationStatus().paystack) {
    return undefined;
  }

  return async (order) => {
    const kitchenOrder = await orderRepo.findKitchenOrderById(order.id);
    if (!kitchenOrder) {
      return null;
    }

    const { reference, authorizationUrl } =
      await initializePaystackTransaction(kitchenOrder);
    await orderRepo.attachPaymentReference(order.id, reference);
    return authorizationUrl;
  };
}

function buildFreeTextHandler(
  messageStore: SimulatorMessageStore
): FreeTextHandler | undefined {
  if (!getIntegrationStatus().ai) {
    return undefined;
  }

  return createAIFreeTextHandler(createGeminiClient(), {
    getHistory: async (conversationId) => {
      const recent = await messageStore.fetchRecentMessages(conversationId, 10);
      return recent
        .filter((msg) => Boolean(msg.body?.trim()))
        .map((msg) => ({
          role: msg.direction === "inbound" ? "user" : "model",
          text: msg.body ?? "",
        }));
    },
  });
}

export function getSimulatorRuntime(): SimulatorRuntime {
  assertServerContext();
  if (getIntegrationStatus().supabase) {
    return createSupabaseRuntime();
  }
  return createInMemoryRuntime();
}
