import { beforeEach, describe, expect, it, vi } from "vitest";
import { WhatsAppCloudAdapter } from "@/lib/channels/whatsappCloudAdapter";
import { processWhatsAppWebhook } from "@/lib/services/whatsappWebhookService";
import {
  getSimulatorRuntime,
  resetInMemorySimulatorStore,
} from "@/lib/simulator/runtime";
import { computeWhatsAppSignature } from "@/lib/utils/whatsappSignature";

const TEST_APP_SECRET = "wa_test_app_secret_12345";

function makeMetaFetchMock() {
  return vi.fn<typeof fetch>(async () => {
    return new Response(
      JSON.stringify({ messages: [{ id: "wamid.outbound.1" }] }),
      { status: 200, headers: { "content-type": "application/json" } }
    );
  });
}

function makeWebhookPayload(messages: unknown[], statuses?: unknown[]) {
  return JSON.stringify({
    object: "whatsapp_business_account",
    entry: [
      {
        id: "WABA_ID",
        changes: [
          {
            field: "messages",
            value: {
              messaging_product: "whatsapp",
              contacts: [
                {
                  profile: { name: "Alex" },
                  wa_id: "2348012345678",
                },
              ],
              ...(messages.length > 0 ? { messages } : {}),
              ...(statuses ? { statuses } : {}),
            },
          },
        ],
      },
    ],
  });
}

describe("whatsappWebhookService", () => {
  beforeEach(() => {
    resetInMemorySimulatorStore();
  });

  it("triggers Welcome + 3 buttons via WhatsAppCloudAdapter on valid X-Hub-Signature-256 + 'Hi' text", async () => {
    const runtime = getSimulatorRuntime();
    const fetchMock = makeMetaFetchMock();
    const adapter = new WhatsAppCloudAdapter({
      fetchFn: fetchMock,
      accessToken: "test_token",
      phoneNumberId: "10987654321",
      repository: runtime.messageStore,
    });

    const rawBody = makeWebhookPayload([
      {
        id: "wamid.100",
        from: "2348012345678",
        type: "text",
        text: { body: "Hi" },
      },
    ]);
    const signature = computeWhatsAppSignature(rawBody, TEST_APP_SECRET);

    const result = await processWhatsAppWebhook(rawBody, signature, {
      appSecret: TEST_APP_SECRET,
      menuRepo: runtime.menuRepo,
      orderRepo: runtime.orderRepo,
      conversationStore: runtime.conversationStore,
      messageStore: runtime.messageStore,
      adapter,
    });

    expect(result).toEqual({
      status: 200,
      received: true,
      processedCount: 1,
      skippedDuplicates: 0,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const sentPayload = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(sentPayload.to).toBe("2348012345678");
    expect(sentPayload.type).toBe("interactive");
    expect(sentPayload.interactive.type).toBe("button");
    expect(sentPayload.interactive.action.buttons).toHaveLength(3);
  });

  it("returns 401 on invalid or missing X-Hub-Signature-256 and does not invoke orchestrator", async () => {
    const runtime = getSimulatorRuntime();
    const fetchMock = makeMetaFetchMock();
    const adapter = new WhatsAppCloudAdapter({
      fetchFn: fetchMock,
      accessToken: "test_token",
      phoneNumberId: "10987654321",
      repository: runtime.messageStore,
    });

    const rawBody = makeWebhookPayload([
      {
        id: "wamid.101",
        from: "2348012345678",
        type: "text",
        text: { body: "Hi" },
      },
    ]);

    const missing = await processWhatsAppWebhook(rawBody, null, {
      appSecret: TEST_APP_SECRET,
      menuRepo: runtime.menuRepo,
      orderRepo: runtime.orderRepo,
      conversationStore: runtime.conversationStore,
      messageStore: runtime.messageStore,
      adapter,
    });
    expect(missing).toEqual({ status: 401, error: "Invalid signature" });

    const invalid = await processWhatsAppWebhook(rawBody, "sha256=badhash", {
      appSecret: TEST_APP_SECRET,
      menuRepo: runtime.menuRepo,
      orderRepo: runtime.orderRepo,
      conversationStore: runtime.conversationStore,
      messageStore: runtime.messageStore,
      adapter,
    });
    expect(invalid).toEqual({ status: 401, error: "Invalid signature" });

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("skips duplicate wamid.123 deliveries cleanly with zero duplicate replies", async () => {
    const runtime = getSimulatorRuntime();
    const fetchMock = makeMetaFetchMock();
    const adapter = new WhatsAppCloudAdapter({
      fetchFn: fetchMock,
      accessToken: "test_token",
      phoneNumberId: "10987654321",
      repository: runtime.messageStore,
    });

    const rawBody = makeWebhookPayload([
      {
        id: "wamid.123",
        from: "2348012345678",
        type: "text",
        text: { body: "Hi" },
      },
    ]);
    const signature = computeWhatsAppSignature(rawBody, TEST_APP_SECRET);

    const first = await processWhatsAppWebhook(rawBody, signature, {
      appSecret: TEST_APP_SECRET,
      menuRepo: runtime.menuRepo,
      orderRepo: runtime.orderRepo,
      conversationStore: runtime.conversationStore,
      messageStore: runtime.messageStore,
      adapter,
    });
    expect(first).toEqual({
      status: 200,
      received: true,
      processedCount: 1,
      skippedDuplicates: 0,
    });

    const second = await processWhatsAppWebhook(rawBody, signature, {
      appSecret: TEST_APP_SECRET,
      menuRepo: runtime.menuRepo,
      orderRepo: runtime.orderRepo,
      conversationStore: runtime.conversationStore,
      messageStore: runtime.messageStore,
      adapter,
    });
    expect(second).toEqual({
      status: 200,
      received: true,
      processedCount: 0,
      skippedDuplicates: 1,
    });

    // Only one outbound reply sent across both webhook deliveries
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("returns 200 with processedCount: 0 for status-only payloads", async () => {
    const runtime = getSimulatorRuntime();
    const fetchMock = makeMetaFetchMock();
    const adapter = new WhatsAppCloudAdapter({
      fetchFn: fetchMock,
      accessToken: "test_token",
      phoneNumberId: "10987654321",
      repository: runtime.messageStore,
    });

    const rawBody = makeWebhookPayload([], [{ id: "wamid.x", status: "read" }]);
    const signature = computeWhatsAppSignature(rawBody, TEST_APP_SECRET);

    const result = await processWhatsAppWebhook(rawBody, signature, {
      appSecret: TEST_APP_SECRET,
      menuRepo: runtime.menuRepo,
      orderRepo: runtime.orderRepo,
      conversationStore: runtime.conversationStore,
      messageStore: runtime.messageStore,
      adapter,
    });

    expect(result).toEqual({
      status: 200,
      received: true,
      processedCount: 0,
      skippedDuplicates: 0,
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("replies politely to unsupported media types (audio) without crashing", async () => {
    const runtime = getSimulatorRuntime();
    const fetchMock = makeMetaFetchMock();
    const adapter = new WhatsAppCloudAdapter({
      fetchFn: fetchMock,
      accessToken: "test_token",
      phoneNumberId: "10987654321",
      repository: runtime.messageStore,
    });

    const rawBody = makeWebhookPayload([
      {
        id: "wamid.audio.1",
        from: "2348012345678",
        type: "audio",
        audio: { id: "media-1" },
      },
    ]);
    const signature = computeWhatsAppSignature(rawBody, TEST_APP_SECRET);

    const result = await processWhatsAppWebhook(rawBody, signature, {
      appSecret: TEST_APP_SECRET,
      menuRepo: runtime.menuRepo,
      orderRepo: runtime.orderRepo,
      conversationStore: runtime.conversationStore,
      messageStore: runtime.messageStore,
      adapter,
    });

    expect(result).toEqual({
      status: 200,
      received: true,
      processedCount: 1,
      skippedDuplicates: 0,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const sentPayload = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(sentPayload.type).toBe("text");
    expect(sentPayload.text.body).toContain("text messages and menu taps");
  });
});
