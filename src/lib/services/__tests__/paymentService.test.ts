import { describe, expect, it, vi } from "vitest";
import type { KitchenOrder } from "@/lib/services/orderService";
import {
  buildPaystackCustomerEmail,
  initializePaystackTransaction,
} from "@/lib/services/paymentService";

function makeOrder(overrides: Partial<KitchenOrder> = {}): KitchenOrder {
  return {
    id: overrides.id ?? "ord-208",
    business_id: "11111111-1111-4111-8111-111111111111",
    customer_id: "cust-1",
    order_number: overrides.order_number ?? "PL-208",
    status: "AWAITING_PAYMENT",
    fulfillment_type: "DELIVERY",
    delivery_address: "12 Park Avenue, Apt 4B",
    payment_method: "CARD",
    payment_status: "PENDING",
    stripe_session_id: null,
    subtotal_cents: 2400,
    delivery_fee_cents: 300,
    total_cents: overrides.total_cents ?? 2700,
    eta_minutes: null,
    created_at: "2026-12-22T06:00:00.000Z",
    updated_at: "2026-12-22T06:00:00.000Z",
    items: [],
    customer: {
      id: "cust-1",
      phone_number: "+1 (555) 000-1234",
      name: "Alex",
    },
  };
}

describe("paymentService (Paystack)", () => {
  it("builds a deterministic customer email by stripping non-digits", () => {
    expect(buildPaystackCustomerEmail("+1 (555) 000-1234")).toBe(
      "wa_15550001234@orders.pattylane.app"
    );
    expect(buildPaystackCustomerEmail("no-digits")).toBe(
      "wa_guest@orders.pattylane.app"
    );
  });

  it("initializes a Paystack transaction with exact amount, email, metadata, and callback_url", async () => {
    const mockFetch = vi.fn<typeof fetch>(async () => {
      return new Response(
        JSON.stringify({
          status: true,
          message: "Authorization URL created",
          data: {
            authorization_url: "https://checkout.paystack.com/test_abc123",
            access_code: "test_abc123",
            reference: "PL-208-1700000000000",
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    });

    const result = await initializePaystackTransaction(makeOrder(), {
      fetchFn: mockFetch,
      secretKey: "sk_test_mock_secret",
      appUrl: "https://pattylane.example.com/",
      currency: "NGN",
    });

    expect(result).toEqual({
      reference: "PL-208-1700000000000",
      authorizationUrl: "https://checkout.paystack.com/test_abc123",
    });

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toBe("https://api.paystack.co/transaction/initialize");
    expect(init?.method).toBe("POST");
    expect(init?.headers).toMatchObject({
      Authorization: "Bearer sk_test_mock_secret",
      "Content-Type": "application/json",
    });

    const sentBody = JSON.parse(String(init?.body));
    expect(sentBody.email).toBe("wa_15550001234@orders.pattylane.app");
    expect(sentBody.amount).toBe(2700);
    expect(sentBody.currency).toBe("NGN");
    expect(sentBody.reference).toMatch(/^PL-208-\d+$/);
    expect(sentBody.callback_url).toBe(
      "https://pattylane.example.com/checkout/success?order=PL-208"
    );
    expect(sentBody.metadata).toEqual({
      order_id: "ord-208",
      order_number: "PL-208",
      customer_phone: "+1 (555) 000-1234",
    });
  });

  it("rejects non-positive amounts before calling Paystack", async () => {
    const mockFetch = vi.fn<typeof fetch>();

    await expect(
      initializePaystackTransaction(makeOrder({ total_cents: 0 }), {
        fetchFn: mockFetch,
        secretKey: "sk_test_mock_secret",
        appUrl: "http://localhost:3000",
        currency: "NGN",
      })
    ).rejects.toThrow(/non-positive amount/i);

    await expect(
      initializePaystackTransaction(makeOrder({ total_cents: -500 }), {
        fetchFn: mockFetch,
        secretKey: "sk_test_mock_secret",
        appUrl: "http://localhost:3000",
        currency: "NGN",
      })
    ).rejects.toThrow(/non-positive amount/i);

    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("rejects failed Paystack API responses or non-HTTPS authorization URLs cleanly", async () => {
    const failedFetch = vi.fn<typeof fetch>(async () => {
      return new Response(
        JSON.stringify({ status: false, message: "Invalid key" }),
        { status: 401, headers: { "content-type": "application/json" } }
      );
    });

    await expect(
      initializePaystackTransaction(makeOrder(), {
        fetchFn: failedFetch,
        secretKey: "sk_test_mock_secret",
        appUrl: "http://localhost:3000",
        currency: "NGN",
      })
    ).rejects.toThrow(/Invalid key/);

    const insecureUrlFetch = vi.fn<typeof fetch>(async () => {
      return new Response(
        JSON.stringify({
          status: true,
          data: {
            authorization_url: "http://insecure.example.com/pay",
            reference: "PL-208-1",
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    });

    await expect(
      initializePaystackTransaction(makeOrder(), {
        fetchFn: insecureUrlFetch,
        secretKey: "sk_test_mock_secret",
        appUrl: "http://localhost:3000",
        currency: "NGN",
      })
    ).rejects.toThrow(/non-HTTPS/i);
  });
});
