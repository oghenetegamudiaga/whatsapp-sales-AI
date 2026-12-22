export interface ParsedWhatsAppTextEvent {
  kind: "message";
  messageType: "text";
  externalMessageId: string;
  from: string;
  customerName?: string;
  text: string;
}

export interface ParsedWhatsAppButtonReplyEvent {
  kind: "message";
  messageType: "button_reply";
  externalMessageId: string;
  from: string;
  customerName?: string;
  interactiveId: string;
  interactiveTitle?: string;
}

export interface ParsedWhatsAppListReplyEvent {
  kind: "message";
  messageType: "list_reply";
  externalMessageId: string;
  from: string;
  customerName?: string;
  interactiveId: string;
  interactiveTitle?: string;
}

export interface ParsedWhatsAppUnsupportedEvent {
  kind: "unsupported";
  externalMessageId: string;
  from: string;
  customerName?: string;
  rawType: string;
}

export type ParsedWhatsAppEvent =
  | ParsedWhatsAppTextEvent
  | ParsedWhatsAppButtonReplyEvent
  | ParsedWhatsAppListReplyEvent
  | ParsedWhatsAppUnsupportedEvent;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : undefined;
}

export function parseWhatsAppWebhookPayload(
  body: unknown
): ParsedWhatsAppEvent[] {
  if (!isRecord(body) || !Array.isArray(body.entry)) {
    return [];
  }

  const events: ParsedWhatsAppEvent[] = [];

  for (const entry of body.entry) {
    if (!isRecord(entry) || !Array.isArray(entry.changes)) {
      continue;
    }

    for (const change of entry.changes) {
      if (!isRecord(change) || !isRecord(change.value)) {
        continue;
      }

      const value = change.value;
      if (!Array.isArray(value.messages) || value.messages.length === 0) {
        // Status-only updates (value.statuses) or non-message events
        continue;
      }

      // Build wa_id -> profile.name lookup map from value.contacts[]
      const contactNames = new Map<string, string>();
      if (Array.isArray(value.contacts)) {
        for (const contact of value.contacts) {
          if (!isRecord(contact)) {
            continue;
          }
          const waId = getString(contact.wa_id);
          const profile = isRecord(contact.profile) ? contact.profile : null;
          const name = profile ? getString(profile.name) : undefined;
          if (waId && name) {
            contactNames.set(waId, name);
          }
        }
      }

      for (const message of value.messages) {
        if (!isRecord(message)) {
          continue;
        }

        const externalMessageId = getString(message.id);
        const from = getString(message.from);
        const rawType = getString(message.type) ?? "unknown";

        if (!externalMessageId || !from) {
          continue;
        }

        const customerName = contactNames.get(from);

        if (rawType === "text") {
          const textObj = isRecord(message.text) ? message.text : null;
          const textBody = textObj ? getString(textObj.body) : undefined;
          if (textBody) {
            events.push({
              kind: "message",
              messageType: "text",
              externalMessageId,
              from,
              customerName,
              text: textBody,
            });
            continue;
          }
        }

        if (rawType === "interactive" && isRecord(message.interactive)) {
          const interactive = message.interactive;
          const interactiveType = getString(interactive.type);

          if (
            interactiveType === "button_reply" &&
            isRecord(interactive.button_reply)
          ) {
            const interactiveId = getString(interactive.button_reply.id);
            const interactiveTitle = getString(interactive.button_reply.title);
            if (interactiveId) {
              events.push({
                kind: "message",
                messageType: "button_reply",
                externalMessageId,
                from,
                customerName,
                interactiveId,
                interactiveTitle,
              });
              continue;
            }
          }

          if (
            interactiveType === "list_reply" &&
            isRecord(interactive.list_reply)
          ) {
            const interactiveId = getString(interactive.list_reply.id);
            const interactiveTitle = getString(interactive.list_reply.title);
            if (interactiveId) {
              events.push({
                kind: "message",
                messageType: "list_reply",
                externalMessageId,
                from,
                customerName,
                interactiveId,
                interactiveTitle,
              });
              continue;
            }
          }
        }

        events.push({
          kind: "unsupported",
          externalMessageId,
          from,
          customerName,
          rawType,
        });
      }
    }
  }

  return events;
}
