import Link from "next/link";
import { Plus, ShoppingCart } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, EmptyState, LinkButton, PageHeader, cn } from "@/components/ui";
import { POCard, PO_LIST_SELECT, type POListRow } from "@/components/purchases/POCard";
import type { POStatus, Role } from "@/types/app";

export const metadata = { title: "ការបញ្ជាទិញ" };
export const dynamic = "force-dynamic";

const TABS: { key: string; label: string; statuses: POStatus[] | null }[] = [
  { key: "pending", label: "រង់ចាំអនុម័ត", statuses: ["received", "on_hold"] },
  { key: "requested", label: "សំណើ (មិនទាន់ទទួល)", statuses: ["requested"] },
  { key: "approved", label: "បានអនុម័ត", statuses: ["approved"] },
  { key: "rejected", label: "បដិសេធ / បោះបង់", statuses: ["rejected", "cancelled"] },
  { key: "all", label: "ទាំងអស់", statuses: null },
];

const DEFAULT_TAB: Record<Role, string> = { owner: "pending", receiver: "requested", kitchen: "requested" };

export default async function PurchasesPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const profile = await requireRole();
  const sp = await searchParams;
  const tab = TABS.find((t) => t.key === sp.tab) ?? TABS.find((t) => t.key === DEFAULT_TAB[profile.role])!;

  const supabase = await createClient();
  let q = supabase.from("purchase_orders").select(PO_LIST_SELECT).order("created_at", { ascending: false }).limit(60);
  if (tab.statuses) q = q.in("status", tab.statuses);
  const { data, error } = await q;
  const rows = (data ?? []) as unknown as POListRow[];

  return (
    <div>
      <PageHeader
        title="ការបញ្ជាទិញ & វិក្កយបត្រ"
        subtitle={
          profile.role === "receiver"
            ? "ជ្រើសសំណើដើម្បីថ្លឹង និងថតវិក្កយបត្រ"
            : profile.role === "owner"
              ? "ពិនិត្យ និងអនុម័តវិក្កយបត្រ"
              : "ស្នើសុំទិញគ្រឿងផ្សំ"
        }
        action={
          <LinkButton href="/purchases/new">
            <Plus className="h-4 w-4" /> ស្នើសុំថ្មី
          </LinkButton>
        }
      />

      <div className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:px-0">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={`/purchases?tab=${t.key}`}
            className={cn(
              "whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-medium ring-1 ring-inset transition",
              t.key === tab.key ? "bg-brand-700 text-white ring-brand-700" : "bg-white text-stone-600 ring-stone-200 hover:bg-stone-50",
            )}
          >
            {t.label}
          </Link>
        ))}
      </div>

      <Card className="py-1 md:py-2">
        {error ? (
          <p className="py-6 text-center text-sm text-rose-600">{error.message}</p>
        ) : rows.length ? (
          <div className="divide-y divide-stone-100">
            {rows.map((po) => (
              <POCard key={po.id} po={po} />
            ))}
          </div>
        ) : (
          <div className="py-4">
            <EmptyState icon={<ShoppingCart className="h-8 w-8" />} title="គ្មានការបញ្ជាទិញ" />
          </div>
        )}
      </Card>
    </div>
  );
}
