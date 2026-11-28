# ដំណាក់កាលទី ៣ — Telegram Bot + ដាក់ឱ្យប្រើលើ Supabase & Vercel

រយៈពេលប៉ាន់ស្មាន: ៤៥–៦០ នាទី · ចំណាយ: **ឥតគិតថ្លៃ** (Supabase Free + Vercel Hobby + Telegram)

```
ទូរស័ព្ទ/កុំព្យូទ័រ ──► Vercel (Next.js PWA, Singapore) ──► Supabase (Postgres + Auth + Storage, Singapore)
                              ▲      │                                 │
              Vercel Cron 22:00     └──► Telegram Bot ◄── Database Webhook (alert ថ្មី)
                                              │
                                      Telegram ម្ចាស់ហាង
```

## របៀបដែលការព្រមានដំណើរការ

| ព្រឹត្តិការណ៍ | ពេលណា | អ្វីកើតឡើង |
|---|---|---|
| តម្លៃលើសពិដាន 10% / បរិមាណលើសកម្រិត / ទិញស្ទួន | **ភ្លាមៗ** ពេលអ្នកទទួលបញ្ជូនវិក្កយបត្រ | Database បង្កើត alert → Database Webhook → `/api/telegram/notify` → Telegram |
| បន្លែ > 5%, គ្រឿងទេស > 4%, Food cost > 38%, ឆ្នាំងលើស 25%, ស្តុកបាត់ > 5% | ពេលចុច «បិទថ្ងៃ» ឬ Cron ម៉ោង ២២:០០ | ដូចខាងលើ |
| របាយការណ៍ប្រចាំថ្ងៃ + ឯកសារ CSV ស្តុកបាត់ | ម៉ោង ២២:០០ រៀងរាល់ថ្ងៃ (Vercel Cron) | `/api/cron/close-day` |
| `/report` ក្នុង Telegram | ពេលណាក៏បាន | Bot ឆ្លើយរបាយការណ៍ថ្ងៃនេះ (តែ chat ម្ចាស់ប៉ុណ្ណោះ) |

បើ Telegram ផ្ញើមិនបាន ប្រព័ន្ធព្យាយាមម្តងទៀតរហូតដល់ ៥ ដង ហើយមិនផ្ញើស្ទួនទេ ទោះ webhook ហៅច្រើនដងក៏ដោយ។

---

## ជំហានទី ១ — បង្កើត Telegram Bot (៥ នាទី)

1. បើក Telegram → ស្វែងរក **@BotFather** → ផ្ញើ `/newbot`
2. ដាក់ឈ្មោះ (ឧ. `ហាងខ្ញុំ Alert`) និង username ដែលបញ្ចប់ដោយ `bot` (ឧ. `myshop_alert_bot`)
3. BotFather ផ្តល់ **Token** (ទម្រង់ `123456789:AAH...`) → រក្សាទុកជាការសម្ងាត់ (= `TELEGRAM_BOT_TOKEN`)

## ជំហានទី ២ — Supabase (១៥ នាទី)

1. ចូល [supabase.com](https://supabase.com) → **New project** → Region: **Southeast Asia (Singapore)** → កំណត់ Database password។
2. **SQL Editor → New query** → paste ហើយ **Run** ម្តងមួយៗ តាមលំដាប់:
   1. `supabase/migrations/20261128000001_init_schema.sql`
   2. `supabase/migrations/20261128000002_phase2_ui.sql`
   3. `supabase/migrations/20261128000003_telegram.sql`
   4. `supabase/seed.sql`
3. **Project Settings → API** → ចម្លង:
   - `Project URL` → `NEXT_PUBLIC_SUPABASE_URL`
   - `anon public` → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `service_role` (ចុច Reveal) → `SUPABASE_SERVICE_ROLE_KEY` ⚠️ **កុំចែករំលែកដាច់ខាត** (វារំលង RLS ទាំងអស់)
4. (ជម្រើស) **Authentication → Sign In / Providers → Email** → បិទ *Confirm email* បើមិនចង់ឱ្យបុគ្គលិកបញ្ជាក់អ៊ីមែល។

## ជំហានទី ៣ — បង្កើតលេខសម្ងាត់ ២

បើក Terminal លើ Mac ហើយ Run ២ ដង (ម្តងសម្រាប់ `TELEGRAM_WEBHOOK_SECRET`, ម្តងសម្រាប់ `CRON_SECRET`):

```bash
openssl rand -hex 32
```

## ជំហានទី ៤ — ដាក់កូដលើ GitHub (១០ នាទី)

1. បង្កើតគណនី [github.com](https://github.com) → **New repository** → ជ្រើស **Private** → Create។
2. ដំឡើង [GitHub Desktop](https://desktop.github.com) → *File → Add local repository* → ជ្រើស folder គម្រោងនេះ → *Create a repository* → **Publish repository** (ធីក *Keep this code private*)។
   - `.gitignore` មានរួចហើយ ដូច្នេះ `.env.local` និង `node_modules` មិនត្រូវបាន upload ទេ។

## ជំហានទី ៥ — Vercel (១០ នាទី)

1. ចូល [vercel.com](https://vercel.com) ដោយគណនី GitHub → **Add New → Project** → Import repository ខាងលើ។
2. Framework: **Next.js** (ស្គាល់ស្វ័យប្រវត្តិ) → បើក **Environment Variables** ហើយបញ្ចូល ៦ ខាងក្រោម:

   | Name | Value |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | ពីជំហានទី ២ |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | ពីជំហានទី ២ |
   | `SUPABASE_SERVICE_ROLE_KEY` | ពីជំហានទី ២ |
   | `TELEGRAM_BOT_TOKEN` | ពីជំហានទី ១ |
   | `TELEGRAM_WEBHOOK_SECRET` | ពីជំហានទី ៣ |
   | `CRON_SECRET` | ពីជំហានទី ៣ |

3. ចុច **Deploy** → រង់ចាំ ~២ នាទី → បានទទួល URL ឧ. `https://myshop.vercel.app`
4. ត្រឡប់ទៅ Supabase → **Authentication → URL Configuration** → **Site URL** = URL Vercel របស់អ្នក។

> `vercel.json` កំណត់ Server នៅ Singapore (`sin1`) ជិត Supabase និងកម្ពុជា ហើយ Cron រត់ `0 15 * * *` UTC = **២២:០០ ម៉ោងភ្នំពេញ**។ គម្រោង Hobby អាចរត់យឺតក្នុងរង្វង់ ១ ម៉ោង (២២:០០–២២:៥៩)។

## ជំហានទី ៦ — Database Webhook (ការព្រមានភ្លាមៗ) (៣ នាទី)

Supabase → **Database → Webhooks** (ឬ *Integrations → Database Webhooks*) → **Create a new hook**:

| ចំណុច | តម្លៃ |
|---|---|
| Name | `telegram_alerts` |
| Table | `public.alerts` |
| Events | ✅ **Insert** តែមួយ |
| Type | HTTP Request |
| Method / URL | `POST` · `https://<URL-Vercel>/api/telegram/notify` |
| HTTP Headers | `x-webhook-secret` = តម្លៃ `CRON_SECRET` |

## ជំហានទី ៧ — គណនីម្ចាស់ + ភ្ជាប់ Telegram (៥ នាទី)

1. បើក URL Vercel → **ចុះឈ្មោះ** ដោយអ៊ីមែលម្ចាស់។
2. Supabase → SQL Editor → Run (ប្តូរ email):
   ```sql
   update public.profiles set role = 'owner', is_active = true
   where id = (select id from auth.users where email = 'owner@example.com');
   ```
3. Refresh កម្មវិធី → **ការកំណត់ → Telegram**:
   1. **ចុះឈ្មោះ** (Webhook) → ឃើញ «បានចុះឈ្មោះ Webhook សម្រាប់ @…»
   2. **ភ្ជាប់** → Telegram បើក → ចុច **Start** → Bot ឆ្លើយ «✅ បានភ្ជាប់ដោយជោគជ័យ!» → ត្រឡប់មកចុច **ពិនិត្យ**
   3. **ផ្ញើ** → ទទួលបានរបាយការណ៍ថ្ងៃនេះក្នុង Telegram
   - ចង់ឱ្យការព្រមានចូល **Group**? បន្ថែម Bot ចូល Group → វាយ `/id` → ចម្លង ID ទៅ «កំណត់ Chat ID ដោយដៃ»។
4. បុគ្គលិកចុះឈ្មោះខ្លួនឯង → ម្ចាស់ចូល **ការកំណត់ → បុគ្គលិក** → កំណត់តួនាទី + ធីក «សកម្ម»។
5. **ការកំណត់ → តម្លៃពិដាន** → កែតម្លៃពិតរបស់ហាង (seed ជាលេខប៉ាន់ស្មាន)។

## ជំហានទី ៨ — ដំឡើងលើទូរស័ព្ទ (Add to Home Screen)

- **iPhone:** Safari → បើក URL → ប៊ូតុង Share ⬆️ → **Add to Home Screen** (ត្រូវប្រើ Safari)
- **Android:** Chrome → បើក URL → ⋮ → **Install app** / **Add to Home screen**
- **កុំព្យូទ័រ:** Chrome/Edge → រូបតំណាង Install ក្នុងរបារ address

ពេលថតវិក្កយបត្រលើកដំបូង ទូរស័ព្ទនឹងសុំអនុញ្ញាតកាមេរ៉ា → ចុច **Allow**។

---

## បញ្ជីត្រួតពិនិត្យបន្ទាប់ពី deploy (Smoke test)

- [ ] ចុងភៅ: ស្នើសុំទិញសាច់មាន់ 2kg
- [ ] អ្នកទទួល: ថ្លឹង + តម្លៃ **លើសពិដាន 20%** + ថតវិក្កយបត្រ → ស្ថានភាព «ផ្អាក» → **Telegram ទទួលសារ 🚨 ក្នុង ~៥ វិនាទី**
- [ ] ម្ចាស់: អនុម័តពី link ក្នុងសារ Telegram
- [ ] អ្នកគិតលុយ: បញ្ចូលការលក់ · ចុងភៅ: កត់ឆ្នាំង
- [ ] អ្នកទទួល: រាប់ស្តុក → បិទថ្ងៃ → Telegram ទទួលការព្រមាន (បើមាន)
- [ ] Telegram: វាយ `/report`
- [ ] Vercel → Project → **Settings → Cron Jobs** → ចុច **Run** លើ `/api/cron/close-day` → ទទួលរបាយការណ៍

## ដោះស្រាយបញ្ហា

| បញ្ហា | មូលហេតុ / ដំណោះស្រាយ |
|---|---|
| មិនទទួលសារ Telegram | ការកំណត់ → Telegram ត្រូវបង្ហាញ «បានភ្ជាប់»។ ពិនិត្យ Supabase → Database Webhooks → *Logs* (ត្រូវតែ 200)។ ពិនិត្យ `alerts.telegram_error` ក្នុង Table Editor។ |
| Webhook log បង្ហាញ 401 | Header `x-webhook-secret` មិនដូច `CRON_SECRET` ក្នុង Vercel |
| «ចុះឈ្មោះ Webhook» error HTTPS | ត្រូវប្រើ URL Vercel (https) មិនមែន localhost |
| Bot មិនឆ្លើយ `/start` | ចុច «ចុះឈ្មោះ» ម្តងទៀត បន្ទាប់ពីប្តូរ `TELEGRAM_WEBHOOK_SECRET` ឬ domain |
| កាមេរ៉ាមិនបើក | ត្រូវ HTTPS + អនុញ្ញាតកាមេរ៉ា (iPhone: Settings → Safari → Camera → Allow) |
| ប្តូរ Environment Variable ហើយមិនមានប្រសិទ្ធភាព | Vercel → Deployments → ⋯ → **Redeploy** |
| Supabase Free «paused» | Project ឈប់បន្ទាប់ពី ៧ ថ្ងៃគ្មានសកម្មភាព — Cron ប្រចាំថ្ងៃជួយរក្សាឱ្យសកម្ម។ បើ paused ចុច *Restore* |

## សុវត្ថិភាព — អ្វីដែលត្រូវចងចាំ

- `SUPABASE_SERVICE_ROLE_KEY`, `TELEGRAM_BOT_TOKEN`, `*_SECRET` រស់នៅតែក្នុង Vercel — កុំផ្ញើក្នុង chat ឬដាក់ក្នុងកូដ។
- Link ភ្ជាប់ Telegram ប្រើបានតែ **ម្តង** និង **១៥ នាទី** — បុគ្គលិកមិនអាចភ្ជាប់ chat ខ្លួនឯងដើម្បីលួចមើលការព្រមានបានទេ។
- `/report` ឆ្លើយតែ chat ដែលបានភ្ជាប់ជាម្ចាស់ប៉ុណ្ណោះ។
- API `/api/telegram/webhook` ផ្ទៀងផ្ទាត់ header secret របស់ Telegram; `/api/telegram/notify` និង `/api/cron/*` ផ្ទៀងផ្ទាត់ `CRON_SECRET`។
