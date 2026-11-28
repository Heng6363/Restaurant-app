import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { errorJson, requireOwnerApi } from "@/lib/api-auth";
import { getBotUsername } from "@/lib/telegram";

export const dynamic = "force-dynamic";

/** ម្ចាស់ហាង: បង្កើត link មួយដង t.me/<bot>?start=<code> (សុពលភាព ១៥ នាទី) */
export async function POST() {
  const { response } = await requireOwnerApi();
  if (response) return response;
  try {
    const supabase = await createClient();
    const { data: code, error } = await supabase.rpc("create_telegram_link_code");
    if (error) throw new Error(error.message);
    const username = await getBotUsername();
    return NextResponse.json({ ok: true, url: `https://t.me/${username}?start=${code}`, username });
  } catch (e) {
    return errorJson(e);
  }
}
