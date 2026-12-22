import Link from "next/link";
import { ArrowLeft, CheckCircle2 } from "lucide-react";

interface CheckoutSuccessPageProps {
  searchParams: Promise<{ order?: string | string[] }>;
}

export default async function CheckoutSuccessPage({
  searchParams,
}: CheckoutSuccessPageProps) {
  const params = await searchParams;
  const rawOrder = Array.isArray(params.order) ? params.order[0] : params.order;
  const orderNumber =
    typeof rawOrder === "string" && rawOrder.trim().length > 0
      ? rawOrder.trim()
      : null;

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#0B0F14] px-6 py-16 text-slate-100">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-[#141A23] p-8 text-center shadow-2xl">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-emerald-500/35 bg-emerald-500/15">
          <CheckCircle2 className="h-7 w-7 text-emerald-400" />
        </div>

        <h1 className="mt-5 text-xl font-semibold text-white">
          Payment Submitted
        </h1>

        {orderNumber ? (
          <p className="mt-2 font-mono text-sm font-semibold text-emerald-300">
            Order #{orderNumber}
          </p>
        ) : null}

        <p className="mt-3 text-sm leading-relaxed text-slate-400">
          Thank you for completing checkout with Paystack. Your order will be
          confirmed automatically once payment verification completes.
        </p>

        <div className="mt-7">
          <Link
            href="/simulator"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-500"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Simulator</span>
          </Link>
        </div>
      </div>
    </main>
  );
}
