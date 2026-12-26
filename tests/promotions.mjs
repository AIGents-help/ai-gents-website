// Runs the promotions migration in a throwaway in-memory Postgres and checks that the website's prices (SQL)
// and The Office's prices (js/promo-price.js) agree. No network, no live data.
//   npm i --no-save @electric-sql/pglite && node tests/promotions.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { PGlite } = await import(process.env.PGLITE || createRequire(import.meta.url).resolve('@electric-sql/pglite'));
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const { saleNow } = await import('data:text/javascript;base64,' + Buffer.from(read('js/promo-price.js')).toString('base64'));

const db = new PGlite();
const KICK = 'fd25ec63-91a4-4240-8e5a-c0c53529f642', OTR = '0ff7e4ac-0000-4000-8000-000000000099', TLR = '0ff7e4ac-0000-4000-8000-000000000299', CARE = '3df0a1de-5950-49e8-9948-ec7cc8ef70f2';
await db.exec(`create role anon; create role authenticated; create role service_role; create schema private; create schema auth; grant usage on schema private to authenticated;
 create function auth.uid() returns uuid language sql as 'select null::uuid';
 create function private.ag_is_staff() returns boolean language sql as $$ select current_setting('app.staff', true) = 'yes' $$;
 create table ag_billable_items(id uuid primary key, name text, price_cents integer, monthly_cents integer, active boolean not null default true);
 create table ag_crm_features(id uuid primary key default gen_random_uuid(), profile_key text, label text, status text, billable_item_id uuid, template_key text, charge text, charge_cents integer, charge_period text, monthly_charge_cents integer, cost_period text, notes text, sort_order integer);
 create table ag_clients(id uuid primary key default gen_random_uuid(), company text, contact_name text, contact_email text, phone text, status text, created_at timestamptz default now());
 create table ag_client_checklist_items(client_id uuid, feature_id uuid, step_id uuid, title text, service text, sort_order integer);
 create table ag_service_steps(id uuid default gen_random_uuid(), billable_item_id uuid, title text, repeats text, sort_order integer);
 create table ag_crm_billing(profile_key text primary key, bill_to text, contact_name text, email text, phone text, pay_method text, autopay text, setup_paid_on date, monthly_starts date, stripe_customer_id text, updated_at timestamptz);
 create table ag_template_orders(id uuid primary key default gen_random_uuid(), session_id text unique, livemode boolean, plan text, template_key text, business text, trade text, contact_name text, email text, phone text, setup_cents integer, monthly_cents integer, paid_cents integer, stripe_customer_id text, stripe_subscription_id text, subscription_status text, agreed_text text, client_id uuid, feature_id uuid);
 insert into ag_billable_items values ('${KICK}','Google Review Kick-Start',49700,null),('${OTR}','Off the Rack',null,9900),('${TLR}','Tailored',29900,9900),('${CARE}','Care support plan',null,24900);`);
await db.exec(read('supabase/migrations/20261226020000_ag_promotions.sql'));

const rows = async t => (await db.query('select * from ' + t)).rows;
const site = async () => (await db.query('select public.ag_public_promotions() as j')).rows[0].j;
const add = async p => (await db.query(`insert into ag_promotions(name,enabled,all_services,item_ids,deal,value_cents,value_percent,applies_to,starts_at,ends_at,max_clients,headline,show_spots) values ($1,$2,$3,$4,$5,$6,$7,$8,now()+$9::interval,now()+$10::interval,$11,$12,$13) returning *`,
 [p.name || 'Test', p.enabled ?? true, p.all ?? false, p.items || [], p.deal, p.cents ?? null, p.pct ?? null, p.to || 'once', p.start || '-1 hour', p.end ?? null, p.max ?? null, p.headline ?? null, p.spots ?? true])).rows[0];
const sell = (who, promo) => db.query(`insert into ag_crm_features(profile_key,status,promotion_id) values ($1,'to_do',$2)`, [who, promo]);
const clear = () => db.exec('delete from ag_crm_features; delete from ag_promotions');

// Regular prices when nothing is on; prices that are not on the website stay private.
{ const s = await site(); assert.deepEqual(Object.keys(s.items).sort(), [KICK, OTR, TLR].sort()); assert.equal(s.items[KICK].once, 49700); assert.equal(s.items[KICK].sale, null); assert.equal(s.banner, null); assert.equal(s.next_change, null); }

// Starts by itself, ends by itself.
{ await add({ items: [KICK], deal: 'set_price', cents: 29900, start: '1 second', end: '2 seconds' });
 let s = await site(); assert.equal(s.items[KICK].sale, null, 'not before the start'); assert.ok(s.next_change); assert.ok(!JSON.stringify(s.items[KICK]).includes('29900'), 'an upcoming price is not given away');
 await new Promise(r => setTimeout(r, 1200)); s = await site(); assert.equal(s.items[KICK].sale.once, 29900); assert.equal(s.banner.text, 'Test');
 await new Promise(r => setTimeout(r, 1100)); s = await site(); assert.equal(s.items[KICK].sale, null, 'gone after the end'); assert.equal(s.banner, null); await clear(); }

// First 2 clients: same client twice is one spot, a stopped service gives it back, full means regular price.
{ const p = await add({ items: [KICK], deal: 'set_price', cents: 29900, max: 2 });
 await sell('a', p.id); await sell('a', p.id); assert.equal((await site()).items[KICK].sale.spots, 1);
 await sell('b', p.id); let s = await site(); assert.equal(s.items[KICK].sale, null); assert.equal(s.banner, null);
 await db.query(`update ag_crm_features set status='stopped' where profile_key='b'`); assert.equal((await site()).items[KICK].sale.spots, 1);
 await assert.rejects(db.query('delete from ag_promotions'), /foreign key/, 'a used promotion cannot be deleted'); await clear(); }

// Bad entries are refused.
for (const bad of [{ items: [KICK], deal: 'percent_off' }, { items: [KICK], deal: 'percent_off', pct: 120 }, { items: [], deal: 'amount_off', cents: 5 }, { items: [KICK], deal: 'set_price', cents: 1, to: 'both' }, { items: [KICK], deal: 'amount_off', cents: 5, end: '-2 hours' }]) await assert.rejects(add(bad));

// Who can see what.
{ await add({ items: [KICK], deal: 'amount_off', cents: 5000 });
 await db.exec('set role anon'); assert.equal((await site()).items[KICK].sale.once, 44700); await assert.rejects(db.query('select * from ag_promotions'), /permission denied/); await db.exec('reset role');
 await db.exec('set role authenticated'); assert.equal((await rows('ag_promotions')).length, 0, 'a signed-in client sees none'); await db.exec("set app.staff='yes'"); assert.equal((await rows('ag_promotions')).length, 1); await db.exec("reset role; set app.staff=''"); await clear(); }

// The website and The Office agree on 300 random sets of promotions.
{ let on = 0; const pick = a => a[Math.floor(Math.random() * a.length)];
 for (let i = 0; i < 300; i++) {
  for (let n = 1 + Math.floor(Math.random() * 4); n--;) { const deal = pick(['set_price', 'amount_off', 'percent_off']);
   const p = await add({ enabled: Math.random() > .15, all: Math.random() < .3, items: [pick([KICK, OTR, TLR]), pick([KICK, TLR, CARE])], deal, cents: deal === 'percent_off' ? null : Math.floor(Math.random() * 60000), pct: deal === 'percent_off' ? Math.ceil(Math.random() * 10000) / 100 : null,
    to: pick(deal === 'set_price' ? ['once', 'monthly'] : ['once', 'monthly', 'both']), start: pick(['-2 hours', '-1 hour', '1 hour']), end: pick([null, '2 hours', '-10 minutes'].slice(0, 2)), max: pick([null, null, 1, 3]) });
   if (Math.random() < .4) await sell(pick(['a', 'b']), p.id); }
  const s = await site(), promos = await rows('ag_promotions'), features = await rows('ag_crm_features');
  for (const item of (await rows('ag_billable_items')).filter(x => x.on_website)) {
   const a = s.items[item.id].sale, b = saleNow(item, promos, features); if (b) on++;
   assert.deepEqual(a && [a.promotion, a.once, a.monthly], b && [b.promo.id, b.once, b.monthly], JSON.stringify({ item, promos }));
  }
  await clear();
 }
 assert.ok(on > 200); }

// An online sale is recorded with its promotion and counts as a spot. An unknown promotion never blocks a paid sale.
{ const p = await add({ items: [TLR], deal: 'set_price', cents: 19900, max: 5 });
 const sale = (id, promotion) => db.query('select public.ag_record_template_sale($1) as j', [{ session_id: 'cs_live_' + id, livemode: true, plan: 'tailored', template_key: 'home', business: 'Kay ' + id, email: id + '@example.com', setup_cents: 19900, monthly_cents: 9900, paid_cents: 29800, customer: 'cus_ABCDEF123', promotion }]);
 await sale('aaaaaa', p.id); await sale('bbbbbb', 'nonsense'); await sale('cccccc', undefined);
 const f = await rows('ag_crm_features'); assert.deepEqual(f.map(x => x.promotion_id), [p.id, null, null]); assert.equal(f[0].charge_cents, 19900); assert.equal((await site()).items[TLR].sale.spots, 4); }
console.log('promotions: all passed');
