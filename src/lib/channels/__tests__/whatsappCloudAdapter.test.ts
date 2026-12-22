import { describe, expect, it, vi } from "vitest";
import {
  normalizeWhatsAppPhone,
  WhatsAppCloudAdapter,
} from "@/lib/channels/whatsappCloudAdapter";
import type { Message } from "@/lib/db/types";

function makeSaveOutboundMock() {
  let counter = 1;
  const saved: Message[] = [];
  const saveOutbound = vi.fn(async (input: {
    conversationId: string;
    contentType: string;
    body: string;
    payload?: Record<string, unknown>;
  }) => {
    const msg: Message = {
      id: `msg-${counter++}`,
      conversation_id: input.conversationId,
      direction: "outbound",
      content_type: input.contentType,
      body: input.body,
      payload: (input.payload ?? {}) as Message["payload"],
      created_at: new Date().toISOString(),
    };
    saved.push(msg);
    return msg;
  });

  return { saveOutbound, saved };
}

describe("WhatsAppCloudAdapter", () => {
  it("normalizes phone numbers by stripping non-digits and rejects fewer than 7 digits", () => {
    expect(normalizeWhatsAppPhone("+234 801-234-5678")).toBe("2348012345678");
    expect(normalizeWhatsAppPhone("+1 (555) 000-1234")).toBe("15550001234");
    expect(() => normalizeWhatsAppPhone("12345")).toThrow(/at least 7 digits/i);
  });

  it("sends exact Meta Graph API v21.0 payloads for sendText, sendButtons, sendList, and sendProductCards", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => {
      return new Response(
        JSON.stringify({ messages: [{ id: "wamid.HBgLMjM0ODAx" }] }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    });
    const { saveOutbound, saved } = makeSaveOutboundMock();

    const adapter = new WhatsAppCloudAdapter({
      fetchFn: fetchMock,
      accessToken: "EAAG_super_secret_token",
      phoneNumberId: "10987654321",
      saveOutbound,
    });

    // 1. sendText
    await adapter.sendText("conv-1", "+234 801-234-5678", "Order confirmed!");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [textUrl, textInit] = fetchMock.mock.calls[0];
    expect(textUrl).toBe(
      "https://graph.facebook.com/v21.0/10987654321/messages"
    );
    expect(textInit?.headers).toMatchObject({
      Authorization: "Bearer EAAG_super_secret_token",
      "Content-Type": "application/json",
    });
    expect(JSON.parse(String(textInit?.body))).toEqual({
      messaging_product: "whatsapp",
      to: "2348012345678",
      type: "text",
      text: { body: "Order confirmed!" },
    });

    // 2. sendButtons
    await adapter.sendButtons("conv-1", "+234 801-234-5678", {
      body: "Welcome to Patty Lane",
      buttons: [
        { id: "btn_view_menu", title: "View menu" },
        { id: "btn_track_order", title: "Track my order" },
      ],
    });
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({
      messaging_product: "whatsapp",
      to: "2348012345678",
      type: "interactive",
      interactive: {
        type: "button",
        body: { text: "Welcome to Patty Lane" },
        action: {
          buttons: [
            { type: "reply", reply: { id: "btn_view_menu", title: "View menu" } },
            {
              type: "reply",
              reply: { id: "btn_track_order", title: "Track my order" },
            },
          ],
        },
      },
    });

    // 3. sendList
    await adapter.sendList("conv-1", "+234 801-234-5678", {
      header: "Our Menu",
      body: "Choose a category:",
      buttonLabel: "Browse menu",
      sections: [
        {
          title: "Categories",
          rows: [
            { id: "cat_1", title: "Burgers", description: "Beef & chicken" },
          ],
        },
      ],
    });
    expect(JSON.parse(String(fetchMock.mock.calls[2][1]?.body))).toEqual({
      messaging_product: "whatsapp",
      to: "2348012345678",
      type: "interactive",
      interactive: {
        type: "list",
        header: { type: "text", text: "Our Menu" },
        body: { text: "Choose a category:" },
        action: {
          button: "Browse menu",
          sections: [
            {
              title: "Categories",
              rows: [
                { id: "cat_1", title: "Burgers", description: "Beef & chicken" },
              ],
            },
          ],
        },
      },
    });

    // 4. sendProductCards with long title (>24 chars) & long description (>72 chars)
    await adapter.sendProductCards("conv-1", "+234 801-234-5678", "Burgers", [
      {
        menuItemId: "burger-1",
        name: "Ultra Deluxe Triple Smoked Cheddar Beef Patty Burger",
        description:
          "Three flame-grilled grass-fed beef patties stacked with aged cheddar, crispy shallots, pickles, and signature smoky burger sauce on toasted brioche.",
        priceCents: 1300,
        currency: "USD",
        imageUrl: null,
      },
    ]);

    const cardBody = JSON.parse(String(fetchMock.mock.calls[3][1]?.body));
    expect(cardBody.type).toBe("interactive");
    expect(cardBody.interactive.type).toBe("list");
    const row = cardBody.interactive.action.sections[0].rows[0];
    expect(row.id).toBe("item_burger-1");
    expect(row.title.length).toBeLessThanOrEqual(24);
    expect(row.description.length).toBeLessThanOrEqual(72);
    expect(row.description).toContain("$13.00 — ");

    // All 4 outbound messages were persisted
    expect(saved).toHaveLength(4);
  });

  it("throws a clean error on non-2xx Meta response without leaking the bearer token", async () => {
    const secretToken = "EAAG_NEVER_LEAK_THIS_TOKEN_12345";
    const errorFetch = vi.fn<typeof fetch>(async () => {
      return new Response(
        JSON.stringify({
          error: {
            message: "Invalid OAuth access token.",
            type: "OAuthException",
            code: 190,
          },
        }),
        { status: 401, headers: { "content-type": "application/json" } }
      );
    });
    const { saveOutbound } = makeSaveOutboundMock();

    const adapter = new WhatsAppCloudAdapter({
      fetchFn: errorFetch,
      accessToken: secretToken,
      phoneNumberId: "10987654321",
      saveOutbound,
    });

    let caughtError: Error | null = null;
    try {
      await adapter.sendText("conv-1", "+2348012345678", "Hello");
    } catch (error) {
      caughtError = error as Error;
    }

    expect(caughtError).not.toBeNull();
    expect(caughtError?.message).toContain("HTTP 401");
    expect(caughtError?.message).toContain("code 190");
    expect(caughtError?.message).toContain("Invalid OAuth access token");
    expect(caughtError?.message).not.toContain(secretToken);
    expect(saveOutbound).not.toHaveBeenCalled();
  });
});
