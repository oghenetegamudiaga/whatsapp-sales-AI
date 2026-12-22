import Link from "next/link";
import {
  Activity,
  ArrowUpRight,
  ChefHat,
  MessageSquare,
  UtensilsCrossed,
} from "lucide-react";

const MODULES = [
  {
    title: "Chat Simulator",
    href: "/simulator",
    status: "Placeholder",
    description:
      "Split-screen WhatsApp chat preview and live order flow testing without external webhooks.",
    icon: MessageSquare,
    accent: "text-emerald-400",
    badge: "bg-emerald-500/10 text-emerald-300 border-emerald-500/20",
  },
  {
    title: "Kitchen Display (KDS)",
    href: "/kitchen",
    status: "Placeholder",
    description:
      "Real-time dark-mode kitchen queue for incoming orders, modifiers, and status updates.",
    icon: ChefHat,
    accent: "text-amber-400",
    badge: "bg-amber-500/10 text-amber-300 border-amber-500/20",
  },
  {
    title: "Admin Menu",
    href: "/admin/menu",
    status: "Placeholder",
    description:
      "Manage menu categories, item pricing, availability toggles, and upsell pairings.",
    icon: UtensilsCrossed,
    accent: "text-sky-400",
    badge: "bg-sky-500/10 text-sky-300 border-sky-500/20",
  },
] as const;

export default function HomePage() {
  return (
    <main className="min-h-screen bg-[#0B0F14] text-slate-100">
      <div className="mx-auto flex max-w-5xl flex-col gap-10 px-6 py-16 sm:py-24">
        <header className="flex flex-col gap-4 border-b border-slate-800/80 pb-8">
          <div className="inline-flex w-fit items-center gap-2 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
            <Activity className="h-3.5 w-3.5" />
            <span>Milestone 1 · Step 1.1 Scaffold</span>
          </div>
          <h1 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl">
            WhatsApp AI Ordering Agent — MVP
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-slate-400 sm:text-base">
            Modular Next.js 15 launchpad for the WhatsApp AI ordering engine,
            kitchen display system, and menu administration tools.
          </p>
        </header>

        <section
          aria-label="MVP Modules"
          className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3"
        >
          {MODULES.map((mod) => {
            const Icon = mod.icon;
            return (
              <Link
                key={mod.href}
                href={mod.href}
                className="group flex flex-col justify-between rounded-xl border border-slate-800 bg-[#111720] p-6 transition hover:border-slate-700 hover:bg-[#151D28]"
              >
                <div className="flex flex-col gap-4">
                  <div className="flex items-center justify-between">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-800 bg-[#0B0F14]">
                      <Icon className={`h-5 w-5 ${mod.accent}`} />
                    </div>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${mod.badge}`}
                    >
                      {mod.status}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <h2 className="text-lg font-medium text-white">
                      {mod.title}
                    </h2>
                    <p className="text-sm leading-relaxed text-slate-400">
                      {mod.description}
                    </p>
                  </div>
                </div>

                <div className="mt-6 flex items-center justify-between border-t border-slate-800/80 pt-4 text-xs font-mono text-slate-400 group-hover:text-slate-200">
                  <span>{mod.href}</span>
                  <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </div>
              </Link>
            );
          })}
        </section>

        <footer className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800/80 bg-[#111720]/60 px-5 py-4 text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            <span>Health endpoint ready</span>
          </div>
          <Link
            href="/api/health"
            className="inline-flex items-center gap-1 font-mono text-slate-300 transition hover:text-white"
          >
            <span>GET /api/health</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </footer>
      </div>
    </main>
  );
}
