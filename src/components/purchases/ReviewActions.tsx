"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button, Notice, inputCls } from "@/components/ui";

/** ម្ចាស់ហាង: អនុម័ត / បដិសេធ */
export function ReviewActions({ poId, onHold }: { poId: string; onHold: boolean }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<null | "approve" | "reject">(null);
  const [error, setError] = useState<string | null>(null);

  async function review(approve: boolean) {
    setError(null);
    if (!approve && !note.trim()) return setError("សូមសរសេរមូលហេតុនៃការបដិសេធ");
    if (approve && onHold && !note.trim()) return setError("វិក្កយបត្រនេះត្រូវបានផ្អាក — សូមសរសេរមូលហេតុដែលអនុម័ត");
    setBusy(approve ? "approve" : "reject");
    const { error } = await createClient().rpc("review_purchase_order", {
      p_po_id: poId,
      p_approve: approve,
      p_note: note.trim() || null,
    });
    setBusy(null);
    if (error) return setError(error.message);
    router.refresh();
  }

  return (
    <div className="space-y-3">
      <textarea
        className={inputCls + " min-h-20"}
        placeholder={onHold ? "មូលហេតុ (ចាំបាច់)..." : "កំណត់សម្គាល់ (ចាំបាច់ពេលបដិសេធ)..."}
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      {error && <Notice tone="error">{error}</Notice>}
      <div className="grid grid-cols-2 gap-2">
        <Button variant="danger" disabled={!!busy} onClick={() => review(false)}>
          {busy === "reject" ? <Loader2 className="h-4 w-4 animate-spin" /> : <X className="h-4 w-4" />}
          បដិសេធ
        </Button>
        <Button disabled={!!busy} onClick={() => review(true)}>
          {busy === "approve" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
          អនុម័ត
        </Button>
      </div>
    </div>
  );
}

export function CancelRequestButton({ poId }: { poId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="secondary"
      disabled={busy}
      onClick={async () => {
        if (!window.confirm("បោះបង់សំណើនេះ?")) return;
        setBusy(true);
        const { error } = await createClient().rpc("cancel_purchase_request", { p_po_id: poId });
        setBusy(false);
        if (error) return window.alert(error.message);
        router.refresh();
      }}
    >
      {busy && <Loader2 className="h-4 w-4 animate-spin" />}
      បោះបង់សំណើ
    </Button>
  );
}
