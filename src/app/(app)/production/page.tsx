import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, CardTitle, EmptyState, Notice, PageHeader, cn } from "@/components/ui";
import { SalesEntry } from "@/components/production/SalesEntry";
import { BatchEntry } from "@/components/production/BatchEntry";
import { UNIT_KM, formatDateKH, formatKHR, formatPct, formatQty, kh, num, todayKH } from "@/lib/format";
import type { BatchCheckRow, BatchRecipe, MenuItem, Unit } from "@/types/app";

export const metadata = { title: "ការលក់ & រូបមន្តឆ្នាំង" };
export const dynamic = "force-dynamic";

interface PotDetail extends BatchRecipe {
  batch_recipe_items: { qty_per_batch: number; ingredients: { name_km: string; unit: Unit } | null }[];
  menu_item_batches: { menu_items: { name_km: string } | null }[];
}

export default async function ProductionPage() {
  const profile = await requireRole();
  const supabase = await createClient();
  const today = todayKH();
  const canSell = profile.role === "receiver" || profile.role === "owner";
  const canCook = profile.role === "kitchen" || profile.role === "owner";

  const [menuRes, potsRes, salesRes, cooksRes, closureRes, checkRes, settingsRes] = await Promise.all([
    supabase.from("menu_items").select("id, code, name_km, kind, price_khr").eq("is_active", true).order("sort_order"),
    supabase
      .from("batch_recipes")
      .select(
        "id, code, name_km, yield_servings, batch_recipe_items(qty_per_batch, ingredients(name_km, unit)), menu_item_batches(menu_items(name_km))",
      )
      .eq("is_active", true)
      .order("yield_servings"),
    supabase.from("daily_sales").select("menu_item_id, qty_sold").eq("sale_date", today),
    supabase.from("batch_cooks").select("batch_recipe_id, batches").eq("cook_date", today),
    supabase.from("day_closures").select("close_date").eq("close_date", today).maybeSingle(),
    canCook ? supabase.rpc("batch_check", { p_date: today }) : Promise.resolve({ data: [] }),
    supabase.from("app_settings").select("batch_overcook_pct").eq("id", 1).maybeSingle(),
  ]);

  const menu = (menuRes.data ?? []) as MenuItem[];
  const pots = (potsRes.data ?? []) as unknown as PotDetail[];
  const sold: Record<string, number> = {};
  for (const s of (salesRes.data ?? []) as { menu_item_id: string; qty_sold: number }[])
    sold[s.menu_item_id] = (sold[s.menu_item_id] ?? 0) + num(s.qty_sold);
  const cooked: Record<string, number> = {};
  for (const c of (cooksRes.data ?? []) as { batch_recipe_id: string; batches: number }[])
    cooked[c.batch_recipe_id] = (cooked[c.batch_recipe_id] ?? 0) + num(c.batches);
  const closed = !!closureRes.data && profile.role !== "owner";
  const checks = (checkRes.data ?? []) as BatchCheckRow[];
  const overcookCap = num(settingsRes.data?.batch_overcook_pct ?? 25);

  const totalSold = menu.reduce((a, m) => a + (sold[m.id] ?? 0), 0);
  const revenue = menu.reduce((a, m) => a + (sold[m.id] ?? 0) * m.price_khr, 0);

  return (
    <div className="space-y-5">
      <PageHeader
        title="ការលក់ & រូបមន្តឆ្នាំង"
        subtitle={`${formatDateKH(today, true)} · លក់ ${kh(totalSold)} ចាន/កែវ · ${formatKHR(revenue)}`}
      />
      {closed && <Notice tone="success">ថ្ងៃនេះត្រូវបានបិទរួចហើយ — មិនអាចបញ្ចូលបន្ថែមបានទេ។</Notice>}

      <div className="grid gap-5 lg:grid-cols-2">
        {canSell ? (
          <SalesEntry menu={menu} sold={sold} disabled={closed} />
        ) : (
          <Card>
            <CardTitle>ការលក់ថ្ងៃនេះ</CardTitle>
            <ul className="divide-y divide-stone-100 text-sm">
              {menu.map((m) => (
                <li key={m.id} className="flex justify-between py-2">
                  <span>{m.name_km}</span>
                  <b className="tabular">{kh(sold[m.id] ?? 0)}</b>
                </li>
              ))}
            </ul>
          </Card>
        )}

        <div className="space-y-5">
          {canCook ? (
            <BatchEntry pots={pots} cooked={cooked} disabled={closed} />
          ) : (
            <Card>
              <CardTitle>ឆ្នាំងថ្ងៃនេះ</CardTitle>
              <ul className="divide-y divide-stone-100 text-sm">
                {pots.map((p) => (
                  <li key={p.id} className="flex justify-between py-2">
                    <span>{p.name_km}</span>
                    <b className="tabular">{kh(cooked[p.id] ?? 0)} ឆ្នាំង</b>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {canCook && (
            <Card>
              <CardTitle sub={`ព្រមានបើ ចានពីឆ្នាំង លើសចានលក់ > ${formatPct(overcookCap, 0)}`}>ពិនិត្យឆ្នាំង vs ចានលក់</CardTitle>
              {checks.some((c) => num(c.batches_cooked) > 0) ? (
                <div className="space-y-3">
                  {checks.map((c) => {
                    const cap = num(c.capacity_servings);
                    const soldQ = num(c.servings_sold);
                    const pct = cap > 0 ? Math.min(soldQ / cap, 1) * 100 : 0;
                    return (
                      <div key={c.batch_recipe_id}>
                        <div className="mb-1 flex items-center justify-between gap-2 text-sm">
                          <span className="font-medium">{c.name_km}</span>
                          {num(c.batches_cooked) === 0 ? (
                            <Badge>មិនទាន់ស្ល</Badge>
                          ) : c.is_overcook ? (
                            <Badge tone="red">
                              <AlertTriangle className="h-3 w-3" /> ស្លលើស {c.over_pct != null ? formatPct(c.over_pct) : ""}
                            </Badge>
                          ) : (
                            <Badge tone="green">
                              <CheckCircle2 className="h-3 w-3" /> សមស្រប
                            </Badge>
                          )}
                        </div>
                        <div className="h-2.5 overflow-hidden rounded-full bg-stone-100">
                          <div
                            className={cn("h-full rounded-full", c.is_overcook ? "bg-rose-400" : "bg-emerald-500")}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <p className="mt-1 text-xs text-stone-500">
                          លក់ {kh(soldQ)} / {kh(cap)} ចាន ({kh(num(c.batches_cooked))} ឆ្នាំង) · ត្រូវការ {kh(num(c.batches_needed))} ឆ្នាំង
                        </p>
                      </div>
                    );
                  })}
                  <p className="text-xs text-stone-500">* ការព្រមានផ្លូវការត្រូវបានបង្កើតពេលបិទថ្ងៃ (បន្ទាប់ពីបញ្ចូលការលក់គ្រប់)</p>
                </div>
              ) : (
                <EmptyState title="មិនទាន់កត់ត្រាឆ្នាំងថ្ងៃនេះ" />
              )}
            </Card>
          )}
        </div>
      </div>

      <Card>
        <CardTitle sub="ស្តង់ដារសម្រាប់កាត់ស្តុក (ម្ចាស់កែបានក្នុង Database)">រូបមន្តឆ្នាំង (Batch Sub-Recipes)</CardTitle>
        {pots.length ? (
          <div className="grid gap-3 md:grid-cols-3">
            {pots.map((p) => (
              <details key={p.id} className="group rounded-xl bg-stone-50 p-3 ring-1 ring-stone-200" open>
                <summary className="flex cursor-pointer list-none items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold">{p.name_km}</p>
                    <p className="text-xs text-stone-500">
                      ១ ឆ្នាំង ≈ {kh(p.yield_servings)} ចាន ·{" "}
                      {p.menu_item_batches.map((m) => m.menu_items?.name_km).filter(Boolean).join(", ")}
                    </p>
                  </div>
                  <span className="text-xs text-stone-400 group-open:rotate-180">▾</span>
                </summary>
                <ul className="mt-2 space-y-0.5 text-sm">
                  {p.batch_recipe_items.map((it, idx) => (
                    <li key={idx} className="flex justify-between">
                      <span className="text-stone-600">{it.ingredients?.name_km}</span>
                      <span className="tabular">
                        {formatQty(it.qty_per_batch, 3)} {it.ingredients ? UNIT_KM[it.ingredients.unit] : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              </details>
            ))}
          </div>
        ) : (
          <EmptyState title="មិនទាន់មានរូបមន្តឆ្នាំង" />
        )}
      </Card>
    </div>
  );
}
