import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, CardTitle, Notice, PageHeader } from "@/components/ui";
import { CountForm } from "@/components/stock/CountForm";
import { CloseDayButton } from "@/components/stock/CloseDayButton";
import { formatDateKH, kh, num, todayKH } from "@/lib/format";
import type { Ingredient } from "@/types/app";

export const metadata = { title: "រាប់ស្តុកចុងថ្ងៃ" };
export const dynamic = "force-dynamic";

export default async function StockCountPage() {
  const profile = await requireRole("receiver", "owner");
  const supabase = await createClient();
  const today = todayKH();

  const [ingRes, countRes, closureRes] = await Promise.all([
    supabase
      .from("ingredients")
      .select("id, code, name_km, category, unit")
      .eq("is_active", true)
      .eq("track_stock", true)
      .order("name_km"),
    supabase.from("stock_counts").select("ingredient_id, counted_qty").eq("count_date", today),
    supabase.from("day_closures").select("close_date").eq("close_date", today).maybeSingle(),
  ]);

  const ingredients = (ingRes.data ?? []) as Ingredient[];
  const counted: Record<string, number> = {};
  for (const c of (countRes.data ?? []) as { ingredient_id: string; counted_qty: number }[]) counted[c.ingredient_id] = num(c.counted_qty);
  const closed = !!closureRes.data;
  const allCounted = ingredients.length > 0 && ingredients.every((i) => counted[i.id] !== undefined);

  return (
    <div className="space-y-5">
      <PageHeader title="រាប់ស្តុកចុងថ្ងៃ" subtitle={`${formatDateKH(today, true)} · រាប់រួច ${kh(Object.keys(counted).length)}/${kh(ingredients.length)} មុខ`} />

      <Notice tone="info">
        សូមថ្លឹង/រាប់ស្តុកដែលនៅសល់ពិតប្រាកដ (ក្នុងទូទឹកកក ឃ្លាំង និងនៅលើធ្នើ)។ មុខនីមួយៗរាប់បានតែ <b>ម្តង</b> ហើយមិនអាចកែបានទេ។
      </Notice>
      {closed && profile.role !== "owner" && <Notice tone="success">ថ្ងៃនេះត្រូវបានបិទរួចហើយ។</Notice>}

      <CountForm ingredients={ingredients} counted={counted} disabled={closed && profile.role !== "owner"} />

      {!closed && (
        <Card>
          <CardTitle sub={allCounted ? "បានរាប់គ្រប់មុខហើយ" : "អាចបិទបាន ទោះរាប់មិនទាន់គ្រប់ (មុខមិនរាប់ នឹងមិនត្រូវបានពិនិត្យ)"}>
            បញ្ចប់ថ្ងៃ
          </CardTitle>
          <CloseDayButton date={today} />
        </Card>
      )}
    </div>
  );
}
