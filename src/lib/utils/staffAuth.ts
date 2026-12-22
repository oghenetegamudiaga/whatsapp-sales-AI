import crypto from "node:crypto";
import type { NextRequest } from "next/server";
import { getServerEnv, isStaffAuthEnabled } from "@/lib/env.server";

function assertServerContext(): void {
  if (typeof window !== "undefined") {
    throw new Error(
      "src/lib/utils/staffAuth.ts cannot be imported or used in client components."
    );
  }
}

assertServerContext();

export const STAFF_SESSION_COOKIE = "patty_staff_session";
export const STAFF_SESSION_TTL_SECONDS = 86_400;

function sha256Buffer(value: string): Buffer {
  return crypto.createHash("sha256").update(value, "utf8").digest();
}

export function getStaffSessionSecret(): string {
  assertServerContext();
  const env = getServerEnv();
  if (env.STAFF_SESSION_SECRET) {
    return env.STAFF_SESSION_SECRET;
  }
  if (!env.STAFF_ADMIN_PASSWORD) {
    throw new Error(
      "Staff auth is not enabled: STAFF_ADMIN_PASSWORD is not configured."
    );
  }
  return crypto
    .createHash("sha256")
    .update(`patty-staff-session:${env.STAFF_ADMIN_PASSWORD}`, "utf8")
    .digest("hex");
}

export function verifyStaffPassword(
  candidate: string,
  expected: string
): boolean {
  assertServerContext();
  if (!candidate || !expected) {
    return false;
  }
  const candidateHash = sha256Buffer(candidate);
  const expectedHash = sha256Buffer(expected);
  return crypto.timingSafeEqual(candidateHash, expectedHash);
}

export function createStaffSessionToken(
  secret: string,
  ttlSeconds = STAFF_SESSION_TTL_SECONDS,
  nowMs = Date.now()
): string {
  assertServerContext();
  const expiresAt = nowMs + ttlSeconds * 1000;
  const payload = String(expiresAt);
  const hmacHex = crypto
    .createHmac("sha256", secret)
    .update(payload, "utf8")
    .digest("hex");
  return `${payload}.${hmacHex}`;
}

export function verifyStaffSessionToken(
  token: string | undefined,
  secret: string,
  nowMs = Date.now()
): boolean {
  assertServerContext();
  if (!token || !secret) {
    return false;
  }

  const parts = token.split(".");
  if (parts.length !== 2) {
    return false;
  }

  const [expiresStr, providedHmac] = parts;
  if (!/^\d+$/.test(expiresStr) || !/^[a-f0-9]{64}$/i.test(providedHmac)) {
    return false;
  }

  const expiresAt = Number(expiresStr);
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= nowMs) {
    return false;
  }

  const expectedHmac = crypto
    .createHmac("sha256", secret)
    .update(expiresStr, "utf8")
    .digest("hex");

  const expectedBuf = Buffer.from(expectedHmac.toLowerCase(), "utf8");
  const actualBuf = Buffer.from(providedHmac.toLowerCase(), "utf8");

  if (expectedBuf.length !== actualBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

function extractCookieValue(
  cookieHeader: string | null,
  cookieName: string
): string | undefined {
  if (!cookieHeader) {
    return undefined;
  }
  const pairs = cookieHeader.split(";");
  for (const pair of pairs) {
    const eqIndex = pair.indexOf("=");
    if (eqIndex === -1) {
      continue;
    }
    const name = pair.slice(0, eqIndex).trim();
    if (name === cookieName) {
      return decodeURIComponent(pair.slice(eqIndex + 1).trim());
    }
  }
  return undefined;
}

export function requireStaffSession(
  request: NextRequest | Request
): { authorized: boolean } {
  assertServerContext();

  if (!isStaffAuthEnabled()) {
    return { authorized: true };
  }

  const token =
    "cookies" in request && typeof request.cookies?.get === "function"
      ? request.cookies.get(STAFF_SESSION_COOKIE)?.value
      : extractCookieValue(request.headers.get("cookie"), STAFF_SESSION_COOKIE);

  const secret = getStaffSessionSecret();
  return {
    authorized: verifyStaffSessionToken(token, secret),
  };
}

export function sanitizeRedirectPath(next: string | null): string {
  if (!next) {
    return "/kitchen";
  }
  const trimmed = next.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\")
  ) {
    return "/kitchen";
  }
  return trimmed;
}
