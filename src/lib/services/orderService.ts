import { getSupabaseServerClient } from "@/lib/db/supabase-server";
import type {
  Business,
  FulfillmentType,
  Order,
  OrderItem,
  OrderStatus,
  PaymentMethod,
} from "@/lib/db/types";
import {
  calculateCartTotals,
  type CartItem,
} from "@/lib/services/cartService";

function assertServerContext(): void {
  if (typeof window !== "undefined") {
    throw new Error(
      "src/lib/services/orderService.ts cannot be imported or used in client components."
    );
  }
}

assertServerContext();

export interface CreateOrderInput {
  business: Business;
  customerId: string;
  cart: readonly CartItem[];
  fulfillmentType: FulfillmentType;
  deliveryAddress?: string | null;
  paymentMethod: PaymentMethod;
}

export type NewOrderRecord = Omit<Order, "id" | "created_at" | "updated_at">;
export type NewOrderItemRecord = Omit<OrderItem, "id" | "order_id">;

export interface OrderWithItems {
  order: Order;
  items: OrderItem[];
}

export interface KitchenOrderCustomer {
  id: string;
  phone_number: string;
  name: string | null;
}

export interface KitchenOrder extends Order {
  items: OrderItem[];
  customer: KitchenOrderCustomer;
}

export const ALLOWED_ORDER_TRANSITIONS: Record<
  OrderStatus,
  readonly OrderStatus[]
> = {
  AWAITING_PAYMENT: [],
  NEW: ["PREPARING", "CANCELLED"],
  PREPARING: ["READY", "CANCELLED"],
  READY: ["OUT_FOR_DELIVERY", "DELIVERED"],
  OUT_FOR_DELIVERY: ["DELIVERED"],
  DELIVERED: [],
  CANCELLED: [],
};

export class OrderNotFoundError extends Error {
  constructor(orderId: string) {
    super(`Order "${orderId}" was not found.`);
    this.name = "OrderNotFoundError";
  }
}

export class InvalidOrderTransitionError extends Error {
  readonly fromStatus: OrderStatus;
  readonly toStatus: OrderStatus;

  constructor(fromStatus: OrderStatus, toStatus: OrderStatus) {
    super(
      `Invalid order status transition from "${fromStatus}" to "${toStatus}".`
    );
    this.name = "InvalidOrderTransitionError";
    this.fromStatus = fromStatus;
    this.toStatus = toStatus;
  }
}

export interface OrderRepository {
  insertOrder(
    order: NewOrderRecord,
    items: NewOrderItemRecord[]
  ): Promise<OrderWithItems>;
  findLatestActiveOrder(customerId: string): Promise<Order | null>;
  attachPaymentReference?(orderId: string, reference: string): Promise<void>;
}

export interface KitchenOrderRepository extends OrderRepository {
  listKitchenOrders(filter?: { status?: OrderStatus }): Promise<KitchenOrder[]>;
  findKitchenOrderById(orderId: string): Promise<KitchenOrder | null>;
  getOrderById(orderId: string): Promise<KitchenOrder | null>;
  getOrderByPaymentReference(reference: string): Promise<KitchenOrder | null>;
  updateOrderStatusRecord(
    orderId: string,
    patch: { status: OrderStatus; eta_minutes?: number | null }
  ): Promise<KitchenOrder>;
  attachPaymentReference(orderId: string, reference: string): Promise<void>;
  markOrderPaid(orderId: string): Promise<KitchenOrder>;
  hasProcessedEvent(eventId: string): Promise<boolean>;
  recordProcessedEvent(eventId: string, source: string): Promise<void>;
}

const ACTIVE_ORDER_STATUSES: OrderStatus[] = [
  "AWAITING_PAYMENT",
  "NEW",
  "PREPARING",
  "READY",
  "OUT_FOR_DELIVERY",
];

function generateOrderNumber(prefix: string): string {
  const shortNumber = Math.floor(100 + Math.random() * 900);
  const cleanPrefix = prefix.trim().toUpperCase() || "ORD";
  return `${cleanPrefix}-${shortNumber}`;
}

interface SupabaseKitchenOrderRow extends Order {
  order_items?: OrderItem[] | null;
  customers?: KitchenOrderCustomer | KitchenOrderCustomer[] | null;
}

function mapSupabaseKitchenOrder(row: SupabaseKitchenOrderRow): KitchenOrder {
  const customerRaw = Array.isArray(row.customers)
    ? row.customers[0]
    : row.customers;

  const customer: KitchenOrderCustomer = customerRaw
    ? {
        id: customerRaw.id,
        phone_number: customerRaw.phone_number,
        name: customerRaw.name ?? null,
      }
    : {
        id: row.customer_id,
        phone_number: "",
        name: null,
      };

  const { order_items, customers, ...orderFields } = row;
  void customers;

  return {
    ...orderFields,
    items: Array.isArray(order_items) ? order_items : [],
    customer,
  };
}

export function createSupabaseOrderRepository(): KitchenOrderRepository {
  assertServerContext();

  return {
    async insertOrder(
      orderRecord: NewOrderRecord,
      itemRecords: NewOrderItemRecord[]
    ): Promise<OrderWithItems> {
      const supabase = getSupabaseServerClient();

      const { data: createdOrder, error: orderError } = await supabase
        .from("orders")
        .insert(orderRecord)
        .select("*")
        .single();

      if (orderError || !createdOrder) {
        throw new Error(
          `Failed to create order: ${orderError?.message ?? "No row returned"}`
        );
      }

      const rowsToInsert = itemRecords.map((item) => ({
        ...item,
        order_id: (createdOrder as Order).id,
      }));

      const { data: createdItems, error: itemsError } = await supabase
        .from("order_items")
        .insert(rowsToInsert)
        .select("*");

      if (itemsError) {
        throw new Error(`Failed to create order items: ${itemsError.message}`);
      }

      return {
        order: createdOrder as Order,
        items: (createdItems ?? []) as OrderItem[],
      };
    },

    async findLatestActiveOrder(customerId: string): Promise<Order | null> {
      const supabase = getSupabaseServerClient();

      const { data, error } = await supabase
        .from("orders")
        .select("*")
        .eq("customer_id", customerId)
        .in("status", ACTIVE_ORDER_STATUSES)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) {
        throw new Error(`Failed to fetch latest active order: ${error.message}`);
      }

      return (data as Order | null) ?? null;
    },

    async listKitchenOrders(filter?: {
      status?: OrderStatus;
    }): Promise<KitchenOrder[]> {
      if (filter?.status === "AWAITING_PAYMENT") {
        return [];
      }

      const supabase = getSupabaseServerClient();
      let query = supabase
        .from("orders")
        .select(
          "*, order_items(*), customers(id, phone_number, name)"
        )
        .neq("status", "AWAITING_PAYMENT")
        .order("created_at", { ascending: false });

      if (filter?.status) {
        query = query.eq("status", filter.status);
      }

      const { data, error } = await query;
      if (error) {
        throw new Error(`Failed to list kitchen orders: ${error.message}`);
      }

      return ((data ?? []) as SupabaseKitchenOrderRow[]).map(
        mapSupabaseKitchenOrder
      );
    },

    async findKitchenOrderById(orderId: string): Promise<KitchenOrder | null> {
      const supabase = getSupabaseServerClient();
      const { data, error } = await supabase
        .from("orders")
        .select("*, order_items(*), customers(id, phone_number, name)")
        .eq("id", orderId)
        .maybeSingle();

      if (error) {
        throw new Error(`Failed to fetch order: ${error.message}`);
      }

      if (!data) {
        return null;
      }

      return mapSupabaseKitchenOrder(data as SupabaseKitchenOrderRow);
    },

    async getOrderById(orderId: string): Promise<KitchenOrder | null> {
      return this.findKitchenOrderById(orderId);
    },

    async getOrderByPaymentReference(
      reference: string
    ): Promise<KitchenOrder | null> {
      const supabase = getSupabaseServerClient();
      const { data, error } = await supabase
        .from("orders")
        .select("*, order_items(*), customers(id, phone_number, name)")
        .eq("stripe_session_id", reference)
        .maybeSingle();

      if (error) {
        throw new Error(
          `Failed to fetch order by payment reference: ${error.message}`
        );
      }

      if (!data) {
        return null;
      }

      return mapSupabaseKitchenOrder(data as SupabaseKitchenOrderRow);
    },

    async updateOrderStatusRecord(
      orderId: string,
      patch: { status: OrderStatus; eta_minutes?: number | null }
    ): Promise<KitchenOrder> {
      const supabase = getSupabaseServerClient();
      const { data, error } = await supabase
        .from("orders")
        .update(patch)
        .eq("id", orderId)
        .select("*, order_items(*), customers(id, phone_number, name)")
        .single();

      if (error || !data) {
        throw new Error(
          `Failed to update order status: ${error?.message ?? "No row returned"}`
        );
      }

      return mapSupabaseKitchenOrder(data as SupabaseKitchenOrderRow);
    },

    async attachPaymentReference(
      orderId: string,
      reference: string
    ): Promise<void> {
      const supabase = getSupabaseServerClient();
      const { error } = await supabase
        .from("orders")
        .update({ stripe_session_id: reference })
        .eq("id", orderId);

      if (error) {
        throw new Error(
          `Failed to attach payment reference to order: ${error.message}`
        );
      }
    },

    async markOrderPaid(orderId: string): Promise<KitchenOrder> {
      const existing = await this.findKitchenOrderById(orderId);
      if (!existing) {
        throw new OrderNotFoundError(orderId);
      }

      if (
        existing.status !== "AWAITING_PAYMENT" ||
        existing.payment_status !== "PENDING"
      ) {
        return existing;
      }

      const supabase = getSupabaseServerClient();
      const { data, error } = await supabase
        .from("orders")
        .update({ payment_status: "PAID", status: "NEW" })
        .eq("id", orderId)
        .eq("status", "AWAITING_PAYMENT")
        .eq("payment_status", "PENDING")
        .select("*, order_items(*), customers(id, phone_number, name)")
        .maybeSingle();

      if (error) {
        throw new Error(`Failed to mark order paid: ${error.message}`);
      }

      if (!data) {
        const refreshed = await this.findKitchenOrderById(orderId);
        if (!refreshed) {
          throw new OrderNotFoundError(orderId);
        }
        return refreshed;
      }

      return mapSupabaseKitchenOrder(data as SupabaseKitchenOrderRow);
    },

    async hasProcessedEvent(eventId: string): Promise<boolean> {
      const supabase = getSupabaseServerClient();
      const { data, error } = await supabase
        .from("processed_events")
        .select("event_id")
        .eq("event_id", eventId)
        .maybeSingle();

      if (error) {
        throw new Error(
          `Failed to check processed event "${eventId}": ${error.message}`
        );
      }

      return Boolean(data);
    },

    async recordProcessedEvent(eventId: string, source: string): Promise<void> {
      const supabase = getSupabaseServerClient();
      const { error } = await supabase
        .from("processed_events")
        .upsert(
          { event_id: eventId, source },
          { onConflict: "event_id", ignoreDuplicates: true }
        );

      if (error) {
        throw new Error(
          `Failed to record processed event "${eventId}": ${error.message}`
        );
      }
    },
  };
}

export async function createOrder(
  input: CreateOrderInput,
  repository?: OrderRepository
): Promise<OrderWithItems> {
  assertServerContext();

  if (input.cart.length === 0) {
    throw new Error("Cannot create an order with an empty cart.");
  }

  const trimmedAddress = input.deliveryAddress?.trim() ?? null;
  if (
    input.fulfillmentType === "DELIVERY" &&
    (!trimmedAddress || trimmedAddress.length < 5)
  ) {
    throw new Error(
      "A valid delivery address (at least 5 characters) is required for delivery orders."
    );
  }

  const totals = calculateCartTotals(
    input.cart,
    input.fulfillmentType,
    input.business.delivery_fee_cents
  );

  const status: OrderStatus =
    input.paymentMethod === "CASH" ? "NEW" : "AWAITING_PAYMENT";

  const orderRecord: NewOrderRecord = {
    business_id: input.business.id,
    customer_id: input.customerId,
    order_number: generateOrderNumber(input.business.order_prefix),
    status,
    fulfillment_type: input.fulfillmentType,
    delivery_address:
      input.fulfillmentType === "DELIVERY" ? trimmedAddress : null,
    payment_method: input.paymentMethod,
    payment_status: "PENDING",
    stripe_session_id: null,
    subtotal_cents: totals.subtotalCents,
    delivery_fee_cents: totals.deliveryFeeCents,
    total_cents: totals.totalCents,
    eta_minutes: null,
  };

  const itemRecords: NewOrderItemRecord[] = input.cart.map((item) => ({
    menu_item_id: item.menuItemId,
    item_name_snapshot: item.name,
    unit_price_cents: item.unitPriceCents,
    quantity: item.quantity,
    modifiers: [...item.modifiers],
  }));

  const repo = repository ?? createSupabaseOrderRepository();
  return repo.insertOrder(orderRecord, itemRecords);
}

export async function getLatestActiveOrder(
  customerId: string,
  repository?: OrderRepository
): Promise<Order | null> {
  assertServerContext();
  const repo = repository ?? createSupabaseOrderRepository();
  return repo.findLatestActiveOrder(customerId);
}

export async function listKitchenOrders(
  filter?: { status?: OrderStatus },
  repository?: KitchenOrderRepository
): Promise<KitchenOrder[]> {
  assertServerContext();

  if (filter?.status === "AWAITING_PAYMENT") {
    return [];
  }

  const repo = repository ?? createSupabaseOrderRepository();
  const orders = await repo.listKitchenOrders(filter);

  return orders
    .filter((order) => order.status !== "AWAITING_PAYMENT")
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function updateOrderStatus(
  orderId: string,
  input: { status: OrderStatus; etaMinutes?: number },
  repository?: KitchenOrderRepository
): Promise<KitchenOrder> {
  assertServerContext();

  const repo = repository ?? createSupabaseOrderRepository();
  const existing = await repo.findKitchenOrderById(orderId);

  if (!existing) {
    throw new OrderNotFoundError(orderId);
  }

  const allowedNext = ALLOWED_ORDER_TRANSITIONS[existing.status] ?? [];
  if (!allowedNext.includes(input.status)) {
    throw new InvalidOrderTransitionError(existing.status, input.status);
  }

  return repo.updateOrderStatusRecord(orderId, {
    status: input.status,
    eta_minutes:
      input.etaMinutes !== undefined ? input.etaMinutes : existing.eta_minutes,
  });
}
