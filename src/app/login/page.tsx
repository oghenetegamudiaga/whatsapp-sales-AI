import { sanitizeRedirectPath } from "@/lib/utils/staffAuth";
import { LoginForm } from "@/app/login/LoginForm";

export const dynamic = "force-dynamic";

interface LoginPageProps {
  searchParams: Promise<{ next?: string | string[] }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const rawNext = Array.isArray(params.next) ? params.next[0] : params.next;
  const redirectTo = sanitizeRedirectPath(rawNext ?? null);

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#0B0F14] px-4 py-12 text-slate-100">
      <LoginForm redirectTo={redirectTo} />
    </main>
  );
}
