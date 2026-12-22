import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerEnv, isStaffAuthEnabled } from "@/lib/env.server";
import {
  createStaffSessionToken,
  getStaffSessionSecret,
  STAFF_SESSION_COOKIE,
  STAFF_SESSION_TTL_SECONDS,
  verifyStaffPassword,
} from "@/lib/utils/staffAuth";

export const dynamic = "force-dynamic";

const LoginBodySchema = z.object({
  password: z.string().min(1, "Password is required."),
});

export async function POST(request: NextRequest) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400 }
    );
  }

  const parsed = LoginBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Password is required." },
      { status: 400 }
    );
  }

  if (!isStaffAuthEnabled()) {
    return NextResponse.json({ ok: true }, { status: 200 });
  }

  const expectedPassword = getServerEnv().STAFF_ADMIN_PASSWORD ?? "";
  if (!verifyStaffPassword(parsed.data.password, expectedPassword)) {
    return NextResponse.json(
      { error: "Invalid staff password." },
      { status: 401 }
    );
  }

  const secret = getStaffSessionSecret();
  const token = createStaffSessionToken(secret, STAFF_SESSION_TTL_SECONDS);

  const response = NextResponse.json({ ok: true }, { status: 200 });
  response.cookies.set(STAFF_SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: STAFF_SESSION_TTL_SECONDS,
  });

  return response;
}
