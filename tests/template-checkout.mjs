// Runs whole purchases against a pretend Stripe, mail service and database. No network, no money.
//   node tests/template-checkout.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../supabase/functions/template-checkout/logic.js', import.meta.url), 'utf8');
const { makeHandler } = await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));

const OTR = '0ff7e4ac-0000-4000-8000-000000000099', TLR = '0ff7e4ac-0000-4000-8000-000000000299';
export function world({ keys = { test: 'rk_test_x' }, record } = {}) {
  const w = { prices: [], products: [], hooks: [], sessions: {}, subs: {}, mails: [], orders: [], calls: [], logs: [], mailDown: false, menu: [{ id: OTR, price_cents: null, monthly_cents: 9900, active: true }, { id: TLR, price_cents: 29900, monthly_cents: 9900, active: true }] };
  const res = (status, d) => new Response(JSON.stringify(d), { status });
  const fetchFn = async (url, o = {}) => {
    const u = new URL(url), p = new URLSearchParams(o.body || '');
    if (u.host === 'api.resend.com') { if (w.mailDown) return res(500, {}); const k = o.headers['Idempotency-Key']; if (!w.mails.some(m => m.key === k)) w.mails.push({ key: k, ...JSON.parse(o.body) }); return res(200, {}); }
    const path = u.pathname.replace('/v1/', ''), live = o.headers.Authorization.includes('_live_'); w.calls.push(o.method + ' ' + path);
    if (path === 'prices' && o.method === 'GET') return res(200, { data: w.prices.filter(x => x.lookup_key === u.searchParams.get('lookup_keys[]')) });
    if (path === 'prices') { const x = { id: 'price_' + (w.prices.length + 1), lookup_key: p.get('lookup_key'), amount: +p.get('unit_amount'), interval: p.get('recurring[interval]'), tax_behavior: p.get('tax_behavior') }; w.prices.push(x); return res(200, x); }
    if (path.startsWith('products/')) return w.products.includes(path.slice(9)) ? res(200, {}) : res(404, { error: { code: 'resource_missing' } });
    if (path === 'products') { w.products.push(p.get('id')); return res(200, { id: p.get('id') }); }
    if (path === 'webhook_endpoints') { if (o.method === 'GET') return res(200, { data: w.hooks }); w.hooks.push({ url: p.get('url'), status: 'enabled' }); return res(200, {}); }
    if (path === 'checkout/sessions') {
      const id = 'cs_' + (live ? 'live' : 'test') + '_abc' + Object.keys(w.sessions).length + 'xyz', meta = Object.fromEntries([...p].filter(([k]) => k.startsWith('metadata[')).map(([k, v]) => [k.slice(9, -1), v]));
      const items = [0, 1].map(i => w.prices.find(x => x.id === p.get('line_items[' + i + '][price]'))).filter(Boolean);
      w.sessions[id] = { id, livemode: live, status: 'open', payment_status: 'unpaid', metadata: meta, customer_email: p.get('customer_email'), amount_total: items.reduce((t, x) => t + x.amount, 0), items, params: p };
      return res(200, { id, url: 'https://checkout.stripe.com/c/pay/' + id });
    }
    if (path.startsWith('checkout/sessions/')) return w.sessions[path.slice(18)] ? res(200, w.sessions[path.slice(18)]) : res(404, { error: {} });
    if (path.startsWith('subscriptions/')) return res(200, w.subs[path.slice(14)]);
    return res(404, { error: {} });
  };
  w.pay = (id, tax = 0) => { const s = w.sessions[id], sub = { id: 'sub_' + id.replace(/\W|_/g, ''), object: 'subscription', status: 'active' }; w.subs[sub.id] = sub; Object.assign(s, { amount_total: s.amount_total + tax, status: 'complete', payment_status: 'paid', customer: 'cus_ABCDEF123', customer_details: { email: s.customer_email }, subscription: sub }); return sub; };
  const db = {
    menu: async () => w.menu, sales: async () => w.sales || {},
    record: record ? async p => { const r = await record(p); if (r.created) w.orders.push(r.order); return r.created ? r : { ...r, order: w.orders.find(o => o.id === r.order.id) || r.order }; }
      : async p => { let o = w.orders.find(x => x.session_id === p.session_id); if (o) return { created: false, order: o }; o = { id: 'o' + (w.orders.length + 1), ...p, stripe_subscription_id: p.subscription, mailed_at: null, ends_at: null }; w.orders.push(o); return { created: true, order: o }; },
    patch: async (id, v) => Object.assign(w.orders.find(o => o.id === id), v), bySubscription: async id => w.orders.find(o => o.stripe_subscription_id === id) || null,
  };
  const env = k => ({ AG_STRIPE_TEST_RESTRICTED_KEY: keys.test, AG_STRIPE_LIVE_RESTRICTED_KEY: keys.live, SUPABASE_URL: 'https://x.supabase.co', RESEND_API_KEY: 're_x' }[k] || '');
  const h = makeHandler({ env, db, fetchFn, log: (...a) => w.logs.push(a.join(' ')) });
  w.call = async (origin, body, q = '') => { const r = await h(new Request('https://x.supabase.co/functions/v1/template-checkout' + q, { method: 'POST', headers: origin ? { origin } : {}, body: JSON.stringify(body) })); return { status: r.status, cors: r.headers.get('access-control-allow-origin'), ...(await r.json()) }; };
  return w;
}
export const PREVIEW = 'https://ai-gents-website-abc123-aigentsprojects.vercel.app', LIVE = 'https://aigents.help';
export const buyer = (plan = 'tailored') => ({ action: 'start', plan, template: 'home', business: 'Kay & Sons Plumbing', trade: 'plumbing', name: 'Pat Kay', phone: '610-555-0100', email: 'Pat@Example.com', website: '', agreed: 'I agree', shown: { setup: plan === 'tailored' ? 29900 : 0, monthly: 9900 } });

// ---------- Tailored in test mode, start to finish ----------
{
  const w = world();
  assert.deepEqual((({ mode, ready }) => ({ mode, ready }))(await w.call(PREVIEW, { action: 'status' })), { mode: 'test', ready: true });
  const s = await w.call(PREVIEW, buyer()); assert.equal(s.status, 200); assert.match(s.url, /^https:\/\/checkout\.stripe\.com\//);
  const [id, ses] = Object.entries(w.sessions)[0];
  assert.equal(ses.params.get('mode'), 'subscription'); assert.deepEqual(ses.items.map(x => [x.amount, x.interval]), [[9900, 'month'], [29900, null]]);
  assert.match(ses.params.get('custom_text[submit][message]'), /Renews at \$99 plus sales tax every month until you cancel/);
  assert.equal(ses.params.get('automatic_tax[enabled]'), 'true'); assert.ok(w.prices.every(x => x.tax_behavior === 'exclusive'));
  assert.equal(ses.params.get('success_url'), PREVIEW + '/templates?order={CHECKOUT_SESSION_ID}');
  assert.equal((await w.call(PREVIEW, { action: 'confirm', session_id: id })).status, 404, 'unpaid is not a sale'); assert.equal(w.orders.length, 0);
  w.pay(id, 2388);
  const c = await w.call(PREVIEW, { action: 'confirm', session_id: id }); assert.equal(c.status, 200); assert.equal(c.paid, 42188); assert.equal(c.monthly, 9900); assert.equal(c.business, 'Kay & Sons Plumbing');
  await w.call('', { type: 'checkout.session.completed', livemode: false, data: { object: { id } } }, '?hook=1');
  assert.equal(w.orders.length, 1, 'recorded once'); assert.equal(w.mails.length, 2, 'two emails, once');
  assert.ok(w.mails.every(m => m.to[0] === 'contact@aigents.help' && m.subject.startsWith('[TEST]')), 'test mail stays with the team');
  assert.match(w.mails[0].text, /\$421\.88, of which \$23\.88 is sales tax/); assert.match(w.mails[1].text, /\(\$299 setup, \$99 for the first month, \$23\.88 sales tax\)/); assert.match(w.mails[1].text, /refundable until we start work/);
  assert.match(w.mails[0].text, /Template: Home services\nTrade: plumbing/);
  await w.call(PREVIEW, buyer()); assert.equal(w.prices.length, 2); assert.equal(w.products.length, 1); assert.equal(w.hooks.length, 1, 'products, prices and webhook made once');
  // Cancel at the end of the month, then ended.
  const sub = Object.values(w.subs)[0]; Object.assign(sub, { cancel_at_period_end: true, items: { data: [{ current_period_end: 1800000000 }] } });
  const ev = { type: 'customer.subscription.updated', livemode: false, data: { object: { object: 'subscription', id: sub.id } } };
  await w.call('', ev, '?hook=1'); await w.call('', ev, '?hook=1'); assert.equal(w.mails.length, 3); assert.match(w.mails[2].subject, /is cancelling/); assert.equal(w.orders[0].ends_at, new Date(18e11).toISOString());
  Object.assign(sub, { status: 'canceled', ended_at: 1800000000 }); await w.call('', { ...ev, type: 'customer.subscription.deleted' }, '?hook=1'); assert.equal(w.orders[0].subscription_status, 'canceled'); assert.match(w.mails[3].subject, /has ended/);
}
// ---------- Off the Rack: no setup line; buyer closes the page and Stripe tells us; mail down, then retried ----------
{
  const w = world({ keys: { live: 'rk_live_x' } }); await w.call(LIVE, buyer('off_the_rack')); const id = Object.keys(w.sessions)[0]; assert.equal(w.sessions[id].items.length, 1); w.pay(id); w.mailDown = true;
  const ev = { type: 'checkout.session.completed', livemode: true, data: { object: { id } } };
  await w.call('', ev, '?hook=1'); assert.equal(w.orders[0].paid_cents, 9900); assert.equal(w.orders[0].mailed_at, null); w.mailDown = false;
  await w.call(LIVE, { action: 'confirm', session_id: id }); assert.deepEqual(w.mails.map(m => m.to[0]), ['contact@aigents.help', 'pat@example.com']); assert.ok(!w.mails[1].subject.includes('TEST'));
  assert.match(w.mails[1].text, /\$99 plus any sales tax is charged to the same card every month until you cancel/);
}
// ---------- A promotion: the sale price is charged and renews, the order remembers it, and it ends cleanly ----------
{
  const w = world(); w.sales = { [TLR]: { sale: { promotion: 'promo-1', once: 19900, monthly: 7900 } } };
  assert.deepEqual((await w.call(PREVIEW, { action: 'status' })).prices.tailored, { setup: 19900, monthly: 7900, promotion: 'promo-1' });
  assert.equal((await w.call(PREVIEW, buyer())).status, 409, 'an old price on screen is shown again before paying');
  assert.equal((await w.call(PREVIEW, { ...buyer(), shown: { setup: 19900, monthly: 7900 } })).status, 200);
  const [id, ses] = Object.entries(w.sessions)[0]; assert.deepEqual(ses.items.map(x => [x.amount, x.interval]), [[7900, 'month'], [19900, null]]); assert.match(ses.params.get('custom_text[submit][message]'), /Renews at \$79 /);
  w.sales = {}; w.pay(id); await w.call(PREVIEW, { action: 'confirm', session_id: id }); assert.equal(w.orders[0].promotion, 'promo-1'); assert.equal(w.orders[0].setup_cents, 19900);
  assert.deepEqual((await w.call(PREVIEW, { action: 'status' })).prices.tailored, { setup: 29900, monthly: 9900 });
  w.sales = { [OTR]: { sale: { promotion: 'promo-2', once: null, monthly: 0 } } }; assert.equal((await w.call(PREVIEW, { action: 'status' })).ready, false, 'a free plan is never sent to Stripe');
}
// ---------- Refusals ----------
{
  const none = world({ keys: {} }); assert.equal((await none.call(LIVE, { action: 'status' })).ready, false); assert.equal((await none.call(LIVE, buyer())).status, 503);
  const swapped = world({ keys: { live: 'rk_test_x' } }); assert.equal((await swapped.call(LIVE, { action: 'status' })).ready, false, 'a test key never serves the live site');
  const w = world(); assert.equal((await w.call(LIVE, buyer())).status, 503, 'the live site never uses the test key');
  assert.equal((await w.call('https://evil.example', buyer())).status, 403); assert.equal((await w.call('https://evil.example', buyer())).cors, null);
  assert.equal((await w.call(PREVIEW, { ...buyer(), shown: { setup: 100, monthly: 9900 } })).status, 409); assert.equal((await w.call(PREVIEW, { ...buyer(), template: 'x' })).status, 400); assert.equal((await w.call(PREVIEW, { ...buyer(), website: 'bot' })).status, 400);
  assert.equal(Object.keys(w.sessions).length, 0);
  w.menu[0].active = false; assert.equal((await w.call(PREVIEW, { action: 'status' })).ready, false);
  // Someone else's paid session in the same Stripe account is not ours to record.
  w.menu[0].active = true; w.sessions.cs_test_other1 = { id: 'cs_test_other1', livemode: false, status: 'complete', payment_status: 'paid', metadata: {}, amount_total: 5 }; assert.equal((await w.call(PREVIEW, { action: 'confirm', session_id: 'cs_test_other1' })).status, 404);
  assert.equal((await w.call('', { type: 'checkout.session.completed', livemode: false, data: { object: { id: 'cs_test_missing1' } } }, '?hook=1')).status, 500, 'Stripe retries');
}
console.log('template-checkout: all passed');
