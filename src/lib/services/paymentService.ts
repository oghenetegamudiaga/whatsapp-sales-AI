import { getServerEnv, requireServerEnv } from "@/lib/env.server";
import type { KitchenOrder } from "@/lib/services/orderService";

function assertServerContext(): void {
  if (typeof window !== "undefined") {
    throw new Error(
      "src/lib/services/paymentService.ts cannot be imported or used in client components."
    );
  }
}

assertServerContext();

const PAYSTACK_INITIALIZE_URL = "https://api.paystack.co/transaction/initialize";

export interface InitializePaystackDeps {
  fetchFn?: typeof fetch;
  secretKey?: string;
  appUrl?: string;
  currency?: string;
}

export interface PaystackInitializedTransaction {
  reference: string;
  authorizationUrl: string;
}

interface PaystackInitializeResponse {
  status?: boolean;
  message?: string;
  data?: {
    authorization_url?: string;
    access_code?: string;
    reference?: string;
  };
}

export function buildPaystackCustomerEmail(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  const localPart = digits.length > 0 ? digits : "guest";
  return `wa_${localPart}@orders.pattylane.app`;
}

export async function initializePaystackTransaction(
  order: KitchenOrder,
  deps: InitializePaystackDeps = {}
): Promise<PaystackInitializedTransaction> {
  assertServerContext();

  if (!Number.isInteger(order.total_cents) || order.total_cents <= 0) {
    throw new Error(
      `Cannot initialize Paystack transaction with non-positive amount (${order.total_cents}).`
    );
  }

  const secretKey = deps.secretKey ?? requireServerEnv("PAYSTACK_SECRET_KEY");
  const env = deps.appUrl && deps.currency ? null : getServerEnv();
  const appUrl = (
    deps.appUrl ??
    env?.NEXT_PUBLIC_APP_URL ??
    "http://localhost:3000"
  ).replace(/\/+$/, "");
  const currency = (
    deps.currency ??
    env?.PAYSTACK_CURRENCY ??
    "NGN"
  ).toUpperCase();

  const reference = `${order.order_number}-${Date.now()}`;
  const email = buildPaystackCustomerEmail(order.customer.phone_number);
  const callbackUrl = `${appUrl}/checkout/success?order=${encodeURIComponent(
    order.order_number
  )}`;

  const fetchFn = deps.fetchFn ?? fetch;

  const response = await fetchFn(PAYSTACK_INITIALIZE_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email,
      amount: order.total_cents,
      currency,
      reference,
      callback_url: callbackUrl,
      metadata: {
        order_id: order.id,
        order_number: order.order_number,
        customer_phone: order.customer.phone_number,
      },
    }),
  });

  let parsed: PaystackInitializeResponse | null = null;
  try {
    parsed = (await response.json()) as PaystackInitializeResponse;
  } catch {
    parsed = null;
  }

  if (!response.ok || parsed?.status !== true) {
    const providerMessage =
      typeof parsed?.message === "string" && parsed.message.trim().length > 0
        ? parsed.message
        : `HTTP ${response.status}`;
    throw new Error(`Paystack transaction initialization failed: ${providerMessage}`);
  }

  const authorizationUrl = parsed.data?.authorization_url;
  if (
    typeof authorizationUrl !== "string" ||
    !authorizationUrl.startsWith("https://")
  ) {
    throw new Error(
      "Paystack returned an invalid or non-HTTPS authorization_url."
    );
  }

  const resolvedReference =
    typeof parsed.data?.reference === "string" &&
    parsed.data.reference.trim().length > 0
      ? parsed.data.reference
      : reference;

  return {
    reference: resolvedReference,
    authorizationUrl,
  };
}
