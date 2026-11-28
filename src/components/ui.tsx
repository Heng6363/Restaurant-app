import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import { FLAG_META, STATUS_META, type Tone } from "@/lib/format";
import type { Flag, POStatus } from "@/types/app";

export function cn(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

/* ---------- Button ---------- */
type Variant = "primary" | "secondary" | "danger" | "ghost";
const VARIANTS: Record<Variant, string> = {
  primary: "bg-brand-700 text-white hover:bg-brand-800 disabled:bg-brand-300",
  secondary: "bg-white text-stone-800 ring-1 ring-inset ring-stone-300 hover:bg-stone-50 disabled:text-stone-400",
  danger: "bg-rose-600 text-white hover:bg-rose-700 disabled:bg-rose-300",
  ghost: "text-stone-700 hover:bg-stone-200/60",
};
const BTN =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition active:scale-[.98] disabled:cursor-not-allowed disabled:active:scale-100";

export function Button({ variant = "primary", className, ...props }: ComponentProps<"button"> & { variant?: Variant }) {
  return <button className={cn(BTN, VARIANTS[variant], className)} {...props} />;
}

export function LinkButton({
  variant = "primary",
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: Variant }) {
  return <Link className={cn(BTN, VARIANTS[variant], className)} {...props} />;
}

/* ---------- Card ---------- */
export function Card({ className, ...p }: ComponentProps<"div">) {
  return <div className={cn("rounded-2xl bg-white p-4 shadow-sm ring-1 ring-stone-200/80 md:p-5", className)} {...p} />;
}

export function CardTitle({ children, action, sub }: { children: ReactNode; action?: ReactNode; sub?: ReactNode }) {
  return (
    <div className="mb-3 flex items-start justify-between gap-3">
      <div>
        <h2 className="text-base font-semibold text-stone-900">{children}</h2>
        {sub && <p className="text-xs text-stone-500">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

/* ---------- Badge ---------- */
const TONES: Record<Tone, string> = {
  neutral: "bg-stone-100 text-stone-700 ring-stone-200",
  green: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  amber: "bg-amber-50 text-amber-800 ring-amber-200",
  red: "bg-rose-50 text-rose-700 ring-rose-200",
  blue: "bg-sky-50 text-sky-700 ring-sky-200",
};

export function Badge({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset",
        TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function StatusBadge({ status }: { status: POStatus }) {
  const m = STATUS_META[status];
  return <Badge tone={m.tone}>{m.label}</Badge>;
}

export function FlagBadges({ flags }: { flags: string[] | null | undefined }) {
  if (!flags?.length) return null;
  return (
    <span className="inline-flex flex-wrap gap-1">
      {flags.map((f) => {
        const m = FLAG_META[f as Flag];
        return (
          <Badge key={f} tone={m?.tone ?? "amber"}>
            <AlertTriangle className="h-3 w-3" />
            {m?.label ?? f}
          </Badge>
        );
      })}
    </span>
  );
}

/* ---------- Layout bits ---------- */
export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-xl font-bold leading-snug text-stone-900 md:text-2xl">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-stone-500">{subtitle}</p>}
      </div>
      {action && <div className="flex flex-wrap gap-2">{action}</div>}
    </div>
  );
}

export function Stat({
  label,
  value,
  sub,
  tone = "neutral",
  icon,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: Tone;
  icon?: ReactNode;
}) {
  const accent: Record<Tone, string> = {
    neutral: "text-stone-900",
    green: "text-emerald-700",
    amber: "text-amber-700",
    red: "text-rose-600",
    blue: "text-sky-700",
  };
  return (
    <Card className="p-3.5 md:p-4">
      <div className="flex items-center justify-between gap-2 text-xs font-medium text-stone-500">
        <span className="truncate">{label}</span>
        {icon}
      </div>
      <div className={cn("tabular mt-1 truncate text-lg font-bold md:text-2xl", accent[tone])}>{value}</div>
      {sub && <div className="mt-0.5 truncate text-xs text-stone-500">{sub}</div>}
    </Card>
  );
}

export function EmptyState({ icon, title, children }: { icon?: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-stone-300 bg-white/60 px-6 py-10 text-center">
      {icon && <div className="mb-2 text-stone-400">{icon}</div>}
      <p className="font-medium text-stone-700">{title}</p>
      {children && <div className="mt-1 text-sm text-stone-500">{children}</div>}
    </div>
  );
}

type NoticeTone = "info" | "warn" | "error" | "success";
export function Notice({ tone = "info", children, className }: { tone?: NoticeTone; children: ReactNode; className?: string }) {
  const map = {
    info: { cls: "bg-sky-50 text-sky-800 ring-sky-200", Icon: Info },
    warn: { cls: "bg-amber-50 text-amber-900 ring-amber-200", Icon: AlertTriangle },
    error: { cls: "bg-rose-50 text-rose-800 ring-rose-200", Icon: XCircle },
    success: { cls: "bg-emerald-50 text-emerald-800 ring-emerald-200", Icon: CheckCircle2 },
  }[tone];
  return (
    <div className={cn("flex gap-2.5 rounded-xl px-3.5 py-3 text-sm ring-1 ring-inset", map.cls, className)}>
      <map.Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/* ---------- Forms ---------- */
export const inputCls =
  "w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-base outline-none transition placeholder:text-stone-400 focus:border-brand-600 focus:ring-2 focus:ring-brand-600/20 disabled:bg-stone-100 disabled:text-stone-500";

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-stone-700">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-stone-500">{hint}</span>}
    </label>
  );
}
