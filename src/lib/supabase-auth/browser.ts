"use client";

import { createBrowserClient } from "@supabase/ssr";

// Supabase Auth in the browser (ADR 0094 spike). Uses PKCE, so an email link returns a one-time code
// that the server exchanges for the session cookies.
export function createSupabaseBrowserAuthClient() {
  return createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "", process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "");
}
