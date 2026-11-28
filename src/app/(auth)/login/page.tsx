"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Soup } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button, Field, Notice, inputCls } from "@/components/ui";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setInfo(null);
    const supabase = createClient();

    if (mode === "login") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        setError("អ៊ីមែល ឬលេខសម្ងាត់មិនត្រឹមត្រូវ");
        setBusy(false);
        return;
      }
      router.replace("/dashboard");
      router.refresh();
      return;
    }

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName } },
    });
    setBusy(false);
    if (error) {
      setError(error.message);
      return;
    }
    if (data.session) {
      router.replace("/pending");
      router.refresh();
    } else {
      setInfo("បានចុះឈ្មោះ! សូមពិនិត្យអ៊ីមែលដើម្បីបញ្ជាក់ ហើយរង់ចាំម្ចាស់ហាងបើកសិទ្ធិ។");
      setMode("login");
    }
  }

  return (
    <div className="pt-safe flex min-h-dvh items-center justify-center bg-gradient-to-b from-brand-50 to-stone-100 px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <span className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-brand-700 text-white shadow-lg shadow-brand-700/20">
            <Soup className="h-7 w-7" />
          </span>
          <h1 className="text-2xl font-bold">គ្រប់គ្រងហាង</h1>
          <p className="text-sm text-stone-500">បញ្ជាទិញ · ស្តុក · ការពារវិក្កយបត្របំប៉ោង</p>
        </div>

        <form onSubmit={onSubmit} className="space-y-4 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-stone-200">
          {mode === "signup" && (
            <Field label="ឈ្មោះពេញ">
              <input className={inputCls} value={fullName} onChange={(e) => setFullName(e.target.value)} required />
            </Field>
          )}
          <Field label="អ៊ីមែល">
            <input
              className={inputCls}
              type="email"
              autoComplete="email"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </Field>
          <Field label="លេខសម្ងាត់">
            <input
              className={inputCls}
              type="password"
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </Field>

          {error && <Notice tone="error">{error}</Notice>}
          {info && <Notice tone="success">{info}</Notice>}

          <Button type="submit" className="w-full" disabled={busy}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {mode === "login" ? "ចូលប្រើ" : "ចុះឈ្មោះ"}
          </Button>

          <button
            type="button"
            onClick={() => setMode(mode === "login" ? "signup" : "login")}
            className="w-full text-center text-sm text-brand-700 hover:underline"
          >
            {mode === "login" ? "បុគ្គលិកថ្មី? ចុះឈ្មោះនៅទីនេះ" : "មានគណនីរួចហើយ? ចូលប្រើ"}
          </button>
        </form>
      </div>
    </div>
  );
}
