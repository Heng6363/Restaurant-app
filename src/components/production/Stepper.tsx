"use client";

import { Minus, Plus } from "lucide-react";
import { inputCls } from "@/components/ui";

export function Stepper({
  value,
  onChange,
  step = 1,
  disabled,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  step?: number;
  disabled?: boolean;
  label: string;
}) {
  const n = Number(value) || 0;
  const set = (v: number) => onChange(v <= 0 ? "" : String(Math.round(v * 100) / 100));
  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        disabled={disabled || n <= 0}
        onClick={() => set(n - step)}
        className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-stone-100 text-stone-700 active:scale-95 disabled:opacity-40"
        aria-label={`បន្ថយ ${label}`}
      >
        <Minus className="h-4 w-4" />
      </button>
      <input
        type="number"
        inputMode={step < 1 ? "decimal" : "numeric"}
        min="0"
        step={step}
        disabled={disabled}
        value={value}
        placeholder="0"
        onChange={(e) => onChange(e.target.value)}
        className={inputCls + " tabular h-10 w-16 px-1 py-0 text-center font-semibold"}
        aria-label={label}
      />
      <button
        type="button"
        disabled={disabled}
        onClick={() => set(n + step)}
        className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-700 text-white active:scale-95 disabled:opacity-40"
        aria-label={`បន្ថែម ${label}`}
      >
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
}
