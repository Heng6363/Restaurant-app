"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Lock } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button, Notice } from "@/components/ui";
import { formatKHR } from "@/lib/format";

/** បិទថ្ងៃ: រត់ក្បួនទាំងអស់ (cost caps, ឆ្នាំង, variance) → បង្កើត alerts */
export function CloseDayButton({ date, label = "បិទថ្ងៃ & ពិនិត្យ", confirmText }: { date: string; label?: string; confirmText?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ tone: "error" | "success"; text: string } | null>(null);

  async function run() {
    if (!window.confirm(confirmText ?? "បិទថ្ងៃ? បន្ទាប់ពីបិទ បុគ្គលិកមិនអាចបញ្ចូលការលក់ ឆ្នាំង ឬស្តុកសម្រាប់ថ្ងៃនេះទៀតទេ។")) return;
    setBusy(true);
    setResult(null);
    const { data, error } = await createClient().rpc("close_day", { p_date: date });
    setBusy(false);
    if (error) return setResult({ tone: "error", text: error.message });
    const s = data as { revenue?: number; variance_loss_khr?: number } | null;
    setResult({
      tone: "success",
      text: `បានបិទថ្ងៃ · ចំណូល ${formatKHR(s?.revenue ?? 0)} · ខាតបង់ស្តុកប៉ាន់ស្មាន ${formatKHR(s?.variance_loss_khr ?? 0)}`,
    });
    router.refresh();
  }

  return (
    <div className="space-y-2">
      <Button variant="secondary" onClick={run} disabled={busy}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
        {label}
      </Button>
      {result && <Notice tone={result.tone}>{result.text}</Notice>}
    </div>
  );
}
