import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { draftCartToCartItems } from "@/lib/orchestrator/stateMachine";
import {
  DEFAULT_SIMULATOR_PHONE,
  getSimulatorRuntime,
  isSimulatorEnabled,
} from "@/lib/simulator/runtime";

export const dynamic = "force-dynamic";

const SimulatorResetSchema = z.object({
  phone: z.string().trim().min(3).max(30).optional(),
});

export async function POST(request: NextRequest) {
  if (!isSimulatorEnabled()) {
    return NextResponse.json(
      { error: "Simulator is disabled in this environment." },
      { status: 403 }
    );
  }

  let phone = DEFAULT_SIMULATOR_PHONE;

  const rawText = await request.text();
  if (rawText.trim().length > 0) {
    let rawBody: unknown;
    try {
      rawBody = JSON.parse(rawText);
    } catch {
      return NextResponse.json(
        { error: "Request body must be valid JSON." },
        { status: 400 }
      );
    }

    const parsed = SimulatorResetSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Invalid request payload.",
          details: parsed.error.issues.map((issue) => ({
            path: issue.path.join("."),
            message: issue.message,
          })),
        },
        { status: 400 }
      );
    }

    phone = parsed.data.phone ?? DEFAULT_SIMULATOR_PHONE;
  }

  try {
    const runtime = getSimulatorRuntime();
    const business = await runtime.menuRepo.getBusinessConfig();
    const { conversation } = await runtime.conversationStore.resetSession(
      business.id,
      phone
    );
    await runtime.messageStore.clearMessages(conversation.id);

    return NextResponse.json(
      {
        mode: runtime.mode,
        conversation: {
          id: conversation.id,
          state: conversation.state,
          handoffActive: conversation.handoff_active,
          cart: draftCartToCartItems(conversation.draft_cart),
        },
        messages: [],
      },
      { status: 200 }
    );
  } catch (error) {
    console.error(
      "[POST /api/simulator/reset] Error:",
      error instanceof Error ? error.message : "Unknown error"
    );
    return NextResponse.json(
      { error: "Failed to reset simulator session." },
      { status: 500 }
    );
  }
}
