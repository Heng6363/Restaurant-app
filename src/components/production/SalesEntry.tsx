"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Coffee, Loader2, Save, Soup } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button, Card, CardTitle, Notice } from "@/components/ui";
import { formatKHR, kh, num } from "@/lib/format";
import type { MenuItem } from "@/types/app";
import { Stepper } from "./Stepper";

/** អ្នកគិតលុយ: បញ្ចូលចំនួនចាន/កែវដែលលក់ (បូកបន្ថែម មិនកែលេខចាស់) */
export function SalesEntry({ menu, sold, disabled }: { menu: MenuItem[]; sold: Record<string, number>; disabled: boolean }) {
  const router = useRouter();
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "error" | "success"; text: string } | null>(null);

  const pending = useMemo(
    () => menu.filter((m) => Number.isInteger(num(counts[m.id])) && num(counts[m.id]) > 0),
    [menu, counts],
  );
  const pendingTotal = pending.reduce((s, m) => s + num(counts[m.id]) * m.price_khr, 0);
  const soldTotal = menu.reduce((s, m) => s + (sold[m.id] ?? 0) * m.price_khr, 0);

  async function save() {
    setMsg(null);
    if (!pending.length) return setMsg({ tone: "error", text: "សូមបញ្ចូលចំនួន (ចំនួនគត់) យ៉ាងហោចណាស់ ១ មុខ" });
    const summary = pending.map((m) => `${m.name_km} × ${counts[m.id]}`).join("\n");
    if (!window.confirm(`រក្សាទុកការលក់?\n${summary}\n\nបន្ទាប់ពីរក្សាទុក មិនអាចកែ ឬលុបបានទេ។`)) return;
    setBusy(true);
    const { error } = await createClient()
      .from("daily_sales")
      .insert(pending.map((m) => ({ menu_item_id: m.id, qty_sold: num(counts[m.id]) })));
    setBusy(false);
    if (error) return setMsg({ tone: "error", text: error.message });
    setCounts({});
    setMsg({ tone: "success", text: "បានរក្សាទុកការលក់" });
    router.refresh();
  }

  return (
    <Card>
      <CardTitle sub="បញ្ចូលបន្ថែមបានច្រើនដងក្នុងថ្ងៃ — ប្រព័ន្ធបូកសរុប" action={<span className="tabular text-sm font-bold">{formatKHR(soldTotal)}</span>}>
        បញ្ចូលការលក់ថ្ងៃនេះ
      </CardTitle>
      <ul className="divide-y divide-stone-100">
        {menu.map((m) => (
          <li key={m.id} className="flex items-center gap-3 py-2.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-stone-100 text-stone-500">
              {m.kind === "drink" ? <Coffee className="h-4 w-4" /> : <Soup className="h-4 w-4" />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{m.name_km}</p>
              <p className="text-xs text-stone-500">
                {formatKHR(m.price_khr)} · លក់រួច <b className="tabular text-stone-700">{kh(sold[m.id] ?? 0)}</b>
              </p>
            </div>
            <Stepper
              label={m.name_km}
              disabled={disabled || busy}
              value={counts[m.id] ?? ""}
              onChange={(v) => setCounts((c) => ({ ...c, [m.id]: v }))}
            />
          </li>
        ))}
      </ul>
      {msg && (
        <Notice tone={msg.tone} className="mt-3">
          {msg.text}
        </Notice>
      )}
      <div className="mt-3 flex items-center justify-between gap-3 border-t border-stone-100 pt-3">
        <p className="text-sm text-stone-600">
          បន្ថែម: <b className="tabular text-stone-900">{formatKHR(pendingTotal)}</b>
        </p>
        <Button onClick={save} disabled={disabled || busy || !pending.length}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          រក្សាទុក
        </Button>
      </div>
    </Card>
  );
}
