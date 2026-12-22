import { getSupabaseServerClient } from "@/lib/db/supabase-server";
import type { Json, Message, MessageDirection } from "@/lib/db/types";

function assertServerContext(): void {
  if (typeof window !== "undefined") {
    throw new Error(
      "src/lib/services/messageService.ts cannot be imported or used in client components."
    );
  }
}

assertServerContext();

export interface SaveMessageInput {
  conversationId: string;
  contentType: string;
  body: string;
  payload?: Record<string, unknown>;
}

export interface InsertMessageRecord {
  conversation_id: string;
  direction: MessageDirection;
  content_type: string;
  body: string;
  payload: Record<string, Json>;
}

export interface MessageRepository {
  insertMessage(record: InsertMessageRecord): Promise<Message>;
  fetchRecentMessages(conversationId: string, limit: number): Promise<Message[]>;
}

function toJsonPayload(
  payload?: Record<string, unknown>
): Record<string, Json> {
  if (!payload) {
    return {};
  }
  return JSON.parse(JSON.stringify(payload)) as Record<string, Json>;
}

export function createSupabaseMessageRepository(): MessageRepository {
  assertServerContext();

  return {
    async insertMessage(record: InsertMessageRecord): Promise<Message> {
      const supabase = getSupabaseServerClient();
      const { data, error } = await supabase
        .from("messages")
        .insert(record)
        .select("*")
        .single();

      if (error || !data) {
        throw new Error(
          `Failed to save ${record.direction} message: ${error?.message ?? "No row returned"}`
        );
      }

      return data as Message;
    },

    async fetchRecentMessages(
      conversationId: string,
      limit: number
    ): Promise<Message[]> {
      const supabase = getSupabaseServerClient();
      const { data, error } = await supabase
        .from("messages")
        .select("*")
        .eq("conversation_id", conversationId)
        .order("created_at", { ascending: false })
        .limit(limit);

      if (error) {
        throw new Error(`Failed to fetch recent messages: ${error.message}`);
      }

      return ((data ?? []) as Message[]).reverse();
    },
  };
}

export async function saveInboundMessage(
  input: SaveMessageInput,
  repository?: MessageRepository
): Promise<Message> {
  assertServerContext();

  const repo = repository ?? createSupabaseMessageRepository();
  return repo.insertMessage({
    conversation_id: input.conversationId,
    direction: "inbound",
    content_type: input.contentType,
    body: input.body,
    payload: toJsonPayload(input.payload),
  });
}

export async function saveOutboundMessage(
  input: SaveMessageInput,
  repository?: MessageRepository
): Promise<Message> {
  assertServerContext();

  const repo = repository ?? createSupabaseMessageRepository();
  return repo.insertMessage({
    conversation_id: input.conversationId,
    direction: "outbound",
    content_type: input.contentType,
    body: input.body,
    payload: toJsonPayload(input.payload),
  });
}

export async function getRecentMessages(
  conversationId: string,
  limit = 10,
  repository?: MessageRepository
): Promise<Message[]> {
  assertServerContext();

  const safeLimit = Math.max(1, Math.floor(limit));
  const repo = repository ?? createSupabaseMessageRepository();
  return repo.fetchRecentMessages(conversationId, safeLimit);
}
