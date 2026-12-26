// Checks the sums behind Billing / Accounting and Merchandise, then runs their migration in a throwaway
// in-memory Postgres to check the rules and that only staff can read it. No network, no live data.
//   npm i --no-save @electric-sql/pglite && node tests/money.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { PGlite } = await import(process.env.PGLITE || createRequire(import.meta.url).resolve('@electric-sql/pglite'));
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const { dueDays, plusMonths, moneyIn, moneyOut, total, clientAccount, stockOf, csv } = await import('data:text/javascript;base64,' + Buffer.from(read('js/money-math.js')).toString('base64'));

// Dates
assert.equal(plusMonths('2027-01-31', 1), '2027-02-28'); assert.equal(plusMonths('2026-12-15', 1), '2027-01-15');
assert.deepEqual(dueDays('2027-01-31', 'monthly', '2027-04-30'), ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
assert.deepEqual(dueDays('2025-06-01', 'yearly', '2026-12-26'), ['2025-06-01', '2026-06-01']);
assert.deepEqual(dueDays('2027-02-01', 'monthly', '2026-12-26'), []);

// A client on $100 a month from Feb 1, setup of $200
const info = { monthly_starts: '2027-02-01' }, fees = { monthly: 10000, once: 20000 }, pay = (what, m, c) => ({ what, for_month: m, amount_cents: c });
let a = clientAccount({ fees, info, payments: [], today: '2026-12-26' }); assert.equal(a.owed, 0); assert.equal(a.onceLeft, 20000); assert.equal(a.started, false);
a = clientAccount({ fees, info, payments: [pay('one_time', null, 20000), pay('monthly', '2027-02-01', 10000)], today: '2027-04-01' }); assert.equal(a.owed, 20000); assert.deepEqual(a.unpaid, ['2027-03-01', '2027-04-01']); assert.equal(a.onceLeft, 0);
a = clientAccount({ fees: { monthly: 15000 }, info, payments: [pay('monthly', '2027-02-01', 10000)], today: '2027-02-20' }); assert.equal(a.owed, 0, 'a price rise does not reopen a paid month');
a = clientAccount({ fees, info: { setup_paid_on: '2026-12-24' }, payments: [], today: '2026-12-26' }); assert.equal(a.amountMissing, true); assert.equal(a.onceLeft, 0);

// Money in and out, each source once, test orders and unpaid sales left out
const rows = { ag_billable_items: [{ id: 'k', name: 'Keychains', cost_cents: 250, reorder_at: 10 }],
 ag_payments: [{ id: 1, amount_cents: 20000, paid_on: '2026-12-24', payer: 'A', what: 'one_time' }],
 ag_merch_moves: [{ item_id: 'k', kind: 'bought', quantity: 50, total_cents: 10000, moved_on: '2026-12-01' }, { item_id: 'k', kind: 'sold', quantity: -25, total_cents: 7500, moved_on: '2026-12-02', paid_on: '2026-12-03' }, { item_id: 'k', kind: 'sold', quantity: -10, total_cents: 3000, moved_on: '2026-12-02', paid_on: null }, { item_id: 'k', kind: 'used', quantity: -5, total_cents: null, moved_on: '2026-12-05' }],
 ag_template_orders: [{ livemode: false, paid_cents: 999, created_at: '2026-12-01T12:00:00Z' }, { livemode: true, paid_cents: 9900, created_at: '2026-12-01T12:00:00Z', business: 'B' }],
 ag_expenses: [{ label: 'V', amount_cents: 2000, repeats: 'monthly', starts_on: '2026-10-05', ends_on: null }, { label: 'Old', amount_cents: 500, repeats: 'monthly', starts_on: '2026-10-05', ends_on: '2026-11-04' }] };
assert.equal(total(moneyIn(rows)), 20000 + 7500 + 9900);
assert.equal(total(moneyOut(rows, '2026-12-26')), 3 * 2000 + 500 + 10000);
const s = stockOf(rows.ag_billable_items[0], rows.ag_merch_moves); assert.equal(s.stock, 10); assert.equal(s.low, true); assert.equal(s.unitCost, 200); assert.equal(s.profit, 10500 - 35 * 200);
assert.equal(csv([['=1+1', -5, 'a "b", c']]), "'=1+1,-5,\"a \"\"b\"\", c\"");

// A made-to-order job leaves no stock behind, and its profit is exactly price minus cost
const job = stockOf({ id: 'y', cost_cents: null }, [{ item_id: 'y', kind: 'bought', quantity: 7, total_cents: 5000 }, { item_id: 'y', kind: 'sold', quantity: -7, total_cents: 12000 }]); assert.equal(job.stock, 0); assert.equal(job.profit, 7000);

// The migration
const db = new PGlite();
await db.exec(`create role anon; create role authenticated; create schema private; create schema auth; grant usage on schema private, auth to authenticated;
 create function auth.uid() returns uuid language sql as 'select null::uuid';
 create function private.ag_is_staff() returns boolean language sql as $$ select current_setting('app.staff', true) = 'yes' $$;
 create table ag_billable_items(id uuid primary key default gen_random_uuid(), name text, description text, kind text default 'service', billing text, group_name text, unit text, sort_order integer, active boolean default true); create table ag_cost_settings(id text primary key, hourly_wage_cents integer);
 insert into ag_billable_items(id, name, kind) values ('0ff7e4ac-0000-4000-8000-000000000099','Keychains','product'), (gen_random_uuid(),'NFC tap-to-review stand','product'), (gen_random_uuid(),'Hosting','service');`);
const sql = read('supabase/migrations/20261226060000_ag_money_merch.sql'); await db.exec(sql);
const types = read('supabase/migrations/20261226070000_ag_merch_types.sql'); await db.exec(types); await db.exec(types);
assert.deepEqual((await db.query('select name, merch_type t, active from ag_billable_items order by name')).rows.map(x => [x.name, x.t, x.active]), [['3D-printed items', 'custom', false], ['Apparel', 'custom', false], ['Business cards', 'custom', false], ['Google review cards', 'stock', false], ['Hosting', null, true], ['Keychains', 'custom', true], ['NFC tap-to-review stand', 'stock', true]]);
const ok = q => db.query(q), no = (q, why) => assert.rejects(db.query(q), undefined, why), item = "'0ff7e4ac-0000-4000-8000-000000000099'";
await ok("insert into ag_payments(payer, amount_cents) values ('A', 100)");
await ok("insert into ag_payments(payer, amount_cents, what, for_month) values ('A', 100, 'monthly', '2027-02-01')");
await no("insert into ag_payments(payer, amount_cents, what) values ('A', 100, 'monthly')", 'a monthly payment needs its month');
await no("insert into ag_payments(payer, amount_cents, notes) values ('A', 100, 'card 4111 1111 1111 1111')", 'no card numbers');
await no("insert into ag_payments(payer, amount_cents) values ('A', 0)");
await ok("insert into ag_expenses(label, amount_cents, repeats, starts_on, ends_on) values ('V', 100, 'monthly', '2026-01-01', '2026-03-01')");
await no("insert into ag_expenses(label, amount_cents, repeats, starts_on, ends_on) values ('V', 100, 'monthly', '2026-03-01', '2026-01-01')");
await no("insert into ag_expenses(label, amount_cents, ends_on) values ('V', 100, '2030-01-01')", 'a one-time expense cannot stop');
await ok(`insert into ag_merch_moves(item_id, kind, quantity, total_cents) values (${item}, 'bought', 5, 100)`); await ok(`insert into ag_merch_moves(item_id, kind, quantity, total_cents, paid_on) values (${item}, 'sold', -2, 600, '2026-12-26')`);
await ok(`insert into ag_merch_moves(item_id, kind, quantity) values (${item}, 'used', -1)`); await ok(`insert into ag_merch_moves(item_id, kind, quantity) values (${item}, 'count', 3)`);
await no(`insert into ag_merch_moves(item_id, kind, quantity, total_cents) values (${item}, 'sold', 2, 600)`, 'a sale takes stock out'); await no(`insert into ag_merch_moves(item_id, kind, quantity) values (${item}, 'bought', 2)`, 'bought needs a cost');
const order = "'0ff7e4ac-0000-4000-8000-0000000000aa'"; await ok(`insert into ag_merch_moves(item_id, kind, quantity, total_cents, order_id) values (${item}, 'bought', 3, 100, ${order}), (${item}, 'sold', -3, 300, ${order})`); await no(`insert into ag_merch_moves(item_id, kind, quantity, order_id) values (${item}, 'count', 3, ${order})`, 'only an order has an order id');
await db.exec(read('supabase/migrations/20261226090000_ag_merch_variants.sql')); await ok(`insert into ag_merch_moves(item_id, kind, quantity, variant) values (${item}, 'count', 3, 'White')`); await no(`insert into ag_merch_moves(item_id, kind, quantity, variant) values (${item}, 'count', 3, '')`, 'a color has a name');
await no(`delete from ag_billable_items`, 'an item with history stays');
for (const t of ['ag_payments', 'ag_expenses', 'ag_merch_moves']) {
 await db.exec("set role authenticated; set app.staff = 'no'"); assert.equal((await ok('select * from ' + t)).rows.length, 0, t + ' is hidden from non-staff');
 await db.exec("set app.staff = 'yes'"); assert.ok((await ok('select * from ' + t)).rows.length > 0, t + ' is open to staff');
 await db.exec('set role anon'); await no('select * from ' + t, t + ' is closed to visitors'); await db.exec('reset role');
}
console.log('money: all checks passed');
