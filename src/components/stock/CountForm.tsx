"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Lock, Save } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button, Card, Notice, inputCls } from "@/components/ui";
import { CATEGORY_KM, CATEGORY_ORDER, UNIT_KM, formatQty, kh, num } from "@/lib/format";
import type { Ingredient } from "@/types/app";

/**
 * រាប់ស្តុកចុងថ្ងៃ (Blind count): អ្នករាប់មិនឃើញ "ស្តុកត្រូវសល់" ទេ។
 * មុខនីមួយៗរាប់បានតែម្តងក្នុងមួយថ្ងៃ។
 */
export function CountForm({ ingredients, counted, disabled }: { ingredients: Ingredient[]; counted: Record<string, number>; disabled: boolean }) {
  const router = useRouter();
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "error" | "success"; text: string } | null>(null);

  const grouped = useMemo(
    () => CATEGORY_ORDER.map((c) => ({ c, items: ingredients.filter((i) => i.category === c) })).filter((g) => g.items.length),
    [ingredients],
  );
  const filled = ingredients.filter((i) => counted[i.id] === undefined && values[i.id] !== undefined && values[i.id] !== "");
  const remaining = ingredients.filter((i) => counted[i.id] === undefined).length;

  async function save() {
    setMsg(null);
    if (!filled.length) return setMsg({ tone: "error", text: "សូមបញ្ចូលចំនួនរាប់យ៉ាងហោចណាស់ ១ មុខ" });
    const bad = filled.find((i) => num(values[i.id]) < 0);
    if (bad) return setMsg({ tone: "error", text: `ចំនួនមិនត្រឹមត្រូវ៖ ${bad.name_km}` });
    if (!window.confirm(`រក្សាទុកការរាប់ ${filled.length} មុខ?\nបន្ទាប់ពីរក្សាទុក មិនអាចកែបានទេ។`)) return;
    setBusy(true);
    const { error } = await createClient()
      .from("stock_counts")
      .insert(filled.map((i) => ({ ingredient_id: i.id, counted_qty: num(values[i.id]) })));
    setBusy(false);
    if (error) {
      const dup = error.code === "23505";
      return setMsg({ tone: "error", text: dup ? "មុខខ្លះត្រូវបានរាប់រួចហើយ — សូម refresh ទំព័រ" : error.message });
    }
    setValues({});
    setMsg({ tone: "success", text: `បានរក្សាទុក ${kh(filled.length)} មុខ` });
    router.refresh();
  }

  return (
    <div className="space-y-4 pb-24 md:pb-0">
      {grouped.map((g) => (
        <Card key={g.c} className="p-0 md:p-0">
          <h3 className="border-b border-stone-100 px-4 py-2.5 text-sm font-semibold text-stone-600">{CATEGORY_KM[g.c]}</h3>
          <ul className="divide-y divide-stone-100">
            {g.items.map((i) => {
              const done = counted[i.id];
              return (
                <li key={i.id} className="flex items-center gap-3 px-4 py-2">
                  <span className="min-w-0 flex-1 truncate">{i.name_km}</span>
                  {done !== undefined ? (
                    <span className="flex items-center gap-1.5 text-sm text-stone-500">
                      <Lock className="h-3.5 w-3.5" />
                      <b className="tabular text-stone-800">{formatQty(done, 3)}</b> {UNIT_KM[i.unit]}
                    </span>
                  ) : (
                    <div className="flex w-36 items-center gap-1.5">
                      <input
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="0.01"
                        disabled={disabled || busy}
                        className={inputCls + " tabular py-2 text-right"}
                        value={values[i.id] ?? ""}
                        onChange={(e) => setValues((v) => ({ ...v, [i.id]: e.target.value }))}
                        placeholder="—"
                        aria-label={`ចំនួនរាប់ ${i.name_km}`}
                      />
                      <span className="w-10 text-xs text-stone-500">{UNIT_KM[i.unit]}</span>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      ))}

      <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 border-t border-stone-200 bg-white/95 p-3 backdrop-blur md:static md:rounded-2xl md:border md:p-4">
        {msg && (
          <Notice tone={msg.tone} className="mb-2">
            {msg.text}
          </Notice>
        )}
        <div className="mx-auto flex max-w-6xl items-center gap-2">
          <p className="flex-1 text-sm">
            នៅសល់ <b className="tabular">{kh(remaining)}</b> មុខ · បានវាយ <b className="tabular">{kh(filled.length)}</b>
          </p>
          <Button onClick={save} disabled={disabled || busy || !filled.length}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            រក្សាទុកការរាប់
          </Button>
        </div>
      </div>
    </div>
  );
}
