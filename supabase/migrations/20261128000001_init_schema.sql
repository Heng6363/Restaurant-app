-- =====================================================================
-- ប្រព័ន្ធគ្រប់គ្រងការបញ្ជាទិញ ស្តុក និងទប់ស្កាត់ការបំប៉ោងវិក្កយបត្រ
-- Restaurant Purchase / Stock / Anti-Fraud — Supabase (PostgreSQL 15+)
-- Migration 0001 : schema + functions + RLS + storage
-- Timezone អាជីវកម្ម: Asia/Phnom_Penh  |  រូបិយប័ណ្ណ: KHR (រៀល គ្មានខ្ទង់ទសភាគ)
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 0. ENUMS
-- ---------------------------------------------------------------------
create type public.user_role as enum ('kitchen', 'receiver', 'owner');

create type public.ingredient_category as enum (
  'meat',            -- សាច់ / ឆ្អឹង
  'vegetable',       -- បន្លែ / ស្លឹកជី          (cap ≤ 5% នៃចំណូល)
  'spice_oil_sauce', -- គ្រឿងទេស / ប្រេងឆា / ទឹកត្រី (cap ≤ 4% នៃចំណូល)
  'staple',          -- អង្ករ / គុយទាវ / មី / ហ្វឺ / នំបុ័ង
  'beverage',        -- កាហ្វេ / តែ / ទឹកដោះគោ / ទឹកកក
  'other'
);

create type public.unit_type as enum ('kg', 'g', 'l', 'ml', 'pcs', 'pack');

create type public.po_status as enum (
  'requested',  -- ចុងភៅស្នើសុំ
  'received',   -- អ្នកទទួលបានថ្លឹង + ថតវិក្កយបត្រ (រង់ចាំម្ចាស់ពិនិត្យ)
  'on_hold',    -- ត្រូវបានផ្អាកដោយក្បួន Fraud (Price/Quantity cap)
  'approved',   -- ម្ចាស់អនុម័ត → រាប់បញ្ចូលស្តុក
  'rejected',   -- ម្ចាស់បដិសេធ
  'cancelled'
);

create type public.alert_type as enum (
  'price_cap',          -- តម្លៃលើសពិដាន > 10%
  'quantity_cap',       -- បរិមាណលើសកម្រិតប្រចាំថ្ងៃ
  'duplicate_order',    -- មុខទំនិញដដែល អ្នកផ្គត់ផ្គង់ដដែល ថ្ងៃតែមួយ
  'category_cap',       -- បន្លែ > 5%, គ្រឿងទេស > 4%
  'food_cost_cap',      -- Food cost > 38%
  'batch_overcook',     -- ស្លឆ្នាំងលើសចានលក់ > 25%
  'stock_variance',     -- ស្តុកបាត់ > 5%
  'system'
);

create type public.alert_severity as enum ('info', 'warning', 'critical');

-- ---------------------------------------------------------------------
-- 1. HELPERS (timezone)
-- ---------------------------------------------------------------------
create or replace function public.today_kh()
returns date language sql stable as $$
  select (now() at time zone 'Asia/Phnom_Penh')::date
$$;

-- ---------------------------------------------------------------------
-- 2. USERS / PROFILES (RBAC)
-- ---------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text not null default '',
  phone       text,
  role        public.user_role not null default 'kitchen',
  is_active   boolean not null default false,   -- ម្ចាស់ត្រូវបើកសិទ្ធិមុននឹងប្រើបាន
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- បង្កើត profile ស្វ័យប្រវត្តិ ពេលមានអ្នកចុះឈ្មោះ (inactive រហូតដល់ owner អនុម័ត)
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)));
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Role helpers (security definer ដើម្បីជៀសវាង RLS recursion)
create or replace function public.my_role()
returns public.user_role language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid() and is_active
$$;

create or replace function public.is_owner()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() = 'owner', false)
$$;

create or replace function public.has_role(variadic roles public.user_role[])
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() = any(roles), false)
$$;

-- ---------------------------------------------------------------------
-- 3. SETTINGS (single row) — ក្បួនកំណត់ដែលម្ចាស់អាចកែបាន
-- ---------------------------------------------------------------------
create table public.app_settings (
  id                          smallint primary key default 1 check (id = 1),
  shop_name                   text not null default 'ហាងអាហារពេលព្រឹក',
  price_tolerance_pct         numeric(5,2) not null default 10,  -- Price cap
  vegetable_cap_pct           numeric(5,2) not null default 5,
  spice_cap_pct               numeric(5,2) not null default 4,
  food_cost_cap_pct           numeric(5,2) not null default 38,
  batch_overcook_pct          numeric(5,2) not null default 25,
  variance_threshold_pct      numeric(5,2) not null default 5,
  auto_approve_clean_invoices boolean not null default false,     -- វិក្កយបត្រគ្មាន flag អនុម័តស្វ័យប្រវត្តិ?
  telegram_chat_id            text,                               -- chat id ម្ចាស់ (token ទុកក្នុង env)
  updated_at                  timestamptz not null default now()
);
insert into public.app_settings (id) values (1);

-- ---------------------------------------------------------------------
-- 4. MASTER DATA
-- ---------------------------------------------------------------------
create table public.suppliers (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique,
  phone       text,
  note        text,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);

create table public.ingredients (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique,
  name_km     text not null,
  category    public.ingredient_category not null,
  unit        public.unit_type not null,
  track_stock boolean not null default true,   -- រាប់ស្តុកចុងថ្ងៃ ឬអត់
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);

-- ⚠️ តម្លៃពិដាន & កម្រិតអតិបរមា ត្រូវបានបំបែកជាតារាងដាច់ដោយឡែក (owner-only)
-- ដើម្បីកុំឱ្យបុគ្គលិកដឹងតម្លៃពិដាន ហើយបំប៉ោងតម្លៃឱ្យជិត 10%។
create table public.ingredient_controls (
  ingredient_id     uuid primary key references public.ingredients(id) on delete cascade,
  ceiling_price_khr bigint not null check (ceiling_price_khr > 0),   -- ក្នុង 1 unit
  max_daily_qty     numeric(12,3) check (max_daily_qty > 0),         -- null = គ្មានកម្រិត
  updated_at        timestamptz not null default now(),
  updated_by        uuid references public.profiles(id)
);

create table public.menu_items (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique,
  name_km     text not null,
  kind        text not null check (kind in ('dish', 'drink')),
  price_khr   bigint not null check (price_khr >= 0),
  sort_order  int not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);

-- BOM កម្រិត ១: Single Dish (ប្រើក្នុង ១ ចាន/កែវ)
create table public.recipe_items (
  menu_item_id      uuid not null references public.menu_items(id) on delete cascade,
  ingredient_id     uuid not null references public.ingredients(id),
  qty_per_serving   numeric(12,4) not null check (qty_per_serving > 0),
  primary key (menu_item_id, ingredient_id)
);

-- BOM កម្រិត ២: Batch Sub-Recipe (រូបមន្តជាឆ្នាំង)
create table public.batch_recipes (
  id              uuid primary key default gen_random_uuid(),
  code            text not null unique,
  name_km         text not null,
  yield_servings  int not null check (yield_servings > 0),  -- ១ ឆ្នាំង ≈ N ចាន
  is_active       boolean not null default true,
  created_at      timestamptz not null default now()
);

create table public.batch_recipe_items (
  batch_recipe_id uuid not null references public.batch_recipes(id) on delete cascade,
  ingredient_id   uuid not null references public.ingredients(id),
  qty_per_batch   numeric(12,4) not null check (qty_per_batch > 0),
  primary key (batch_recipe_id, ingredient_id)
);

-- មុខម្ហូបណាប្រើឆ្នាំងណា (គុយទាវ + មី → ឆ្នាំងស៊ុប ៩៥ចាន, ហ្វឺ → ៥៥, ខគោ → ៤០)
create table public.menu_item_batches (
  menu_item_id        uuid not null references public.menu_items(id) on delete cascade,
  batch_recipe_id     uuid not null references public.batch_recipes(id) on delete cascade,
  servings_per_dish   numeric(6,3) not null default 1 check (servings_per_dish > 0),
  primary key (menu_item_id, batch_recipe_id)
);

-- ---------------------------------------------------------------------
-- 5. PURCHASING (ការបញ្ជាទិញ + វិក្កយបត្រ)
-- ---------------------------------------------------------------------
create table public.purchase_orders (
  id                  uuid primary key default gen_random_uuid(),
  po_no               bigint generated always as identity unique,
  po_date             date not null default public.today_kh(),
  supplier_id         uuid references public.suppliers(id),
  status              public.po_status not null default 'requested',
  requested_by        uuid not null default auth.uid() references public.profiles(id),
  received_by         uuid references public.profiles(id),
  received_at         timestamptz,
  invoice_photo_path  text,          -- storage: invoices/{po_id}/{file}
  invoice_photo_taken_at timestamptz,-- ម៉ោងថត (ពី client) សម្រាប់ផ្ទៀងផ្ទាត់
  total_khr           numeric(16,0) not null default 0,
  flags               text[] not null default '{}',   -- {price_cap,quantity_cap,duplicate_order}
  reviewed_by         uuid references public.profiles(id),
  reviewed_at         timestamptz,
  review_note         text,
  note                text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index on public.purchase_orders (po_date);
create index on public.purchase_orders (status);
create index on public.purchase_orders (supplier_id, po_date);

create table public.purchase_order_items (
  id                  uuid primary key default gen_random_uuid(),
  po_id               uuid not null references public.purchase_orders(id) on delete cascade,
  ingredient_id       uuid not null references public.ingredients(id),
  requested_qty       numeric(12,3) not null check (requested_qty > 0),
  received_qty        numeric(12,3) check (received_qty >= 0),      -- ទម្ងន់ថ្លឹងជាក់ស្តែង
  unit_price_khr      bigint check (unit_price_khr >= 0),
  line_total_khr      numeric(16,0) generated always as
                        (round(coalesce(received_qty, 0) * coalesce(unit_price_khr, 0))) stored,
  ceiling_price_snapshot bigint,    -- តម្លៃពិដាន ពេលថ្លឹង (សម្រាប់ audit)
  flags               text[] not null default '{}',
  created_at          timestamptz not null default now(),
  unique (po_id, ingredient_id)
);
create index on public.purchase_order_items (ingredient_id);

-- ---------------------------------------------------------------------
-- 6. DAILY OPERATIONS (append-only)
-- ---------------------------------------------------------------------
-- ការលក់ប្រចាំថ្ងៃ (អាចបញ្ចូលច្រើនដង ហើយបូកសរុប — មិនកែ/លុប)
create table public.daily_sales (
  id              uuid primary key default gen_random_uuid(),
  sale_date       date not null default public.today_kh(),
  menu_item_id    uuid not null references public.menu_items(id),
  qty_sold        int not null check (qty_sold <> 0),   -- អវិជ្ជមាន = កែតម្រូវដោយ owner
  unit_price_khr  bigint not null,                      -- snapshot តម្លៃលក់
  recorded_by     uuid not null default auth.uid() references public.profiles(id),
  created_at      timestamptz not null default now()
);
create index on public.daily_sales (sale_date);

-- ចំនួនឆ្នាំងដែលបានស្ល (ចុងភៅ)
create table public.batch_cooks (
  id              uuid primary key default gen_random_uuid(),
  cook_date       date not null default public.today_kh(),
  batch_recipe_id uuid not null references public.batch_recipes(id),
  batches         numeric(6,2) not null check (batches <> 0),
  recorded_by     uuid not null default auth.uid() references public.profiles(id),
  note            text,
  created_at      timestamptz not null default now()
);
create index on public.batch_cooks (cook_date);

-- ស្តុករាប់ចុងថ្ងៃ (១ មុខ / ១ ថ្ងៃ — រាប់ម្តងគត់)
create table public.stock_counts (
  id              uuid primary key default gen_random_uuid(),
  count_date      date not null default public.today_kh(),
  ingredient_id   uuid not null references public.ingredients(id),
  counted_qty     numeric(12,3) not null check (counted_qty >= 0),
  counted_by      uuid not null default auth.uid() references public.profiles(id),
  created_at      timestamptz not null default now(),
  unique (count_date, ingredient_id)
);

-- ការបិទថ្ងៃ (បន្ទាប់ពីបិទ បុគ្គលិកមិនអាចបញ្ចូលទិន្នន័យថ្ងៃនោះទៀតទេ)
create table public.day_closures (
  close_date  date primary key,
  closed_by   uuid references public.profiles(id),
  closed_at   timestamptz not null default now(),
  summary     jsonb not null default '{}'
);

create or replace function public.is_day_open(d date)
returns boolean language sql stable security definer set search_path = public as $$
  select not exists (select 1 from public.day_closures where close_date = d)
$$;

-- ---------------------------------------------------------------------
-- 7. ALERTS & AUDIT
-- ---------------------------------------------------------------------
create table public.alerts (
  id              uuid primary key default gen_random_uuid(),
  alert_date      date not null default public.today_kh(),
  type            public.alert_type not null,
  severity        public.alert_severity not null default 'warning',
  title           text not null,
  message         text not null,
  ref_table       text,
  ref_id          uuid,
  payload         jsonb not null default '{}',
  dedupe_key      text unique,                 -- ការពារការផ្ញើសារស្ទួន
  telegram_sent_at timestamptz,                -- Phase 3: Telegram worker
  telegram_error  text,
  resolved_by     uuid references public.profiles(id),
  resolved_at     timestamptz,
  created_at      timestamptz not null default now()
);
create index on public.alerts (alert_date);
create index on public.alerts (telegram_sent_at) where telegram_sent_at is null;

create table public.audit_log (
  id          bigint generated always as identity primary key,
  table_name  text not null,
  row_id      text,
  action      text not null,          -- INSERT / UPDATE / DELETE
  old_data    jsonb,
  new_data    jsonb,
  actor       uuid default auth.uid(),
  at          timestamptz not null default now()
);

create or replace function public.tg_audit()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.audit_log (table_name, row_id, action, old_data, new_data)
  values (
    tg_table_name,
    coalesce((case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end)->>'id',
             (case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end)->>'ingredient_id'),
    tg_op,
    case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end
  );
  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  foreach t in array array[
    'purchase_orders','purchase_order_items','daily_sales','batch_cooks',
    'stock_counts','ingredient_controls','profiles','app_settings','day_closures'
  ] loop
    execute format(
      'create trigger audit_%1$s after insert or update or delete on public.%1$I
         for each row execute function public.tg_audit()', t);
  end loop;
end $$;

-- updated_at
create or replace function public.tg_touch()
returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

create trigger touch_profiles  before update on public.profiles        for each row execute function public.tg_touch();
create trigger touch_po        before update on public.purchase_orders for each row execute function public.tg_touch();
create trigger touch_settings  before update on public.app_settings    for each row execute function public.tg_touch();

-- តើកំពុងរត់ពី API (authenticated/anon) ឬពី SQL Editor / service_role?
-- (trigger ទាំងនេះមិនមែន security definer ទេ ដូច្នេះ current_user = role ពិតប្រាកដ)
create or replace function public.is_api_user()
returns boolean language sql stable as $$
  select current_user in ('authenticated', 'anon')
$$;

-- ការពារការកែ/លុប ទិន្នន័យប្រតិបត្តិការ (ក្រៅពី owner) — ស្រទាប់ទី២ ក្រៅពី RLS
create or replace function public.tg_block_mutation_unless_owner()
returns trigger language plpgsql set search_path = public as $$
begin
  if public.is_api_user() and not public.is_owner() then
    raise exception 'មិនអនុញ្ញាតឱ្យកែ ឬលុបទិន្នន័យនេះទេ (%).', tg_table_name
      using errcode = '42501';
  end if;
  return coalesce(new, old);
end $$;

create trigger lock_daily_sales  before update or delete on public.daily_sales  for each row execute function public.tg_block_mutation_unless_owner();
create trigger lock_batch_cooks  before update or delete on public.batch_cooks  for each row execute function public.tg_block_mutation_unless_owner();
create trigger lock_stock_counts before update or delete on public.stock_counts for each row execute function public.tg_block_mutation_unless_owner();

-- ការពារ profile: មានតែ owner ទេដែលប្ដូរ role / is_active បាន
create or replace function public.tg_profiles_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if (new.role is distinct from old.role or new.is_active is distinct from old.is_active)
     and public.is_api_user() and not public.is_owner() then
    raise exception 'មានតែម្ចាស់ហាងទេដែលអាចប្ដូរសិទ្ធិបាន' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger guard_profiles before update on public.profiles for each row execute function public.tg_profiles_guard();

-- តម្លៃលក់ត្រូវតែយកពី menu_items (បុគ្គលិកមិនអាចវាយតម្លៃខ្លួនឯង)
create or replace function public.tg_sales_price()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.unit_price_khr is null or (public.is_api_user() and not public.is_owner()) then
    select price_khr into new.unit_price_khr from public.menu_items where id = new.menu_item_id;
  end if;
  return new;
end $$;
create trigger sales_price before insert on public.daily_sales for each row execute function public.tg_sales_price();

-- =====================================================================
-- 8. BUSINESS LOGIC FUNCTIONS
-- =====================================================================

-- 8.1 alert helper (dedupe)
create or replace function public.raise_alert(
  p_type public.alert_type, p_severity public.alert_severity,
  p_title text, p_message text, p_date date,
  p_ref_table text default null, p_ref_id uuid default null,
  p_payload jsonb default '{}', p_dedupe text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  insert into public.alerts (type, severity, title, message, alert_date, ref_table, ref_id, payload, dedupe_key)
  values (p_type, p_severity, p_title, p_message, p_date, p_ref_table, p_ref_id, p_payload, p_dedupe)
  on conflict (dedupe_key) do nothing
  returning id into v_id;
  return v_id;
end $$;
revoke execute on function public.raise_alert from public, anon, authenticated;

-- 8.2 ពិនិត្យវិក្កយបត្រ (Price cap / Quantity cap / Duplicate)
create or replace function public.evaluate_purchase_order(p_po_id uuid)
returns text[] language plpgsql security definer set search_path = public as $$
declare
  s          public.app_settings;
  po         public.purchase_orders;
  r          record;
  v_flags    text[] := '{}';
  v_item_fl  text[];
  v_day_qty  numeric;
  v_dup      boolean;
begin
  select * into s  from public.app_settings where id = 1;
  select * into po from public.purchase_orders where id = p_po_id for update;

  for r in
    select i.id, i.ingredient_id, i.received_qty, i.unit_price_khr,
           g.name_km, c.ceiling_price_khr, c.max_daily_qty
    from public.purchase_order_items i
    join public.ingredients g on g.id = i.ingredient_id
    left join public.ingredient_controls c on c.ingredient_id = i.ingredient_id
    where i.po_id = p_po_id
  loop
    v_item_fl := '{}';

    -- (a) PRICE CAP: unit price > ceiling × (1 + 10%)
    if r.ceiling_price_khr is not null
       and r.unit_price_khr > r.ceiling_price_khr * (1 + s.price_tolerance_pct / 100.0) then
      v_item_fl := array_append(v_item_fl, 'price_cap');
      perform public.raise_alert('price_cap', 'critical',
        'តម្លៃលើសពិដាន: ' || r.name_km,
        format('PO #%s: %s តម្លៃ %s៛/ឯកតា លើសពិដាន %s៛ (%s%%)', po.po_no, r.name_km,
               r.unit_price_khr, r.ceiling_price_khr,
               round((r.unit_price_khr::numeric / r.ceiling_price_khr - 1) * 100, 1)),
        po.po_date, 'purchase_orders', p_po_id,
        jsonb_build_object('ingredient_id', r.ingredient_id, 'unit_price', r.unit_price_khr,
                           'ceiling', r.ceiling_price_khr),
        'price_cap:' || r.id);
    end if;

    -- (b) QUANTITY CAP: សរុបទិញក្នុងថ្ងៃ (គ្រប់ PO មិនបដិសេធ) > max_daily_qty
    if r.max_daily_qty is not null then
      select coalesce(sum(coalesce(i2.received_qty, i2.requested_qty)), 0) into v_day_qty
      from public.purchase_order_items i2
      join public.purchase_orders p2 on p2.id = i2.po_id
      where i2.ingredient_id = r.ingredient_id
        and p2.po_date = po.po_date
        and p2.status not in ('rejected', 'cancelled');

      if v_day_qty > r.max_daily_qty then
        v_item_fl := array_append(v_item_fl, 'quantity_cap');
        perform public.raise_alert('quantity_cap', 'critical',
          'បរិមាណលើសកម្រិត: ' || r.name_km,
          format('PO #%s: %s សរុបថ្ងៃនេះ %s លើសកម្រិត %s', po.po_no, r.name_km, v_day_qty, r.max_daily_qty),
          po.po_date, 'purchase_orders', p_po_id,
          jsonb_build_object('ingredient_id', r.ingredient_id, 'day_qty', v_day_qty, 'max', r.max_daily_qty),
          'quantity_cap:' || r.id);
      end if;
    end if;

    -- (c) DUPLICATE: មុខទំនិញដដែល + អ្នកផ្គត់ផ្គង់ដដែល + ថ្ងៃដដែល ក្នុង PO ផ្សេង
    if po.supplier_id is not null then
      select exists (
        select 1 from public.purchase_order_items i3
        join public.purchase_orders p3 on p3.id = i3.po_id
        where p3.id <> p_po_id
          and p3.supplier_id = po.supplier_id
          and p3.po_date = po.po_date
          and i3.ingredient_id = r.ingredient_id
          and p3.status not in ('rejected', 'cancelled')
      ) into v_dup;
      if v_dup then
        v_item_fl := array_append(v_item_fl, 'duplicate_order');
        perform public.raise_alert('duplicate_order', 'warning',
          'បញ្ជាទិញស្ទួន: ' || r.name_km,
          format('PO #%s: %s ត្រូវបានទិញពីអ្នកផ្គត់ផ្គង់ដដែល ច្រើនដងក្នុងថ្ងៃ %s', po.po_no, r.name_km, po.po_date),
          po.po_date, 'purchase_orders', p_po_id,
          jsonb_build_object('ingredient_id', r.ingredient_id), 'duplicate:' || r.id);
      end if;
    end if;

    update public.purchase_order_items
       set flags = v_item_fl, ceiling_price_snapshot = r.ceiling_price_khr
     where id = r.id;

    v_flags := array(select distinct unnest(v_flags || v_item_fl));
  end loop;

  return v_flags;
end $$;
revoke execute on function public.evaluate_purchase_order from public, anon, authenticated;

-- 8.3 RPC: ចុងភៅ/អ្នកទទួល បង្កើតសំណើបញ្ជាទិញ
-- p_items: [{"ingredient_id":"…","qty":2.5}, …]
create or replace function public.create_purchase_request(
  p_items jsonb, p_supplier_id uuid default null, p_note text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_po uuid;
begin
  if not public.has_role('kitchen', 'receiver', 'owner') then
    raise exception 'គ្មានសិទ្ធិ' using errcode = '42501';
  end if;
  if jsonb_array_length(coalesce(p_items, '[]')) = 0 then
    raise exception 'សូមបញ្ចូលមុខទំនិញយ៉ាងហោចណាស់ ១';
  end if;

  insert into public.purchase_orders (supplier_id, note, requested_by)
  values (p_supplier_id, p_note, auth.uid()) returning id into v_po;

  insert into public.purchase_order_items (po_id, ingredient_id, requested_qty)
  select v_po, (x->>'ingredient_id')::uuid, (x->>'qty')::numeric
  from jsonb_array_elements(p_items) x;

  return v_po;
end $$;

-- 8.4 RPC: អ្នកទទួល ថ្លឹង + តម្លៃ + រូបវិក្កយបត្រ → រត់ក្បួន Fraud
-- p_items: [{"ingredient_id":"…","received_qty":2.4,"unit_price_khr":18000}, …]
create or replace function public.submit_receipt(
  p_po_id uuid, p_supplier_id uuid, p_invoice_photo_path text,
  p_photo_taken_at timestamptz, p_items jsonb)
returns public.purchase_orders language plpgsql security definer set search_path = public as $$
declare
  s       public.app_settings;
  po      public.purchase_orders;
  v_flags text[];
  v_status public.po_status;
begin
  if not public.has_role('receiver', 'owner') then
    raise exception 'មានតែអ្នកទទួលទំនិញ ឬម្ចាស់ទេដែលអាចទទួលបាន' using errcode = '42501';
  end if;

  select * into po from public.purchase_orders where id = p_po_id for update;
  if po.id is null then raise exception 'រកមិនឃើញ PO'; end if;
  if po.status <> 'requested' then
    raise exception 'PO នេះត្រូវបានទទួលរួចហើយ មិនអាចកែបានទេ';
  end if;
  if p_supplier_id is null then raise exception 'សូមជ្រើសអ្នកផ្គត់ផ្គង់'; end if;
  if p_invoice_photo_path is null or p_invoice_photo_path not like p_po_id::text || '/%' then
    raise exception 'ត្រូវថតរូបវិក្កយបត្រ';
  end if;
  -- រូបត្រូវតែថតក្នុងរយៈពេល ៣០ នាទីចុងក្រោយ (ការពាររូបចាស់)
  if p_photo_taken_at is null or p_photo_taken_at < now() - interval '30 minutes'
     or p_photo_taken_at > now() + interval '5 minutes' then
    raise exception 'រូបវិក្កយបត្រហួសសុពលភាព សូមថតម្តងទៀត';
  end if;
  if not exists (select 1 from storage.objects
                 where bucket_id = 'invoices' and name = p_invoice_photo_path) then
    raise exception 'រកមិនឃើញរូបវិក្កយបត្រក្នុង storage';
  end if;

  -- បន្ថែមមុខទំនិញដែលមិនមានក្នុងសំណើ (ទិញបន្ថែមនៅផ្សារ)
  insert into public.purchase_order_items (po_id, ingredient_id, requested_qty)
  select p_po_id, (x->>'ingredient_id')::uuid, (x->>'received_qty')::numeric
  from jsonb_array_elements(p_items) x
  where (x->>'received_qty')::numeric > 0
  on conflict (po_id, ingredient_id) do nothing;

  update public.purchase_order_items i
     set received_qty   = (x->>'received_qty')::numeric,
         unit_price_khr = (x->>'unit_price_khr')::bigint
    from jsonb_array_elements(p_items) x
   where i.po_id = p_po_id and i.ingredient_id = (x->>'ingredient_id')::uuid;

  -- មុខណាមិនបានទទួល = 0
  update public.purchase_order_items
     set received_qty = 0, unit_price_khr = coalesce(unit_price_khr, 0)
   where po_id = p_po_id and received_qty is null;

  update public.purchase_orders
     set supplier_id = p_supplier_id,
         invoice_photo_path = p_invoice_photo_path,
         invoice_photo_taken_at = p_photo_taken_at,
         received_by = auth.uid(),
         received_at = now()
   where id = p_po_id;

  v_flags := public.evaluate_purchase_order(p_po_id);
  select * into s from public.app_settings where id = 1;

  v_status := case
    when v_flags && array['price_cap', 'quantity_cap'] then 'on_hold'
    when cardinality(v_flags) = 0 and s.auto_approve_clean_invoices then 'approved'
    else 'received'
  end;

  update public.purchase_orders
     set status = v_status,
         flags = v_flags,
         total_khr = (select coalesce(sum(line_total_khr), 0)
                      from public.purchase_order_items where po_id = p_po_id)
   where id = p_po_id
  returning * into po;

  return po;
end $$;

-- 8.5 RPC: ម្ចាស់ អនុម័ត / បដិសេធ
create or replace function public.review_purchase_order(
  p_po_id uuid, p_approve boolean, p_note text default null)
returns public.purchase_orders language plpgsql security definer set search_path = public as $$
declare po public.purchase_orders;
begin
  if not public.is_owner() then
    raise exception 'មានតែម្ចាស់ហាងទេដែលអាចអនុម័តបាន' using errcode = '42501';
  end if;
  update public.purchase_orders
     set status = case when p_approve then 'approved'::public.po_status else 'rejected'::public.po_status end,
         reviewed_by = auth.uid(), reviewed_at = now(), review_note = p_note
   where id = p_po_id and status in ('received', 'on_hold')
  returning * into po;
  if po.id is null then raise exception 'PO មិនស្ថិតក្នុងស្ថានភាពរង់ចាំការពិនិត្យ'; end if;

  update public.alerts set resolved_by = auth.uid(), resolved_at = now()
   where ref_table = 'purchase_orders' and ref_id = p_po_id and resolved_at is null;
  return po;
end $$;

-- 8.6 RPC: បោះបង់សំណើ (អ្នកស្នើ ឬ owner) មុនពេលទទួល
create or replace function public.cancel_purchase_request(p_po_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.purchase_orders set status = 'cancelled'
   where id = p_po_id and status = 'requested'
     and (requested_by = auth.uid() or public.is_owner());
  if not found then raise exception 'មិនអាចបោះបង់បានទេ'; end if;
end $$;

-- =====================================================================
-- 9. REPORTING VIEWS & FUNCTIONS
-- =====================================================================

-- 9.1 ចំណូលប្រចាំថ្ងៃ
create or replace view public.v_daily_revenue with (security_invoker = true) as
select sale_date,
       sum(qty_sold * unit_price_khr)::numeric(16,0) as revenue_khr,
       sum(qty_sold) as items_sold
from public.daily_sales
group by sale_date;

-- 9.2 ចំណាយទិញ (បានអនុម័ត) តាមប្រភេទ
create or replace view public.v_daily_purchase_by_category with (security_invoker = true) as
select p.po_date, g.category, sum(i.line_total_khr)::numeric(16,0) as spend_khr
from public.purchase_orders p
join public.purchase_order_items i on i.po_id = p.id
join public.ingredients g on g.id = i.ingredient_id
where p.status = 'approved'
group by p.po_date, g.category;

-- 9.3 សូចនាករ Cost ratio ប្រចាំថ្ងៃ (បន្លែ ≤5%, គ្រឿងទេស ≤4%, Food cost ≤38%)
create or replace function public.daily_cost_ratios(p_date date)
returns table (
  revenue_khr numeric, vegetable_khr numeric, spice_khr numeric, food_cost_khr numeric,
  vegetable_pct numeric, spice_pct numeric, food_cost_pct numeric,
  vegetable_breach boolean, spice_breach boolean, food_cost_breach boolean)
language sql stable security definer set search_path = public as $$
  with s as (select * from public.app_settings where id = 1),
  rev as (select coalesce(sum(qty_sold * unit_price_khr), 0)::numeric r
          from public.daily_sales where sale_date = p_date),
  sp as (
    select coalesce(sum(spend_khr) filter (where category = 'vegetable'), 0) veg,
           coalesce(sum(spend_khr) filter (where category = 'spice_oil_sauce'), 0) spice,
           coalesce(sum(spend_khr) filter (where category <> 'other'), 0) food
    from public.v_daily_purchase_by_category where po_date = p_date)
  select rev.r, sp.veg, sp.spice, sp.food,
         round(sp.veg   / nullif(rev.r, 0) * 100, 2),
         round(sp.spice / nullif(rev.r, 0) * 100, 2),
         round(sp.food  / nullif(rev.r, 0) * 100, 2),
         coalesce(sp.veg   / nullif(rev.r, 0) * 100 > s.vegetable_cap_pct, sp.veg > 0),
         coalesce(sp.spice / nullif(rev.r, 0) * 100 > s.spice_cap_pct,     sp.spice > 0),
         coalesce(sp.food  / nullif(rev.r, 0) * 100 > s.food_cost_cap_pct, sp.food > 0)
  from rev, sp, s
  where public.is_owner()
$$;

-- 9.4 ពិនិត្យឆ្នាំង: ចាន capacity (ឆ្នាំង × yield) ធៀបនឹងចានលក់ជាក់ស្តែង
create or replace function public.batch_check(p_date date)
returns table (
  batch_recipe_id uuid, name_km text, yield_servings int, batches_cooked numeric,
  capacity_servings numeric, servings_sold numeric, batches_needed numeric,
  over_pct numeric, is_overcook boolean)
language sql stable security definer set search_path = public as $$
  with s as (select batch_overcook_pct from public.app_settings where id = 1),
  cooked as (select batch_recipe_id, sum(batches) b from public.batch_cooks
             where cook_date = p_date group by batch_recipe_id),
  sold as (select mb.batch_recipe_id, sum(ds.qty_sold * mb.servings_per_dish) q
           from public.daily_sales ds
           join public.menu_item_batches mb on mb.menu_item_id = ds.menu_item_id
           where ds.sale_date = p_date group by mb.batch_recipe_id)
  select br.id, br.name_km, br.yield_servings,
         coalesce(c.b, 0),
         coalesce(c.b, 0) * br.yield_servings,
         coalesce(so.q, 0),
         ceil(coalesce(so.q, 0) / br.yield_servings::numeric),
         round((coalesce(c.b, 0) * br.yield_servings - coalesce(so.q, 0))
               / nullif(coalesce(so.q, 0), 0) * 100, 1),
         case when coalesce(c.b, 0) = 0 then false
              when coalesce(so.q, 0) = 0 then true
              else (c.b * br.yield_servings - so.q) / so.q * 100 > s.batch_overcook_pct end
  from public.batch_recipes br
  cross join s
  left join cooked c on c.batch_recipe_id = br.id
  left join sold  so on so.batch_recipe_id = br.id
  where br.is_active and public.has_role('owner', 'kitchen')
$$;

-- 9.5 ភាពលម្អៀងស្តុក
-- ស្តុកត្រូវសល់ = ស្តុកដើមគ្រា + ទិញចូល(បានអនុម័ត) − ប្រើតាម BOM(ចាន + ឆ្នាំង)
create or replace function public.stock_variance_internal(p_date date)
returns table (
  ingredient_id uuid, code text, name_km text, category public.ingredient_category,
  unit public.unit_type, opening_qty numeric, purchased_qty numeric,
  used_dish_qty numeric, used_batch_qty numeric, expected_qty numeric,
  counted_qty numeric, variance_qty numeric, shortage_pct numeric,
  unit_cost_khr numeric, loss_khr numeric, is_breach boolean)
language sql stable security definer set search_path = public as $$
  with s as (select variance_threshold_pct t from public.app_settings where id = 1),
  opening as (   -- ស្តុករាប់ចុងក្រោយ មុនថ្ងៃនេះ
    select distinct on (sc.ingredient_id) sc.ingredient_id, sc.counted_qty q, sc.count_date d
    from public.stock_counts sc where sc.count_date < p_date
    order by sc.ingredient_id, sc.count_date desc),
  purchased as (  -- ទិញចូល (approved) ចាប់ពីថ្ងៃបន្ទាប់ពីការរាប់ចុងក្រោយ ដល់ p_date
    select i.ingredient_id, sum(i.received_qty) q
    from public.purchase_order_items i
    join public.purchase_orders p on p.id = i.po_id
    left join opening o on o.ingredient_id = i.ingredient_id
    where p.status = 'approved' and p.po_date <= p_date
      and p.po_date > coalesce(o.d, '-infinity'::date)
    group by i.ingredient_id),
  used_dish as (
    select ri.ingredient_id, sum(ds.qty_sold * ri.qty_per_serving) q
    from public.daily_sales ds
    join public.recipe_items ri on ri.menu_item_id = ds.menu_item_id
    left join opening o on o.ingredient_id = ri.ingredient_id
    where ds.sale_date <= p_date and ds.sale_date > coalesce(o.d, '-infinity'::date)
    group by ri.ingredient_id),
  used_batch as (
    select bi.ingredient_id, sum(bc.batches * bi.qty_per_batch) q
    from public.batch_cooks bc
    join public.batch_recipe_items bi on bi.batch_recipe_id = bc.batch_recipe_id
    left join opening o on o.ingredient_id = bi.ingredient_id
    where bc.cook_date <= p_date and bc.cook_date > coalesce(o.d, '-infinity'::date)
    group by bi.ingredient_id),
  last_price as (  -- តម្លៃទិញចុងក្រោយដែលបានអនុម័ត (សម្រាប់គណនាខាតបង់)
    select distinct on (i.ingredient_id) i.ingredient_id, i.unit_price_khr p
    from public.purchase_order_items i
    join public.purchase_orders po on po.id = i.po_id
    where po.status = 'approved' and po.po_date <= p_date and i.unit_price_khr > 0
    order by i.ingredient_id, po.po_date desc, po.created_at desc),
  calc as (
    select g.id, g.code, g.name_km, g.category, g.unit,
           coalesce(o.q, 0) opening_q, coalesce(pu.q, 0) purch_q,
           coalesce(ud.q, 0) dish_q, coalesce(ub.q, 0) batch_q,
           coalesce(o.q, 0) + coalesce(pu.q, 0) - coalesce(ud.q, 0) - coalesce(ub.q, 0) exp_q,
           sc.counted_qty cnt_q,
           coalesce(lp.p, c.ceiling_price_khr, 0)::numeric cost
    from public.ingredients g
    left join opening o     on o.ingredient_id  = g.id
    left join purchased pu  on pu.ingredient_id = g.id
    left join used_dish ud  on ud.ingredient_id = g.id
    left join used_batch ub on ub.ingredient_id = g.id
    left join last_price lp on lp.ingredient_id = g.id
    left join public.ingredient_controls c on c.ingredient_id = g.id
    left join public.stock_counts sc on sc.ingredient_id = g.id and sc.count_date = p_date
    where g.is_active and g.track_stock)
  select id, code, name_km, category, unit, opening_q, purch_q, dish_q, batch_q,
         round(exp_q, 3), cnt_q,
         round(cnt_q - exp_q, 3),
         case when exp_q > 0 and cnt_q is not null
              then round(greatest(exp_q - cnt_q, 0) / exp_q * 100, 2) end,
         cost,
         case when cnt_q is not null then round(greatest(exp_q - cnt_q, 0) * cost) end,
         coalesce(exp_q > 0 and (exp_q - cnt_q) / exp_q * 100 > s.t, false)
  from calc, s
  order by category, name_km
$$;
-- internal = គ្មានការពិនិត្យសិទ្ធិ → ហាម client ហៅផ្ទាល់
revoke execute on function public.stock_variance_internal(date) from public, anon, authenticated;

-- public wrapper (owner only) — ប្រើក្នុង UI / Export CSV
create function public.stock_variance(p_date date)
returns table (
  ingredient_id uuid, code text, name_km text, category public.ingredient_category,
  unit public.unit_type, opening_qty numeric, purchased_qty numeric,
  used_dish_qty numeric, used_batch_qty numeric, expected_qty numeric,
  counted_qty numeric, variance_qty numeric, shortage_pct numeric,
  unit_cost_khr numeric, loss_khr numeric, is_breach boolean)
language sql stable security definer set search_path = public as $$
  select * from public.stock_variance_internal(p_date) where public.is_owner()
$$;

-- 9.6 បិទថ្ងៃ: រត់ក្បួនទាំងអស់ → បង្កើត alerts (Telegram worker នឹងផ្ញើនៅ Phase 3)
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
  if not public.has_role('owner', 'receiver') then
    raise exception 'គ្មានសិទ្ធិបិទថ្ងៃ' using errcode = '42501';
  end if;
  if not public.is_owner() and p_date <> public.today_kh() then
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

-- =====================================================================
-- 10. ROW LEVEL SECURITY
-- =====================================================================
alter table public.profiles             enable row level security;
alter table public.app_settings         enable row level security;
alter table public.suppliers            enable row level security;
alter table public.ingredients          enable row level security;
alter table public.ingredient_controls  enable row level security;
alter table public.menu_items           enable row level security;
alter table public.recipe_items         enable row level security;
alter table public.batch_recipes        enable row level security;
alter table public.batch_recipe_items   enable row level security;
alter table public.menu_item_batches    enable row level security;
alter table public.purchase_orders      enable row level security;
alter table public.purchase_order_items enable row level security;
alter table public.daily_sales          enable row level security;
alter table public.batch_cooks          enable row level security;
alter table public.stock_counts         enable row level security;
alter table public.day_closures         enable row level security;
alter table public.alerts               enable row level security;
alter table public.audit_log            enable row level security;

-- profiles
create policy "profiles: read self or owner" on public.profiles
  for select to authenticated using (id = auth.uid() or public.is_owner());
create policy "profiles: update self name" on public.profiles
  for update to authenticated using (id = auth.uid() or public.is_owner())
  with check (id = auth.uid() or public.is_owner());

-- app_settings
create policy "settings: staff read" on public.app_settings
  for select to authenticated using (public.my_role() is not null);
create policy "settings: owner write" on public.app_settings
  for update to authenticated using (public.is_owner()) with check (public.is_owner());

-- master data: staff អាន / owner សរសេរ
do $$
declare t text;
begin
  foreach t in array array['suppliers','ingredients','menu_items','recipe_items',
                           'batch_recipes','batch_recipe_items','menu_item_batches'] loop
    execute format('create policy "%1$s: staff read" on public.%1$I
                      for select to authenticated using (public.my_role() is not null)', t);
    execute format('create policy "%1$s: owner write" on public.%1$I
                      for all to authenticated using (public.is_owner()) with check (public.is_owner())', t);
  end loop;
end $$;

-- ingredient_controls: owner តែម្នាក់ (បុគ្គលិកមើលមិនឃើញតម្លៃពិដាន)
create policy "controls: owner only" on public.ingredient_controls
  for all to authenticated using (public.is_owner()) with check (public.is_owner());

-- purchase_orders: staff អាន, ការសរសេរទាំងអស់តាម RPC (security definer) — owner អាចកែផ្ទាល់
create policy "po: staff read" on public.purchase_orders
  for select to authenticated using (public.my_role() is not null);
create policy "po: owner write" on public.purchase_orders
  for all to authenticated using (public.is_owner()) with check (public.is_owner());

create policy "po_items: staff read" on public.purchase_order_items
  for select to authenticated using (public.my_role() is not null);
create policy "po_items: owner write" on public.purchase_order_items
  for all to authenticated using (public.is_owner()) with check (public.is_owner());

-- daily_sales: receiver/owner បញ្ចូលបានតែថ្ងៃនេះ (មិនអាច backdate), គ្មាន update/delete
create policy "sales: staff read" on public.daily_sales
  for select to authenticated using (public.my_role() is not null);
create policy "sales: insert today" on public.daily_sales
  for insert to authenticated with check (
    public.is_owner()
    or (public.has_role('receiver') and sale_date = public.today_kh()
        and qty_sold > 0 and recorded_by = auth.uid() and public.is_day_open(sale_date)));
create policy "sales: owner fix" on public.daily_sales
  for update to authenticated using (public.is_owner()) with check (public.is_owner());
create policy "sales: owner delete" on public.daily_sales
  for delete to authenticated using (public.is_owner());

-- batch_cooks: kitchen/owner បញ្ចូលបានតែថ្ងៃនេះ
create policy "batch: staff read" on public.batch_cooks
  for select to authenticated using (public.my_role() is not null);
create policy "batch: insert today" on public.batch_cooks
  for insert to authenticated with check (
    public.is_owner()
    or (public.has_role('kitchen') and cook_date = public.today_kh()
        and batches > 0 and recorded_by = auth.uid() and public.is_day_open(cook_date)));
create policy "batch: owner fix" on public.batch_cooks
  for update to authenticated using (public.is_owner()) with check (public.is_owner());
create policy "batch: owner delete" on public.batch_cooks
  for delete to authenticated using (public.is_owner());

-- stock_counts: receiver/owner បញ្ចូលបានតែថ្ងៃនេះ, រាប់ម្តងគត់ (unique), គ្មានកែ
-- receiver មើលឃើញតែការរាប់របស់ថ្ងៃនេះ (មិនឃើញស្តុករំពឹងទុក → ការពារការ "រាប់ឱ្យត្រូវ")
create policy "counts: read" on public.stock_counts
  for select to authenticated using (
    public.is_owner() or (public.has_role('receiver') and count_date = public.today_kh()));
create policy "counts: insert today" on public.stock_counts
  for insert to authenticated with check (
    public.is_owner()
    or (public.has_role('receiver') and count_date = public.today_kh()
        and counted_by = auth.uid() and public.is_day_open(count_date)));
create policy "counts: owner fix" on public.stock_counts
  for update to authenticated using (public.is_owner()) with check (public.is_owner());
create policy "counts: owner delete" on public.stock_counts
  for delete to authenticated using (public.is_owner());

-- day_closures / alerts / audit_log: owner
create policy "closures: staff read" on public.day_closures
  for select to authenticated using (public.my_role() is not null);
create policy "alerts: owner read" on public.alerts
  for select to authenticated using (public.is_owner());
create policy "alerts: owner resolve" on public.alerts
  for update to authenticated using (public.is_owner()) with check (public.is_owner());
create policy "audit: owner read" on public.audit_log
  for select to authenticated using (public.is_owner());

-- RPC grants
grant execute on function public.create_purchase_request(jsonb, uuid, text)                     to authenticated;
grant execute on function public.submit_receipt(uuid, uuid, text, timestamptz, jsonb)           to authenticated;
grant execute on function public.review_purchase_order(uuid, boolean, text)                     to authenticated;
grant execute on function public.cancel_purchase_request(uuid)                                  to authenticated;
grant execute on function public.close_day(date)                                                to authenticated;
grant execute on function public.daily_cost_ratios(date)                                        to authenticated;
grant execute on function public.batch_check(date)                                              to authenticated;
grant execute on function public.stock_variance(date)                                           to authenticated;
revoke execute on function public.create_purchase_request(jsonb, uuid, text)           from anon;
revoke execute on function public.submit_receipt(uuid, uuid, text, timestamptz, jsonb) from anon;
revoke execute on function public.review_purchase_order(uuid, boolean, text)           from anon;
revoke execute on function public.close_day(date)                                      from anon;

-- =====================================================================
-- 11. STORAGE: រូបវិក្កយបត្រ (private bucket)
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('invoices', 'invoices', false, 5242880,
        array['image/jpeg', 'image/png', 'image/webp', 'image/heic'])
on conflict (id) do nothing;

-- path: {po_id}/{timestamp}.jpg  — upload បានតែ PO ដែលស្ថិតក្នុងស្ថានភាព requested
create policy "invoices: receiver upload" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'invoices'
    and public.has_role('receiver', 'owner')
    and exists (select 1 from public.purchase_orders p
                where p.id::text = (storage.foldername(name))[1] and p.status = 'requested'));

create policy "invoices: staff view" on storage.objects
  for select to authenticated using (
    bucket_id = 'invoices' and public.has_role('receiver', 'owner'));

-- គ្មាន update ទេ (ហាមជំនួសរូប); លុបបានតែ owner
create policy "invoices: owner delete" on storage.objects
  for delete to authenticated using (bucket_id = 'invoices' and public.is_owner());
