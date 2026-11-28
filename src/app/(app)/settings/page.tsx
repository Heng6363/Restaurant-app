import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui";
import { RulesForm } from "@/components/settings/RulesForm";
import { UsersTable } from "@/components/settings/UsersTable";
import { CeilingTable, type CeilingRow } from "@/components/settings/CeilingTable";
import { TelegramCard } from "@/components/settings/TelegramCard";
import { CATEGORY_ORDER } from "@/lib/format";
import type { AppSettings, Category, Profile, Unit } from "@/types/app";

export const metadata = { title: "ការកំណត់" };
export const dynamic = "force-dynamic";

type Ctrl = { ceiling_price_khr: number; max_daily_qty: number | null };

export default async function SettingsPage() {
  const me = await requireRole("owner");
  const supabase = await createClient();

  const [settingsRes, usersRes, ingRes] = await Promise.all([
    supabase.from("app_settings").select("*").eq("id", 1).single(),
    supabase.from("profiles").select("id, full_name, phone, role, is_active").order("is_active").order("full_name"),
    supabase
      .from("ingredients")
      .select("id, code, name_km, category, unit, ingredient_controls(ceiling_price_khr, max_daily_qty)")
      .eq("is_active", true)
      .order("name_km"),
  ]);

  const rows: CeilingRow[] = (
    (ingRes.data ?? []) as {
      id: string;
      code: string;
      name_km: string;
      category: Category;
      unit: Unit;
      ingredient_controls: Ctrl | Ctrl[] | null;
    }[]
  )
    .map((i) => {
      // one-to-one embed អាចជា object ឬ array អាស្រ័យលើ version PostgREST
      const c = Array.isArray(i.ingredient_controls) ? i.ingredient_controls[0] : i.ingredient_controls;
      return {
        id: i.id,
        code: i.code,
        name_km: i.name_km,
        category: i.category,
        unit: i.unit,
        ceiling_price_khr: c?.ceiling_price_khr ?? null,
        max_daily_qty: c?.max_daily_qty ?? null,
      };
    })
    .sort((a, b) => CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category));

  return (
    <div className="space-y-5">
      <PageHeader title="ការកំណត់" subtitle="សម្រាប់ម្ចាស់ហាងប៉ុណ្ណោះ" />
      <div className="grid gap-5 lg:grid-cols-2">
        <RulesForm settings={settingsRes.data as AppSettings} />
        <div className="space-y-5">
          <TelegramCard
            chatId={(settingsRes.data as AppSettings | null)?.telegram_chat_id ?? null}
            botReady={!!process.env.TELEGRAM_BOT_TOKEN && !!process.env.SUPABASE_SERVICE_ROLE_KEY}
          />
          <UsersTable users={(usersRes.data ?? []) as Profile[]} meId={me.id} />
        </div>
      </div>
      <CeilingTable rows={rows} meId={me.id} />
    </div>
  );
}
