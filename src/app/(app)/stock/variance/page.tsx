import Link from "next/link";
import { AlertTriangle, ChevronLeft, ChevronRight } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, CardTitle, EmptyState, LinkButton, Notice, PageHeader, Stat, cn } from "@/components/ui";
import { ExportButtons } from "@/components/stock/ExportButtons";
import { CloseDayButton } from "@/components/stock/CloseDayButton";
import { UNIT_KM, addDays, formatDateKH, formatKHR, formatPct, formatQty, isISODate, kh, num, todayKH } from "@/lib/format";
import type { VarianceRow } from "@/types/app";

export const metadata = { title: "ភាពលម្អៀងស្តុក" };
export const dynamic = "force-dynamic";

export default async function VariancePage({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  await requireRole("owner");
  const { d } = await searchParams;
  const today = todayKH();
  const date = isISODate(d) && d <= today ? d : today;

  const supabase = await createClient();
  const [varRes, closureRes, settingsRes] = await Promise.all([
    supabase.rpc("stock_variance", { p_date: date }),
    supabase.from("day_closures").select("close_date, closed_at, summary").eq("close_date", date).maybeSingle(),
    supabase.from("app_settings").select("variance_threshold_pct").eq("id", 1).maybeSingle(),
  ]);

  const threshold = num(settingsRes.data?.variance_threshold_pct ?? 5);
  const rows = ((varRes.data ?? []) as VarianceRow[]).slice().sort((a, b) => {
    if (a.is_breach !== b.is_breach) return a.is_breach ? -1 : 1;
    return num(b.loss_khr) - num(a.loss_khr);
  });
  const countedRows = rows.filter((r) => r.counted_qty !== null);
  const breaches = rows.filter((r) => r.is_breach);
  const totalLoss = breaches.reduce((s, r) => s + num(r.loss_khr), 0);
  const allLoss = countedRows.reduce((s, r) => s + num(r.loss_khr), 0);
  const closed = !!closureRes.data;

  return (
    <div className="space-y-5">
      <PageHeader
        title="រាប់ស្តុក & ភាពលម្អៀង"
        subtitle="ស្តុកត្រូវសល់ = ដើមគ្រា + ទិញចូល(អនុម័ត) − ប្រើតាម BOM (ចាន + ឆ្នាំង)"
        action={
          <>
            <LinkButton href="/stock/count" variant="secondary">
              រាប់ស្តុក
            </LinkButton>
            <ExportButtons rows={rows} date={date} />
          </>
        }
      />

      <div className="flex items-center justify-between gap-2 rounded-2xl bg-white p-2 ring-1 ring-stone-200">
        <Link href={`/stock/variance?d=${addDays(date, -1)}`} className="grid h-10 w-10 place-items-center rounded-xl hover:bg-stone-100" aria-label="ថ្ងៃមុន">
          <ChevronLeft className="h-5 w-5" />
        </Link>
        <div className="text-center">
          <p className="font-semibold">{formatDateKH(date, true)}</p>
          <p className="text-xs text-stone-500">{closed ? "បានបិទថ្ងៃ" : "មិនទាន់បិទថ្ងៃ"}</p>
        </div>
        {date < today ? (
          <Link href={`/stock/variance?d=${addDays(date, 1)}`} className="grid h-10 w-10 place-items-center rounded-xl hover:bg-stone-100" aria-label="ថ្ងៃបន្ទាប់">
            <ChevronRight className="h-5 w-5" />
          </Link>
        ) : (
          <span className="w-10" />
        )}
      </div>

      {varRes.error && <Notice tone="error">{varRes.error.message}</Notice>}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="បានរាប់" value={`${kh(countedRows.length)}/${kh(rows.length)}`} sub="មុខទំនិញ" />
        <Stat label={`បាត់លើស ${formatPct(threshold, 0)}`} value={kh(breaches.length)} tone={breaches.length ? "red" : "green"} sub="មុខទំនិញ" />
        <Stat label="ខាតបង់ (លើសកម្រិត)" value={formatKHR(totalLoss)} tone={totalLoss > 0 ? "red" : "neutral"} />
        <Stat label="ខាតបង់សរុប (គ្រប់មុខ)" value={formatKHR(allLoss)} tone={allLoss > 0 ? "amber" : "neutral"} />
      </div>

      {breaches.length > 0 && (
        <Notice tone="error">
          <b>{kh(breaches.length)}</b> មុខ បាត់លើស {formatPct(threshold, 0)} — ខាតបង់ប៉ាន់ស្មាន <b>{formatKHR(totalLoss)}</b>។{" "}
          {closed ? "ការព្រមានត្រូវបានបង្កើតរួច (នឹងផ្ញើ Telegram នៅ Phase 3)។" : "ចុច «បិទថ្ងៃ» ដើម្បីបង្កើតការព្រមាន។"}
        </Notice>
      )}

      <Card className="p-0 md:p-0">
        {rows.length === 0 ? (
          <div className="p-4">
            <EmptyState title="គ្មានទិន្នន័យ" />
          </div>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-sm">
                <thead className="bg-stone-50 text-xs text-stone-500">
                  <tr>
                    {["មុខទំនិញ", "ដើមគ្រា", "ទិញចូល", "ប្រើ(ចាន)", "ប្រើ(ឆ្នាំង)", "ត្រូវសល់", "រាប់បាន", "លម្អៀង", "បាត់", "ខាតបង់"].map((h, i) => (
                      <th key={h} className={cn("whitespace-nowrap px-3 py-2.5 font-medium", i === 0 ? "text-left" : "text-right")}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="tabular divide-y divide-stone-100">
                  {rows.map((r) => (
                    <tr key={r.ingredient_id} className={cn(r.is_breach && "bg-rose-50/60", r.counted_qty === null && "text-stone-400")}>
                      <td className="px-3 py-2">
                        <span className="font-medium text-stone-800">{r.name_km}</span>{" "}
                        <span className="text-xs text-stone-400">{UNIT_KM[r.unit]}</span>
                      </td>
                      <td className="px-3 py-2 text-right">{formatQty(r.opening_qty)}</td>
                      <td className="px-3 py-2 text-right">{formatQty(r.purchased_qty)}</td>
                      <td className="px-3 py-2 text-right">{formatQty(r.used_dish_qty)}</td>
                      <td className="px-3 py-2 text-right">{formatQty(r.used_batch_qty)}</td>
                      <td className="px-3 py-2 text-right font-semibold">{formatQty(r.expected_qty)}</td>
                      <td className="px-3 py-2 text-right font-semibold">{r.counted_qty === null ? "មិនទាន់រាប់" : formatQty(r.counted_qty)}</td>
                      <td className={cn("px-3 py-2 text-right", num(r.variance_qty) < 0 ? "text-rose-600" : "text-emerald-700")}>
                        {r.variance_qty === null ? "—" : (num(r.variance_qty) > 0 ? "+" : "") + formatQty(r.variance_qty)}
                      </td>
                      <td className="px-3 py-2 text-right">
                        {r.shortage_pct === null ? "—" : r.is_breach ? <Badge tone="red">{formatPct(r.shortage_pct)}</Badge> : formatPct(r.shortage_pct)}
                      </td>
                      <td className={cn("px-3 py-2 text-right font-semibold", num(r.loss_khr) > 0 && "text-rose-600")}>
                        {num(r.loss_khr) > 0 ? formatKHR(r.loss_khr) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile cards */}
            <ul className="divide-y divide-stone-100 md:hidden">
              {rows.map((r) => (
                <li key={r.ingredient_id} className={cn("px-4 py-3", r.is_breach && "bg-rose-50/60")}>
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-medium">
                      {r.is_breach && <AlertTriangle className="mr-1 inline h-4 w-4 text-rose-600" />}
                      {r.name_km}
                    </p>
                    {r.counted_qty === null ? (
                      <Badge>មិនទាន់រាប់</Badge>
                    ) : r.shortage_pct !== null && num(r.shortage_pct) > 0 ? (
                      <Badge tone={r.is_breach ? "red" : "amber"}>បាត់ {formatPct(r.shortage_pct)}</Badge>
                    ) : (
                      <Badge tone="green">ត្រឹមត្រូវ</Badge>
                    )}
                  </div>
                  <div className="tabular mt-1 grid grid-cols-3 gap-1 text-xs text-stone-600">
                    <span>
                      ត្រូវសល់ <b className="text-stone-900">{formatQty(r.expected_qty)}</b>
                    </span>
                    <span>
                      រាប់បាន <b className="text-stone-900">{formatQty(r.counted_qty)}</b>
                    </span>
                    <span className="text-right">{UNIT_KM[r.unit]}</span>
                    <span>ដើម {formatQty(r.opening_qty)}</span>
                    <span>+ទិញ {formatQty(r.purchased_qty)}</span>
                    <span className="text-right">−ប្រើ {formatQty(num(r.used_dish_qty) + num(r.used_batch_qty))}</span>
                  </div>
                  {num(r.loss_khr) > 0 && <p className="tabular mt-1 text-right text-sm font-semibold text-rose-600">ខាត {formatKHR(r.loss_khr)}</p>}
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>

      <Card>
        <CardTitle sub="ពិនិត្យ Food cost, បន្លែ, គ្រឿងទេស, ឆ្នាំង និងស្តុក → បង្កើតការព្រមាន">
          {closed ? "គណនាឡើងវិញ" : "បិទថ្ងៃ"}
        </CardTitle>
        <CloseDayButton
          date={date}
          label={closed ? "គណនាឡើងវិញ" : "បិទថ្ងៃ & ពិនិត្យ"}
          confirmText={closed ? "គណនាការព្រមានឡើងវិញសម្រាប់ថ្ងៃនេះ?" : undefined}
        />
      </Card>
    </div>
  );
}
