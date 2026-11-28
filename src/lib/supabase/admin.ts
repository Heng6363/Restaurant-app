import { createClient } from "@supabase/supabase-js";

/**
 * Supabase client ដែលប្រើ service_role key — រំលង RLS។
 * ⚠️ ប្រើតែក្នុង API route / server ប៉ុណ្ណោះ (កុំ import ពី Client Component)។
 */
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("ខ្វះ NEXT_PUBLIC_SUPABASE_URL ឬ SUPABASE_SERVICE_ROLE_KEY");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export type AdminClient = ReturnType<typeof createAdminClient>;
