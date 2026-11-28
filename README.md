# គ្រប់គ្រងហាង — បញ្ជាទិញ · ស្តុក · ការពារវិក្កយបត្របំប៉ោង

PWA (Next.js 15 + Supabase + Telegram) សម្រាប់ហាងអាហារពេលព្រឹក ប្រើបានលើទូរស័ព្ទ (Bottom nav) និងកុំព្យូទ័រ (Sidebar)។

> 🚀 **ដាក់ឱ្យប្រើពិតប្រាកដ:** សូមអាន [docs/PHASE3_DEPLOY.md](docs/PHASE3_DEPLOY.md) (Supabase + Vercel + Telegram, ជំហានម្តងមួយៗ)។

## ដំណើរការលើកុំព្យូទ័រ (Local)

ត្រូវការ **Node.js 20+** (ទាញយកពី nodejs.org)។

```bash
npm install
cp .env.local.example .env.local   # បំពេញ URL + anon key ពី Supabase
npm run dev                         # បើក http://localhost:3000
```

តេស្ត Database (មិនត្រូវការ Supabase — ប្រើ Postgres ក្នុង memory, ៥៥ សេណារីយ៉ូ):

```bash
npm run test:db
```

Database: នៅ Supabase → SQL Editor រត់តាមលំដាប់:
1. `supabase/migrations/20261128000001_init_schema.sql`
2. `supabase/migrations/20261128000002_phase2_ui.sql`
3. `supabase/migrations/20261128000003_telegram.sql`
4. `supabase/seed.sql`
5. ចុះឈ្មោះគណនីម្ចាស់ក្នុង App → រត់ SQL (ប្តូរ email):
   ```sql
   update public.profiles set role = 'owner', is_active = true
   where id = (select id from auth.users where email = 'owner@example.com');
   ```

> ការចុះឈ្មោះមាន "Confirm email" បើកជា default នៅ Supabase។ បើមិនចង់ផ្ញើអ៊ីមែល: Authentication → Providers → Email → បិទ *Confirm email*។

## ផ្ទាំងទាំង ៤ (+ ការកំណត់)

| ផ្ទាំង | Path | តួនាទី |
|---|---|---|
| ផ្ទាំងសង្ខេប | `/dashboard` | owner: KPI, សូចនាករ 5%/4%/38%, ក្រាហ្វ ៧ថ្ងៃ, វិក្កយបត្ររង់ចាំ, ការព្រមាន · បុគ្គលិក: ប៊ូតុងការងាររហ័ស |
| បញ្ជាទិញ & វិក្កយបត្រ | `/purchases`, `/purchases/new`, `/purchases/[id]`, `/purchases/[id]/receive` | kitchen ស្នើ · receiver ថ្លឹង + ថតវិក្កយបត្រ · owner អនុម័ត/បដិសេធ |
| ការលក់ & រូបមន្តឆ្នាំង | `/production` | receiver បញ្ចូលចានលក់ · kitchen កត់ឆ្នាំង · ពិនិត្យស្លលើស 25% |
| រាប់ស្តុក & ភាពលម្អៀង | `/stock/count`, `/stock/variance` | receiver រាប់ (blind count) · owner មើល variance, ខាតបង់ ៛, Export CSV/Excel, បិទថ្ងៃ |
| ការកំណត់ | `/settings` | owner: ក្បួន %, បុគ្គលិក/សិទ្ធិ, តម្លៃពិដាន & អតិបរមា/ថ្ងៃ |

## ចំណុចសំខាន់

- **កាមេរ៉ា:** ថតតាម `getUserMedia` (កាមេរ៉ាក្រោយ) ក្នុង App — គ្មានជម្រើស Gallery។ Fallback `capture="environment"` ទទួលតែរូបដែលថតក្នុង ១០ នាទី។ Database ទទួលតែរូបថតក្នុង ៣០ នាទី។ កាមេរ៉ាត្រូវការ HTTPS (Vercel) ឬ `localhost`។
- **សុវត្ថិភាព:** គ្រប់ក្បួនអនុវត្តនៅ Database (RLS + RPC)។ ការលាក់ប៊ូតុងក្នុង UI គ្រាន់តែជា UX។
- **Add to Home Screen:** iPhone → Safari → Share → *Add to Home Screen*។ Android → Chrome → ⋮ → *Install app*។ Service worker ដំណើរការតែក្នុង `npm run build && npm start` ឬលើ Vercel (បិទពេល dev)។
- **Excel:** ប៊ូតុង Excel បង្កើត `.xls` (SpreadsheetML) ដោយមិនត្រូវការ library; CSV មាន BOM ដើម្បីបង្ហាញអក្សរខ្មែរត្រឹមត្រូវក្នុង Excel។

## រចនាសម្ព័ន្ធ

```
src/
├── app/
│   ├── (auth)/login            ចូល / ចុះឈ្មោះ
│   ├── pending                 រង់ចាំម្ចាស់បើកសិទ្ធិ
│   ├── (app)/layout.tsx        Sidebar + MobileHeader + BottomNav
│   ├── (app)/dashboard
│   ├── (app)/purchases         list · new · [id] · [id]/receive
│   ├── (app)/production
│   ├── (app)/stock             count · variance
│   ├── (app)/settings
│   ├── manifest.ts · sw.ts     PWA
│   └── api/
│       ├── telegram/webhook    Bot commands (/start <code>, /report, /id)
│       ├── telegram/notify     Supabase Database Webhook → ផ្ញើ alerts ភ្លាមៗ
│       ├── telegram/setup|link|test   ម្ចាស់: ចុះឈ្មោះ webhook, ភ្ជាប់ chat, សាកល្បង
│       └── cron/close-day      Vercel Cron ២២:០០ — បិទថ្ងៃ + របាយការណ៍ + CSV
├── components/  ui · layout · charts · dashboard · purchases · production · stock · settings
├── lib/         supabase/{client,server,middleware,admin} · auth · api-auth · format
│                telegram · alerts-telegram (សារ + របាយការណ៍) · variance-csv
└── types/app.ts
```
