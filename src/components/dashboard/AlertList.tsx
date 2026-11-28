import { AlertOctagon, AlertTriangle, Info } from "lucide-react";
import { cn } from "@/components/ui";
import { formatDateKH, formatTimeKH } from "@/lib/format";
import type { AlertRow } from "@/types/app";

const SEV = {
  critical: { Icon: AlertOctagon, cls: "text-rose-600 bg-rose-50" },
  warning: { Icon: AlertTriangle, cls: "text-amber-600 bg-amber-50" },
  info: { Icon: Info, cls: "text-sky-600 bg-sky-50" },
};

export function AlertList({ alerts }: { alerts: AlertRow[] }) {
  if (!alerts.length) return <p className="py-6 text-center text-sm text-stone-500">គ្មានការព្រមាន 🎉</p>;
  return (
    <ul className="divide-y divide-stone-100">
      {alerts.map((a) => {
        const s = SEV[a.severity] ?? SEV.info;
        return (
          <li key={a.id} className={cn("flex gap-3 py-3", a.resolved_at && "opacity-50")}>
            <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-lg", s.cls)}>
              <s.Icon className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold leading-snug">{a.title}</p>
              <p className="break-words text-xs text-stone-600">{a.message}</p>
              <p className="mt-0.5 text-[11px] text-stone-400">
                {formatDateKH(a.alert_date)} · {formatTimeKH(a.created_at)}
                {a.resolved_at && " · បានដោះស្រាយ"}
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
