import type { Order, OrderItem, OrderStatus } from "@/lib/db/types";

export interface KdsOrderCustomer {
  id: string;
  phone_number: string;
  name: string | null;
}

export interface KdsOrder extends Order {
  items: OrderItem[];
  customer: KdsOrderCustomer;
}

export interface KdsOrdersResponse {
  mode: "supabase" | "memory";
  orders: KdsOrder[];
}

export type KdsStatusFilter =
  | "ALL_ACTIVE"
  | "NEW"
  | "PREPARING"
  | "READY"
  | "OUT_FOR_DELIVERY"
  | "COMPLETED";

export type KdsNextActionStatus = Exclude<
  OrderStatus,
  "AWAITING_PAYMENT" | "NEW"
>;
