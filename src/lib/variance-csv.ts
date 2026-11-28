import { CATEGORY_KM, UNIT_KM } from "@/lib/format";
import type { VarianceRow } from "@/types/app";

export const VARIANCE_HEADERS = [
  "លេខកូដ",
  "មុខទំនិញ",
  "ប្រភេទ",
  "ឯកតា",
  "ស្តុកដើមគ្រា",
  "ទិញចូល(អនុម័ត)",
  "ប្រើតាមចាន",
  "ប្រើតាមឆ្នាំង",
  "ស្តុកត្រូវសល់",
  "ស្តុករាប់ជាក់ស្តែង",
  "លម្អៀង",
  "បាត់(%)",
  "តម្លៃ/ឯកតា(៛)",
  "ខាតបង់(៛)",
  "លើសកម្រិត",
];

/** PostgREST អាចបញ្ជូន numeric ជា string — ប្ដូរជាលេខ */
const n = (v: unknown) => (v === null || v === undefined || v === "" ? "" : Number(v));

export function varianceRows(rows: VarianceRow[]): (string | number)[][] {
  return rows.map((r) => [
    r.code,
    r.name_km,
    CATEGORY_KM[r.category],
    UNIT_KM[r.unit],
    n(r.opening_qty),
    n(r.purchased_qty),
    n(r.used_dish_qty),
    n(r.used_batch_qty),
    n(r.expected_qty),
    n(r.counted_qty),
    n(r.variance_qty),
    n(r.shortage_pct),
    n(r.unit_cost_khr),
    n(r.loss_khr),
    r.is_breach ? "បាទ/ចាស" : "",
  ]);
}

const escCsv = (v: unknown) => {
  const s = String(v ?? "");
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** CSV + BOM ដើម្បីឱ្យ Excel អានអក្សរខ្មែរ (UTF-8) ត្រឹមត្រូវ */
export function varianceCsv(rows: VarianceRow[]): string {
  return "﻿" + [VARIANCE_HEADERS, ...varianceRows(rows)].map((r) => r.map(escCsv).join(",")).join("\r\n");
}
