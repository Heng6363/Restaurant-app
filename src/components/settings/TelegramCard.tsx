"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Link2, Loader2, RefreshCw, Send, Webhook } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Badge, Button, Card, CardTitle, Field, Notice, inputCls } from "@/components/ui";

type Msg = { tone: "error" | "success" | "info"; text: string };

async function post(path: string) {
  const res = await fetch(path, { method: "POST" });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok || json.ok === false) throw new Error(String(json.error ?? `HTTP ${res.status}`));
  return json;
}

export function TelegramCard({ chatId, botReady }: { chatId: string | null; botReady: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<Msg | null>(null);
  const [manual, setManual] = useState(chatId ?? "");

  async function run(key: string, fn: () => Promise<Msg>) {
    setBusy(key);
    setMsg(null);
    try {
      setMsg(await fn());
    } catch (e) {
      setMsg({ tone: "error", text: (e as Error).message });
    } finally {
      setBusy(null);
    }
  }

  const setup = () =>
    run("setup", async () => {
      const r = await post("/api/telegram/setup");
      return { tone: "success", text: `បានចុះឈ្មោះ Webhook សម្រាប់ @${r.username}` };
    });

  const link = () =>
    run("link", async () => {
      const r = await post("/api/telegram/link");
      window.open(String(r.url), "_blank", "noopener");
      return { tone: "info", text: `បានបើក Telegram — ចុច «Start» ក្នុង @${r.username} រួចត្រឡប់មកចុច «ពិនិត្យ»។` };
    });

  const test = () =>
    run("test", async () => {
      await post("/api/telegram/test");
      return { tone: "success", text: "បានផ្ញើរបាយការណ៍ថ្ងៃនេះទៅ Telegram" };
    });

  const saveManual = () =>
    run("manual", async () => {
      const { error } = await createClient()
        .from("app_settings")
        .update({ telegram_chat_id: manual.trim() || null })
        .eq("id", 1);
      if (error) throw new Error(error.message);
      router.refresh();
      return { tone: "success", text: "បានរក្សាទុក Chat ID" };
    });

  return (
    <Card>
      <CardTitle
        sub="ការព្រមានភ្លាមៗ + របាយការណ៍ប្រចាំថ្ងៃម៉ោង ២២:០០"
        action={chatId ? <Badge tone="green"><CheckCircle2 className="h-3 w-3" /> បានភ្ជាប់</Badge> : <Badge tone="amber">មិនទាន់ភ្ជាប់</Badge>}
      >
        Telegram
      </CardTitle>

      {!botReady && (
        <Notice tone="warn" className="mb-3">
          មិនទាន់កំណត់ <code>TELEGRAM_BOT_TOKEN</code> / <code>SUPABASE_SERVICE_ROLE_KEY</code> នៅ Vercel → Settings → Environment Variables។
        </Notice>
      )}

      <ol className="space-y-3 text-sm">
        <li className="flex flex-wrap items-center justify-between gap-2">
          <span>
            <b>១.</b> ចុះឈ្មោះ Webhook (ម្តង បន្ទាប់ពី deploy)
          </span>
          <Button variant="secondary" onClick={setup} disabled={!botReady || !!busy}>
            {busy === "setup" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Webhook className="h-4 w-4" />}
            ចុះឈ្មោះ
          </Button>
        </li>
        <li className="flex flex-wrap items-center justify-between gap-2">
          <span>
            <b>២.</b> ភ្ជាប់ Telegram របស់ខ្ញុំ
          </span>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => router.refresh()} disabled={!!busy} aria-label="ពិនិត្យ">
              <RefreshCw className="h-4 w-4" /> ពិនិត្យ
            </Button>
            <Button onClick={link} disabled={!botReady || !!busy}>
              {busy === "link" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
              ភ្ជាប់
            </Button>
          </div>
        </li>
        <li className="flex flex-wrap items-center justify-between gap-2">
          <span>
            <b>៣.</b> ផ្ញើរបាយការណ៍សាកល្បង
          </span>
          <Button variant="secondary" onClick={test} disabled={!botReady || !chatId || !!busy}>
            {busy === "test" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            ផ្ញើ
          </Button>
        </li>
      </ol>

      {msg && (
        <Notice tone={msg.tone === "info" ? "info" : msg.tone} className="mt-3">
          {msg.text}
        </Notice>
      )}

      <details className="mt-4 rounded-xl bg-stone-50 p-3 text-sm">
        <summary className="cursor-pointer text-stone-600">កំណត់ Chat ID ដោយដៃ (ឧ. Group Telegram)</summary>
        <div className="mt-3 flex items-end gap-2">
          <Field label="Chat ID" hint="បន្ថែម Bot ចូល Group រួចវាយ /id ដើម្បីដឹង ID">
            <input className={inputCls} value={manual} onChange={(e) => setManual(e.target.value)} placeholder="-100123456789" />
          </Field>
          <Button variant="secondary" onClick={saveManual} disabled={!!busy}>
            រក្សាទុក
          </Button>
        </div>
      </details>
    </Card>
  );
}
