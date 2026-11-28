-- =====================================================================
-- Migration 0002 (Phase 2): លាក់ ceiling_price_snapshot ពីបុគ្គលិក + RPC សម្រាប់ UI
-- =====================================================================

-- purchase_order_items.ceiling_price_snapshot អាចបង្ហាញតម្លៃពិដានដល់បុគ្គលិក
-- → ប្រើ column-level privilege: authenticated អានបានតែ column ខាងក្រោម
-- (ចំណាំ: UI ត្រូវ select column ជាក់លាក់ — កុំប្រើ select=*)
revoke select on public.purchase_order_items from anon, authenticated;
grant select (id, po_id, ingredient_id, requested_qty, received_qty, unit_price_khr,
              line_total_khr, flags, created_at)
  on public.purchase_order_items to authenticated;

-- ម្ចាស់: តម្លៃពិដានបច្ចុប្បន្ន + snapshot ពេលទទួល សម្រាប់ PO មួយ
create or replace function public.po_item_ceilings(p_po_id uuid)
returns table (
  item_id uuid, ingredient_id uuid, ceiling_price_khr bigint,
  max_daily_qty numeric, ceiling_at_receipt bigint)
language sql stable security definer set search_path = public as $$
  select i.id, i.ingredient_id, c.ceiling_price_khr, c.max_daily_qty, i.ceiling_price_snapshot
  from public.purchase_order_items i
  left join public.ingredient_controls c on c.ingredient_id = i.ingredient_id
  where i.po_id = p_po_id and public.is_owner()
$$;
revoke execute on function public.po_item_ceilings(uuid) from public, anon;
grant execute on function public.po_item_ceilings(uuid) to authenticated;

-- stock_variance_internal / raise_alert / evaluate_purchase_order: ធានាថា client ហៅមិនបាន
-- (Supabase ផ្តល់ EXECUTE ដល់ anon/authenticated ដោយ default)
revoke execute on function public.stock_variance_internal(date) from public, anon, authenticated;
