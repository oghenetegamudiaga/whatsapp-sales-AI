import crypto from "node:crypto";

function assertServerContext(): void {
  if (typeof window !== "undefined") {
    throw new Error(
      "src/lib/utils/whatsappSignature.ts cannot be imported or used in client components."
    );
  }
}

assertServerContext();

const SHA256_PREFIX = "sha256=";

export function computeWhatsAppSignature(
  rawBody: string,
  appSecret: string
): string {
  assertServerContext();
  const digest = crypto
    .createHmac("sha256", appSecret)
    .update(rawBody, "utf8")
    .digest("hex");
  return `${SHA256_PREFIX}${digest}`;
}

export function verifyWhatsAppSignature(
  rawBody: string,
  signatureHeader: string | null,
  appSecret: string
): boolean {
  assertServerContext();

  if (!signatureHeader || !appSecret) {
    return false;
  }

  const trimmed = signatureHeader.trim();
  if (!trimmed.toLowerCase().startsWith(SHA256_PREFIX)) {
    return false;
  }

  const expected = computeWhatsAppSignature(rawBody, appSecret).toLowerCase();
  const actual = trimmed.toLowerCase();

  const expectedBuf = Buffer.from(expected, "utf8");
  const actualBuf = Buffer.from(actual, "utf8");

  if (expectedBuf.length !== actualBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}
