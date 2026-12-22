import crypto from "node:crypto";

function assertServerContext(): void {
  if (typeof window !== "undefined") {
    throw new Error(
      "src/lib/utils/paystackSignature.ts cannot be imported or used in client components."
    );
  }
}

assertServerContext();

export function computePaystackSignature(
  rawBody: string,
  secretKey: string
): string {
  assertServerContext();
  return crypto
    .createHmac("sha512", secretKey)
    .update(rawBody, "utf8")
    .digest("hex");
}

export function verifyPaystackSignature(
  rawBody: string,
  signatureHeader: string | null,
  secretKey: string
): boolean {
  assertServerContext();

  if (!signatureHeader || !secretKey) {
    return false;
  }

  const trimmedHeader = signatureHeader.trim().toLowerCase();
  if (trimmedHeader.length === 0) {
    return false;
  }

  const expected = computePaystackSignature(rawBody, secretKey).toLowerCase();
  const expectedBuf = Buffer.from(expected, "utf8");
  const actualBuf = Buffer.from(trimmedHeader, "utf8");

  if (expectedBuf.length !== actualBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}
