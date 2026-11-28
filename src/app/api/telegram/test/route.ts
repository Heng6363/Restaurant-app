import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { deliverPendingAlerts, getOwnerChatId, sendDailyReport } from "@/lib/alerts-telegram";
import { errorJson, requireOwnerApi } from "@/lib/api-auth";
import { todayKH } from "@/lib/format";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** ម្ចាស់ហាង: ផ្ញើរបាយការណ៍ថ្ងៃនេះ + alerts ដែលនៅសល់ (សាកល្បងការភ្ជាប់) */
export async function POST() {
  const { response } = await requireOwnerApi();
  if (response) return response;
  try {
    const admin = createAdminClient();
    const chatId = await getOwnerChatId(admin);
    if (!chatId) return errorJson(new Error("មិនទាន់ភ្ជាប់ Telegram"), 400);
    await sendDailyReport(admin, todayKH(), chatId);
    const delivered = await deliverPendingAlerts(admin);
    return NextResponse.json({ ok: true, delivered });
  } catch (e) {
    return errorJson(e);
  }
}
