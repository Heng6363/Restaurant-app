import { NextResponse, type NextRequest } from "next/server";
import { errorJson, requireOwnerApi } from "@/lib/api-auth";
import { appUrl, getBotUsername, tg } from "@/lib/telegram";

export const dynamic = "force-dynamic";

/** ម្ចាស់ហាង: ចុះឈ្មោះ Webhook + Commands ទៅ Telegram (ធ្វើម្តងបន្ទាប់ពី deploy) */
export async function POST(req: NextRequest) {
  const { response } = await requireOwnerApi();
  if (response) return response;

  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!secret) return errorJson(new Error("TELEGRAM_WEBHOOK_SECRET មិនទាន់កំណត់ក្នុង Vercel"), 400);

  const base = appUrl() ?? req.nextUrl.origin;
  if (!base.startsWith("https://")) {
    return errorJson(new Error(`Telegram ត្រូវការ HTTPS — URL បច្ចុប្បន្ន: ${base}`), 400);
  }

  try {
    const url = `${base}/api/telegram/webhook`;
    await tg("setWebhook", {
      url,
      secret_token: secret,
      allowed_updates: ["message"],
      drop_pending_updates: true,
    });
    await tg("setMyCommands", {
      commands: [
        { command: "report", description: "របាយការណ៍ថ្ងៃនេះ" },
        { command: "id", description: "មើល Chat ID" },
        { command: "help", description: "ជំនួយ" },
      ],
    });
    const username = await getBotUsername();
    return NextResponse.json({ ok: true, url, username });
  } catch (e) {
    return errorJson(e);
  }
}
