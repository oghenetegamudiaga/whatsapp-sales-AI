import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { listKitchenOrders } from "@/lib/services/orderService";
import { getSimulatorRuntime } from "@/lib/simulator/runtime";
import { requireStaffSession } from "@/lib/utils/staffAuth";

export const dynamic = "force-dynamic";

const KitchenStatusQuerySchema = z.enum([
  "NEW",
  "PREPARING",
  "READY",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "CANCELLED",
]);

export async function GET(request: NextRequest) {
  if (!requireStaffSession(request).authorized) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const rawStatus = request.nextUrl.searchParams.get("status");
  let statusFilter: z.infer<typeof KitchenStatusQuerySchema> | undefined;

  if (rawStatus !== null && rawStatus.trim().length > 0) {
    const parsed = KitchenStatusQuerySchema.safeParse(rawStatus.trim());
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            "Invalid status filter. Allowed values: NEW, PREPARING, READY, OUT_FOR_DELIVERY, DELIVERED, CANCELLED.",
        },
        { status: 400 }
      );
    }
    statusFilter = parsed.data;
  }

  try {
    const runtime = getSimulatorRuntime();
    const orders = await listKitchenOrders(
      statusFilter ? { status: statusFilter } : undefined,
      runtime.orderRepo
    );

    return NextResponse.json(
      {
        mode: runtime.mode,
        orders,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error(
      "[GET /api/orders] Error:",
      error instanceof Error ? error.message : "Unknown error"
    );
    return NextResponse.json(
      { error: "Failed to load kitchen orders." },
      { status: 500 }
    );
  }
}
