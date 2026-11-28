# ដំណាក់កាលទី ១ — Database Schema + រចនាសម្ព័ន្ធគម្រោង

## ១. ឯកសារដែលបានបង្កើត

| ឯកសារ | ខ្លឹមសារ |
|---|---|
| `supabase/migrations/20261128000001_init_schema.sql` | តារាង, Enum, Function/RPC, Trigger, RLS, Storage bucket |
| `supabase/seed.sql` | ទិន្នន័យគំរូ: ៨ មុខម្ហូប, ~៣៦ គ្រឿងផ្សំ, BOM ចាន, រូបមន្តឆ្នាំង ៣ |

## ២. តារាងសំខាន់ៗ (ER សង្ខេប)

```
profiles (role: kitchen | receiver | owner, is_active)
app_settings (១ ជួរ: 10% / 5% / 4% / 38% / 25% / 5%, telegram_chat_id)

ingredients ──1:1── ingredient_controls  (តម្លៃពិដាន + អតិបរមា/ថ្ងៃ — owner ប៉ុណ្ណោះ)
menu_items ──< recipe_items >── ingredients          (BOM កម្រិត ១: ក្នុង ១ ចាន)
batch_recipes ──< batch_recipe_items >── ingredients (BOM កម្រិត ២: ក្នុង ១ ឆ្នាំង)
menu_items >──< menu_item_batches >──< batch_recipes (គុយទាវ/មី→៩៥, ហ្វឺ→៥៥, ខគោ→៤០)

suppliers ──< purchase_orders ──< purchase_order_items
                 status: requested → received / on_hold → approved / rejected

daily_sales   (append-only, តម្លៃយកពី menu ស្វ័យប្រវត្តិ)
batch_cooks   (append-only, ចំនួនឆ្នាំង)
stock_counts  (រាប់ម្តងគត់/មុខ/ថ្ងៃ)
day_closures  (បិទថ្ងៃ → ចាក់សោទិន្នន័យ)
alerts        (Telegram queue: telegram_sent_at)
audit_log     (កត់ត្រាគ្រប់ការកែប្រែ)
```

## ៣. ក្បួនត្រួតពិនិត្យ (នៅក្នុង Database — មិនអាចរំលងតាម Frontend)

| ក្បួន | កន្លែងអនុវត្ត | លទ្ធផល |
|---|---|---|
| Price Cap > 10% | `submit_receipt` → `evaluate_purchase_order` | PO → `on_hold` + alert critical |
| Quantity Cap (សរុបក្នុងថ្ងៃ) | ដូចខាងលើ | PO → `on_hold` + alert critical |
| Duplicate (មុខដដែល/អ្នកផ្គត់ផ្គង់ដដែល/ថ្ងៃដដែល) | ដូចខាងលើ | alert warning (មិនផ្អាក) |
| បន្លែ ≤5%, គ្រឿងទេស ≤4%, Food cost ≤38% | `close_day`, `daily_cost_ratios` | alert |
| ឆ្នាំងលើសចានលក់ > 25% | `close_day`, `batch_check` | alert |
| ស្តុកបាត់ > 5% + ទឹកប្រាក់ខាត (៛) | `close_day`, `stock_variance` | alert + ទិន្នន័យសម្រាប់ CSV |

រូបមន្តស្តុក: `ស្តុកត្រូវសល់ = ស្តុករាប់ចុងក្រោយ + ទិញចូល(approved) − (ចានលក់ × BOM ចាន) − (ឆ្នាំង × BOM ឆ្នាំង)`
ទឹកប្រាក់ខាត = `បរិមាណបាត់ × តម្លៃទិញចុងក្រោយដែលបានអនុម័ត` (បើគ្មាន → តម្លៃពិដាន)។

## ៤. ការការពារ Anti-Fraud បន្ថែម (ខ្ញុំបានបន្ថែមលើតម្រូវការ)

1. **បុគ្គលិកមើលមិនឃើញតម្លៃពិដាន** — ទុកក្នុង `ingredient_controls` (owner-only) ដើម្បីកុំឱ្យគេបំប៉ោងតម្លៃឱ្យជិត 10%។
2. **អ្នករាប់ស្តុកមើលមិនឃើញ "ស្តុកត្រូវសល់"** — រាប់ដោយងងឹត (blind count) ដើម្បីកុំឱ្យ "រាប់ឱ្យត្រូវលេខ"។
3. **ហាម Backdate** — បុគ្គលិកបញ្ចូលការលក់/ឆ្នាំង/ស្តុក បានតែថ្ងៃនេះ (ម៉ោងភ្នំពេញ) ហើយមិនអាចបញ្ចូលបន្ទាប់ពីបិទថ្ងៃ។
4. **តម្លៃលក់ចាក់សោ** — trigger យកតម្លៃពី `menu_items` មិនឱ្យវាយតម្លៃខ្លួនឯង។
5. **រូបវិក្កយបត្រ** — ត្រូវ upload មុន, path ត្រូវជា `{po_id}/...`, ម៉ោងថតត្រូវក្នុង ៣០ នាទី, មិនអាចជំនួសរូប (គ្មាន update policy)។
   *ចំណាំ:* `capture="environment"` នៅ Frontend មិនអាចការពារ ១០០% បានទេ (Android ខ្លះនៅតែអនុញ្ញាត gallery) — Phase 2 នឹងប្រើ `getUserMedia` ថតផ្ទាល់ក្នុង App។
6. **កែ/លុបមិនបាន** — RLS + trigger ស្រទាប់ទី ២; owner អាចកែបាន តែត្រូវកត់ក្នុង `audit_log`។
7. **គណនីថ្មី inactive** — ម្ចាស់ត្រូវបើកសិទ្ធិ និងកំណត់ role។

## ៥. តារាងសិទ្ធិ (RLS Matrix)

| តារាង | kitchen | receiver | owner |
|---|---|---|---|
| master data (menu, ingredients, BOM) | អាន | អាន | ទាំងអស់ |
| ingredient_controls (តម្លៃពិដាន) | ✗ | ✗ | ទាំងអស់ |
| purchase_orders | អាន + បង្កើតសំណើ (RPC) | អាន + ទទួល (RPC) | ទាំងអស់ + អនុម័ត |
| daily_sales | អាន | បញ្ចូលថ្ងៃនេះ | ទាំងអស់ |
| batch_cooks | បញ្ចូលថ្ងៃនេះ | អាន | ទាំងអស់ |
| stock_counts | ✗ | បញ្ចូល/អានថ្ងៃនេះ | ទាំងអស់ |
| alerts, audit_log, variance, cost ratios | ✗ | ✗ | អាន |
| Storage `invoices` | ✗ | upload + មើល | ទាំងអស់ |

## ៦. RPC ដែល Frontend នឹងហៅ (Phase 2)

| Function | អ្នកហៅ |
|---|---|
| `create_purchase_request(items jsonb, supplier_id, note)` | kitchen, receiver |
| `submit_receipt(po_id, supplier_id, photo_path, photo_taken_at, items jsonb)` | receiver |
| `review_purchase_order(po_id, approve bool, note)` | owner |
| `cancel_purchase_request(po_id)` | អ្នកស្នើ / owner |
| `close_day(date)` | receiver (ថ្ងៃនេះ) / owner |
| `daily_cost_ratios(date)`, `stock_variance(date)` | owner |
| `batch_check(date)` | owner, kitchen |

## ៧. រចនាសម្ព័ន្ធ Folder នៃគម្រោង Next.js (App Router)

```
restaurant-control/
├── supabase/
│   ├── migrations/20261128000001_init_schema.sql
│   └── seed.sql
├── public/
│   ├── icons/ (icon-192.png, icon-512.png, maskable-512.png, apple-touch-icon.png)
│   └── sw.js                       ← build ចេញពី Serwist
├── src/
│   ├── app/
│   │   ├── layout.tsx              ← Kantumruy Pro (next/font), <html lang="km">
│   │   ├── manifest.ts             ← PWA manifest (Add to Home Screen)
│   │   ├── sw.ts                   ← Service worker (Serwist)
│   │   ├── globals.css
│   │   ├── (auth)/login/page.tsx
│   │   ├── (app)/
│   │   │   ├── layout.tsx          ← Sidebar (≥ md) + Bottom Nav (ទូរស័ព្ទ)
│   │   │   ├── dashboard/page.tsx  ← ផ្ទាំងសង្ខេប (owner)
│   │   │   ├── purchases/
│   │   │   │   ├── page.tsx        ← បញ្ជី PO + រង់ចាំអនុម័ត
│   │   │   │   ├── new/page.tsx    ← ស្នើសុំបញ្ជាទិញ (kitchen)
│   │   │   │   └── [id]/
│   │   │   │       ├── page.tsx    ← លម្អិត + អនុម័ត/បដិសេធ (owner)
│   │   │   │       └── receive/page.tsx ← ថ្លឹង + ថតវិក្កយបត្រ (receiver)
│   │   │   ├── production/page.tsx ← ការលក់ & ឆ្នាំង
│   │   │   ├── stock/
│   │   │   │   ├── count/page.tsx  ← រាប់ស្តុកចុងថ្ងៃ (receiver)
│   │   │   │   └── variance/page.tsx ← ភាពលម្អៀង + Export (owner)
│   │   │   └── settings/           ← owner: ingredients, menu, recipes, suppliers, users, rules
│   │   └── api/
│   │       ├── telegram/notify/route.ts   ← Phase 3: ផ្ញើ alerts ដែលមិនទាន់ផ្ញើ
│   │       ├── telegram/webhook/route.ts  ← Phase 3: /start ដើម្បីភ្ជាប់ chat id
│   │       ├── cron/close-day/route.ts    ← Phase 3: Vercel Cron
│   │       └── export/variance/route.ts   ← CSV / Excel
│   ├── components/
│   │   ├── layout/ (Sidebar.tsx, BottomNav.tsx, RoleGate.tsx)
│   │   ├── ui/ (Button, Card, Input, Badge, Sheet, Toast…)
│   │   ├── purchases/ (CameraCapture.tsx, ReceiptItemRow.tsx, FlagBadge.tsx)
│   │   ├── charts/ (CostRatioChart.tsx, SalesTrendChart.tsx)  ← Chart.js
│   │   └── stock/ (CountForm.tsx, VarianceTable.tsx)
│   ├── lib/
│   │   ├── supabase/ (client.ts, server.ts, middleware.ts)
│   │   ├── auth.ts                 ← getProfile(), requireRole()
│   │   ├── format.ts               ← formatKHR(), លេខខ្មែរ ០-៩, កាលបរិច្ឆេទខ្មែរ
│   │   ├── telegram.ts             ← Phase 3
│   │   └── csv.ts
│   ├── types/database.ts           ← `supabase gen types typescript`
│   └── middleware.ts               ← refresh session + redirect តាម role
├── .env.local.example
├── next.config.ts · tailwind.config.ts · tsconfig.json · package.json
```

## ៨. របៀបដំណើរការ (សម្រាប់សាកល្បង)

1. បង្កើត Project នៅ supabase.com (Region: **Southeast Asia — Singapore**)។
2. SQL Editor → paste `init_schema.sql` → Run → បន្ទាប់មក `seed.sql` → Run។
3. Authentication → Users → បង្កើតអ្នកប្រើម្ចាស់ → បន្ទាប់មករត់ (ប្តូរ email):
   ```sql
   update public.profiles set role = 'owner', is_active = true
   where id = (select id from auth.users where email = 'owner@example.com');
   ```

## ៩. សំណួរដែលចង់ឱ្យលោកអ្នកពិនិត្យ មុនចូល Phase 2

1. **តម្លៃលក់ និងតម្លៃពិដាន** ក្នុង `seed.sql` ជាលេខប៉ាន់ស្មាន — សូមផ្ញើតម្លៃពិតប្រាកដ (ឬកែក្នុង Settings ក្រោយ)។
2. **បរិមាណ BOM** (ឧ. គុយទាវ ១២០g/ចាន, ឆ្នាំងស៊ុប ឆ្អឹង ៨kg) — ត្រូវកែតាមរូបមន្តចុងភៅពិត ទើប variance ត្រឹមត្រូវ។
3. **វិក្កយបត្រគ្មាន flag** — ចង់ឱ្យអនុម័តស្វ័យប្រវត្តិ (`auto_approve_clean_invoices = true`) ឬម្ចាស់អនុម័តទាំងអស់ (default)?
4. **Food cost 38%** ខ្ញុំគណនាពី **ការទិញប្រចាំថ្ងៃ ÷ ចំណូលថ្ងៃនោះ**។ ប្រសិនបើហាងទិញស្តុកច្រើនថ្ងៃម្តង (អង្ករ, ប្រេង) ថ្ងៃនោះនឹងលើស — ចង់ប្តូរទៅ **មធ្យម ៧ ថ្ងៃ** ឬ **តាមការប្រើប្រាស់ BOM** ទេ?
5. នរណាជាអ្នកបញ្ចូល **ចំនួនលក់**? (ខ្ញុំកំណត់ receiver/អ្នកគិតលុយ) — ឬមាន POS ចង់ភ្ជាប់?
