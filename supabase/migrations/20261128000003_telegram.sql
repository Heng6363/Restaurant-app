-- =====================================================================
-- Migration 0003 (Phase 3): Telegram — alert queue, link codes, cron (service_role)
-- =====================================================================

-- តើសំណើមកពី service_role key (Vercel Cron / API server) ឬទេ?
-- Supabase ដាក់ role ក្នុង JWT claims → auth.role()
create or replace function public.is_service_role()
returns boolean language sql stable as $$
  select coalesce(auth.role() = 'service_role', false)
$$;

-- ---------------------------------------------------------------------
-- 1. Alert delivery queue
-- ---------------------------------------------------------------------
alter table public.alerts
  add column if not exists telegram_attempts   int not null default 0,
  add column if not exists telegram_claimed_at timestamptz;

-- យក alerts ដែលមិនទាន់ផ្ញើ (lock ដើម្បីកុំឱ្យ webhook ២ ផ្ញើស្ទួន)
-- ព្យាយាមម្តងទៀតបើបរាជ័យ រហូតដល់ ៥ ដង
create or replace function public.claim_pending_alerts(p_limit int default 20)
returns setof public.alerts language plpgsql security definer set search_path = public as $$
begin
  if not public.is_service_role() then
    raise exception 'service_role only' using errcode = '42501';
  end if;
  return query
  update public.alerts a
     set telegram_claimed_at = now(), telegram_attempts = a.telegram_attempts + 1
   where a.id in (
     select x.id from public.alerts x
      where x.telegram_sent_at is null
        and x.telegram_attempts < 5
        and (x.telegram_claimed_at is null or x.telegram_claimed_at < now() - interval '2 minutes')
      order by x.created_at
      limit p_limit
      for update skip locked)
  returning a.*;
end $$;

-- ---------------------------------------------------------------------
-- 2. ភ្ជាប់ Telegram ដោយ link មួយដង (មិនចាំបាច់ចម្លង chat id)
-- ---------------------------------------------------------------------
create table if not exists public.telegram_link_codes (
  code        text primary key,
  created_by  uuid references public.profiles(id) on delete cascade,
  expires_at  timestamptz not null default now() + interval '15 minutes'
);
alter table public.telegram_link_codes enable row level security;
-- គ្មាន policy → client អាន/សរសេរមិនបាន (តែ RPC ខាងក្រោម)

create or replace function public.create_telegram_link_code()
returns text language plpgsql security definer set search_path = public as $$
declare v_code text;
begin
  if not public.is_owner() then
    raise exception 'មានតែម្ចាស់ហាងទេដែលអាចភ្ជាប់ Telegram បាន' using errcode = '42501';
  end if;
  delete from public.telegram_link_codes where expires_at < now() or created_by = auth.uid();
  v_code := substr(replace(gen_random_uuid()::text, '-', ''), 1, 20);
  insert into public.telegram_link_codes (code, created_by) values (v_code, auth.uid());
  return v_code;
end $$;

-- ហៅដោយ Telegram webhook (service_role): /start <code>
create or replace function public.consume_telegram_link_code(p_code text, p_chat_id text)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_found boolean;
begin
  if not public.is_service_role() then
    raise exception 'service_role only' using errcode = '42501';
  end if;
  delete from public.telegram_link_codes
   where code = p_code and expires_at > now()
  returning true into v_found;
  if not coalesce(v_found, false) then
    return false;
  end if;
  update public.app_settings set telegram_chat_id = p_chat_id where id = 1;
  return true;
end $$;

-- ---------------------------------------------------------------------
-- 3. Variance សម្រាប់របាយការណ៍ Telegram (service_role only)
-- ---------------------------------------------------------------------
create or replace function public.stock_variance_report(p_date date)
returns table (
  ingredient_id uuid, code text, name_km text, category public.ingredient_category,
  unit public.unit_type, opening_qty numeric, purchased_qty numeric,
  used_dish_qty numeric, used_batch_qty numeric, expected_qty numeric,
  counted_qty numeric, variance_qty numeric, shortage_pct numeric,
  unit_cost_khr numeric, loss_khr numeric, is_breach boolean)
language sql stable security definer set search_path = public as $$
  select * from public.stock_variance_internal(p_date)
  where public.is_service_role() or public.is_owner()
$$;

-- ---------------------------------------------------------------------
-- 4. close_day: អនុញ្ញាត service_role (Cron ម៉ោង ២២:០០)
-- ---------------------------------------------------------------------
create or replace function public.close_day(p_date date default public.today_kh())
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  c       record;
  b       record;
  v       record;
  v_loss  numeric := 0;
  v_items jsonb := '[]';
  v_sum   jsonb;
begin
  -- Phase 3: អនុញ្ញាត service_role (Vercel Cron) ផងដែរ
  if not (public.has_role('owner', 'receiver') or public.is_service_role()) then
    raise exception 'គ្មានសិទ្ធិបិទថ្ងៃ' using errcode = '42501';
  end if;
  if not public.is_owner() and not public.is_service_role() and p_date <> public.today_kh() then
    raise exception 'អាចបិទបានតែថ្ងៃនេះប៉ុណ្ណោះ';
  end if;

  -- (1) Category & Food cost caps — ហៅដោយផ្ទាល់ (bypass is_owner filter)
  with s as (select * from public.app_settings where id = 1),
  rev as (select coalesce(sum(qty_sold * unit_price_khr), 0)::numeric r
          from public.daily_sales where sale_date = p_date),
  sp as (select coalesce(sum(spend_khr) filter (where category = 'vegetable'), 0) veg,
                coalesce(sum(spend_khr) filter (where category = 'spice_oil_sauce'), 0) spice,
                coalesce(sum(spend_khr) filter (where category <> 'other'), 0) food
         from public.v_daily_purchase_by_category where po_date = p_date)
  select rev.r, sp.veg, sp.spice, sp.food, s.vegetable_cap_pct, s.spice_cap_pct, s.food_cost_cap_pct
    into c from rev, sp, s;

  if c.r > 0 and c.veg / c.r * 100 > c.vegetable_cap_pct then
    perform public.raise_alert('category_cap', 'warning', 'ចំណាយបន្លែលើស ' || c.vegetable_cap_pct || '%',
      format('ថ្ងៃ %s: បន្លែ %s៛ = %s%% នៃចំណូល %s៛', p_date, c.veg, round(c.veg / c.r * 100, 1), c.r),
      p_date, null, null, jsonb_build_object('category', 'vegetable'), 'veg:' || p_date);
  end if;
  if c.r > 0 and c.spice / c.r * 100 > c.spice_cap_pct then
    perform public.raise_alert('category_cap', 'warning', 'ចំណាយគ្រឿងទេសលើស ' || c.spice_cap_pct || '%',
      format('ថ្ងៃ %s: គ្រឿងទេស/ប្រេង/ទឹកត្រី %s៛ = %s%% នៃចំណូល', p_date, c.spice, round(c.spice / c.r * 100, 1)),
      p_date, null, null, jsonb_build_object('category', 'spice_oil_sauce'), 'spice:' || p_date);
  end if;
  if c.r > 0 and c.food / c.r * 100 > c.food_cost_cap_pct then
    perform public.raise_alert('food_cost_cap', 'critical', 'Food Cost លើស ' || c.food_cost_cap_pct || '%',
      format('ថ្ងៃ %s: Food cost %s៛ = %s%% នៃចំណូល %s៛', p_date, c.food, round(c.food / c.r * 100, 1), c.r),
      p_date, null, null, '{}', 'food:' || p_date);
  end if;

  -- (2) Batch over-cook > 25%
  for b in
    with s as (select batch_overcook_pct t from public.app_settings where id = 1),
    cooked as (select batch_recipe_id, sum(batches) n from public.batch_cooks
               where cook_date = p_date group by batch_recipe_id),
    sold as (select mb.batch_recipe_id, sum(ds.qty_sold * mb.servings_per_dish) q
             from public.daily_sales ds join public.menu_item_batches mb using (menu_item_id)
             where ds.sale_date = p_date group by mb.batch_recipe_id)
    select br.id, br.name_km, br.yield_servings y, ck.n, coalesce(so.q, 0) q, s.t
    from cooked ck join public.batch_recipes br on br.id = ck.batch_recipe_id
    left join sold so on so.batch_recipe_id = br.id cross join s
    where ck.n > 0 and (coalesce(so.q, 0) = 0
          or (ck.n * br.yield_servings - so.q) / so.q * 100 > s.t)
  loop
    perform public.raise_alert('batch_overcook', 'warning', 'ស្លឆ្នាំងលើស: ' || b.name_km,
      format('ថ្ងៃ %s: ស្ល %s ឆ្នាំង (≈%s ចាន) តែលក់បាន %s ចាន', p_date, b.n, b.n * b.y, b.q),
      p_date, 'batch_recipes', b.id, jsonb_build_object('batches', b.n, 'sold', b.q), 'batch:' || b.id || ':' || p_date);
  end loop;

  -- (3) Stock variance > 5%
  for v in
    select * from public.stock_variance_internal(p_date) where is_breach
  loop
    v_loss := v_loss + coalesce(v.loss_khr, 0);
    v_items := v_items || jsonb_build_object('name', v.name_km, 'unit', v.unit,
      'expected', v.expected_qty, 'counted', v.counted_qty, 'pct', v.shortage_pct, 'loss', v.loss_khr);
  end loop;
  if jsonb_array_length(v_items) > 0 then
    perform public.raise_alert('stock_variance', 'critical', 'ស្តុកបាត់លើស 5%',
      format('ថ្ងៃ %s: %s មុខ បាត់លើសកម្រិត — ខាតបង់ប៉ាន់ស្មាន %s៛', p_date, jsonb_array_length(v_items), v_loss),
      p_date, null, null, jsonb_build_object('items', v_items, 'total_loss_khr', v_loss), 'variance:' || p_date);
  end if;

  v_sum := jsonb_build_object('revenue', c.r, 'vegetable', c.veg, 'spice', c.spice,
                              'food_cost', c.food, 'variance_loss_khr', v_loss);
  insert into public.day_closures (close_date, closed_by, summary)
  values (p_date, auth.uid(), v_sum)
  on conflict (close_date) do update set summary = excluded.summary, closed_at = now(), closed_by = excluded.closed_by;

  return v_sum;
end $$;

-- ---------------------------------------------------------------------
-- 5. Privileges
-- ---------------------------------------------------------------------
revoke execute on function public.claim_pending_alerts(int)               from public, anon, authenticated;
revoke execute on function public.consume_telegram_link_code(text, text)  from public, anon, authenticated;
revoke execute on function public.stock_variance_report(date)             from public, anon;
revoke execute on function public.create_telegram_link_code()             from public, anon;
grant  execute on function public.create_telegram_link_code()             to authenticated;
grant  execute on function public.stock_variance_report(date)             to authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.claim_pending_alerts(int)              to service_role;
    grant execute on function public.consume_telegram_link_code(text, text) to service_role;
    grant execute on function public.stock_variance_report(date)            to service_role;
    grant execute on function public.close_day(date)                        to service_role;
  end if;
end $$;
