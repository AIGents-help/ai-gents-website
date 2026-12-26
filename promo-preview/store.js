// PREVIEW ONLY, removed before this goes live. A practice copy of The Office: everything is kept in this browser and
// nothing is read from or sent to the real database.
import { saleNow, promoState, spotsLeft, PROMOS } from '/js/promo-price.js';
const KEY = 'promo-practice', KICK = 'fd25ec63-91a4-4240-8e5a-c0c53529f642', OTR = '0ff7e4ac-0000-4000-8000-000000000099', TLR = '0ff7e4ac-0000-4000-8000-000000000299';
const now = () => new Date().toISOString(), uid = () => crypto.randomUUID();
const menu = [[KICK, 'Google Review Kick-Start', 'Get found: Google, AI and listings', 49700, null], ['173272ad-1a4d-4e9b-9f18-430f556ccf6d', "AI Gents' Investigative Report", 'Get found: Google, AI and listings', 19900, null], ['699faf01-e679-41a7-bb3c-6c26e6211ddf', 'Monthly Review Management', 'Reviews and reputation', null, 14900], ['3df0a1de-5950-49e8-9948-ec7cc8ef70f2', 'Care support plan', 'Reviews and reputation', null, 24900],
 [OTR, 'Off the Rack', 'Websites, booking and payments', null, 9900], [TLR, 'Tailored', 'Websites, booking and payments', 29900, 9900], ['4cf9435f-ec5f-484d-aca1-ca12e52ee4d3', 'Standard website', 'Websites, booking and payments', 160000, null], ['2468fcef-90a0-4cd8-af29-62c99059a7f5', 'Website, Booking & Payments', 'Websites, booking and payments', 260000, null], ['30b78d79-c29b-4d9a-b700-053b0ecb9140', 'AI Front Desk', 'Automation, AI assistants and Command Centers', 75000, 9900], ['16248e48-fff2-405e-ae4d-979e143ca78d', 'Quote & Follow-up Assistant', 'Automation, AI assistants and Command Centers', 75000, null]];
const seed = () => ({
 ag_billable_items: menu.map(([id, name, group_name, price_cents, monthly_cents], i) => ({ id, name, group_name, price_cents, monthly_cents, unit: 'flat', min_quantity: 1, active: true, on_website: [KICK, OTR, TLR].includes(id), fulfilled_by: 'ai_gents', kind: 'service', sort_order: i * 10, created_at: now() })),
 ag_clients: [['TaGo\u2019s Kitchen (practice)', 'Sample owner'], ['Sample Barber Shop', 'Sam Sample'], ['Sample Auto Repair', 'Alex Sample']].map(([company, contact_name], i) => ({ id: '00000000-0000-4000-8000-00000000000' + (i + 1), company, contact_name, contact_email: 'sample' + (i + 1) + '@example.com', status: 'active', created_at: now(), updated_at: now() })),
 ag_service_steps: [['Collect the business details'], ['Set up the listings'], ['Hand over the review link and QR code']].map(([title], i) => ({ id: uid(), billable_item_id: KICK, title, repeats: 'once', sort_order: i + 1, created_at: now() })),
 ag_crm_features: [],
 ag_promotions: [{ id: uid(), name: 'Kick-Start launch offer', enabled: true, all_services: false, item_ids: [KICK], deal: 'set_price', value_cents: 29900, value_percent: null, applies_to: 'once', starts_at: now(), ends_at: new Date(Date.now() + 14 * 86400000).toISOString(), max_clients: 10, headline: 'Google Review Kick-Start is $299 for our first 10 clients', show_banner: true, show_countdown: true, show_spots: true, created_at: now(), updated_at: now() }]
});
export const db = () => { try { const d = JSON.parse(localStorage.getItem(KEY)); if (d?.ag_promotions) return d; } catch { /* start over */ } const d = seed(); save(d); return d; };
const save = d => localStorage.setItem(KEY, JSON.stringify(d));
export const reset = () => localStorage.removeItem(KEY);

// The same answer the database function gives the website.
export function publicPrices() {
 const d = db(), f = d.ag_crm_features, t = Date.now(), promos = d[PROMOS], items = {}, used = new Set();
 for (const s of d.ag_billable_items.filter(x => x.active)) { const sale = saleNow(s, promos, f, t); if (sale) used.add(sale.promo.id); if (s.on_website) items[s.id] = { name: s.name, once: s.price_cents, monthly: s.monthly_cents, sale: sale && { promotion: sale.promo.id, once: sale.once, monthly: sale.monthly, ends_at: sale.promo.ends_at, spots: sale.promo.show_spots ? spotsLeft(sale.promo, f) : null } }; }
 const b = promos.filter(p => p.show_banner && used.has(p.id) && promoState(p, f, t) === 'running').sort((x, y) => (x.ends_at ? new Date(x.ends_at) : Infinity) - (y.ends_at ? new Date(y.ends_at) : Infinity))[0];
 const next = promos.filter(p => p.enabled).flatMap(p => [p.starts_at, p.ends_at]).filter(x => x && new Date(x) > t).sort((x, y) => new Date(x) - new Date(y))[0];
 return { now: now(), next_change: next || null, items, banner: b ? { promotion: b.id, text: b.headline || b.name, ends_at: b.ends_at, countdown: b.show_countdown, spots: b.show_spots ? spotsLeft(b, f) : null } : null };
}

// Just enough of the database client for the Office pages.
class Query {
 constructor(table) { this.t = table; this.w = []; this.op = 'select'; }
 select() { return this; } order() { return this; } limit(n) { this.n = n; return this; }
 insert(v) { this.op = 'insert'; this.v = [].concat(v); return this; } update(v) { this.op = 'update'; this.v = v; return this; } upsert(v, o) { this.op = 'upsert'; this.v = [].concat(v); this.key = o?.onConflict || 'id'; return this; } delete() { this.op = 'delete'; return this; }
 eq(k, v) { this.w.push(r => r[k] === v); return this; } in(k, v) { this.w.push(r => v.includes(r[k])); return this; } neq(k, v) { this.w.push(r => r[k] !== v); return this; } is(k, v) { this.w.push(r => (r[k] ?? null) === v); return this; }
 single() { this.one = true; return this; } maybeSingle() { this.one = true; return this; }
 run() {
  if (this.t === 'ag_staff') return { data: { role: 'owner' }, error: null };
  const d = db(), all = d[this.t] ||= [], hit = all.filter(r => this.w.every(f => f(r))); let out = hit;
  const add = v => { const r = { id: uid(), created_at: now(), updated_at: now(), ...v }; all.unshift(r); return r; };
  if (this.op === 'insert') out = this.v.map(add);
  if (this.op === 'update') hit.forEach(r => Object.assign(r, this.v));
  if (this.op === 'upsert') out = this.v.map(v => { const old = all.find(r => this.key.split(',').every(k => r[k] === v[k])); return old ? Object.assign(old, v) : add(v); });
  if (this.op === 'delete') d[this.t] = all.filter(r => !hit.includes(r));
  if (this.op !== 'select') save(d);
  return { data: structuredClone(this.one ? out[0] || null : out), error: null };
 }
 then(ok, bad) { return Promise.resolve(this.run()).then(ok, bad); }
}
const off = async () => ({ data: null, error: { message: 'Not part of the practice copy.' } });
const session = { user: { id: '00000000-0000-4000-8000-0000000000ff', email: 'practice copy, nothing here is real', user_metadata: {}, app_metadata: {} } };
export const createClient = () => ({ from: t => new Query(t), rpc: off, functions: { invoke: off }, storage: { from: () => ({ upload: off, createSignedUrl: off, download: off }) },
 auth: { getSession: async () => ({ data: { session } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }), signOut: async () => { reset(); return {}; }, updateUser: off, signInWithPassword: off, resetPasswordForEmail: off } });
