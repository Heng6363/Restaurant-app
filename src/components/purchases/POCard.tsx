import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { FlagBadges, StatusBadge } from "@/components/ui";
import { formatDateKH, formatKHR, kh } from "@/lib/format";
import type { POStatus } from "@/types/app";

export interface POListRow {
  id: string;
  po_no: number;
  po_date: string;
  status: POStatus;
  total_khr: number;
  flags: string[];
  note: string | null;
  suppliers: { name: string } | null;
  purchase_order_items: { id: string }[];
}

export const PO_LIST_SELECT =
  "id, po_no, po_date, status, total_khr, flags, note, created_at, suppliers(name), purchase_order_items(id)";

export function POCard({ po }: { po: POListRow }) {
  return (
    <Link
      href={`/purchases/${po.id}`}
      className="flex items-center gap-3 rounded-xl px-1 py-3 transition hover:bg-stone-50"
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">PO #{kh(po.po_no)}</span>
          <StatusBadge status={po.status} />
          <FlagBadges flags={po.flags} />
        </div>
        <p className="truncate text-sm text-stone-500">
          {po.suppliers?.name ?? "មិនទាន់កំណត់អ្នកផ្គត់ផ្គង់"} · {kh(po.purchase_order_items?.length ?? 0)} មុខ ·{" "}
          {formatDateKH(po.po_date)}
        </p>
      </div>
      <div className="text-right">
        <p className="tabular font-bold">{po.total_khr > 0 ? formatKHR(po.total_khr) : "—"}</p>
      </div>
      <ChevronRight className="h-4 w-4 shrink-0 text-stone-400" />
    </Link>
  );
}
