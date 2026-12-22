import { describe, expect, it } from "vitest";
import {
  createStaffSessionToken,
  sanitizeRedirectPath,
  verifyStaffPassword,
  verifyStaffSessionToken,
} from "@/lib/utils/staffAuth";

const TEST_SECRET = "test-session-signing-secret-xyz";

describe("staffAuth", () => {
  it("verifies correct vs wrong staff passwords using timing-safe comparison", () => {
    expect(verifyStaffPassword("patty-secret-2026", "patty-secret-2026")).toBe(
      true
    );
    expect(verifyStaffPassword("wrong-password", "patty-secret-2026")).toBe(
      false
    );
    expect(verifyStaffPassword("", "patty-secret-2026")).toBe(false);
    expect(verifyStaffPassword("patty-secret-2026", "")).toBe(false);
  });

  it("validates a freshly signed session token and rejects tampered or expired tokens", () => {
    const nowMs = 1_700_000_000_000;
    const token = createStaffSessionToken(TEST_SECRET, 3600, nowMs);

    // Valid before expiration
    expect(verifyStaffSessionToken(token, TEST_SECRET, nowMs + 1000)).toBe(true);

    // Tampered signature
    const [expiresStr, sig] = token.split(".");
    const tamperedSig = `${sig.slice(0, -1)}${sig.endsWith("0") ? "1" : "0"}`;
    expect(
      verifyStaffSessionToken(`${expiresStr}.${tamperedSig}`, TEST_SECRET, nowMs)
    ).toBe(false);

    // Tampered expiration timestamp
    expect(
      verifyStaffSessionToken(`${Number(expiresStr) + 1000}.${sig}`, TEST_SECRET, nowMs)
    ).toBe(false);

    // Wrong signing secret
    expect(verifyStaffSessionToken(token, "other-secret", nowMs)).toBe(false);

    // Expired token
    expect(
      verifyStaffSessionToken(token, TEST_SECRET, nowMs + 3600 * 1000 + 1)
    ).toBe(false);

    // Missing / malformed tokens
    expect(verifyStaffSessionToken(undefined, TEST_SECRET, nowMs)).toBe(false);
    expect(verifyStaffSessionToken("not-a-valid-token", TEST_SECRET, nowMs)).toBe(
      false
    );
  });

  it("sanitizes redirect paths to block open redirects while allowing local paths", () => {
    expect(sanitizeRedirectPath("/admin/menu")).toBe("/admin/menu");
    expect(sanitizeRedirectPath("/kitchen")).toBe("/kitchen");
    expect(sanitizeRedirectPath("/simulator?phone=123")).toBe(
      "/simulator?phone=123"
    );

    expect(sanitizeRedirectPath("https://evil.com")).toBe("/kitchen");
    expect(sanitizeRedirectPath("http://evil.com/phish")).toBe("/kitchen");
    expect(sanitizeRedirectPath("//evil.com")).toBe("/kitchen");
    expect(sanitizeRedirectPath("/\\evil.com")).toBe("/kitchen");
    expect(sanitizeRedirectPath(null)).toBe("/kitchen");
    expect(sanitizeRedirectPath("")).toBe("/kitchen");
  });
});
