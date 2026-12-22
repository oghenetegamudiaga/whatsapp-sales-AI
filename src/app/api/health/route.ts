import { NextResponse } from "next/server";
import { getIntegrationStatus } from "@/lib/env.server";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(
    {
      status: "ok",
      service: "whatsapp-ai-ordering-mvp",
      timestamp: new Date().toISOString(),
      integrations: getIntegrationStatus(),
    },
    { status: 200 }
  );
}
