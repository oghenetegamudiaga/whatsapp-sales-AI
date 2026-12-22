import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it } from "vitest";
import { POST as postMessage } from "@/app/api/simulator/message/route";
import { POST as postReset } from "@/app/api/simulator/reset/route";
import { GET as getSession } from "@/app/api/simulator/session/route";
import { PATTY_LANE_CATEGORIES } from "@/lib/simulator/pattyLaneSeed";
import { resetInMemorySimulatorStore } from "@/lib/simulator/runtime";

function makeRequest(url: string, init?: { method?: string; body?: unknown }) {
  return new NextRequest(url, {
    method: init?.method ?? "GET",
    headers: init?.body ? { "content-type": "application/json" } : undefined,
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
}

describe("Simulator API routes (memory mode)", () => {
  beforeEach(() => {
    resetInMemorySimulatorStore();
  });

  it("handles Hi -> View menu -> Burgers flow in memory mode and resets cleanly", async () => {
    // 1. Send "Hi"
    const hiRes = await postMessage(
      makeRequest("http://localhost:3000/api/simulator/message", {
        method: "POST",
        body: { type: "text", text: "Hi 👋" },
      })
    );
    expect(hiRes.status).toBe(200);
    const hiJson = await hiRes.json();
    expect(hiJson.mode).toBe("memory");
    expect(hiJson.conversation.state).toBe("WELCOME");
    expect(hiJson.outboundMessages).toHaveLength(1);
    expect(hiJson.outboundMessages[0].content_type).toBe("interactive_buttons");

    // 2. Tap "View menu"
    const menuRes = await postMessage(
      makeRequest("http://localhost:3000/api/simulator/message", {
        method: "POST",
        body: {
          type: "button_reply",
          interactiveId: "btn_view_menu",
          interactiveTitle: "View menu",
        },
      })
    );
    expect(menuRes.status).toBe(200);
    const menuJson = await menuRes.json();
    expect(menuJson.conversation.state).toBe("BROWSING_MENU");
    expect(menuJson.outboundMessages[0].content_type).toBe("interactive_list");

    // 3. Select "Burgers" category
    const burgersId = PATTY_LANE_CATEGORIES[0].id;
    const burgersRes = await postMessage(
      makeRequest("http://localhost:3000/api/simulator/message", {
        method: "POST",
        body: {
          type: "list_reply",
          interactiveId: `cat_${burgersId}`,
          interactiveTitle: "Burgers",
        },
      })
    );
    expect(burgersRes.status).toBe(200);
    const burgersJson = await burgersRes.json();
    expect(burgersJson.outboundMessages[0].content_type).toBe("product_cards");
    expect(burgersJson.outboundMessages[0].payload.items).toHaveLength(4);

    // 4. Verify GET /api/simulator/session returns full history
    const sessionRes = await getSession(
      makeRequest("http://localhost:3000/api/simulator/session")
    );
    expect(sessionRes.status).toBe(200);
    const sessionJson = await sessionRes.json();
    expect(sessionJson.mode).toBe("memory");
    expect(sessionJson.messages.length).toBeGreaterThanOrEqual(6);

    // 5. Reset simulator session
    const resetRes = await postReset(
      makeRequest("http://localhost:3000/api/simulator/reset", {
        method: "POST",
        body: {},
      })
    );
    expect(resetRes.status).toBe(200);
    const resetJson = await resetRes.json();
    expect(resetJson.conversation.state).toBe("IDLE");
    expect(resetJson.conversation.cart).toEqual([]);
    expect(resetJson.messages).toEqual([]);
  });

  it("returns HTTP 400 with clean Zod validation errors on invalid payloads", async () => {
    const res = await postMessage(
      makeRequest("http://localhost:3000/api/simulator/message", {
        method: "POST",
        body: { type: "cart_submit", cartItems: [{ menuItemId: "x", quantity: 99 }] },
      })
    );
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toBe("Invalid request payload.");
    expect(Array.isArray(json.details)).toBe(true);
  });

  it("returns HTTP 403 when simulator is disabled in production", async () => {
    const env = process.env as Record<string, string | undefined>;
    const prevNodeEnv = env.NODE_ENV;
    const prevEnable = env.ENABLE_SIMULATOR;
    env.NODE_ENV = "production";
    delete env.ENABLE_SIMULATOR;

    try {
      const sessionRes = await getSession(
        makeRequest("http://localhost:3000/api/simulator/session")
      );
      const messageRes = await postMessage(
        makeRequest("http://localhost:3000/api/simulator/message", {
          method: "POST",
          body: { type: "text", text: "Hi" },
        })
      );
      const resetRes = await postReset(
        makeRequest("http://localhost:3000/api/simulator/reset", {
          method: "POST",
          body: {},
        })
      );

      expect(sessionRes.status).toBe(403);
      expect(messageRes.status).toBe(403);
      expect(resetRes.status).toBe(403);
    } finally {
      env.NODE_ENV = prevNodeEnv;
      if (prevEnable !== undefined) {
        env.ENABLE_SIMULATOR = prevEnable;
      }
    }
  });
});
