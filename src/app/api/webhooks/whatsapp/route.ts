import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireServerEnv } from "@/lib/env.server";
import { processWhatsAppWebhook } from "@/lib/services/whatsappWebhookService";
import { getSimulatorRuntime } from "@/lib/simulator/runtime";

export const dynamic = "force-dynamic";

function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function GET(request: NextRequest) {
  let verifyToken: string;
  try {
    verifyToken = requireServerEnv("WHATSAPP_VERIFY_TOKEN");
  } catch {
    return new Response("WhatsApp webhook verify token not configured", {
      status: 503,
      headers: { "Content-Type": "text/plain" },
    });
  }

  const mode = request.nextUrl.searchParams.get("hub.mode");
  const token = request.nextUrl.searchParams.get("hub.verify_token");
  const challenge = request.nextUrl.searchParams.get("hub.challenge");

  if (
    mode === "subscribe" &&
    typeof token === "string" &&
    typeof challenge === "string" &&
    timingSafeStringEqual(token, verifyToken)
  ) {
    return new Response(challenge, {
      status: 200,
      headers: { "Content-Type": "text/plain" },
    });
  }

  return new Response("Forbidden", {
    status: 403,
    headers: { "Content-Type": "text/plain" },
  });
}

export async function POST(request: NextRequest) {
  let appSecret: string;
  try {
    appSecret = requireServerEnv("WHATSAPP_APP_SECRET");
  } catch {
    return NextResponse.json(
      { error: "WhatsApp webhook is not configured." },
      { status: 503 }
    );
  }

  // Always read the exact raw body BEFORE verifying X-Hub-Signature-256
  const rawBody = await request.text();
  const signatureHeader = request.headers.get("x-hub-signature-256");

  try {
    const runtime = getSimulatorRuntime();
    const result = await processWhatsAppWebhook(rawBody, signatureHeader, {
      appSecret,
      menuRepo: runtime.menuRepo,
      orderRepo: runtime.orderRepo,
      conversationStore: runtime.conversationStore,
      messageStore: runtime.messageStore,
      onFreeText: runtime.getFreeTextHandler(),
      createPaymentLink: runtime.getPaymentLinkCreator(),
    });

    return NextResponse.json(result, { status: result.status });
  } catch (error) {
    console.error(
      "[POST /api/webhooks/whatsapp] Unexpected error:",
      error instanceof Error ? error.message : "Unknown error"
    );
    return NextResponse.json(
      { error: "Failed to process WhatsApp webhook." },
      { status: 500 }
    );
  }
}
