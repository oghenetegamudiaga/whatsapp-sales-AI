import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { draftCartToCartItems } from "@/lib/orchestrator/stateMachine";
import {
  DEFAULT_SIMULATOR_PHONE,
  getSimulatorRuntime,
  isSimulatorEnabled,
} from "@/lib/simulator/runtime";

export const dynamic = "force-dynamic";

const PhoneQuerySchema = z.string().trim().min(3).max(30);

export async function GET(request: NextRequest) {
  if (!isSimulatorEnabled()) {
    return NextResponse.json(
      { error: "Simulator is disabled in this environment." },
      { status: 403 }
    );
  }

  const rawPhone = request.nextUrl.searchParams.get("phone");
  const phoneToUse =
    rawPhone && rawPhone.trim().length > 0
      ? rawPhone.trim()
      : DEFAULT_SIMULATOR_PHONE;

  const parsedPhone = PhoneQuerySchema.safeParse(phoneToUse);
  if (!parsedPhone.success) {
    return NextResponse.json(
      {
        error: "Invalid phone parameter.",
        details: parsedPhone.error.issues.map((i) => i.message),
      },
      { status: 400 }
    );
  }

  try {
    const runtime = getSimulatorRuntime();
    const business = await runtime.menuRepo.getBusinessConfig();
    const { conversation } = await runtime.conversationStore.getOrCreateSession(
      business.id,
      parsedPhone.data
    );
    const messages = await runtime.messageStore.listMessages(
      conversation.id,
      100
    );

    return NextResponse.json(
      {
        mode: runtime.mode,
        conversation: {
          id: conversation.id,
          state: conversation.state,
          handoffActive: conversation.handoff_active,
          cart: draftCartToCartItems(conversation.draft_cart),
        },
        messages,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error(
      "[GET /api/simulator/session] Error:",
      error instanceof Error ? error.message : "Unknown error"
    );
    return NextResponse.json(
      { error: "Failed to load simulator session." },
      { status: 500 }
    );
  }
}
