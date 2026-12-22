import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getClientEnv } from "@/lib/env.client";

let cachedBrowserClient: SupabaseClient | null = null;

export function getSupabaseBrowserClient(): SupabaseClient {
  if (cachedBrowserClient) {
    return cachedBrowserClient;
  }

  const env = getClientEnv();

  if (!env.NEXT_PUBLIC_SUPABASE_URL) {
    throw new Error(
      'Missing required client environment variable "NEXT_PUBLIC_SUPABASE_URL". Set it in .env.local (see .env.example for reference).'
    );
  }

  if (!env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    throw new Error(
      'Missing required client environment variable "NEXT_PUBLIC_SUPABASE_ANON_KEY". Set it in .env.local (see .env.example for reference).'
    );
  }

  cachedBrowserClient = createClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );

  return cachedBrowserClient;
}
