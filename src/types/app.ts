// Types ដែលប្រើក្នុង UI (ត្រូវនឹង supabase/migrations/*.sql)
// អាចជំនួសដោយ `supabase gen types typescript` នៅពេលក្រោយ

export type Role = "kitchen" | "receiver" | "owner";
export type Unit = "kg" | "g" | "l" | "ml" | "pcs" | "pack";
export type Category = "meat" | "vegetable" | "spice_oil_sauce" | "staple" | "beverage" | "other";
export type POStatus = "requested" | "received" | "on_hold" | "approved" | "rejected" | "cancelled";
export type Flag = "price_cap" | "quantity_cap" | "duplicate_order";

export interface Profile {
  id: string;
  full_name: string;
  phone: string | null;
  role: Role;
  is_active: boolean;
}

export interface AppSettings {
  id: number;
  shop_name: string;
  price_tolerance_pct: number;
  vegetable_cap_pct: number;
  spice_cap_pct: number;
  food_cost_cap_pct: number;
  batch_overcook_pct: number;
  variance_threshold_pct: number;
  auto_approve_clean_invoices: boolean;
  telegram_chat_id: string | null;
}

export interface Ingredient {
  id: string;
  code: string;
  name_km: string;
  category: Category;
  unit: Unit;
  track_stock?: boolean;
}

export interface Supplier {
  id: string;
  name: string;
}

export interface MenuItem {
  id: string;
  code: string;
  name_km: string;
  kind: "dish" | "drink";
  price_khr: number;
}

export interface BatchRecipe {
  id: string;
  code: string;
  name_km: string;
  yield_servings: number;
}

export interface CostRatios {
  revenue_khr: number;
  vegetable_khr: number;
  spice_khr: number;
  food_cost_khr: number;
  vegetable_pct: number | null;
  spice_pct: number | null;
  food_cost_pct: number | null;
  vegetable_breach: boolean;
  spice_breach: boolean;
  food_cost_breach: boolean;
}

export interface BatchCheckRow {
  batch_recipe_id: string;
  name_km: string;
  yield_servings: number;
  batches_cooked: number;
  capacity_servings: number;
  servings_sold: number;
  batches_needed: number;
  over_pct: number | null;
  is_overcook: boolean;
}

export interface VarianceRow {
  ingredient_id: string;
  code: string;
  name_km: string;
  category: Category;
  unit: Unit;
  opening_qty: number;
  purchased_qty: number;
  used_dish_qty: number;
  used_batch_qty: number;
  expected_qty: number;
  counted_qty: number | null;
  variance_qty: number | null;
  shortage_pct: number | null;
  unit_cost_khr: number;
  loss_khr: number | null;
  is_breach: boolean;
}

export interface AlertRow {
  id: string;
  type: string;
  severity: "info" | "warning" | "critical";
  title: string;
  message: string;
  alert_date: string;
  created_at: string;
  resolved_at: string | null;
}
