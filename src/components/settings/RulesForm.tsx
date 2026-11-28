"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Save } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button, Card, CardTitle, Field, Notice, inputCls } from "@/components/ui";
import type { AppSettings } from "@/types/app";

const PCT_FIELDS: { key: keyof AppSettings; label: string; hint: string }[] = [
  { key: "price_tolerance_pct", label: "Price cap (%)", hint: "ផ្អាកបើតម្លៃលើសពិដានលើសនេះ" },
  { key: "vegetable_cap_pct", label: "បន្លែ ≤ (%) នៃចំណូល", hint: "" },
  { key: "spice_cap_pct", label: "គ្រឿងទេស/ប្រេង/ទឹកត្រី ≤ (%)", hint: "" },
  { key: "food_cost_cap_pct", label: "Food cost សរុប ≤ (%)", hint: "" },
  { key: "batch_overcook_pct", label: "ស្លឆ្នាំងលើសចានលក់ (%)", hint: "" },
  { key: "variance_threshold_pct", label: "ស្តុកបាត់លើស (%)", hint: "ផ្ញើការព្រមាន + គណនាខាតបង់" },
];

export function RulesForm({ settings }: { settings: AppSettings }) {
  const router = useRouter();
  const [s, setS] = useState(settings);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "error" | "success"; text: string } | null>(null);

  async function save() {
    setBusy(true);
    setMsg(null);
    const { error } = await createClient()
      .from("app_settings")
      .update({
        shop_name: s.shop_name,
        price_tolerance_pct: Number(s.price_tolerance_pct),
        vegetable_cap_pct: Number(s.vegetable_cap_pct),
        spice_cap_pct: Number(s.spice_cap_pct),
        food_cost_cap_pct: Number(s.food_cost_cap_pct),
        batch_overcook_pct: Number(s.batch_overcook_pct),
        variance_threshold_pct: Number(s.variance_threshold_pct),
        auto_approve_clean_invoices: s.auto_approve_clean_invoices,
      })
      .eq("id", 1);
    setBusy(false);
    if (error) return setMsg({ tone: "error", text: error.message });
    setMsg({ tone: "success", text: "បានរក្សាទុក" });
    router.refresh();
  }

  return (
    <Card>
      <CardTitle sub="ក្បួនទាំងនេះអនុវត្តនៅក្នុង Database">ក្បួនត្រួតពិនិត្យ</CardTitle>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="ឈ្មោះហាង">
          <input className={inputCls} value={s.shop_name} onChange={(e) => setS({ ...s, shop_name: e.target.value })} />
        </Field>
        {PCT_FIELDS.map((f) => (
          <Field key={f.key} label={f.label} hint={f.hint || undefined}>
            <input
              type="number"
              inputMode="decimal"
              min="0"
              max="100"
              step="0.5"
              className={inputCls + " tabular"}
              value={String(s[f.key] ?? "")}
              onChange={(e) => setS({ ...s, [f.key]: e.target.value })}
            />
          </Field>
        ))}
      </div>
      <label className="mt-4 flex items-start gap-3 rounded-xl bg-stone-50 p-3">
        <input
          type="checkbox"
          className="mt-1 h-5 w-5 accent-brand-700"
          checked={s.auto_approve_clean_invoices}
          onChange={(e) => setS({ ...s, auto_approve_clean_invoices: e.target.checked })}
        />
        <span className="text-sm">
          <b>អនុម័តស្វ័យប្រវត្តិ</b> វិក្កយបត្រដែលគ្មាន flag
          <span className="block text-xs text-stone-500">បិទ = ម្ចាស់ត្រូវអនុម័តវិក្កយបត្រទាំងអស់ (សុវត្ថិភាពជាង)</span>
        </span>
      </label>
      {msg && (
        <Notice tone={msg.tone} className="mt-3">
          {msg.text}
        </Notice>
      )}
      <div className="mt-4 flex justify-end">
        <Button onClick={save} disabled={busy}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          រក្សាទុក
        </Button>
      </div>
    </Card>
  );
}
