import Link from "next/link";
import { AlertTriangle, Banknote, Boxes, ChefHat, ClipboardCheck, Receipt, ShoppingCart, Truck } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import {
  CATEGORY_COLOR,
  CATEGORY_KM,
  CATEGORY_ORDER,
  addDays,
  formatDateKH,
  formatDayShort,
  formatKHR,
  formatPct,
  kh,
  num,
  todayKH,
} from "@/lib/format";
import { Badge, Card, CardTitle, EmptyState, LinkButton, Notice, PageHeader, Stat } from "@/components/ui";
import { CategoryDoughnut, TrendChart } from "@/components/charts/Charts";
import { RatioMeter } from "@/components/dashboard/RatioMeter";
import { AlertList } from "@/components/dashboard/AlertList";
import { POCard, PO_LIST_SELECT, type POListRow } from "@/components/purchases/POCard";
import type { AlertRow, AppSettings, BatchCheckRow, Category, CostRatios, Profile } from "@/types/app";

export const metadata = { title: "ផ្ទាំងសង្ខេប" };
export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const profile = await requireRole();
  return profile.role === "owner" ? <OwnerDashboard /> : <StaffDashboard profile={profile} />;
}

/* ======================= OWNER ======================= */
async function OwnerDashboard() {
  const supabase = await createClient();
  const today = todayKH();
  const from = addDays(today, -6);

  const [settingsRes, ratiosRes, revRes, spendRes, pendingRes, alertsRes, batchRes, closureRes] = await Promise.all([
    supabase.from("app_settings").select("*").eq("id", 1).single(),
    supabase.rpc("daily_cost_ratios", { p_date: today }),
    supabase.from("v_daily_revenue").select("sale_date, revenue_khr").gte("sale_date", from).lte("sale_date", today),
    supabase.from("v_daily_purchase_by_category").select("po_date, category, spend_khr").gte("po_date", from).lte("po_date", today),
    supabase
      .from("purchase_orders")
      .select(PO_LIST_SELECT)
      .in("status", ["received", "on_hold"])
      .order("created_at", { ascending: false })
      .limit(8),
    supabase
      .from("alerts")
      .select("id, type, severity, title, message, alert_date, created_at, resolved_at")
      .order("created_at", { ascending: false })
      .limit(8),
    supabase.rpc("batch_check", { p_date: today }),
    supabase.from("day_closures").select("close_date").eq("close_date", today).maybeSingle(),
  ]);

  const s = settingsRes.data as AppSettings;
  const r = ((ratiosRes.data as CostRatios[] | null)?.[0] ?? null) as CostRatios | null;
  const pending = (pendingRes.data ?? []) as unknown as POListRow[];
  const alerts = (alertsRes.data ?? []) as AlertRow[];
  const batches = ((batchRes.data ?? []) as BatchCheckRow[]).filter((b) => num(b.batches_cooked) > 0 || num(b.servings_sold) > 0);
  const onHold = pending.filter((p) => p.status === "on_hold").length;

  // 7-day trend
  const days = Array.from({ length: 7 }, (_, i) => addDays(from, i));
  const revMap = new Map<string, number>();
  for (const x of (revRes.data ?? []) as { sale_date: string; revenue_khr: number }[]) revMap.set(x.sale_date, num(x.revenue_khr));
  const spendMap = new Map<string, number>();
  const catTotals = new Map<Category, number>();
  for (const x of (spendRes.data ?? []) as { po_date: string; category: Category; spend_khr: number }[]) {
    spendMap.set(x.po_date, (spendMap.get(x.po_date) ?? 0) + num(x.spend_khr));
    catTotals.set(x.category, (catTotals.get(x.category) ?? 0) + num(x.spend_khr));
  }
  const cats = CATEGORY_ORDER.filter((c) => (catTotals.get(c) ?? 0) > 0);
  const week = {
    revenue: days.reduce((a, d) => a + (revMap.get(d) ?? 0), 0),
    spend: days.reduce((a, d) => a + (spendMap.get(d) ?? 0), 0),
  };
  const weekFoodPct = week.revenue > 0 ? (week.spend / week.revenue) * 100 : null;

  return (
    <div className="space-y-5">
      <PageHeader
        title="ផ្ទាំងសង្ខេប"
        subtitle={formatDateKH(today, true)}
        action={
          closureRes.data ? (
            <Badge tone="green">បានបិទថ្ងៃ</Badge>
          ) : (
            <LinkButton href="/stock/variance" variant="secondary">
              <ClipboardCheck className="h-4 w-4" /> បិទថ្ងៃ / ពិនិត្យស្តុក
            </LinkButton>
          )
        }
      />

      {onHold > 0 && (
        <Notice tone="error">
          មានវិក្កយបត្រ <b>{kh(onHold)}</b> ត្រូវបានផ្អាកដោយប្រព័ន្ធ (តម្លៃ ឬបរិមាណលើសកម្រិត) — សូមពិនិត្យខាងក្រោម។
        </Notice>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="ចំណូលថ្ងៃនេះ" value={formatKHR(r?.revenue_khr ?? 0)} icon={<Banknote className="h-4 w-4" />} />
        <Stat
          label="ទិញចូល (អនុម័ត)"
          value={formatKHR(r?.food_cost_khr ?? 0)}
          icon={<ShoppingCart className="h-4 w-4" />}
        />
        <Stat
          label="Food Cost ថ្ងៃនេះ"
          value={formatPct(r?.food_cost_pct)}
          sub={`កម្រិត ≤ ${formatPct(s.food_cost_cap_pct, 0)} · ៧ថ្ងៃ ${formatPct(weekFoodPct)}`}
          tone={r?.food_cost_breach ? "red" : "green"}
        />
        <Stat
          label="រង់ចាំអនុម័ត"
          value={kh(pending.length)}
          sub={onHold ? `ផ្អាក ${kh(onHold)}` : "វិក្កយបត្រ"}
          tone={onHold ? "red" : pending.length ? "amber" : "neutral"}
          icon={<Receipt className="h-4 w-4" />}
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardTitle sub="ចំណាយ ÷ ចំណូលលក់ថ្ងៃនេះ">សូចនាករចំណាយ</CardTitle>
          <div className="space-y-4">
            <RatioMeter label="បន្លែ" pct={r?.vegetable_pct ?? null} cap={num(s.vegetable_cap_pct)} amount={num(r?.vegetable_khr)} />
            <RatioMeter
              label="គ្រឿងទេស / ប្រេង / ទឹកត្រី"
              pct={r?.spice_pct ?? null}
              cap={num(s.spice_cap_pct)}
              amount={num(r?.spice_khr)}
            />
            <RatioMeter label="Food Cost សរុប" pct={r?.food_cost_pct ?? null} cap={num(s.food_cost_cap_pct)} amount={num(r?.food_cost_khr)} />
          </div>
          {!r?.revenue_khr && <p className="mt-3 text-xs text-stone-500">* មិនទាន់មានការលក់ថ្ងៃនេះ</p>}
        </Card>

        <Card className="lg:col-span-2">
          <CardTitle sub="ចុចលើរបារដើម្បីមើល Food cost %">ចំណូល vs ទិញចូល (៧ ថ្ងៃ)</CardTitle>
          <TrendChart
            labels={days.map(formatDayShort)}
            revenue={days.map((d) => revMap.get(d) ?? 0)}
            purchases={days.map((d) => spendMap.get(d) ?? 0)}
            foodCostCap={num(s.food_cost_cap_pct)}
          />
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardTitle action={<LinkButton href="/purchases?tab=pending" variant="ghost" className="min-h-0 px-2 py-1 text-xs">មើលទាំងអស់</LinkButton>}>
            វិក្កយបត្ររង់ចាំអនុម័ត
          </CardTitle>
          {pending.length ? (
            <div className="divide-y divide-stone-100">
              {pending.map((po) => (
                <POCard key={po.id} po={po} />
              ))}
            </div>
          ) : (
            <EmptyState title="គ្មានវិក្កយបត្ររង់ចាំ" />
          )}
        </Card>

        <Card>
          <CardTitle sub="ការទិញដែលបានអនុម័ត ៧ ថ្ងៃ">ចំណាយតាមប្រភេទ</CardTitle>
          {cats.length ? (
            <CategoryDoughnut
              labels={cats.map((c) => CATEGORY_KM[c])}
              values={cats.map((c) => catTotals.get(c) ?? 0)}
              colors={cats.map((c) => CATEGORY_COLOR[c])}
            />
          ) : (
            <EmptyState title="មិនទាន់មានទិន្នន័យ" />
          )}
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardTitle>ការព្រមានចុងក្រោយ</CardTitle>
          <AlertList alerts={alerts} />
        </Card>
        <Card>
          <CardTitle sub={`ព្រមានបើស្លលើសចានលក់ > ${formatPct(s.batch_overcook_pct, 0)}`}>ឆ្នាំងថ្ងៃនេះ</CardTitle>
          {batches.length ? (
            <ul className="divide-y divide-stone-100">
              {batches.map((b) => (
                <li key={b.batch_recipe_id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <div>
                    <p className="font-medium">{b.name_km}</p>
                    <p className="text-xs text-stone-500">
                      ស្ល {kh(num(b.batches_cooked))} ឆ្នាំង (≈{kh(num(b.capacity_servings))} ចាន) · លក់ {kh(num(b.servings_sold))} ចាន
                    </p>
                  </div>
                  {b.is_overcook ? (
                    <Badge tone="red">
                      <AlertTriangle className="h-3 w-3" /> លើស {formatPct(b.over_pct)}
                    </Badge>
                  ) : (
                    <Badge tone="green">ធម្មតា</Badge>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="មិនទាន់កត់ត្រាឆ្នាំង" />
          )}
        </Card>
      </div>
    </div>
  );
}

/* ======================= STAFF ======================= */
async function StaffDashboard({ profile }: { profile: Profile }) {
  const supabase = await createClient();
  const today = todayKH();

  const [myPOs, requestedCount, closure, counted] = await Promise.all([
    supabase
      .from("purchase_orders")
      .select(PO_LIST_SELECT)
      .eq("requested_by", profile.id)
      .gte("po_date", addDays(today, -2))
      .order("created_at", { ascending: false })
      .limit(6),
    supabase.from("purchase_orders").select("id", { count: "exact", head: true }).eq("status", "requested"),
    supabase.from("day_closures").select("close_date").eq("close_date", today).maybeSingle(),
    profile.role === "receiver"
      ? supabase.from("stock_counts").select("id", { count: "exact", head: true }).eq("count_date", today)
      : Promise.resolve({ count: 0 }),
  ]);

  const tiles =
    profile.role === "kitchen"
      ? [
          { href: "/purchases/new", label: "ស្នើសុំបញ្ជាទិញ", sub: "សាច់ បន្លែ គ្រឿងទេស", Icon: ShoppingCart },
          { href: "/production", label: "កត់ត្រាឆ្នាំង", sub: "ខគោ · ស៊ុបគុយទាវ · ស៊ុបហ្វឺ", Icon: ChefHat },
        ]
      : [
          {
            href: "/purchases?tab=requested",
            label: "ទទួលទំនិញ",
            sub: `សំណើរង់ចាំ ${kh(requestedCount.count ?? 0)}`,
            Icon: Truck,
          },
          { href: "/production", label: "បញ្ចូលការលក់", sub: "ចំនួនចាន / កែវ", Icon: Banknote },
          {
            href: "/stock/count",
            label: "រាប់ស្តុកចុងថ្ងៃ",
            sub: counted.count ? `បានរាប់ ${kh(counted.count)} មុខ` : "មិនទាន់រាប់",
            Icon: Boxes,
          },
        ];

  return (
    <div className="space-y-5">
      <PageHeader title={`សួស្តី ${profile.full_name || ""} 👋`} subtitle={formatDateKH(today, true)} />
      {closure.data && <Notice tone="success">ថ្ងៃនេះត្រូវបានបិទរួចហើយ — មិនអាចបញ្ចូលទិន្នន័យបន្ថែមបានទេ។</Notice>}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {tiles.map((t) => (
          <Link
            key={t.href}
            href={t.href}
            className="flex items-center gap-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-stone-200 transition hover:ring-brand-300 active:scale-[.99]"
          >
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
              <t.Icon className="h-6 w-6" />
            </span>
            <div className="min-w-0">
              <p className="font-semibold">{t.label}</p>
              <p className="truncate text-sm text-stone-500">{t.sub}</p>
            </div>
          </Link>
        ))}
      </div>

      <Card>
        <CardTitle>សំណើរបស់ខ្ញុំ (៣ ថ្ងៃចុងក្រោយ)</CardTitle>
        {(myPOs.data ?? []).length ? (
          <div className="divide-y divide-stone-100">
            {((myPOs.data ?? []) as unknown as POListRow[]).map((po) => (
              <POCard key={po.id} po={po} />
            ))}
          </div>
        ) : (
          <EmptyState title="មិនទាន់មានសំណើ" />
        )}
      </Card>
    </div>
  );
}
