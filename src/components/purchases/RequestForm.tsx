"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Search, Send, Truck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button, Card, Field, Notice, inputCls } from "@/components/ui";
import { CATEGORY_KM, CATEGORY_ORDER, UNIT_KM, kh, num } from "@/lib/format";
import type { Ingredient, Role, Supplier } from "@/types/app";

export function RequestForm({ role, ingredients, suppliers }: { role: Role; ingredients: Ingredient[]; suppliers: Supplier[] }) {
  const router = useRouter();
  const [qty, setQty] = useState<Record<string, string>>({});
  const [search, setSearch] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<null | "request" | "receive">(null);
  const [error, setError] = useState<string | null>(null);

  const selected = useMemo(() => ingredients.filter((i) => num(qty[i.id]) > 0), [ingredients, qty]);
  const grouped = useMemo(() => {
    const s = search.trim().toLowerCase();
    const list = s ? ingredients.filter((i) => i.name_km.toLowerCase().includes(s) || i.code.toLowerCase().includes(s)) : ingredients;
    return CATEGORY_ORDER.map((c) => ({ c, items: list.filter((i) => i.category === c) })).filter((g) => g.items.length);
  }, [ingredients, search]);

  async function submit(mode: "request" | "receive") {
    setError(null);
    if (!selected.length) return setError("សូមវាយបរិមាណយ៉ាងហោចណាស់ ១ មុខ");
    setBusy(mode);
    const { data, error } = await createClient().rpc("create_purchase_request", {
      p_items: selected.map((i) => ({ ingredient_id: i.id, qty: num(qty[i.id]) })),
      p_supplier_id: supplierId || null,
      p_note: note || null,
    });
    if (error) {
      setBusy(null);
      return setError(error.message);
    }
    const id = data as string;
    router.push(mode === "receive" ? `/purchases/${id}/receive` : `/purchases/${id}`);
    router.refresh();
  }

  const canReceive = role === "receiver" || role === "owner";

  return (
    <div className="space-y-4 pb-24 md:pb-0">
      <Card className="grid gap-3 md:grid-cols-2">
        <Field label="អ្នកផ្គត់ផ្គង់ (ជម្រើស)">
          <select className={inputCls} value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
            <option value="">— មិនទាន់កំណត់ —</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="កំណត់សម្គាល់">
          <input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder="ឧ. សម្រាប់ព្រឹកស្អែក" />
        </Field>
      </Card>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
        <input className={inputCls + " pl-9"} placeholder="ស្វែងរកគ្រឿងផ្សំ..." value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      {grouped.map((g) => (
        <Card key={g.c} className="p-0 md:p-0">
          <h3 className="border-b border-stone-100 px-4 py-2.5 text-sm font-semibold text-stone-600">{CATEGORY_KM[g.c]}</h3>
          <ul className="divide-y divide-stone-100">
            {g.items.map((i) => (
              <li key={i.id} className="flex items-center gap-3 px-4 py-2">
                <span className="min-w-0 flex-1 truncate">{i.name_km}</span>
                <div className="flex w-36 items-center gap-1.5">
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.1"
                    className={inputCls + " tabular py-2 text-right"}
                    value={qty[i.id] ?? ""}
                    onChange={(e) => setQty((q) => ({ ...q, [i.id]: e.target.value }))}
                    placeholder="0"
                    aria-label={`បរិមាណ ${i.name_km}`}
                  />
                  <span className="w-10 text-xs text-stone-500">{UNIT_KM[i.unit]}</span>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      ))}

      {/* Summary bar: sticky លើទូរស័ព្ទ (លើ Bottom nav) */}
      <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 border-t border-stone-200 bg-white/95 p-3 backdrop-blur md:static md:rounded-2xl md:border md:p-4">
        {error && (
          <Notice tone="error" className="mb-2">
            {error}
          </Notice>
        )}
        <div className="mx-auto flex max-w-6xl items-center gap-2">
          <p className="flex-1 text-sm">
            បានជ្រើស <b className="tabular">{kh(selected.length)}</b> មុខ
          </p>
          {canReceive && (
            <Button variant="secondary" disabled={!!busy} onClick={() => submit("receive")}>
              {busy === "receive" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Truck className="h-4 w-4" />}
              ទិញ & ទទួលភ្លាម
            </Button>
          )}
          <Button disabled={!!busy} onClick={() => submit("request")}>
            {busy === "request" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            ផ្ញើសំណើ
          </Button>
        </div>
      </div>
    </div>
  );
}
