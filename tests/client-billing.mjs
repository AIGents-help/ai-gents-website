// Runs payment links against a pretend Stripe and database. No network, no money.   node tests/client-billing.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../supabase/functions/client-billing/logic.js', import.meta.url), 'utf8');
const { makeHandler, firstMonth } = await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
const LIVE = 'https://aigents.help', PREVIEW = 'https://ai-gents-website-abc-aigentsprojects.vercel.app', KEY = 'ag_clients:902297a4', DEC27 = Date.parse('2026-12-27T02:00:00Z');

function world({ live = 'rk_live_x', test = 'rk_test_x', role = true } = {}) {
  const w = { t: DEC27, links: [], bill: {}, pays: [], sessions: {}, subs: {}, inv: {}, hooks: [], mails: [], keys: {}, n: 0 };
  const res = (s, d) => new Response(JSON.stringify(d), { status: s }), copy = x => x ? { ...x } : null;
  const fetchFn = async (url, o = {}) => {
    const u = new URL(url), p = new URLSearchParams(o.body || '');
    if (u.host === 'api.resend.com') { w.mails.push(JSON.parse(o.body)); return res(200, {}); }
    const path = u.pathname.replace('/v1/', ''), [a, id, verb] = [path.startsWith('checkout/sessions') ? 'cs' : path.split('/')[0], ...(path.startsWith('checkout/sessions') ? path.split('/').slice(2) : path.split('/').slice(1))];
    if (a === 'webhook_endpoints') { if (o.method === 'GET') return res(200, { data: w.hooks }); w.hooks.push({ url: p.get('url') }); return res(200, {}); }
    if (a === 'cs' && !id) { const k = o.headers['Idempotency-Key']; if (w.keys[k]) return res(200, w.keys[k]); const sid = 'cs_x_session' + ++w.n, meta = Object.fromEntries([...p].filter(([x]) => x.startsWith('metadata[')).map(([x, v]) => [x.slice(9, -1), v])); return res(200, w.keys[k] = w.sessions[sid] = { id: sid, url: 'https://checkout.stripe.com/' + sid, status: 'open', payment_status: 'unpaid', livemode: o.headers.Authorization.includes('_live_'), metadata: meta, p }); }
    if (a === 'cs' && verb === 'expire') { w.sessions[id].status = 'expired'; return res(200, {}); }
    if (a === 'cs') return res(200, w.sessions[id]);
    const got = { subscriptions: w.subs, invoices: w.inv }[a]?.[id]; return got ? res(200, got) : res(404, {});
  };
  const find = f => async (...x) => copy(w.links.find(l => f(l, ...x)));
  const db = { staff: async t => t === 'good' && role ? 'user-1' : null, byToken: find((l, t) => l.token === t), byId: find((l, i) => l.id === i), bySubscription: find((l, s) => l.stripe_subscription_id === s),
    forProfile: async (k, m) => w.links.filter(l => l.profile_key === k && l.livemode === m && l.status !== 'cancelled').map(copy),
    add: async r => { const l = { id: crypto.randomUUID(), status: 'open', stripe_session_id: null, completed_at: null, ...r }; w.links.push(l); return copy(l); }, patch: async (i, v) => copy(Object.assign(w.links.find(l => l.id === i), v)),
    billing: async k => copy(w.bill[k]), saveBilling: async (k, v) => { w.bill[k] = { ...w.bill[k], ...v }; }, pay: async r => { if (!w.pays.some(x => x.stripe_ref === r.stripe_ref)) w.pays.push(r); } };
  const h = makeHandler({ env: k => ({ AG_STRIPE_LIVE_RESTRICTED_KEY: live, AG_STRIPE_TEST_RESTRICTED_KEY: test, SUPABASE_URL: 'https://x.supabase.co' }[k] || ''), db, fetchFn, now: () => w.t, log: () => {} });
  w.call = async (origin, body, { auth = 'good', q = '' } = {}) => { const r = await h(new Request('https://x.supabase.co/f' + q, { method: 'POST', headers: { ...(origin ? { origin } : {}), ...(auth ? { authorization: 'Bearer ' + auth } : {}) }, body: JSON.stringify(body) })); return { code: r.status, ...(await r.json()) }; };
  w.hook = (type, object, livemode = true) => w.call('', { type, livemode, data: { object } }, { auth: '', q: '?hook=1' });
  w.make = (o = {}, origin = LIVE) => w.call(origin, { action: 'create', profile_key: KEY, bill_to: 'D Pugh', setup_cents: 0, monthly_cents: 10000, starts_on: '2027-02-01', ...o });
  w.client = (action, origin = LIVE) => w.call(origin, { action, token: w.links.at(-1).token }, { auth: '' });
  w.finish = (sid, paid) => { const s = w.sessions[sid], sub = 'sub_ABCDEF' + w.n; if (s.p.get('mode') === 'subscription') { w.subs[sub] = { id: sub, status: s.p.get('subscription_data[trial_end]') ? 'trialing' : 'active', metadata: { source: 'client_billing', link: s.metadata.link } }; s.subscription = w.subs[sub]; } Object.assign(s, { status: 'complete', payment_status: paid ? 'paid' : 'no_payment_required', amount_total: paid, customer: 'cus_ABCDEF1', customer_details: { email: 'dan@example.com' } }); return sub; };
  return w;
}
// ---------- Setup already paid in cash, $100 a month from February 1: nothing charged at sign-up ----------
{
  const w = world(); w.bill[KEY] = { setup_paid_on: '2026-12-24', monthly_starts: '2027-02-01' };
  const c = await w.make(); assert.equal(c.code, 200); assert.match(c.url, /^https:\/\/aigents\.help\/pay\?k=[a-f0-9]{32}$/);
  assert.equal(Object.keys(w.sessions).length + w.mails.length + w.pays.length, 0, 'making a link opens no payment and writes to nobody');
  const v = await w.client('view'); assert.deepEqual([v.today, v.monthly, v.first_day], [0, 10000, '2027-02-01']);
  const s = await w.client('start'), p = w.sessions.cs_x_session1.p; assert.match(s.url, /checkout\.stripe\.com/);
  assert.equal(p.get('line_items[0][price_data][unit_amount]'), '10000'); assert.equal(p.get('line_items[1][quantity]'), null);
  assert.equal(new Date(p.get('subscription_data[trial_end]') * 1000).toISOString(), '2027-02-01T17:00:00.000Z'); assert.match(p.get('custom_text[submit][message]'), /^No charge today\. \$100 every month starting February 1, 2027/);
  assert.equal((await w.client('start')).url, s.url, 'same Stripe page, never two'); assert.equal((await w.client('confirm')).code, 404, 'not done until Stripe says so');
  const sub = w.finish('cs_x_session1', 0), session = { id: 'cs_x_session1', metadata: w.sessions.cs_x_session1.metadata };
  await w.hook('checkout.session.completed', session); await w.hook('checkout.session.completed', session); assert.equal((await w.client('confirm')).status, 'done');
  assert.deepEqual(w.bill[KEY], { setup_paid_on: '2026-12-24', monthly_starts: '2027-02-01', pay_method: 'stripe_card', stripe_customer_id: 'cus_ABCDEF1', email: 'dan@example.com', autopay: 'active' });
  assert.equal(w.pays.length, 0); assert.ok(w.mails.length && w.mails.every(m => m.to.join() === 'contact@aigents.help'), 'alerts only to us');
  assert.equal((await w.client('start')).code, 409); assert.equal((await w.make()).code, 409, 'no second auto-pay');
  // February's charge is written down once, for February.
  w.inv.in_ABCDEF1 = { id: 'in_ABCDEF1', status: 'paid', amount_paid: 10000, billing_reason: 'subscription_cycle', created: Date.parse('2027-02-01T17:00:00Z') / 1000, parent: { subscription_details: { subscription: sub } } };
  await w.hook('invoice.paid', { id: 'in_ABCDEF1' }); await w.hook('invoice.paid', { id: 'in_ABCDEF1' });
  assert.deepEqual(w.pays.map(x => [x.amount_cents, x.what, x.for_month, x.paid_on]), [[10000, 'monthly', '2027-02-01', '2027-02-01']]);
  w.subs[sub].status = 'past_due'; await w.hook('customer.subscription.updated', { id: sub }); assert.match(w.mails.at(-1).subject, /did not go through/);
  w.subs[sub].status = 'canceled'; await w.hook('customer.subscription.deleted', { id: sub }); assert.equal(w.bill[KEY].autopay, 'cancelled'); assert.equal((await w.make()).code, 200, 'can sign up again');
}
// ---------- Setup and first month today; Stripe reports the invoice before the sign-up ----------
{
  const w = world(); await w.make({ setup_cents: 20000, starts_on: null }); assert.equal((await w.client('view')).today, 30000); await w.client('start');
  const p = w.sessions.cs_x_session1.p; assert.equal(p.get('line_items[1][price_data][unit_amount]'), '20000'); assert.equal(p.get('line_items[1][price_data][recurring][interval]'), null); assert.equal(p.get('subscription_data[trial_end]'), null);
  const sub = w.finish('cs_x_session1', 30000); w.inv.in_ABCDEF2 = { id: 'in_ABCDEF2', status: 'paid', amount_paid: 30000, billing_reason: 'subscription_create', created: DEC27 / 1000, subscription: sub };
  await w.hook('invoice.paid', { id: 'in_ABCDEF2' }); await w.client('confirm');
  assert.deepEqual(w.pays.map(x => [x.amount_cents, x.what, x.for_month]), [[20000, 'one_time', undefined], [10000, 'monthly', '2026-12-01']]); assert.equal(w.bill[KEY].setup_paid_on, '2026-12-26', 'the day here, not UTC');
}
// ---------- One-time only ----------
{
  const w = world(); await w.make({ setup_cents: 5000, monthly_cents: 0 }); await w.client('start'); assert.equal(w.sessions.cs_x_session1.p.get('mode'), 'payment'); w.finish('cs_x_session1', 5000); await w.client('confirm'); await w.client('confirm');
  assert.deepEqual(w.pays.map(x => [x.amount_cents, x.what]), [[5000, 'one_time']]); assert.equal(w.bill[KEY].autopay, undefined);
}
// ---------- Test mode never touches the client's record ----------
{
  const w = world(); await w.make({ setup_cents: 5000 }, PREVIEW); assert.equal((await w.client('view')).code, 404, 'a test link does not open on the live site'); await w.client('start', PREVIEW); const sub = w.finish('cs_x_session1', 5000); assert.equal((await w.client('confirm', PREVIEW)).status, 'done');
  w.inv.in_ABCDEF3 = { id: 'in_ABCDEF3', status: 'paid', amount_paid: 5000, billing_reason: 'subscription_create', created: DEC27 / 1000, subscription: sub }; await w.hook('invoice.paid', { id: 'in_ABCDEF3' }, false);
  assert.deepEqual([w.bill, w.pays], [{}, []]); assert.match(w.mails[0].subject, /^\[TEST\]/);
}
// ---------- New link replaces the old one; expired pages are renewed; cancelling ----------
{
  const w = world(); await w.make(); await w.client('start'); const old = w.links[0]; await w.make({ monthly_cents: 12000 });
  assert.equal(old.status, 'cancelled'); assert.equal(w.sessions.cs_x_session1.status, 'expired'); assert.equal((await w.call(LIVE, { action: 'start', token: old.token }, { auth: '' })).code, 409);
  await w.client('start'); w.t += 30 * 3600e3; assert.match((await w.client('start')).url, /session3$/, 'a fresh page the next day'); assert.equal(w.sessions.cs_x_session2.status, 'expired');
  w.finish('cs_x_session3', 0); assert.equal((await w.call(LIVE, { action: 'cancel', id: w.links[1].id })).code, 409, 'too late to cancel'); assert.equal(w.links[1].status, 'done');
}
// ---------- Refusals ----------
{
  const w = world(); for (const auth of ['', 'bad']) assert.equal((await w.call(LIVE, { action: 'create' }, { auth })).code, 403);
  assert.equal((await w.call('https://evil.example', { action: 'view' })).code, 403);
  for (const bad of [{ monthly_cents: 0 }, { monthly_cents: 10 }, { monthly_cents: -5 }, { monthly_cents: 1.5 }, { starts_on: '2027-02-31' }, { starts_on: '2030-01-01' }, { bill_to: '' }, { profile_key: 'x' }, { email: 'nope' }]) assert.equal((await w.make(bad)).code, 400, JSON.stringify(bad));
  assert.equal(w.links.length, 0); assert.equal((await world({ live: '' }).make()).error, 'no_key'); assert.equal((await world({ live: 'rk_test_x' }).make()).error, 'no_key', 'a test key is never used for live');
  await w.make(); const id = w.links[0].id; w.sessions.cs_forged12 = { id: 'cs_forged12', livemode: true, status: 'complete', payment_status: 'paid', metadata: { source: 'client_billing', link: 'other' } };
  await w.hook('checkout.session.completed', { id: 'cs_forged12', metadata: { source: 'client_billing', link: id } }); assert.equal(w.links[0].status, 'open', 'Stripe is asked, the message is not believed');
}
assert.deepEqual(firstMonth({ monthly_cents: 1, starts_on: '2026-12-26' }, DEC27).today, true); assert.equal(firstMonth({ monthly_cents: 1, starts_on: '2026-12-27' }, DEC27).at, Math.floor((DEC27 + 49 * 3600e3) / 1000));
console.log('client-billing: all passed');
