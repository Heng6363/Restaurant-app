import type { AdminClient } from "@/lib/supabase/admin";
import { appUrl, esc, sendDocument, sendMessage, sleep } from "@/lib/telegram";
import { varianceCsv } from "@/lib/variance-csv";
import { formatDateKH, formatKHR, formatPct, formatQty, kh, num } from "@/lib/format";
import type { AppSettings, Category, VarianceRow } from "@/types/app";

interface AlertRecord {
  id: string;
  type: string;
  severity: "info" | "warning" | "critical";
  title: string;
  message: string;
  alert_date: string;
  ref_table: string | null;
  ref_id: string | null;
  payload: Record<string, unknown> | null;
}

const ICON = { critical: "🚨", warning: "⚠️", info: "ℹ️" } as const;

function linkFor(a: AlertRecord): string | null {
  const base = appUrl();
  if (!base) return null;
  if (a.ref_table === "purchase_orders" && a.ref_id) return `${base}/purchases/${a.ref_id}`;
  if (a.type === "stock_variance") return `${base}/stock/variance?d=${a.alert_date}`;
  if (a.type === "batch_overcook") return `${base}/production`;
  return `${base}/dashboard`;
}

/** បំប្លែង alert មួយទៅជាសារ Telegram (HTML) */
export function formatAlert(a: AlertRecord): string {
  const lines = [`${ICON[a.severity] ?? "🔔"} <b>${esc(a.title)}</b>`, esc(a.message)];

  const items = a.payload?.items;
  if (a.type === "stock_variance" && Array.isArray(items)) {
    lines.push("");
    for (const it of items.slice(0, 12) as Record<string, unknown>[]) {
      lines.push(
        `• ${esc(it.name)}: ត្រូវសល់ ${formatQty(it.expected)} → រាប់បាន ${formatQty(it.counted)} ` +
          `(បាត់ ${formatPct(it.pct)}) = <b>${formatKHR(it.loss)}</b>`,
      );
    }
    if (items.length > 12) lines.push(`… និង ${kh(items.length - 12)} មុខទៀត`);
  }

  lines.push("", `📅 ${formatDateKH(a.alert_date)}`);
  const link = linkFor(a);
  if (link) lines.push(`<a href="${esc(link)}">👉 បើកមើលក្នុងកម្មវិធី</a>`);
  return lines.join("\n");
}

export async function getOwnerChatId(admin: AdminClient): Promise<string | null> {
  const { data } = await admin.from("app_settings").select("telegram_chat_id").eq("id", 1).maybeSingle();
  return (data?.telegram_chat_id as string | null) || null;
}

/**
 * ផ្ញើ alerts ដែលមិនទាន់ផ្ញើ ទៅ Telegram ម្ចាស់ហាង។
 * claim_pending_alerts lock ជួរ ដូច្នេះហៅច្រើនដងព្រមគ្នាក៏មិនផ្ញើស្ទួន។
 */
export async function deliverPendingAlerts(admin: AdminClient) {
  const chatId = await getOwnerChatId(admin);
  if (!chatId) return { sent: 0, failed: 0, skipped: "telegram_chat_id មិនទាន់កំណត់" };

  const { data, error } = await admin.rpc("claim_pending_alerts", { p_limit: 20 });
  if (error) throw new Error(error.message);

  let sent = 0;
  let failed = 0;
  for (const a of (data ?? []) as AlertRecord[]) {
    try {
      await sendMessage(chatId, formatAlert(a));
      await admin.from("alerts").update({ telegram_sent_at: new Date().toISOString(), telegram_error: null }).eq("id", a.id);
      sent++;
    } catch (e) {
      // ដោះ claim ដើម្បីឱ្យព្យាយាមម្តងទៀតលើកក្រោយ (អតិបរមា ៥ ដង)
      await admin
        .from("alerts")
        .update({ telegram_error: String((e as Error).message).slice(0, 500), telegram_claimed_at: null })
        .eq("id", a.id);
      failed++;
    }
    await sleep(400); // គោរព rate limit របស់ Telegram (~1 សារ/វិនាទី ក្នុង chat មួយ)
  }
  return { sent, failed };
}

/* ======================= Daily report ======================= */

const mark = (pct: number | null, cap: number) => (pct === null ? "➖" : pct > cap ? "🔴" : "✅");

/** របាយការណ៍ប្រចាំថ្ងៃ (មិនបិទថ្ងៃ — គ្រាន់តែអាន) */
export async function buildDailyReport(admin: AdminClient, date: string) {
  const [settingsRes, revRes, spendRes, pendingRes, alertsRes, varRes, closureRes] = await Promise.all([
    admin.from("app_settings").select("*").eq("id", 1).single(),
    admin.from("v_daily_revenue").select("revenue_khr, items_sold").eq("sale_date", date).maybeSingle(),
    admin.from("v_daily_purchase_by_category").select("category, spend_khr").eq("po_date", date),
    admin.from("purchase_orders").select("id", { count: "exact", head: true }).in("status", ["received", "on_hold"]),
    admin.from("alerts").select("severity").eq("alert_date", date),
    admin.rpc("stock_variance_report", { p_date: date }),
    admin.from("day_closures").select("close_date").eq("close_date", date).maybeSingle(),
  ]);

  const s = settingsRes.data as AppSettings;
  const revenue = num(revRes.data?.revenue_khr);
  const itemsSold = num(revRes.data?.items_sold);
  let veg = 0;
  let spice = 0;
  let food = 0;
  for (const r of (spendRes.data ?? []) as { category: Category; spend_khr: number }[]) {
    const v = num(r.spend_khr);
    if (r.category === "vegetable") veg += v;
    if (r.category === "spice_oil_sauce") spice += v;
    if (r.category !== "other") food += v;
  }
  const pct = (v: number) => (revenue > 0 ? (v / revenue) * 100 : null);
  const vegPct = pct(veg);
  const spicePct = pct(spice);
  const foodPct = pct(food);

  const variance = (varRes.data ?? []) as VarianceRow[];
  const counted = variance.filter((r) => r.counted_qty !== null);
  const breaches = variance.filter((r) => r.is_breach);
  const loss = breaches.reduce((a, r) => a + num(r.loss_khr), 0);

  const alerts = (alertsRes.data ?? []) as { severity: string }[];
  const critical = alerts.filter((a) => a.severity === "critical").length;
  const base = appUrl();

  const lines = [
    `📊 <b>របាយការណ៍ប្រចាំថ្ងៃ</b>`,
    `${esc(s.shop_name)} · ${formatDateKH(date, true)}`,
    "",
    `💰 ចំណូល: <b>${formatKHR(revenue)}</b> (${kh(itemsSold)} ចាន/កែវ)`,
    `🛒 ទិញចូល (អនុម័ត): <b>${formatKHR(food)}</b>`,
    `${mark(foodPct, num(s.food_cost_cap_pct))} Food cost: <b>${formatPct(foodPct)}</b> (≤${formatPct(s.food_cost_cap_pct, 0)})`,
    `${mark(vegPct, num(s.vegetable_cap_pct))} បន្លែ: ${formatPct(vegPct)} (≤${formatPct(s.vegetable_cap_pct, 0)})`,
    `${mark(spicePct, num(s.spice_cap_pct))} គ្រឿងទេស/ប្រេង/ទឹកត្រី: ${formatPct(spicePct)} (≤${formatPct(s.spice_cap_pct, 0)})`,
    "",
    `📦 ស្តុក: រាប់ ${kh(counted.length)}/${kh(variance.length)} មុខ` +
      (counted.length
        ? ` · បាត់លើស ${formatPct(s.variance_threshold_pct, 0)}: ${kh(breaches.length)} មុខ` +
          (loss > 0 ? ` · ខាត <b>${formatKHR(loss)}</b>` : "")
        : " ⚠️ មិនទាន់រាប់"),
    `⏳ វិក្កយបត្ររង់ចាំអនុម័ត: ${kh(pendingRes.count ?? 0)}`,
    `🔔 ការព្រមានថ្ងៃនេះ: ${kh(alerts.length)}${critical ? ` (🚨 ${kh(critical)})` : ""}`,
    closureRes.data ? "🔒 បានបិទថ្ងៃ" : "🔓 មិនទាន់បិទថ្ងៃ",
  ];
  if (base) lines.push("", `<a href="${esc(base)}/dashboard">👉 បើកផ្ទាំងសង្ខេប</a>`);

  return {
    text: lines.join("\n"),
    breachCsv: breaches.length ? varianceCsv(breaches) : null,
    totals: { revenue, food, foodPct, loss, breaches: breaches.length },
  };
}

/** ផ្ញើរបាយការណ៍ (+ CSV បើមានស្តុកបាត់) */
export async function sendDailyReport(admin: AdminClient, date: string, chatId: string) {
  const report = await buildDailyReport(admin, date);
  await sendMessage(chatId, report.text);
  if (report.breachCsv) {
    await sleep(400);
    await sendDocument(chatId, `stock-variance-${date}.csv`, report.breachCsv, "📎 បញ្ជីស្តុកបាត់លើសកម្រិត (បើកក្នុង Excel បាន)");
  }
  return report.totals;
}
