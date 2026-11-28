"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CookingPot, Loader2, Save } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button, Card, CardTitle, Notice } from "@/components/ui";
import { kh, num } from "@/lib/format";
import type { BatchRecipe } from "@/types/app";
import { Stepper } from "./Stepper";

/** ចុងភៅ: កត់ត្រាចំនួនឆ្នាំងដែលបានស្ល */
export function BatchEntry({ pots, cooked, disabled }: { pots: BatchRecipe[]; cooked: Record<string, number>; disabled: boolean }) {
  const router = useRouter();
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "error" | "success"; text: string } | null>(null);

  const pending = pots.filter((p) => num(counts[p.id]) > 0);

  async function save() {
    setMsg(null);
    if (!pending.length) return setMsg({ tone: "error", text: "សូមបញ្ចូលចំនួនឆ្នាំង" });
    const summary = pending.map((p) => `${p.name_km} × ${counts[p.id]} ឆ្នាំង`).join("\n");
    if (!window.confirm(`កត់ត្រាឆ្នាំង?\n${summary}\n\nមិនអាចកែ ឬលុបបានទេ។`)) return;
    setBusy(true);
    const { error } = await createClient()
      .from("batch_cooks")
      .insert(pending.map((p) => ({ batch_recipe_id: p.id, batches: num(counts[p.id]) })));
    setBusy(false);
    if (error) return setMsg({ tone: "error", text: error.message });
    setCounts({});
    setMsg({ tone: "success", text: "បានកត់ត្រាឆ្នាំង" });
    router.refresh();
  }

  return (
    <Card>
      <CardTitle sub="ចុច + ម្តង = កន្លះឆ្នាំង (0.5)">កត់ត្រាឆ្នាំងដែលបានស្ល</CardTitle>
      <ul className="divide-y divide-stone-100">
        {pots.map((p) => (
          <li key={p.id} className="flex items-center gap-3 py-2.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-amber-50 text-amber-700">
              <CookingPot className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{p.name_km}</p>
              <p className="text-xs text-stone-500">
                ១ ឆ្នាំង ≈ {kh(p.yield_servings)} ចាន · ស្លរួច <b className="tabular text-stone-700">{kh(cooked[p.id] ?? 0)}</b>
              </p>
            </div>
            <Stepper
              label={p.name_km}
              step={0.5}
              disabled={disabled || busy}
              value={counts[p.id] ?? ""}
              onChange={(v) => setCounts((c) => ({ ...c, [p.id]: v }))}
            />
          </li>
        ))}
      </ul>
      {msg && (
        <Notice tone={msg.tone} className="mt-3">
          {msg.text}
        </Notice>
      )}
      <div className="mt-3 flex justify-end border-t border-stone-100 pt-3">
        <Button onClick={save} disabled={disabled || busy || !pending.length}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          រក្សាទុក
        </Button>
      </div>
    </Card>
  );
}
