"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Scale, Send, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button, Card, CardTitle, Field, Notice, inputCls } from "@/components/ui";
import { formatKHR, formatQty, UNIT_KM, num } from "@/lib/format";
import type { Ingredient, Supplier, Unit } from "@/types/app";
import { CameraCapture, type CapturedPhoto } from "./CameraCapture";

export interface ReceiveLine {
  ingredient_id: string;
  name_km: string;
  unit: Unit;
  requested_qty: number | null; // null = មុខបន្ថែម
}
interface Row extends ReceiveLine {
  received_qty: string;
  unit_price_khr: string;
}

const PHOTO_MAX_AGE_MS = 25 * 60 * 1000; // DB អនុញ្ញាត 30 នាទី

export function ReceiveForm({
  poId,
  suppliers,
  ingredients,
  initialSupplierId,
  lines,
}: {
  poId: string;
  suppliers: Supplier[];
  ingredients: Ingredient[];
  initialSupplierId: string | null;
  lines: ReceiveLine[];
}) {
  const router = useRouter();
  // ចេតនាទុកទម្ងន់ទទេ — បង្ខំឱ្យថ្លឹងពិតប្រាកដ មិនមែនចម្លងពីសំណើ
  const [rows, setRows] = useState<Row[]>(() => lines.map((l) => ({ ...l, received_qty: "", unit_price_khr: "" })));
  const [supplierId, setSupplierId] = useState(initialSupplierId ?? "");
  const [photo, setPhoto] = useState<CapturedPhoto | null>(null);
  const [addId, setAddId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const total = useMemo(() => rows.reduce((s, r) => s + num(r.received_qty) * num(r.unit_price_khr), 0), [rows]);
  const available = ingredients.filter((i) => !rows.some((r) => r.ingredient_id === i.id));

  const update = (idx: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, i) => (i === idx ? { ...r, ...patch } : r)));

  function addRow() {
    const ing = ingredients.find((i) => i.id === addId);
    if (!ing) return;
    setRows((rs) => [...rs, { ingredient_id: ing.id, name_km: ing.name_km, unit: ing.unit, requested_qty: null, received_qty: "", unit_price_khr: "" }]);
    setAddId("");
  }

  async function submit() {
    setError(null);
    if (!supplierId) return setError("សូមជ្រើសរើសអ្នកផ្គត់ផ្គង់");
    if (!photo) return setError("សូមថតរូបវិក្កយបត្រ");
    for (const r of rows) {
      if (r.received_qty === "") return setError(`សូមបញ្ចូលទម្ងន់ថ្លឹង៖ ${r.name_km} (បើមិនបានទទួល វាយ 0)`);
      if (num(r.received_qty) < 0) return setError(`ទម្ងន់មិនត្រឹមត្រូវ៖ ${r.name_km}`);
      if (num(r.received_qty) > 0 && num(r.unit_price_khr) <= 0) return setError(`សូមបញ្ចូលតម្លៃក្នុង ១ ${UNIT_KM[r.unit]}៖ ${r.name_km}`);
    }
    if (Date.now() - photo.takenAt.getTime() > PHOTO_MAX_AGE_MS) return setError("រូបវិក្កយបត្រចាស់ជាង ២៥ នាទី — សូមថតម្តងទៀត");
    if (!window.confirm(`បញ្ជាក់ការទទួលទំនិញ សរុប ${formatKHR(total)}?\nបន្ទាប់ពីបញ្ជូន មិនអាចកែបានទេ។`)) return;

    setBusy(true);
    const supabase = createClient();
    const path = `${poId}/${Date.now()}.jpg`;
    const up = await supabase.storage.from("invoices").upload(path, photo.blob, {
      contentType: photo.blob.type || "image/jpeg",
      upsert: false,
    });
    if (up.error) {
      setBusy(false);
      return setError("Upload រូបមិនបាន៖ " + up.error.message);
    }

    const { data, error } = await supabase.rpc("submit_receipt", {
      p_po_id: poId,
      p_supplier_id: supplierId,
      p_invoice_photo_path: path,
      p_photo_taken_at: photo.takenAt.toISOString(),
      p_items: rows.map((r) => ({
        ingredient_id: r.ingredient_id,
        received_qty: num(r.received_qty),
        unit_price_khr: Math.round(num(r.unit_price_khr)),
      })),
    });
    if (error) {
      setBusy(false);
      return setError(error.message);
    }
    const status = (data as { status?: string } | null)?.status ?? "received";
    router.replace(`/purchases/${poId}?r=${status}`);
    router.refresh();
  }

  return (
    <div className="grid gap-5 lg:grid-cols-5">
      <div className="space-y-4 lg:col-span-3">
        <Card>
          <Field label="អ្នកផ្គត់ផ្គង់ *">
            <select className={inputCls} value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
              <option value="">— ជ្រើសរើស —</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </Field>
        </Card>

        <Card className="p-0 md:p-0">
          <div className="flex items-center gap-2 border-b border-stone-100 px-4 py-3">
            <Scale className="h-4 w-4 text-brand-700" />
            <h2 className="font-semibold">ថ្លឹង & តម្លៃ</h2>
          </div>
          <ul className="divide-y divide-stone-100">
            {rows.map((r, idx) => {
              const line = num(r.received_qty) * num(r.unit_price_khr);
              const diff = r.requested_qty != null && r.received_qty !== "" ? num(r.received_qty) - r.requested_qty : null;
              return (
                <li key={r.ingredient_id} className="space-y-2 px-4 py-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-medium">{r.name_km}</p>
                      <p className="text-xs text-stone-500">
                        {r.requested_qty != null ? `ស្នើ ${formatQty(r.requested_qty)} ${UNIT_KM[r.unit]}` : "មុខបន្ថែម"}
                        {diff !== null && Math.abs(diff) > 0.0001 && (
                          <span className={diff > 0 ? " text-amber-700" : " text-sky-700"}>
                            {" "}
                            · {diff > 0 ? "+" : ""}
                            {formatQty(diff)}
                          </span>
                        )}
                      </p>
                    </div>
                    {r.requested_qty == null && (
                      <button
                        type="button"
                        onClick={() => setRows((rs) => rs.filter((_, i) => i !== idx))}
                        className="grid h-8 w-8 place-items-center rounded-lg text-stone-400 hover:bg-rose-50 hover:text-rose-600"
                        aria-label="លុប"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="text-[11px] text-stone-500">ទម្ងន់ថ្លឹង ({UNIT_KM[r.unit]})</span>
                      <input
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="0.001"
                        className={inputCls + " tabular text-right"}
                        value={r.received_qty}
                        placeholder={r.requested_qty != null ? String(r.requested_qty) : "0"}
                        onChange={(e) => update(idx, { received_qty: e.target.value })}
                      />
                    </label>
                    <label className="block">
                      <span className="text-[11px] text-stone-500">តម្លៃ / {UNIT_KM[r.unit]} (៛)</span>
                      <input
                        type="number"
                        inputMode="numeric"
                        min="0"
                        step="100"
                        className={inputCls + " tabular text-right"}
                        value={r.unit_price_khr}
                        placeholder="0"
                        onChange={(e) => update(idx, { unit_price_khr: e.target.value })}
                      />
                    </label>
                  </div>
                  <p className="tabular text-right text-sm font-semibold">{line > 0 ? formatKHR(line) : "—"}</p>
                </li>
              );
            })}
          </ul>
          <div className="flex gap-2 border-t border-stone-100 p-3">
            <select className={inputCls} value={addId} onChange={(e) => setAddId(e.target.value)}>
              <option value="">+ បន្ថែមមុខទំនិញ...</option>
              {available.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name_km}
                </option>
              ))}
            </select>
            <Button type="button" variant="secondary" onClick={addRow} disabled={!addId}>
              <Plus className="h-4 w-4" />
            </Button>
          </div>
        </Card>
      </div>

      <div className="space-y-4 lg:col-span-2">
        <Card className="lg:sticky lg:top-6">
          <CardTitle sub="ថតឱ្យឃើញលេខ និងតម្លៃច្បាស់">រូបវិក្កយបត្រ *</CardTitle>
          <CameraCapture value={photo} onChange={setPhoto} />
          <div className="mt-4 flex items-baseline justify-between border-t border-stone-100 pt-4">
            <span className="text-sm text-stone-600">សរុប</span>
            <span className="tabular text-2xl font-bold">{formatKHR(total)}</span>
          </div>
          {error && (
            <Notice tone="error" className="mt-3">
              {error}
            </Notice>
          )}
          <Button className="mt-4 w-full" onClick={submit} disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            បញ្ជូនការទទួលទំនិញ
          </Button>
          <p className="mt-2 text-center text-xs text-stone-500">ប្រព័ន្ធនឹងពិនិត្យតម្លៃ បរិមាណ និងការបញ្ជាទិញស្ទួនដោយស្វ័យប្រវត្តិ</p>
        </Card>
      </div>
    </div>
  );
}
