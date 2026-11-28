import { cn } from "@/components/ui";
import { formatKHR, formatPct } from "@/lib/format";

/**
 * បង្ហាញ % ធៀបនឹងកម្រិត (cap)។ របារមានទំហំ 2× cap ហើយបន្ទាត់កណ្តាល = cap
 */
export function RatioMeter({ label, pct, cap, amount }: { label: string; pct: number | null; cap: number; amount: number }) {
  const value = pct ?? 0;
  const width = Math.min(value / (cap * 2), 1) * 100;
  const state = pct === null ? "none" : value > cap ? "over" : value > cap * 0.85 ? "near" : "ok";
  const bar = { none: "bg-stone-300", ok: "bg-emerald-500", near: "bg-amber-400", over: "bg-rose-500" }[state];
  const text = { none: "text-stone-400", ok: "text-emerald-700", near: "text-amber-700", over: "text-rose-600" }[state];

  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
        <span className="font-medium text-stone-700">{label}</span>
        <span className={cn("tabular font-bold", text)}>
          {pct === null ? "—" : formatPct(value)} <span className="text-xs font-normal text-stone-400">/ ≤{formatPct(cap, 0)}</span>
        </span>
      </div>
      <div className="relative h-2.5 overflow-hidden rounded-full bg-stone-100">
        <div className={cn("h-full rounded-full transition-all", bar)} style={{ width: `${width}%` }} />
        <div className="absolute inset-y-0 left-1/2 w-0.5 bg-stone-500/60" />
      </div>
      <p className="mt-1 text-xs text-stone-500">{formatKHR(amount)}</p>
    </div>
  );
}
