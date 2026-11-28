// Telegram Bot API (https://core.telegram.org/bots/api) — server only

const API = "https://api.telegram.org";
const MAX_LEN = 4000; // Telegram កំណត់ 4096 តួអក្សរ

function token() {
  const t = process.env.TELEGRAM_BOT_TOKEN;
  if (!t) throw new Error("TELEGRAM_BOT_TOKEN មិនទាន់កំណត់");
  return t;
}

type TgResponse<T> = { ok: boolean; result?: T; description?: string; parameters?: { retry_after?: number } };

async function parse<T>(res: Response): Promise<T> {
  const json = (await res.json().catch(() => null)) as TgResponse<T> | null;
  if (!json?.ok) {
    const retry = json?.parameters?.retry_after;
    throw new Error((json?.description ?? `Telegram HTTP ${res.status}`) + (retry ? ` (retry after ${retry}s)` : ""));
  }
  return json.result as T;
}

export async function tg<T = unknown>(method: string, body: Record<string, unknown>): Promise<T> {
  const res = await fetch(`${API}/bot${token()}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  return parse<T>(res);
}

/** Escape សម្រាប់ parse_mode HTML */
export function esc(v: unknown): string {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function sendMessage(chatId: string | number, html: string, extra: Record<string, unknown> = {}) {
  const text = html.length > MAX_LEN ? html.slice(0, MAX_LEN) + "\n…" : html;
  return tg("sendMessage", {
    chat_id: chatId,
    text,
    parse_mode: "HTML",
    link_preview_options: { is_disabled: true },
    ...extra,
  });
}

/** ផ្ញើឯកសារ (ឧ. CSV) */
export async function sendDocument(chatId: string | number, filename: string, content: string, caption?: string) {
  const form = new FormData();
  form.append("chat_id", String(chatId));
  form.append("document", new Blob([content], { type: "text/csv;charset=utf-8" }), filename);
  if (caption) {
    form.append("caption", caption);
    form.append("parse_mode", "HTML");
  }
  const res = await fetch(`${API}/bot${token()}/sendDocument`, { method: "POST", body: form, cache: "no-store" });
  return parse(res);
}

export async function getBotUsername(): Promise<string> {
  const me = await tg<{ username: string }>("getMe", {});
  return me.username;
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** URL សាធារណៈនៃកម្មវិធី (សម្រាប់ link ក្នុងសារ) */
export function appUrl(): string | undefined {
  const explicit = process.env.NEXT_PUBLIC_APP_URL;
  if (explicit) return explicit.replace(/\/$/, "");
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return vercel ? `https://${vercel}` : undefined;
}
