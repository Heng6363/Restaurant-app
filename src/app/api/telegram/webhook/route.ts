import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getOwnerChatId, sendDailyReport } from "@/lib/alerts-telegram";
import { esc, sendMessage } from "@/lib/telegram";
import { todayKH } from "@/lib/format";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

interface TgUpdate {
  message?: { text?: string; chat: { id: number; type: string }; from?: { first_name?: string } };
}

const HELP = [
  "🤖 <b>Bot គ្រប់គ្រងហាង</b>",
  "",
  "/report — របាយការណ៍ថ្ងៃនេះ (សម្រាប់ម្ចាស់ហាង)",
  "/id — មើល Chat ID",
  "",
  "ដើម្បីទទួលការព្រមាន: ចូលកម្មវិធី → ការកំណត់ → Telegram → «ភ្ជាប់ Telegram របស់ខ្ញុំ»",
].join("\n");

/**
 * Telegram webhook — Telegram ផ្ញើ secret ក្នុង header
 * X-Telegram-Bot-Api-Secret-Token (កំណត់ពេល setWebhook)។
 */
export async function POST(req: NextRequest) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!secret || req.headers.get("x-telegram-bot-api-secret-token") !== secret) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  const update = (await req.json().catch(() => null)) as TgUpdate | null;
  const msg = update?.message;
  if (!msg?.text) return NextResponse.json({ ok: true });

  const chatId = String(msg.chat.id);
  const [rawCmd, arg] = msg.text.trim().split(/\s+/, 2);
  const cmd = rawCmd.split("@")[0].toLowerCase();

  try {
    const admin = createAdminClient();

    if (cmd === "/start" && arg) {
      const { data, error } = await admin.rpc("consume_telegram_link_code", { p_code: arg, p_chat_id: chatId });
      if (error) throw new Error(error.message);
      await sendMessage(
        chatId,
        data
          ? `✅ <b>បានភ្ជាប់ដោយជោគជ័យ!</b>\nChat នេះនឹងទទួលការព្រមាន និងរបាយការណ៍ប្រចាំថ្ងៃ (ម៉ោង ២២:០០)។\n\nសាកល្បង: /report`
          : "❌ Link ផុតកំណត់ ឬបានប្រើរួចហើយ។ សូមចុច «ភ្ជាប់ Telegram» ក្នុងកម្មវិធីម្តងទៀត (មានសុពលភាព ១៥ នាទី)។",
      );
    } else if (cmd === "/start" || cmd === "/help") {
      await sendMessage(chatId, HELP);
    } else if (cmd === "/id") {
      await sendMessage(chatId, `Chat ID: <code>${esc(chatId)}</code>`);
    } else if (cmd === "/report") {
      const owner = await getOwnerChatId(admin);
      if (owner !== chatId) {
        await sendMessage(chatId, "⛔ មានតែ Chat របស់ម្ចាស់ហាងទេដែលអាចមើលរបាយការណ៍បាន។");
      } else {
        await sendDailyReport(admin, todayKH(), chatId);
      }
    } else {
      await sendMessage(chatId, HELP);
    }
  } catch (e) {
    console.error("telegram webhook error", e);
  }

  // ឆ្លើយ 200 ជានិច្ច ដើម្បីកុំឱ្យ Telegram ផ្ញើម្តងហើយម្តងទៀត
  return NextResponse.json({ ok: true });
}
