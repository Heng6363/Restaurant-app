import type { Category, Flag, POStatus, Role, Unit } from "@/types/app";

export type Tone = "neutral" | "green" | "amber" | "red" | "blue";

export const TZ = "Asia/Phnom_Penh";
const KH_DIGITS = "០១២៣៤៥៦៧៨៩";

/** ប្ដូរលេខឡាតាំង → លេខខ្មែរ */
export function kh(v: string | number): string {
  return String(v).replace(/\d/g, (d) => KH_DIGITS[Number(d)]);
}

export function num(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

const isBlank = (v: unknown) => v === null || v === undefined || v === "";

export function formatKHR(v: unknown): string {
  if (isBlank(v)) return "—";
  return kh(Math.round(num(v)).toLocaleString("en-US")) + "៛";
}

export function formatQty(v: unknown, maxDigits = 2): string {
  if (isBlank(v)) return "—";
  return kh(num(v).toLocaleString("en-US", { maximumFractionDigits: maxDigits }));
}

export function formatPct(v: unknown, digits = 1): string {
  if (isBlank(v)) return "—";
  return kh(num(v).toFixed(digits)) + "%";
}

/** សម្រាប់ axis ក្រាហ្វ (ខ្លី) */
export function compactKHR(v: number): string {
  if (Math.abs(v) >= 1_000_000) return (v / 1_000_000).toFixed(1) + "M";
  if (Math.abs(v) >= 1_000) return Math.round(v / 1_000) + "k";
  return String(v);
}

/** កាលបរិច្ឆេទថ្ងៃនេះ (ម៉ោងភ្នំពេញ) ជា YYYY-MM-DD */
export function todayKH(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function addDays(iso: string, days: number): string {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function isISODate(s: unknown): s is string {
  return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
}

const KH_MONTHS = ["មករា", "កុម្ភៈ", "មីនា", "មេសា", "ឧសភា", "មិថុនា", "កក្កដា", "សីហា", "កញ្ញា", "តុលា", "វិច្ឆិកា", "ធ្នូ"];
const KH_WEEKDAYS = ["អាទិត្យ", "ច័ន្ទ", "អង្គារ", "ពុធ", "ព្រហស្បតិ៍", "សុក្រ", "សៅរ៍"];

export function formatDateKH(iso: string, withWeekday = false): string {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  const wd = KH_WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${withWeekday ? `ថ្ងៃ${wd} ` : ""}${kh(d)} ${KH_MONTHS[m - 1]} ${kh(y)}`;
}

export function formatDayShort(iso: string): string {
  const [, m, d] = iso.split("-");
  return `${d}/${m}`;
}

export function formatTimeKH(ts: string): string {
  const t = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }).format(new Date(ts));
  return kh(t);
}

export const UNIT_KM: Record<Unit, string> = {
  kg: "គ.ក",
  g: "ក្រាម",
  l: "លីត្រ",
  ml: "ម.ល",
  pcs: "ដុំ",
  pack: "កញ្ចប់",
};

export const CATEGORY_ORDER: Category[] = ["meat", "vegetable", "spice_oil_sauce", "staple", "beverage", "other"];

export const CATEGORY_KM: Record<Category, string> = {
  meat: "សាច់ / ឆ្អឹង",
  vegetable: "បន្លែ / ស្លឹកជី",
  spice_oil_sauce: "គ្រឿងទេស / ប្រេង / ទឹកត្រី",
  staple: "អង្ករ / គុយទាវ / មី",
  beverage: "ភេសជ្ជៈ",
  other: "ផ្សេងៗ",
};

export const CATEGORY_COLOR: Record<Category, string> = {
  meat: "#e11d48",
  vegetable: "#16a34a",
  spice_oil_sauce: "#f59e0b",
  staple: "#0ea5e9",
  beverage: "#8b5cf6",
  other: "#a8a29e",
};

export const STATUS_META: Record<POStatus, { label: string; tone: Tone }> = {
  requested: { label: "សំណើ", tone: "blue" },
  received: { label: "រង់ចាំអនុម័ត", tone: "amber" },
  on_hold: { label: "ផ្អាក", tone: "red" },
  approved: { label: "បានអនុម័ត", tone: "green" },
  rejected: { label: "បដិសេធ", tone: "red" },
  cancelled: { label: "បោះបង់", tone: "neutral" },
};

export const FLAG_META: Record<Flag, { label: string; tone: Tone }> = {
  price_cap: { label: "តម្លៃលើសពិដាន", tone: "red" },
  quantity_cap: { label: "បរិមាណលើសកម្រិត", tone: "red" },
  duplicate_order: { label: "បញ្ជាទិញស្ទួន", tone: "amber" },
};

export const ROLE_KM: Record<Role, string> = {
  kitchen: "ចុងភៅ",
  receiver: "អ្នកគិតលុយ / ទទួលទំនិញ",
  owner: "ម្ចាស់ហាង",
};
