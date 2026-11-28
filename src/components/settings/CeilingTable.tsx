"use client";

import { useMemo, useState } from "react";
import { Check, Loader2, Search } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Card, CardTitle, Notice, cn, inputCls } from "@/components/ui";
import { CATEGORY_KM, UNIT_KM } from "@/lib/format";
import type { Ingredient } from "@/types/app";

export interface CeilingRow extends Ingredient {
  ceiling_price_khr: number | null;
  max_daily_qty: number | null;
}

/** តម្លៃពិដាន & បរិមាណអតិបរមា/ថ្ងៃ (មានតែម្ចាស់ទេដែលមើលឃើញ) */
export function CeilingTable({ rows, meId }: { rows: CeilingRow[]; meId: string }) {
  const [vals, setVals] = useState<Record<string, { price: string; max: string }>>(() =>
    Object.fromEntries(rows.map((r) => [r.id, { price: r.ceiling_price_khr?.toString() ?? "", max: r.max_daily_qty?.toString() ?? "" }])),
  );
  const [saved, setSaved] = useState<Record<string, { price: string; max: string }>>(vals);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const list = useMemo(() => {
    const s = search.trim().toLowerCase();
    return s ? rows.filter((r) => r.name_km.toLowerCase().includes(s) || r.code.toLowerCase().includes(s)) : rows;
  }, [rows, search]);

  async function save(id: string) {
    const v = vals[id];
    const price = Math.round(Number(v.price));
    if (!price || price <= 0) return setError("តម្លៃពិដានត្រូវតែធំជាង 0");
    setError(null);
    setBusyId(id);
    const { error } = await createClient()
      .from("ingredient_controls")
      .upsert({
        ingredient_id: id,
        ceiling_price_khr: price,
        max_daily_qty: v.max === "" ? null : Number(v.max),
        updated_by: meId,
        updated_at: new Date().toISOString(),
      });
    setBusyId(null);
    if (error) return setError(error.message);
    setSaved((s) => ({ ...s, [id]: v }));
  }

  return (
    <Card className="p-0 md:p-0">
      <div className="p-4 md:p-5">
        <CardTitle sub="បុគ្គលិកមើលមិនឃើញតម្លៃទាំងនេះ — ការពារការបំប៉ោងតម្លៃឱ្យជិតពិដាន">តម្លៃពិដាន & កម្រិតប្រចាំថ្ងៃ</CardTitle>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <input className={inputCls + " pl-9"} placeholder="ស្វែងរក..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        {error && (
          <Notice tone="error" className="mt-3">
            {error}
          </Notice>
        )}
      </div>
      <ul className="divide-y divide-stone-100 border-t border-stone-100">
        {list.map((r) => {
          const v = vals[r.id] ?? { price: "", max: "" };
          const dirty = v.price !== saved[r.id]?.price || v.max !== saved[r.id]?.max;
          return (
            <li key={r.id} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 px-4 py-2.5 sm:grid-cols-[1fr_9rem_8rem_2.5rem]">
              <div className="min-w-0">
                <p className="truncate font-medium">{r.name_km}</p>
                <p className="text-xs text-stone-500">
                  {CATEGORY_KM[r.category]} · ក្នុង ១ {UNIT_KM[r.unit]}
                </p>
              </div>
              <button
                type="button"
                onClick={() => save(r.id)}
                disabled={!dirty || busyId === r.id}
                className={cn(
                  "grid h-10 w-10 place-items-center rounded-xl sm:order-last",
                  dirty ? "bg-brand-700 text-white" : "bg-stone-100 text-stone-400",
                )}
                aria-label="រក្សាទុក"
              >
                {busyId === r.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              </button>
              <label className="block">
                <span className="text-[11px] text-stone-500">ពិដាន (៛)</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min="0"
                  step="100"
                  className={inputCls + " tabular py-2 text-right"}
                  value={v.price}
                  onChange={(e) => setVals((s) => ({ ...s, [r.id]: { ...v, price: e.target.value } }))}
                />
              </label>
              <label className="block">
                <span className="text-[11px] text-stone-500">អតិបរមា/ថ្ងៃ</span>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.5"
                  placeholder="គ្មាន"
                  className={inputCls + " tabular py-2 text-right"}
                  value={v.max}
                  onChange={(e) => setVals((s) => ({ ...s, [r.id]: { ...v, max: e.target.value } }))}
                />
              </label>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
