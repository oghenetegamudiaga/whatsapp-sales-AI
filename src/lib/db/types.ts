export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type ChannelType = "whatsapp" | "simulator";

export type MessageDirection = "inbound" | "outbound";

export type ConversationState =
  | "IDLE"
  | "WELCOME"
  | "BROWSING_MENU"
  | "CART_REVIEW"
  | "UPSELL_OFFERED"
  | "AWAITING_FULFILLMENT"
  | "AWAITING_ADDRESS"
  | "AWAITING_PAYMENT"
  | "ORDER_PLACED"
  | "HANDOFF";

export type OrderStatus =
  | "AWAITING_PAYMENT"
  | "NEW"
  | "PREPARING"
  | "READY"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "CANCELLED";

export type FulfillmentType = "DELIVERY" | "PICKUP";

export type PaymentMethod = "CARD" | "CASH";

export type PaymentStatus = "PENDING" | "PAID" | "FAILED";

export interface DraftCartItem {
  menu_item_id: string;
  name: string;
  unit_price_cents: number;
  quantity: number;
  modifiers: string[];
}

export interface Business {
  id: string;
  name: string;
  order_prefix: string;
  delivery_fee_cents: number;
  currency: string;
  settings: Record<string, Json>;
  created_at: string;
}

export interface MenuCategory {
  id: string;
  business_id: string;
  name: string;
  description: string | null;
  sort_order: number;
  is_active: boolean;
}

export interface MenuItem {
  id: string;
  category_id: string;
  name: string;
  description: string | null;
  price_cents: number;
  image_url: string | null;
  meta_retailer_id: string | null;
  is_available: boolean;
  is_upsell_item: boolean;
}

export interface Customer {
  id: string;
  business_id: string;
  phone_number: string;
  name: string | null;
  last_address: string | null;
  created_at: string;
}

export interface Conversation {
  id: string;
  customer_id: string;
  channel: ChannelType;
  state: ConversationState;
  draft_cart: DraftCartItem[];
  handoff_active: boolean;
  updated_at: string;
}

export interface Message {
  id: string;
  conversation_id: string;
  direction: MessageDirection;
  content_type: string;
  body: string | null;
  payload: Record<string, Json>;
  created_at: string;
}

export interface Order {
  id: string;
  business_id: string;
  customer_id: string;
  order_number: string;
  status: OrderStatus;
  fulfillment_type: FulfillmentType;
  delivery_address: string | null;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  stripe_session_id: string | null;
  subtotal_cents: number;
  delivery_fee_cents: number;
  total_cents: number;
  eta_minutes: number | null;
  created_at: string;
  updated_at: string;
}

export interface OrderItem {
  id: string;
  order_id: string;
  menu_item_id: string | null;
  item_name_snapshot: string;
  unit_price_cents: number;
  quantity: number;
  modifiers: string[];
}

export interface ProcessedEvent {
  event_id: string;
  source: string;
  processed_at: string;
}
