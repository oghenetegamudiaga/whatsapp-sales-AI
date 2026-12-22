import { z } from "zod";

function assertServerContext(): void {
  if (typeof window !== "undefined") {
    throw new Error(
      "src/lib/env.server.ts cannot be imported or executed in a browser/client environment."
    );
  }
}

assertServerContext();

const emptyToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

const optionalUrl = z.preprocess(
  emptyToUndefined,
  z.string().url().optional()
);

const optionalNonEmptyString = z.preprocess(
  emptyToUndefined,
  z.string().min(1).optional()
);

const serverEnvSchema = z.object({
  // App
  NEXT_PUBLIC_APP_URL: z.preprocess(
    emptyToUndefined,
    z.string().url().default("http://localhost:3000")
  ),

  // Supabase
  NEXT_PUBLIC_SUPABASE_URL: optionalUrl,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: optionalNonEmptyString,
  SUPABASE_SERVICE_ROLE_KEY: optionalNonEmptyString,

  // Meta WhatsApp Cloud API
  WHATSAPP_ACCESS_TOKEN: optionalNonEmptyString,
  WHATSAPP_PHONE_NUMBER_ID: optionalNonEmptyString,
  WHATSAPP_VERIFY_TOKEN: optionalNonEmptyString,
  WHATSAPP_APP_SECRET: optionalNonEmptyString,

  // AI Provider
  GEMINI_API_KEY: optionalNonEmptyString,

  // Payments (Paystack)
  PAYSTACK_SECRET_KEY: optionalNonEmptyString,
  PAYSTACK_CURRENCY: z.preprocess(
    emptyToUndefined,
    z.string().trim().min(3).max(3).default("NGN")
  ),

  // Payments (Stripe)
  STRIPE_SECRET_KEY: optionalNonEmptyString,
  STRIPE_WEBHOOK_SECRET: optionalNonEmptyString,

  // Staff Auth
  STAFF_ADMIN_PASSWORD: optionalNonEmptyString,
  STAFF_SESSION_SECRET: optionalNonEmptyString,
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;
export type ServerEnvKey = keyof ServerEnv;

export interface IntegrationStatus {
  supabase: boolean;
  ai: boolean;
  whatsapp: boolean;
  stripe: boolean;
  paystack: boolean;
}

export function getServerEnv(): ServerEnv {
  assertServerContext();

  const parsed = serverEnvSchema.safeParse({
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    WHATSAPP_ACCESS_TOKEN: process.env.WHATSAPP_ACCESS_TOKEN,
    WHATSAPP_PHONE_NUMBER_ID: process.env.WHATSAPP_PHONE_NUMBER_ID,
    WHATSAPP_VERIFY_TOKEN: process.env.WHATSAPP_VERIFY_TOKEN,
    WHATSAPP_APP_SECRET: process.env.WHATSAPP_APP_SECRET,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    PAYSTACK_SECRET_KEY: process.env.PAYSTACK_SECRET_KEY,
    PAYSTACK_CURRENCY: process.env.PAYSTACK_CURRENCY,
    STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY,
    STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET,
    STAFF_ADMIN_PASSWORD: process.env.STAFF_ADMIN_PASSWORD,
    STAFF_SESSION_SECRET: process.env.STAFF_SESSION_SECRET,
  });

  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid server environment configuration: ${details}`);
  }

  return parsed.data;
}

export function requireServerEnv(key: ServerEnvKey): string {
  assertServerContext();

  const env = getServerEnv();
  const value = env[key];

  if (!value) {
    throw new Error(
      `Missing required environment variable "${key}". Set it in .env.local (see .env.example for reference).`
    );
  }

  return value;
}

export function getIntegrationStatus(): IntegrationStatus {
  assertServerContext();

  const env = getServerEnv();

  return {
    supabase: Boolean(
      env.NEXT_PUBLIC_SUPABASE_URL &&
        env.NEXT_PUBLIC_SUPABASE_ANON_KEY &&
        env.SUPABASE_SERVICE_ROLE_KEY
    ),
    ai: Boolean(env.GEMINI_API_KEY),
    whatsapp: Boolean(
      env.WHATSAPP_ACCESS_TOKEN &&
        env.WHATSAPP_PHONE_NUMBER_ID &&
        env.WHATSAPP_VERIFY_TOKEN &&
        env.WHATSAPP_APP_SECRET
    ),
    stripe: Boolean(env.STRIPE_SECRET_KEY && env.STRIPE_WEBHOOK_SECRET),
    paystack: Boolean(env.PAYSTACK_SECRET_KEY),
  };
}

export function isStaffAuthEnabled(): boolean {
  assertServerContext();
  return Boolean(getServerEnv().STAFF_ADMIN_PASSWORD);
}
