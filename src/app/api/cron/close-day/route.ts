import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { deliverPendingAlerts, getOwnerChatId, sendDailyReport } from "@/lib/alerts-telegram";
import { errorJson, hasCronSecret, unauthorized } from "@/lib/api-auth";
import { todayKH } from "@/lib/format";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Vercel Cron — រៀងរាល់ថ្ងៃម៉ោង ២២:០០ (ភ្នំពេញ) [vercel.json: "0 15 * * *" UTC]
 * 1) close_day(ថ្ងៃនេះ) → រត់ក្បួនទាំងអស់ + បង្កើត alerts
 * 2) ផ្ញើ alerts ដែលនៅសល់
 * 3) ផ្ញើរបាយការណ៍ប្រចាំថ្ងៃ + CSV ស្តុកបាត់
 */
export async function GET(req: NextRequest) {
  if (!hasCronSecret(req)) return unauthorized();
  const date = req.nextUrl.searchParams.get("date") ?? todayKH();
  try {
    const admin = createAdminClient();
    const { error: closeError } = await admin.rpc("close_day", { p_date: date });
    const delivered = await deliverPendingAlerts(admin);
    const chatId = await getOwnerChatId(admin);
    const totals = chatId ? await sendDailyReport(admin, date, chatId) : null;
    return NextResponse.json({
      ok: !closeError,
      date,
      closeError: closeError?.message ?? null,
      delivered,
      report: totals ?? "telegram_chat_id មិនទាន់កំណត់",
    });
  } catch (e) {
    return errorJson(e);
  }
}
