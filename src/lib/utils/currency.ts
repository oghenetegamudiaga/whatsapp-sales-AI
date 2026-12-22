export function formatCents(cents: number, currency = "USD"): string {
  if (!Number.isInteger(cents)) {
    throw new Error(`Expected integer cents, received: ${cents}`);
  }

  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
  }).format(cents / 100);
}
