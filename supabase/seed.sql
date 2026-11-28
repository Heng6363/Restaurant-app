-- =====================================================================
-- SEED DATA (ទិន្នន័យគំរូ) — សូមកែតម្លៃ/បរិមាណឱ្យត្រូវនឹងហាងជាក់ស្តែង
-- តម្លៃទាំងអស់ជា រៀល (KHR) | បរិមាណ BOM គិតតាម unit របស់គ្រឿងផ្សំ
-- =====================================================================

-- ---------- អ្នកផ្គត់ផ្គង់ ----------
insert into public.suppliers (name, phone) values
  ('ផ្សារដើមគរ - តូបសាច់', null),
  ('ផ្សារដើមគរ - តូបបន្លែ', null),
  ('ហាងលក់ដុំគ្រឿងទេស', null),
  ('អ្នកលក់ទឹកកក', null)
on conflict (name) do nothing;

-- ---------- គ្រឿងផ្សំ (code, ឈ្មោះ, ប្រភេទ, ឯកតា, តម្លៃពិដាន/ឯកតា, អតិបរមា/ថ្ងៃ) ----------
with src(code, name_km, category, unit, ceiling, max_qty, track) as (values
  -- សាច់ / ឆ្អឹង
  ('CHICKEN',      'សាច់មាន់',          'meat',            'kg',   16000, 12,   true),
  ('PORK',         'សាច់ជ្រូក',          'meat',            'kg',   20000, 10,   true),
  ('PORK_BONE',    'ឆ្អឹងជ្រូក',         'meat',            'kg',    9000, 15,   true),
  ('BEEF',         'សាច់គោ',            'meat',            'kg',   38000,  8,   true),
  ('BEEF_BONE',    'ឆ្អឹងគោ',           'meat',            'kg',   12000, 12,   true),
  ('MEATBALL',     'ប្រហិតសាច់',        'meat',            'kg',   24000,  4,   true),
  -- អាហារចម្បង
  ('RICE',         'អង្ករ',             'staple',          'kg',    3800, 25,   true),
  ('KUYTEAV',      'គុយទាវ (សរសៃ)',     'staple',          'kg',    5000, 15,   true),
  ('EGG_NOODLE',   'មីលឿង',            'staple',          'kg',    6000, 10,   true),
  ('PHO_NOODLE',   'នំបញ្ចុកហ្វឺ (សរសៃហ្វឺ)', 'staple',     'kg',    5500, 10,   true),
  ('BREAD',        'នំបុ័ង',            'staple',          'pcs',    500, 80,   true),
  -- បន្លែ / ស្លឹកជី
  ('BEANSPROUT',   'សណ្តែកបណ្តុះ',      'vegetable',       'kg',    3000,  6,   true),
  ('HERBS',        'ស្លឹកជីរួម',         'vegetable',       'kg',    8000,  3,   true),
  ('SCALLION',     'ស្លឹកខ្ទឹម',         'vegetable',       'kg',    6000,  2,   true),
  ('CUCUMBER',     'ត្រសក់',            'vegetable',       'kg',    3000,  4,   true),
  ('PICKLE',       'ជ្រក់ (ការ៉ុត/ល្ហុង)', 'vegetable',     'kg',    5000,  3,   true),
  ('CARROT',       'ការ៉ុត',            'vegetable',       'kg',    4000,  4,   true),
  ('RADISH',       'ឆៃថាវ',             'vegetable',       'kg',    2500,  6,   true),
  ('ONION',        'ខ្ទឹមបារាំង',        'vegetable',       'kg',    5000,  4,   true),
  ('LEMONGRASS',   'ស្លឹកគ្រៃ',          'vegetable',       'kg',    4000,  2,   true),
  ('LIME',         'ក្រូចឆ្មា',          'vegetable',       'kg',    6000,  2,   true),
  -- គ្រឿងទេស / ប្រេង / ទឹកត្រី
  ('GARLIC',       'ខ្ទឹមស',            'spice_oil_sauce', 'kg',   10000,  2,   true),
  ('SHALLOT',      'ខ្ទឹមក្រហម',        'spice_oil_sauce', 'kg',    9000,  2,   true),
  ('OIL',          'ប្រេងឆា',           'spice_oil_sauce', 'l',     7500,  5,   true),
  ('FISH_SAUCE',   'ទឹកត្រី',           'spice_oil_sauce', 'l',     6000,  4,   true),
  ('SOY_SAUCE',    'ទឹកស៊ីអ៊ីវ',         'spice_oil_sauce', 'l',     5000,  3,   true),
  ('SUGAR',        'ស្ករស',             'spice_oil_sauce', 'kg',    4200,  5,   true),
  ('PALM_SUGAR',   'ស្ករត្នោត',          'spice_oil_sauce', 'kg',    6000,  3,   true),
  ('SALT',         'អំបិល',             'spice_oil_sauce', 'kg',    2000,  3,   true),
  ('MSG',          'ម្សៅស៊ុប/ប៊ីចេង',     'spice_oil_sauce', 'kg',    9000,  2,   true),
  ('STAR_ANISE',   'គ្រឿងហ្វឺ (ផ្កាចន្ទ/ស្លឹកឈើ)', 'spice_oil_sauce', 'kg', 60000, 0.5, true),
  ('CURRY',        'ម្សៅខារី/គ្រឿងខ',    'spice_oil_sauce', 'kg',   30000,  1,   true),
  -- ភេសជ្ជៈ
  ('COFFEE',       'កាហ្វេម្សៅ',         'beverage',        'kg',   28000,  3,   true),
  ('COND_MILK',    'ទឹកដោះគោខាប់',       'beverage',        'pcs',   4500, 20,   true),  -- កំប៉ុង ~380g
  ('TEA',          'តែ',                'beverage',        'kg',   20000,  1,   true),
  ('ICE',          'ទឹកកក',             'beverage',        'kg',     400, 80,   false)
),
ins as (
  insert into public.ingredients (code, name_km, category, unit, track_stock)
  select code, name_km, category::public.ingredient_category, unit::public.unit_type, track
  from src
  on conflict (code) do update set name_km = excluded.name_km
  returning id, code
)
insert into public.ingredient_controls (ingredient_id, ceiling_price_khr, max_daily_qty)
select ins.id, src.ceiling, src.max_qty from ins join src using (code)
on conflict (ingredient_id) do update
  set ceiling_price_khr = excluded.ceiling_price_khr, max_daily_qty = excluded.max_daily_qty;

-- ---------- មុខម្ហូប / ភេសជ្ជៈ ----------
insert into public.menu_items (code, name_km, kind, price_khr, sort_order) values
  ('BAY_MOAN',    'បាយមាន់',          'dish',  8000, 1),
  ('BAY_SACH',    'បាយសាច់ជ្រូក',      'dish',  8000, 2),
  ('KUYTEAV',     'គុយទាវ',           'dish',  9000, 3),
  ('KHO_KO',      'ខគោ',              'dish', 10000, 4),
  ('MEE',         'មី',               'dish',  9000, 5),
  ('PHO',         'ហ្វឺ',              'dish', 12000, 6),
  ('COFFEE_MILK', 'កាហ្វេទឹកដោះគោ',    'drink', 5000, 7),
  ('TEA_ICE',     'តែជ្រក់',           'drink', 2000, 8)
on conflict (code) do update set name_km = excluded.name_km;

-- ---------- BOM កម្រិត ១: Single Dish (ក្នុង ១ ចាន/កែវ) ----------
with bom(menu, ing, qty) as (values
  -- បាយមាន់
  ('BAY_MOAN', 'RICE', 0.150), ('BAY_MOAN', 'CHICKEN', 0.120), ('BAY_MOAN', 'CUCUMBER', 0.030),
  ('BAY_MOAN', 'GARLIC', 0.003), ('BAY_MOAN', 'OIL', 0.005), ('BAY_MOAN', 'FISH_SAUCE', 0.005),
  -- បាយសាច់ជ្រូក
  ('BAY_SACH', 'RICE', 0.150), ('BAY_SACH', 'PORK', 0.100), ('BAY_SACH', 'PICKLE', 0.030),
  ('BAY_SACH', 'GARLIC', 0.003), ('BAY_SACH', 'PALM_SUGAR', 0.008), ('BAY_SACH', 'SOY_SAUCE', 0.005),
  ('BAY_SACH', 'OIL', 0.003),
  -- គុយទាវ (ទឹកស៊ុបមកពីឆ្នាំង)
  ('KUYTEAV', 'KUYTEAV', 0.120), ('KUYTEAV', 'PORK', 0.040), ('KUYTEAV', 'MEATBALL', 0.030),
  ('KUYTEAV', 'BEANSPROUT', 0.030), ('KUYTEAV', 'HERBS', 0.010), ('KUYTEAV', 'SCALLION', 0.005),
  ('KUYTEAV', 'GARLIC', 0.002), ('KUYTEAV', 'OIL', 0.002), ('KUYTEAV', 'LIME', 0.010),
  -- មី (ទឹកស៊ុបដូចគុយទាវ)
  ('MEE', 'EGG_NOODLE', 0.120), ('MEE', 'PORK', 0.040), ('MEE', 'MEATBALL', 0.030),
  ('MEE', 'BEANSPROUT', 0.030), ('MEE', 'HERBS', 0.010), ('MEE', 'SCALLION', 0.005),
  ('MEE', 'GARLIC', 0.002), ('MEE', 'OIL', 0.002),
  -- ហ្វឺ (ទឹកស៊ុបហ្វឺមកពីឆ្នាំង)
  ('PHO', 'PHO_NOODLE', 0.130), ('PHO', 'BEEF', 0.060), ('PHO', 'BEANSPROUT', 0.030),
  ('PHO', 'HERBS', 0.015), ('PHO', 'ONION', 0.010), ('PHO', 'LIME', 0.010),
  -- ខគោ (សាច់ខមកពីឆ្នាំង) + នំបុ័ង
  ('KHO_KO', 'BREAD', 1), ('KHO_KO', 'HERBS', 0.005),
  -- ភេសជ្ជៈ
  ('COFFEE_MILK', 'COFFEE', 0.020), ('COFFEE_MILK', 'COND_MILK', 0.10), ('COFFEE_MILK', 'ICE', 0.200),
  ('TEA_ICE', 'TEA', 0.003), ('TEA_ICE', 'SUGAR', 0.005), ('TEA_ICE', 'ICE', 0.250)
)
insert into public.recipe_items (menu_item_id, ingredient_id, qty_per_serving)
select m.id, g.id, bom.qty
from bom
join public.menu_items m on m.code = bom.menu
join public.ingredients g on g.code = bom.ing
on conflict (menu_item_id, ingredient_id) do update set qty_per_serving = excluded.qty_per_serving;

-- ---------- BOM កម្រិត ២: Batch Sub-Recipes (រូបមន្តជាឆ្នាំង) ----------
insert into public.batch_recipes (code, name_km, yield_servings) values
  ('POT_KHO_KO',  'ឆ្នាំងខគោ',                 40),
  ('POT_KUYTEAV', 'ឆ្នាំងទឹកស៊ុបគុយទាវ/មី',    95),
  ('POT_PHO',     'ឆ្នាំងទឹកស៊ុបហ្វឺ',          55)
on conflict (code) do update set yield_servings = excluded.yield_servings, name_km = excluded.name_km;

with b(pot, ing, qty) as (values
  -- ឆ្នាំងខគោ (~40 ចាន)
  ('POT_KHO_KO', 'BEEF', 5.0), ('POT_KHO_KO', 'CARROT', 2.0), ('POT_KHO_KO', 'LEMONGRASS', 0.3),
  ('POT_KHO_KO', 'CURRY', 0.15), ('POT_KHO_KO', 'SHALLOT', 0.3), ('POT_KHO_KO', 'GARLIC', 0.2),
  ('POT_KHO_KO', 'OIL', 0.3), ('POT_KHO_KO', 'FISH_SAUCE', 0.2), ('POT_KHO_KO', 'SUGAR', 0.2),
  ('POT_KHO_KO', 'SALT', 0.05),
  -- ឆ្នាំងទឹកស៊ុបគុយទាវ/មី (~95 ចាន)
  ('POT_KUYTEAV', 'PORK_BONE', 8.0), ('POT_KUYTEAV', 'RADISH', 3.0), ('POT_KUYTEAV', 'ONION', 0.5),
  ('POT_KUYTEAV', 'SUGAR', 0.4), ('POT_KUYTEAV', 'SALT', 0.25), ('POT_KUYTEAV', 'MSG', 0.15),
  ('POT_KUYTEAV', 'FISH_SAUCE', 0.3), ('POT_KUYTEAV', 'GARLIC', 0.2),
  -- ឆ្នាំងទឹកស៊ុបហ្វឺ (~55 ចាន)
  ('POT_PHO', 'BEEF_BONE', 6.0), ('POT_PHO', 'ONION', 0.8), ('POT_PHO', 'STAR_ANISE', 0.05),
  ('POT_PHO', 'SHALLOT', 0.2), ('POT_PHO', 'SUGAR', 0.2), ('POT_PHO', 'SALT', 0.15),
  ('POT_PHO', 'FISH_SAUCE', 0.25), ('POT_PHO', 'MSG', 0.08)
)
insert into public.batch_recipe_items (batch_recipe_id, ingredient_id, qty_per_batch)
select br.id, g.id, b.qty
from b
join public.batch_recipes br on br.code = b.pot
join public.ingredients g on g.code = b.ing
on conflict (batch_recipe_id, ingredient_id) do update set qty_per_batch = excluded.qty_per_batch;

-- ---------- ភ្ជាប់មុខម្ហូប ↔ ឆ្នាំង ----------
insert into public.menu_item_batches (menu_item_id, batch_recipe_id, servings_per_dish)
select m.id, br.id, 1
from (values ('KHO_KO', 'POT_KHO_KO'), ('KUYTEAV', 'POT_KUYTEAV'),
             ('MEE', 'POT_KUYTEAV'), ('PHO', 'POT_PHO')) x(menu, pot)
join public.menu_items m on m.code = x.menu
join public.batch_recipes br on br.code = x.pot
on conflict do nothing;
