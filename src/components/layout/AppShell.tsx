"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, Soup } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { ROLE_KM } from "@/lib/format";
import { cn } from "@/components/ui";
import type { Role } from "@/types/app";
import { isActive, navFor } from "./nav";

function useSignOut() {
  const router = useRouter();
  return async () => {
    await createClient().auth.signOut();
    router.replace("/login");
    router.refresh();
  };
}

/** Sidebar (កុំព្យូទ័រ ≥ md) */
export function Sidebar({ role, name, shopName }: { role: Role; name: string; shopName: string }) {
  const pathname = usePathname();
  const signOut = useSignOut();
  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-stone-200 bg-white md:flex">
      <div className="flex items-center gap-2.5 px-5 py-5">
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-700 text-white">
          <Soup className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <p className="truncate font-bold leading-tight">{shopName}</p>
          <p className="text-xs text-stone-500">ប្រព័ន្ធគ្រប់គ្រង</p>
        </div>
      </div>
      <nav className="flex-1 space-y-1 px-3">
        {navFor(role).map((n) => {
          const active = isActive(pathname, n.href);
          return (
            <Link
              key={n.href}
              href={n.href}
              className={cn(
                "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition",
                active ? "bg-brand-50 text-brand-800" : "text-stone-600 hover:bg-stone-100",
              )}
            >
              <n.icon className={cn("h-5 w-5", active ? "text-brand-700" : "text-stone-400")} />
              {n.long}
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-stone-200 p-3">
        <div className="px-3 pb-2">
          <p className="truncate text-sm font-medium">{name || "—"}</p>
          <p className="text-xs text-stone-500">{ROLE_KM[role]}</p>
        </div>
        <button
          onClick={signOut}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-stone-600 hover:bg-stone-100"
        >
          <LogOut className="h-5 w-5 text-stone-400" />
          ចាកចេញ
        </button>
      </div>
    </aside>
  );
}

/** Header ខាងលើ (ទូរស័ព្ទ) */
export function MobileHeader({ role, name, shopName }: { role: Role; name: string; shopName: string }) {
  const signOut = useSignOut();
  return (
    <header className="pt-safe sticky top-0 z-30 border-b border-stone-200 bg-white/90 backdrop-blur md:hidden">
      <div className="flex h-14 items-center justify-between px-4">
        <div className="flex min-w-0 items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-700 text-white">
            <Soup className="h-4 w-4" />
          </span>
          <div className="min-w-0 leading-tight">
            <p className="truncate text-sm font-bold">{shopName}</p>
            <p className="truncate text-[11px] text-stone-500">
              {name} · {ROLE_KM[role]}
            </p>
          </div>
        </div>
        <button onClick={signOut} aria-label="ចាកចេញ" className="grid h-10 w-10 place-items-center rounded-lg text-stone-500 hover:bg-stone-100">
          <LogOut className="h-5 w-5" />
        </button>
      </div>
    </header>
  );
}

/** Bottom Navigation Bar (ទូរស័ព្ទ) */
export function BottomNav({ role }: { role: Role }) {
  const pathname = usePathname();
  const items = navFor(role);
  return (
    <nav className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-stone-200 bg-white/95 backdrop-blur md:hidden">
      <div className="grid" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map((n) => {
          const active = isActive(pathname, n.href);
          return (
            <Link
              key={n.href}
              href={n.href}
              className={cn(
                "flex h-16 flex-col items-center justify-center gap-0.5 text-[11px] font-medium",
                active ? "text-brand-700" : "text-stone-500",
              )}
            >
              <span className={cn("grid h-7 w-12 place-items-center rounded-full transition", active && "bg-brand-100")}>
                <n.icon className="h-5 w-5" />
              </span>
              <span className="truncate">{n.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
