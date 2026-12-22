import { NextRequest, NextResponse } from "next/server";
import { requireServerEnv } from "@/lib/env.server";
import { processPaystackWebhookEvent } from "@/lib/services/paystackWebhookService";
import { getSimulatorRuntime } from "@/lib/simulator/runtime";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  let secretKey: string;
  try {
    secretKey = requireServerEnv("PAYSTACK_SECRET_KEY");
  } catch {
    return NextResponse.json(
      { error: "Paystack webhook is not configured." },
      { status: 503 }
    );
  }

  // Always read the exact raw request body before HMAC verification
  const rawBody = await request.text();
  const signatureHeader = request.headers.get("x-paystack-signature");

  try {
    const runtime = getSimulatorRuntime();
    const business = await runtime.menuRepo.getBusinessConfig();

    const result = await processPaystackWebhookEvent(rawBody, signatureHeader, {
      secretKey,
      orderRepo: runtime.orderRepo,
      conversationStore: runtime.conversationStore,
      messageStore: runtime.messageStore,
      currency: business.currency,
    });

    return NextResponse.json(result, { status: result.status });
  } catch (error) {
    console.error(
      "[POST /api/webhooks/paystack] Unexpected error:",
      error instanceof Error ? error.message : "Unknown error"
    );
    return NextResponse.json(
      { error: "Failed to process Paystack webhook." },
      { status: 500 }
    );
  }
}
