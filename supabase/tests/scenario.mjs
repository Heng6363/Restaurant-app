import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync } from "node:fs";

const ROOT = process.argv[2];
const db = new PGlite({ extensions: { pgcrypto } });

const results = [];
const ok = (name, cond, extra = "") => {
  results.push(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  — " + extra : ""}`);
};

// ---------- Supabase stubs ----------
await db.exec(`
create role anon nologin; create role authenticated nologin; create role service_role nologin;
create schema auth;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
-- ដូច Supabase: role យកពី JWT claim (មិនមែន current_user)
create function auth.role() returns text language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.role', true), '')::text $$;
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid default auth.uid());
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as
  $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
grant usage on schema public, auth, storage to anon, authenticated;
grant execute on function auth.uid(), auth.role(), storage.foldername(text) to anon, authenticated;
grant select, insert, update, delete on storage.objects to authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on sequences to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to service_role;
`);

const strip = (s) => s.replace(/create extension if not exists pgcrypto;/, "");
for (const f of ["migrations/20261128000001_init_schema.sql", "migrations/20261128000002_phase2_ui.sql", "migrations/20261128000003_telegram.sql", "seed.sql"]) {
  try {
    await db.exec(strip(readFileSync(`${ROOT}/supabase/${f}`, "utf8")));
    ok(`apply ${f}`, true);
  } catch (e) {
    ok(`apply ${f}`, false, e.message);
    console.log(results.join("\n"));
    process.exit(1);
  }
}

// ---------- users ----------
const U = {
  owner: "00000000-0000-0000-0000-000000000001",
  kitchen: "00000000-0000-0000-0000-000000000002",
  receiver: "00000000-0000-0000-0000-000000000003",
};
for (const [role, id] of Object.entries(U)) {
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [id, `${role}@x.test`, { full_name: role }]);
}
const prof = await db.query(`select count(*)::int n, bool_or(is_active) any_active from public.profiles`);
ok("signup trigger creates inactive profiles", prof.rows[0].n === 3 && prof.rows[0].any_active === false);
for (const [role, id] of Object.entries(U)) {
  await db.query(`update public.profiles set role = $1, is_active = true where id = $2`, [role, id]); // SQL editor path
}

// run as an API user (role authenticated + JWT sub)
async function as(who, sql, params = []) {
  const service = who === "service";
  await db.exec(
    `set role ${service ? "service_role" : "authenticated"};
     select set_config('request.jwt.claim.sub', '${service ? "" : U[who]}', false),
            set_config('request.jwt.claim.role', '${service ? "service_role" : "authenticated"}', false);`,
  );
  try {
    return await db.query(sql, params);
  } finally {
    await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false), set_config('request.jwt.claim.role', '', false);`);
  }
}
async function expectFail(name, who, sql, params = []) {
  try {
    await as(who, sql, params);
    ok(name, false, "expected error but succeeded");
  } catch (e) {
    ok(name, true, e.message.slice(0, 90));
  }
}
const id = async (table, code) => (await db.query(`select id from public.${table} where code = $1`, [code])).rows[0].id;
const sup = (await db.query(`select id from public.suppliers order by name limit 1`)).rows[0].id;
const CHICKEN = await id("ingredients", "CHICKEN");
const SPROUT = await id("ingredients", "BEANSPROUT");
const RICE = await id("ingredients", "RICE");

// ---------- RBAC ----------
await expectFail("kitchen cannot promote self to owner", "kitchen", `update public.profiles set role = 'owner' where id = '${U.kitchen}'`);
const ctl = await as("receiver", `select count(*)::int n from public.ingredient_controls`);
ok("receiver sees 0 ceiling prices", ctl.rows[0].n === 0);
const ctlO = await as("owner", `select count(*)::int n from public.ingredient_controls`);
ok("owner sees ceiling prices", ctlO.rows[0].n > 30, `${ctlO.rows[0].n} rows`);

// ---------- PO 1: price cap ----------
const po1 = (
  await as("kitchen", `select public.create_purchase_request($1::jsonb, $2::uuid, 'test') as id`, [
    JSON.stringify([{ ingredient_id: CHICKEN, qty: 10 }, { ingredient_id: SPROUT, qty: 3 }]),
    sup,
  ])
).rows[0].id;
ok("kitchen creates purchase request", !!po1);
await expectFail("kitchen cannot submit receipt", "kitchen",
  `select public.submit_receipt($1, $2, $3, now(), '[]'::jsonb)`, [po1, sup, `${po1}/a.jpg`]);
await expectFail("receipt without uploaded photo rejected", "receiver",
  `select public.submit_receipt($1, $2, $3, now(), $4::jsonb)`, [po1, sup, `${po1}/missing.jpg`, "[]"]);
await as("receiver", `insert into storage.objects (bucket_id, name) values ('invoices', $1)`, [`${po1}/a.jpg`]);
await expectFail("old photo (2h) rejected", "receiver",
  `select public.submit_receipt($1, $2, $3, now() - interval '2 hours', '[]'::jsonb)`, [po1, sup, `${po1}/a.jpg`]);
const r1 = await as("receiver", `select status, flags, total_khr from public.submit_receipt($1, $2, $3, now(), $4::jsonb)`, [
  po1, sup, `${po1}/a.jpg`,
  JSON.stringify([
    { ingredient_id: CHICKEN, received_qty: 10, unit_price_khr: 19000 }, // ceiling 16000 → +18.75%
    { ingredient_id: SPROUT, received_qty: 3, unit_price_khr: 3000 },
  ]),
]);
ok("price +18.75% → on_hold + price_cap", r1.rows[0].status === "on_hold" && r1.rows[0].flags.includes("price_cap"), JSON.stringify(r1.rows[0]));
ok("total = 10×19000 + 3×3000 = 199000", Number(r1.rows[0].total_khr) === 199000);
await expectFail("receiver cannot read ceiling_price_snapshot", "receiver", `select ceiling_price_snapshot from public.purchase_order_items limit 1`);
await expectFail("cannot re-submit received PO", "receiver",
  `select public.submit_receipt($1, $2, $3, now(), '[]'::jsonb)`, [po1, sup, `${po1}/a.jpg`]);
await expectFail("receiver cannot replace photo (no upload after receive)", "receiver",
  `insert into storage.objects (bucket_id, name) values ('invoices', $1)`, [`${po1}/b.jpg`]);

// ---------- PO 2: duplicate + quantity cap ----------
const po2 = (
  await as("receiver", `select public.create_purchase_request($1::jsonb, $2::uuid) as id`, [JSON.stringify([{ ingredient_id: CHICKEN, qty: 5 }]), sup])
).rows[0].id;
await as("receiver", `insert into storage.objects (bucket_id, name) values ('invoices', $1)`, [`${po2}/a.jpg`]);
const r2 = await as("receiver", `select status, flags from public.submit_receipt($1, $2, $3, now(), $4::jsonb)`, [
  po2, sup, `${po2}/a.jpg`, JSON.stringify([{ ingredient_id: CHICKEN, received_qty: 5, unit_price_khr: 16000 }]),
]);
ok("same item+supplier+day → duplicate_order", r2.rows[0].flags.includes("duplicate_order"), r2.rows[0].flags.join(","));
ok("10+5 kg > max 12 → quantity_cap & on_hold", r2.rows[0].flags.includes("quantity_cap") && r2.rows[0].status === "on_hold");

// ---------- PO 3: clean → received ----------
const po3 = (await as("receiver", `select public.create_purchase_request($1::jsonb) as id`, [JSON.stringify([{ ingredient_id: RICE, qty: 10 }])])).rows[0].id;
await as("receiver", `insert into storage.objects (bucket_id, name) values ('invoices', $1)`, [`${po3}/a.jpg`]);
const sup2 = (await db.query(`select id from public.suppliers order by name offset 1 limit 1`)).rows[0].id;
const r3 = await as("receiver", `select status, flags from public.submit_receipt($1, $2, $3, now(), $4::jsonb)`, [
  po3, sup2, `${po3}/a.jpg`, JSON.stringify([{ ingredient_id: RICE, received_qty: 10, unit_price_khr: 3800 }]),
]);
ok("clean invoice → received (waits owner)", r3.rows[0].status === "received" && r3.rows[0].flags.length === 0);

// ---------- review ----------
await expectFail("receiver cannot approve", "receiver", `select public.review_purchase_order($1, true)`, [po1]);
await as("owner", `select public.review_purchase_order($1, true, 'ok market price high')`, [po1]);
await as("owner", `select public.review_purchase_order($1, false, 'duplicate')`, [po2]);
await as("owner", `select public.review_purchase_order($1, true)`, [po3]);
const st = await db.query(`select status from public.purchase_orders where id in ($1,$2,$3) order by po_no`, [po1, po2, po3]);
ok("owner approve/reject", st.rows.map((r) => r.status).join() === "approved,rejected,approved");

// ---------- sales / batch ----------
const menu = Object.fromEntries((await db.query(`select code, id from public.menu_items`)).rows.map((r) => [r.code, r.id]));
await as("receiver", `insert into public.daily_sales (menu_item_id, qty_sold, unit_price_khr) values
  ($1, 50, 1), ($2, 60, 1), ($3, 30, 1), ($4, 40, 1)`, [menu.BAY_MOAN, menu.KUYTEAV, menu.MEE, menu.PHO]);
const rev = await db.query(`select sum(qty_sold * unit_price_khr)::bigint r from public.daily_sales`);
ok("sale price forced from menu (not typed 1៛)", Number(rev.rows[0].r) === 50 * 8000 + 60 * 9000 + 30 * 9000 + 40 * 12000, String(rev.rows[0].r));
await expectFail("receiver cannot backdate sales", "receiver",
  `insert into public.daily_sales (menu_item_id, qty_sold, sale_date) values ($1, 5, public.today_kh() - 1)`, [menu.MEE]);
const upd = await as("receiver", `update public.daily_sales set qty_sold = 1 returning id`).catch((e) => ({ rows: [], err: e.message }));
ok("receiver cannot edit sales", upd.rows.length === 0, upd.err ?? "0 rows updated");
await expectFail("kitchen cannot insert sales", "kitchen", `insert into public.daily_sales (menu_item_id, qty_sold) values ($1, 5)`, [menu.MEE]);
const pots = Object.fromEntries((await db.query(`select code, id from public.batch_recipes`)).rows.map((r) => [r.code, r.id]));
await as("kitchen", `insert into public.batch_cooks (batch_recipe_id, batches) values ($1, 2), ($2, 1)`, [pots.POT_KUYTEAV, pots.POT_PHO]);
const bc = await as("owner", `select name_km, batches_cooked, servings_sold, over_pct, is_overcook from public.batch_check(public.today_kh()) order by yield_servings`);
const kt = bc.rows.find((r) => r.name_km.includes("គុយទាវ"));
ok("2 pots×95=190 vs 90 sold → overcook", kt.is_overcook === true, `over ${kt.over_pct}%`);
const pho = bc.rows.find((r) => r.name_km.includes("ហ្វឺ"));
ok("1 pot×55 vs 40 pho → overcook 37.5%", pho.is_overcook === true && Number(pho.over_pct) === 37.5, `over ${pho.over_pct}%`);

// ---------- ratios ----------
const cr = (await as("owner", `select * from public.daily_cost_ratios(public.today_kh())`)).rows[0];
ok("cost ratios computed", Number(cr.revenue_khr) === 1690000, `rev ${cr.revenue_khr}, veg ${cr.vegetable_pct}%, food ${cr.food_cost_pct}%`);
const crR = await as("receiver", `select * from public.daily_cost_ratios(public.today_kh())`);
ok("receiver gets no cost ratios", crR.rows.length === 0);

// ---------- stock count + variance ----------
await as("receiver", `insert into public.stock_counts (ingredient_id, counted_qty) values ($1, 2.0), ($2, 0)`, [CHICKEN, SPROUT]);
await expectFail("cannot count same item twice", "receiver", `insert into public.stock_counts (ingredient_id, counted_qty) values ($1, 5)`, [CHICKEN]);
const blind = await as("receiver", `select * from public.stock_variance(public.today_kh())`);
ok("receiver cannot see variance (blind)", blind.rows.length === 0);
await expectFail("receiver cannot call internal variance", "receiver", `select * from public.stock_variance_internal(public.today_kh())`);
const v = await as("owner", `select code, opening_qty, purchased_qty, used_dish_qty, expected_qty, counted_qty, shortage_pct, loss_khr, is_breach
  from public.stock_variance(public.today_kh()) where code in ('CHICKEN','BEANSPROUT')`);
const ch = v.rows.find((r) => r.code === "CHICKEN");
// expected = 0 + 10 (approved PO1; PO2 rejected) - 50×0.12 = 4 ; counted 2 → 50% short; loss 2×19000
ok("chicken expected 4, counted 2 → 50% short", Number(ch.expected_qty) === 4 && Number(ch.shortage_pct) === 50 && ch.is_breach, JSON.stringify(ch));
ok("loss = 2kg × last approved price 19000 = 38000៛", Number(ch.loss_khr) === 38000);

// ---------- close day ----------
const sum = (await as("receiver", `select public.close_day(public.today_kh()) s`)).rows[0].s;
ok("receiver closes day", sum && Number(sum.variance_loss_khr) > 0, JSON.stringify(sum));
const al = await db.query(`select type, count(*)::int n from public.alerts group by type order by type`);
ok("alerts created", al.rows.length >= 4, al.rows.map((r) => `${r.type}:${r.n}`).join(" "));
await as("owner", `select public.close_day(public.today_kh())`);
const al2 = await db.query(`select count(*)::int n from public.alerts`);
const al1n = al.rows.reduce((s, r) => s + r.n, 0);
ok("re-running close_day does not duplicate alerts", al2.rows[0].n === al1n, `${al1n} → ${al2.rows[0].n}`);
await expectFail("no sales after day closed", "receiver", `insert into public.daily_sales (menu_item_id, qty_sold) values ($1, 5)`, [menu.MEE]);
const alR = await as("receiver", `select count(*)::int n from public.alerts`);
ok("staff cannot read alerts", alR.rows[0].n === 0);
const audit = await db.query(`select count(*)::int n from public.audit_log`);
ok("audit log records changes", audit.rows[0].n > 10, `${audit.rows[0].n} rows`);

// ---------- Phase 3: Telegram ----------
await expectFail("staff cannot claim alerts", "receiver", `select * from public.claim_pending_alerts(5)`);
const claim1 = await as("service", `select id from public.claim_pending_alerts(50)`);
ok("service claims all pending alerts", claim1.rows.length === al2.rows[0].n, `${claim1.rows.length} claimed`);
const claim2 = await as("service", `select id from public.claim_pending_alerts(50)`);
ok("claimed alerts are locked (no double send)", claim2.rows.length === 0);
await db.query(`update public.alerts set telegram_sent_at = now() where id = $1`, [claim1.rows[0].id]);
await db.query(`update public.alerts set telegram_claimed_at = now() - interval '5 minutes' where telegram_sent_at is null`);
const claim3 = await as("service", `select id from public.claim_pending_alerts(50)`);
ok("failed sends retried after 2 min; sent ones not", claim3.rows.length === claim1.rows.length - 1);
await expectFail("receiver cannot create link code", "receiver", `select public.create_telegram_link_code()`);
const code = (await as("owner", `select public.create_telegram_link_code() c`)).rows[0].c;
ok("owner creates link code", typeof code === "string" && code.length === 20);
const codeSeen = await as("owner", `select count(*)::int n from public.telegram_link_codes`);
ok("link codes not readable via API", codeSeen.rows[0].n === 0);
await expectFail("staff cannot consume link code", "receiver", `select public.consume_telegram_link_code($1, '999')`, [code]);
const bad = (await as("service", `select public.consume_telegram_link_code('wrong', '999') r`)).rows[0].r;
ok("wrong code rejected", bad === false);
const good = (await as("service", `select public.consume_telegram_link_code($1, '123456') r`, [code])).rows[0].r;
const chat = (await db.query(`select telegram_chat_id from public.app_settings`)).rows[0].telegram_chat_id;
ok("valid code links chat id", good === true && chat === "123456");
const again = (await as("service", `select public.consume_telegram_link_code($1, '666') r`, [code])).rows[0].r;
ok("link code single-use", again === false);
const cron = (await as("service", `select public.close_day(public.today_kh()) s`)).rows[0].s;
ok("cron (service_role) can close day", Number(cron.revenue) === 1690000);
const rep = await as("service", `select count(*)::int n from public.stock_variance_report(public.today_kh()) where is_breach`);
ok("service gets variance report", rep.rows[0].n >= 1, `${rep.rows[0].n} breaches`);
const repR = await as("receiver", `select count(*)::int n from public.stock_variance_report(public.today_kh())`);
ok("receiver gets no variance report", repR.rows[0].n === 0);

console.log(results.join("\n"));
console.log(`\n${results.filter((r) => r.startsWith("PASS")).length}/${results.length} passed`);
