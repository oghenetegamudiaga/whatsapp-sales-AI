import { z } from "zod";
import type { ChannelType, Message } from "@/lib/db/types";

export type InboundMessageType =
  | "text"
  | "button_reply"
  | "list_reply"
  | "cart_submit";

export interface InboundCartItem {
  menuItemId: string;
  quantity: number;
}

export interface InboundMessage {
  conversationId: string;
  customerPhone: string;
  channel: ChannelType;
  type: InboundMessageType;
  text?: string;
  interactiveId?: string;
  interactiveTitle?: string;
  cartItems?: InboundCartItem[];
  externalMessageId?: string;
}

export const SendTextPayloadSchema = z.object({
  body: z.string().min(1).max(4096),
});

export const ReplyButtonSchema = z.object({
  id: z.string().min(1).max(256),
  title: z.string().min(1).max(20),
});

export const SendButtonsPayloadSchema = z.object({
  body: z.string().min(1).max(1024),
  buttons: z.array(ReplyButtonSchema).min(1).max(3),
});

export const ListRowSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1).max(24),
  description: z.string().max(72).optional(),
});

export const ListSectionSchema = z.object({
  title: z.string().min(1).max(24),
  rows: z.array(ListRowSchema).min(1).max(10),
});

export const SendListPayloadSchema = z.object({
  header: z.string().max(60).optional(),
  body: z.string().min(1).max(1024),
  buttonLabel: z.string().min(1).max(20),
  sections: z.array(ListSectionSchema).min(1).max(10),
});

export const ProductCardSchema = z.object({
  menuItemId: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  priceCents: z.number().int().nonnegative(),
  currency: z.string().min(1),
  imageUrl: z.string().nullable().optional(),
});

export const SendProductCardsPayloadSchema = z.object({
  header: z.string().min(1).max(120),
  items: z.array(ProductCardSchema).min(1),
});

export type ReplyButton = z.infer<typeof ReplyButtonSchema>;
export type SendButtonsPayload = z.infer<typeof SendButtonsPayloadSchema>;
export type ListRow = z.infer<typeof ListRowSchema>;
export type ListSection = z.infer<typeof ListSectionSchema>;
export type SendListPayload = z.infer<typeof SendListPayloadSchema>;
export type ProductCard = z.infer<typeof ProductCardSchema>;

export interface ChannelAdapter {
  sendText(conversationId: string, to: string, body: string): Promise<Message>;
  sendButtons(
    conversationId: string,
    to: string,
    payload: SendButtonsPayload
  ): Promise<Message>;
  sendList(
    conversationId: string,
    to: string,
    payload: SendListPayload
  ): Promise<Message>;
  sendProductCards(
    conversationId: string,
    to: string,
    header: string,
    items: ProductCard[]
  ): Promise<Message>;
}
