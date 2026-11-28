"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Badge, Card, CardTitle, Notice, inputCls } from "@/components/ui";
import { ROLE_KM } from "@/lib/format";
import type { Profile, Role } from "@/types/app";

export function UsersTable({ users, meId }: { users: Profile[]; meId: string }) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function patch(id: string, values: Partial<Pick<Profile, "role" | "is_active">>) {
    setBusyId(id);
    setError(null);
    const { error } = await createClient().from("profiles").update(values).eq("id", id);
    setBusyId(null);
    if (error) return setError(error.message);
    router.refresh();
  }

  const pending = users.filter((u) => !u.is_active).length;

  return (
    <Card>
      <CardTitle sub="បុគ្គលិកចុះឈ្មោះខ្លួនឯង → ម្ចាស់កំណត់តួនាទី និងបើកសិទ្ធិ" action={pending ? <Badge tone="amber">រង់ចាំ {pending}</Badge> : null}>
        បុគ្គលិក
      </CardTitle>
      {error && (
        <Notice tone="error" className="mb-3">
          {error}
        </Notice>
      )}
      <ul className="divide-y divide-stone-100">
        {users.map((u) => {
          const me = u.id === meId;
          return (
            <li key={u.id} className="flex flex-wrap items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">
                  {u.full_name || "—"} {me && <span className="text-xs text-stone-400">(អ្នក)</span>}
                </p>
                <p className="text-xs text-stone-500">{u.phone ?? ""}</p>
              </div>
              <select
                className={inputCls + " w-auto py-2 text-sm"}
                value={u.role}
                disabled={me || busyId === u.id}
                onChange={(e) => patch(u.id, { role: e.target.value as Role })}
              >
                {(Object.keys(ROLE_KM) as Role[]).map((r) => (
                  <option key={r} value={r}>
                    {ROLE_KM[r]}
                  </option>
                ))}
              </select>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="h-5 w-5 accent-brand-700"
                  checked={u.is_active}
                  disabled={me || busyId === u.id}
                  onChange={(e) => patch(u.id, { is_active: e.target.checked })}
                />
                សកម្ម
              </label>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
