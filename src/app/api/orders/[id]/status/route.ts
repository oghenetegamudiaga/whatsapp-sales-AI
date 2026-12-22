import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getChannelAdapter } from "@/lib/channels/factory";
import { notifyCustomerOrderStatus } from "@/lib/services/notificationService";
import {
  InvalidOrderTransitionError,
  OrderNotFoundError,
  updateOrderStatus,
} from "@/lib/services/orderService";
import { getSimulatorRuntime } from "@/lib/simulator/runtime";
import { requireStaffSession } from "@/lib/utils/staffAuth";

export const dynamic = "force-dynamic";

const UpdateOrderStatusBodySchema = z.object({
  status: z.enum([
    "PREPARING",
    "READY",
    "OUT_FOR_DELIVERY",
    "DELIVERED",
    "CANCELLED",
  ]),
  etaMinutes: z.number().int().min(5).max(180).optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!requireStaffSession(request).authorized) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const { id } = await context.params;
  if (!id || id.trim().length === 0) {
    return NextResponse.json(
      { error: "Order id is required." },
      { status: 400 }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400 }
    );
  }

  const parsed = UpdateOrderStatusBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid status update payload.",
        details: parsed.error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      },
      { status: 400 }
    );
  }

  try {
    const runtime = getSimulatorRuntime();
    const updatedOrder = await updateOrderStatus(
      id,
      {
        status: parsed.data.status,
        etaMinutes: parsed.data.etaMinutes,
      },
      runtime.orderRepo
    );

    let notified = false;
    const conversation =
      await runtime.conversationStore.findLatestConversationByCustomerId(
        updatedOrder.customer_id
      );

    if (conversation) {
      const adapter = getChannelAdapter(conversation.channel, {
        repository: runtime.messageStore,
      });
      notified = await notifyCustomerOrderStatus(
        updatedOrder,
        adapter,
        conversation.id
      );
    }

    return NextResponse.json(
      {
        order: updatedOrder,
        notified,
      },
      { status: 200 }
    );
  } catch (error) {
    if (error instanceof OrderNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    if (error instanceof InvalidOrderTransitionError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    console.error(
      "[PATCH /api/orders/[id]/status] Error:",
      error instanceof Error ? error.message : "Unknown error"
    );
    return NextResponse.json(
      { error: "Failed to update order status." },
      { status: 500 }
    );
  }
}
