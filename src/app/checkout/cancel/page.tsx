import Link from "next/link";
import { ArrowLeft, XCircle } from "lucide-react";

export default function CheckoutCancelPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#0B0F14] px-6 py-16 text-slate-100">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-[#141A23] p-8 text-center shadow-2xl">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-amber-500/35 bg-amber-500/15">
          <XCircle className="h-7 w-7 text-amber-400" />
        </div>

        <h1 className="mt-5 text-xl font-semibold text-white">
          Checkout Cancelled
        </h1>

        <p className="mt-3 text-sm leading-relaxed text-slate-400">
          Your card payment was not completed. You can return to the chat to try
          again or switch to Cash on delivery.
        </p>

        <div className="mt-7">
          <Link
            href="/simulator"
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-[#1B2432] px-5 py-2.5 text-sm font-semibold text-slate-100 transition hover:border-slate-600 hover:bg-[#232F40]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Simulator</span>
          </Link>
        </div>
      </div>
    </main>
  );
}
