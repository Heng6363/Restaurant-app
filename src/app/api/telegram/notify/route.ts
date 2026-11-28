import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { deliverPendingAlerts } from "@/lib/alerts-telegram";
import { errorJson, hasCronSecret, unauthorized } from "@/lib/api-auth";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * ហៅដោយ Supabase Database Webhook ពេលមាន alert ថ្មី (INSERT on public.alerts)
 * → ផ្ញើទៅ Telegram ម្ចាស់ហាងភ្លាមៗ។ Body របស់ webhook មិនត្រូវបានប្រើ —
 * យើងអានជួរដែលមិនទាន់ផ្ញើពី Database វិញ (សុវត្ថិភាព និងមិនស្ទួន)។
 */
async function handle(req: NextRequest) {
  if (!hasCronSecret(req)) return unauthorized();
  try {
    const result = await deliverPendingAlerts(createAdminClient());
    return NextResponse.json({ ok: true, ...result });
  } catch (e) {
    return errorJson(e);
  }
}

export const POST = handle;
export const GET = handle;
