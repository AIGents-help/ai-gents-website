// Office CRM billing: per client, the features we turn on, what each costs us, what we bill,
// clear totals, and who pays and how. Also the same totals across every active client.
// Amounts only: nothing here charges, invoices or contacts anyone. No card or bank numbers are
// ever stored (the database rejects long runs of digits in the billing text fields). Staff only.
import { menuItems, menuGroups, priceText, toCents, dollars } from '/js/office-services.js';
import { tasksOnTick, tasksOnUntick, monthlyTasks, serviceProgress } from '/js/office-service-tasks.js';

export const FEATURES = 'ag_crm_features', BILLING = 'ag_crm_billing';
const STATUS = [['live', 'Live / done'], ['in_progress', 'In progress'], ['to_do', 'Not started'], ['planned', 'Planned'], ['unconfirmed', 'Not checked yet'], ['stopped', 'Stopped']];
const STATUS_LABEL = Object.fromEntries(STATUS);
const PERIODS = [['monthly', 'Monthly'], ['yearly', 'Yearly'], ['one_time', 'One-time']];
const CHARGES = [['monthly', 'Covered by the monthly fee'], ['setup', 'Covered by the setup fee'], ['own', 'Charged on its own'], ['none', 'Not charged']];
const PAY = [['unknown', 'Not set yet'], ['stripe_card', 'Stripe, card'], ['stripe_bank', 'Stripe, bank account (ACH)'], ['check', 'Check'], ['cash', 'Cash'], ['zelle', 'Zelle'], ['venmo', 'Venmo'], ['other', 'Other']];
const AUTOPAY = [['not_set_up', 'Not set up'], ['link_sent', 'Sign-up link sent'], ['active', 'On (charges automatically)'], ['paused', 'Paused'], ['cancelled', 'Cancelled']];
const label = (list, v) => (list.find(x => x[0] === v) || [v, v])[1];
const cash = c => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'usd' }).format((Number(c) || 0) / 100);
const day = s => s ? new Date(String(s).length === 10 ? s + 'T12:00:00' : s).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
const has = v => v !== null && v !== undefined;
const per = p => p === 'monthly' ? '/mo' : p === 'yearly' ? '/yr' : '';
// Services we are providing now. "Not checked yet" counts: we are providing it, its state just needs a look.
const CURRENT = ['live', 'in_progress', 'unconfirmed'];
const ORDER = { in_progress: 0, to_do: 1, unconfirmed: 2, planned: 3, live: 4, stopped: 9 };

// A fee line (ag_crm_value_items) at what we actually charge, in its own period.
function chargeOf(i, menuById) {
 let v = has(i.charged_cents) ? Number(i.charged_cents) : null;
 if (v === null) {
  if (i.billable_item_id && !i.value_override) { const s = menuById.get(i.billable_item_id); v = s ? (i.billing === 'monthly' ? s.monthly_cents : s.price_cents) : i.value_cents; }
  else v = i.value_cents;
 }
 return has(v) ? Number(v) * (Number(i.quantity) || 1) : null;
}
function valueOf(i, menuById) {
 if (i.billable_item_id && !i.value_override) { const s = menuById.get(i.billable_item_id); const v = s ? (i.billing === 'monthly' ? s.monthly_cents : s.price_cents) : i.value_cents; return has(v) ? Number(v) * (Number(i.quantity) || 1) : null; }
 return has(i.value_cents) ? Number(i.value_cents) * (Number(i.quantity) || 1) : null;
}
// What a service charged on its own bills: { once, monthly }.
function ownCharge(f) {
 const o = { once: 0, monthly: 0 };
 if (f.charge !== 'own') return o;
 if (has(f.charge_cents)) { if (f.charge_period === 'monthly') o.monthly += Number(f.charge_cents); else if (f.charge_period === 'yearly') o.monthly += Math.round(Number(f.charge_cents) / 12); else o.once += Number(f.charge_cents); }
 if (has(f.monthly_charge_cents)) o.monthly += Number(f.monthly_charge_cents);
 return o;
}
// The service menu's price for a service: { once, monthly } or null.
function menuValue(f, menuById) {
 const s = f.billable_item_id && menuById.get(f.billable_item_id);
 return s ? { once: Number(s.price_cents) || 0, monthly: Number(s.monthly_cents) || 0 } : null;
}

export function billingData(p, rows) {
 const keys = p.records.map(r => r.key);
 const features = (rows[FEATURES] || []).filter(f => keys.includes(f.profile_key)).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0) || String(a.created_at).localeCompare(String(b.created_at)));
 const info = (rows[BILLING] || []).filter(b => keys.includes(b.profile_key)).sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)))[0] || null;
 const menu = menuItems(rows), menuById = new Map(menu.map(s => [s.id, s]));
 // Old service-sheet lines that have been copied into the service list are shown there, not as fees.
 const copied = new Set(features.map(f => f.source_value_item_id).filter(Boolean));
 const charges = (p.valueItems || []).filter(i => !copied.has(i.id));
 return { rows, features, info, charges, menu, menuById, totals: billingTotals(features, charges, menuById) };
}

export function billingTotals(features, charges, menuById = new Map()) {
 const t = { billOnce: 0, billMonthly: 0, valueOnce: 0, valueMonthly: 0, costOnce: 0, costMonthly: 0, costYearly: 0, unknown: 0, comingMonthly: 0, comingOnce: 0, coming: 0, services: 0 };
 for (const i of charges) {
  const m = i.billing === 'monthly', c = chargeOf(i, menuById), v = valueOf(i, menuById);
  if (has(c)) t[m ? 'billMonthly' : 'billOnce'] += c;
  if (has(v)) t[m ? 'valueMonthly' : 'valueOnce'] += v; else if (has(c)) t[m ? 'valueMonthly' : 'valueOnce'] += c;
 }
 for (const f of features) {
  if (f.status === 'stopped') continue;
  const current = CURRENT.includes(f.status);
  t.services++;
  // A ticked service is on the bill whatever its state; only stopped ones are off it.
  if (f.charge === 'own') {
   const o = ownCharge(f), mv = menuValue(f, menuById);
   t.billOnce += o.once; t.billMonthly += o.monthly;
   t.valueOnce += Math.max(o.once, mv ? mv.once : 0); t.valueMonthly += Math.max(o.monthly, mv ? mv.monthly : 0);
  }
  if (!has(f.cost_cents)) { if (current) t.unknown++; continue; }
  const c = Number(f.cost_cents);
  if (!current) { t.coming++; if (f.cost_period === 'one_time') t.comingOnce += c; else t.comingMonthly += f.cost_period === 'yearly' ? Math.round(c / 12) : c; continue; }
  if (f.cost_period === 'one_time') t.costOnce += c;
  else if (f.cost_period === 'yearly') { t.costYearly += c; t.costMonthly += Math.round(c / 12); }
  else t.costMonthly += c;
 }
 t.giftOnce = Math.max(0, t.valueOnce - t.billOnce); t.giftMonthly = Math.max(0, t.valueMonthly - t.billMonthly);
 t.keepMonthly = t.billMonthly - t.costMonthly; t.keepOnce = t.billOnce - t.costOnce;
 return t;
}

const both = (once, mo) => [once || !mo ? cash(once) + (mo ? ' once' : '') : '', mo ? cash(mo) + '/mo' : ''].filter(Boolean).join(' + ');

function feeText(f, menuById) {
 if (f.charge !== 'own') return label(CHARGES, f.charge);
 const o = ownCharge(f), mv = menuValue(f, menuById);
 if (!o.once && !o.monthly) { const worth = mv && (mv.once || mv.monthly) ? both(mv.once, mv.monthly) : ''; return worth ? 'Free (worth ' + worth + ')' : 'Free'; }
 return both(o.once, o.monthly);
}
function costText(f) {
 if (!has(f.cost_cents)) return 'Not known yet';
 if (Number(f.cost_cents) === 0) return '$0';
 return cash(f.cost_cents) + per(f.cost_period) + (CURRENT.includes(f.status) || f.status === 'stopped' ? '' : ' when it starts');
}
const safeUrl = u => /^https:\/\/[^\s"'<>]+$/.test(String(u || '')) || /^\/office[^\s"'<>]*$/.test(String(u || '')) ? String(u) : '';

// When every task for a service is done, offer to mark it Live. Never set on its own: Live means someone confirmed it.
function liveHint(f, d, h) {
 if (f.status === 'live' || f.status === 'stopped') return '';
 const pr = serviceProgress(d.rows, f);
 if (!pr.total) return '';
 return pr.done === pr.total ? '<button type="button" class="link bill-golive" data-bill-svc-live="' + h(f.id) + '">All ' + pr.total + ' tasks done · Mark live?</button>' : '<small>' + pr.done + ' of ' + pr.total + ' tasks done</small>';
}

function serviceRow(f, d, h) {
 const on = f.status !== 'stopped', url = safeUrl(f.work_url);
 const name = url ? '<a href="' + h(url) + '" target="_blank" rel="noopener" class="bill-work">' + h(f.label) + ' ↗</a>' : '<strong>' + h(f.label) + '</strong>';
 const sub = [url ? '' : 'No link to the work yet', f.vendor, f.cost_note, f.notes].filter(Boolean).join(' · ');
 return '<div class="bill-row bill-svc' + (on ? '' : ' is-stopped') + '" role="row">' +
  '<span role="cell" class="bill-tick"><input type="checkbox" data-bill-svc-toggle="' + h(f.id) + '"' + (on ? ' checked' : '') + ' aria-label="' + h((on ? 'Providing and billing ' : 'Start again: ') + f.label) + '"></span>' +
  '<span role="cell" data-l="Service">' + name + (sub ? '<small>' + h(sub) + '</small>' : '') + '</span>' +
  '<span role="cell" data-l="State"><span class="bill-status bill-' + h(f.status) + '">' + h(STATUS_LABEL[f.status] || f.status) + '</span>' + liveHint(f, d, h) + '</span>' +
  '<span role="cell" data-l="Our cost"' + (has(f.cost_cents) ? '' : ' class="bill-unknown"') + '>' + h(costText(f)) + '</span>' +
  '<span role="cell" data-l="We charge">' + h(feeText(f, d.menuById)) + '</span>' +
  '<span role="cell"><button type="button" class="link" data-bill-feature-edit="' + h(f.id) + '">Edit</button></span></div>';
}

export function billingSection(p, rows, h, section) {
 const d = billingData(p, rows), t = d.totals, info = d.info || {};
 const monthlyBilled = t.billMonthly > 0;
 const autopayOn = info.autopay === 'active';
 const billsNothing = !t.billOnce && !t.billMonthly;
 const fig = (k, v, sub = '') => '<div><span>' + h(k) + '</span><strong>' + h(v) + '</strong>' + (sub ? '<small>' + h(sub) + '</small>' : '') + '</div>';
 const figures = '<div class="crm-figures bill-figures">' +
  fig('We bill them', both(t.billOnce, t.billMonthly)) +
  fig('It costs us', both(t.costOnce, t.costMonthly), [t.costYearly ? cash(t.costYearly) + '/yr counted as ' + cash(Math.round(t.costYearly / 12)) + '/mo' : '', t.unknown ? t.unknown + ' cost' + (t.unknown > 1 ? 's' : '') + ' not known yet' : ''].filter(Boolean).join(' · ')) +
  (monthlyBilled || t.costMonthly ? fig('We keep each month', cash(t.keepMonthly) + '/mo', t.unknown ? 'before the unknown costs' : '') : '') +
  // Only for clients we are not charging (trials), so we can see what we are giving away.
  (billsNothing && (t.giftOnce || t.giftMonthly) ? fig('Giving away (free trial)', both(t.giftOnce, t.giftMonthly)) : '') + '</div>' +
  (t.coming ? '<p class="tiny muted">Coming later, not counted yet: ' + h(both(t.comingOnce, t.comingMonthly)) + ' when ' + h(t.coming > 1 ? 'those services start' : 'that service starts') + '.</p>' : '');

 const fees = d.charges.length ? '<ul class="crm-lines bill-charges">' + d.charges.map(i => {
  const c = chargeOf(i, d.menuById), m = i.billing === 'monthly';
  return '<li><span><strong>' + h(i.label) + '</strong><small>' + (m ? 'Monthly' : 'One-time') + (i.notes ? ' · ' + h(i.notes) : '') + '</small></span><span class="crm-line-side"><strong>' + h(has(c) ? cash(c) + (m ? '/mo' : '') : 'no price') + '</strong> <button type="button" class="link" data-crm-value-edit="' + h(i.id) + '">Edit</button></span></li>';
 }).join('') + '</ul>' : '<p class="tiny muted">No package fee. Each service below is billed at its own price.</p>';

 const active = d.features.filter(f => f.status !== 'stopped').sort((a, b) => (ORDER[a.status] ?? 5) - (ORDER[b.status] ?? 5) || (a.sort_order || 0) - (b.sort_order || 0));
 const stopped = d.features.filter(f => f.status === 'stopped');
 const head = '<div class="bill-row bill-svc bill-head" role="row"><span></span><span role="columnheader">Service</span><span role="columnheader">State</span><span role="columnheader">Our cost</span><span role="columnheader">We charge</span><span></span></div>';
 const list = active.length ? '<div class="bill-table" role="table" aria-label="Services we provide">' + head + active.map(f => serviceRow(f, d, h)).join('') + '</div>'
  : '<p class="tiny muted">No services ticked yet. Pick them from the service menu below.</p>';
 const stoppedHtml = stopped.length ? '<details class="bill-fold"><summary>Stopped (' + stopped.length + '): off the bill, kept for the record</summary><div class="bill-table" role="table">' + stopped.map(f => serviceRow(f, d, h)).join('') + '</div></details>' : '';
 const using = new Set(active.map(f => f.billable_item_id).filter(Boolean));
 const offered = d.menu.filter(s => s.active !== false && !using.has(s.id));
 const menuHtml = offered.length ? '<details class="bill-fold bill-menu"><summary>Add from the service menu (' + offered.length + ')</summary>' + menuGroups(offered).map(([g, items]) =>
  '<p class="bill-menu-g">' + h(g) + '</p><ul class="bill-menu-list">' + items.map(s => '<li><label><input type="checkbox" data-bill-svc-add="' + h(s.id) + '"><span>' + h(s.name) + '</span></label><small>' + h(priceText(s)) + '</small></li>').join('') + '</ul>').join('') +
  '<p class="tiny muted">Ticking a service adds it to this client at the menu price, marked not started. If their package fee covers it, use Edit and pick Covered by the monthly or setup fee.</p></details>' : '';

 const fact = (k, v) => v ? '<div><dt>' + h(k) + '</dt><dd>' + h(v) + '</dd></div>' : '';
 const warn = monthlyBilled && !autopayOn ? '<p class="bill-warn">Auto-pay is not on yet' + (info.monthly_starts ? '. The monthly fee starts ' + h(day(info.monthly_starts)) : '') + '.</p>' : '';
 const infoHtml = warn + (d.info ? '<dl class="crm-facts">' + fact('Bill to', info.bill_to) + fact('Contact', info.contact_name) + fact('Email', info.email) + fact('Phone', info.phone) + fact('Address', info.address) +
  fact('How they pay', label(PAY, info.pay_method)) + fact('Auto-pay', label(AUTOPAY, info.autopay)) + fact('Setup paid', day(info.setup_paid_on)) + fact('Monthly fee starts', day(info.monthly_starts)) +
  fact('Stripe customer', info.stripe_customer_id) + fact('Notes', info.notes) + '</dl>' : '<p class="tiny muted">No billing details yet.</p>') +
  '<div class="crm-actions"><button type="button" class="btn alt small" data-bill-info-edit>' + (d.info ? 'Edit billing details' : '+ Add billing details') + '</button></div>';

 const count = d.charges.length || d.features.length ? 'bills ' + both(t.billOnce, t.billMonthly) + ' · ' + t.services + ' service' + (t.services === 1 ? '' : 's') : 'nothing yet';
 return section('billing', 'Services & billing', count,
  figures +
  '<h4 class="bill-h">Services we provide</h4>' + list + stoppedHtml + menuHtml +
  '<div class="crm-actions"><button type="button" class="btn alt small" data-bill-feature-add>+ Add a service just for this client</button></div>' +
  '<p class="tiny muted">A tick means we provide it and it is on their bill. Untick to take it off the bill; it is kept under Stopped. Tap a service name to open the work.</p>' +
  '<h4 class="bill-h">Package fees</h4>' + fees +
  '<div class="crm-actions"><button type="button" class="btn alt small" data-crm-value-custom>+ Add a fee</button></div>' +
  '<h4 class="bill-h">Billing details</h4>' + infoHtml +
  '<p class="tiny muted">Amounts only. Nothing here charges or invoices anyone. Never type card or bank numbers into The Office.</p>', { open: true }, h);
}

// Totals across every active client, for the CRM list page.
export function allClientsBilling(model, rows, h) {
 const active = model.profiles.filter(p => p.status === 'active');
 const sum = { n: 0, billOnce: 0, billMonthly: 0, costOnce: 0, costMonthly: 0, unknown: 0, monthlyClients: 0, autopay: 0 };
 const lines = [];
 for (const p of active) {
  const d = billingData(p, rows), t = d.totals;
  if (!d.charges.length && !d.features.length) continue;
  sum.n++; for (const k of ['billOnce', 'billMonthly', 'costOnce', 'costMonthly', 'unknown']) sum[k] += t[k];
  if (t.billMonthly > 0) { sum.monthlyClients++; if (d.info?.autopay === 'active') sum.autopay++; }
  lines.push({ p, t });
 }
 if (!sum.n) return '';
 lines.sort((a, b) => b.t.billMonthly - a.t.billMonthly || b.t.billOnce - a.t.billOnce);
 return '<details class="card bill-all"><summary><strong>Billing across clients</strong> <span class="muted">' + h(sum.n) + ' client' + (sum.n > 1 ? 's' : '') + ' · we bill ' + h(both(sum.billOnce, sum.billMonthly)) + ' · costs us ' + h(both(sum.costOnce, sum.costMonthly)) + (sum.unknown ? ' + ' + h(sum.unknown) + ' unknown' : '') + ' · auto-pay ' + h(sum.autopay) + ' of ' + h(sum.monthlyClients) + '</span></summary>' +
  '<div class="crm-figures bill-figures">' + [['We bill', both(sum.billOnce, sum.billMonthly)], ['It costs us', both(sum.costOnce, sum.costMonthly)], ['We keep each month', cash(sum.billMonthly - sum.costMonthly) + '/mo'], ['Auto-pay on', sum.autopay + ' of ' + sum.monthlyClients + ' monthly clients']].map(([k, v]) => '<div><span>' + h(k) + '</span><strong>' + h(v) + '</strong></div>').join('') + '</div>' +
  '<ul class="crm-lines">' + lines.map(({ p, t }) => '<li><span><button type="button" class="link" data-crm-open="' + h(p.key) + '"><strong>' + h(p.name) + '</strong></button><small>costs us ' + h(both(t.costOnce, t.costMonthly)) + (t.unknown ? ' + ' + h(t.unknown) + ' unknown' : '') + '</small></span><span class="crm-line-side"><strong>' + h(both(t.billOnce, t.billMonthly)) + '</strong></span></li>').join('') + '</ul>' +
  (sum.unknown ? '<p class="tiny muted">Costs marked not known yet are left out of these totals.</p>' : '') + '</details>';
}

export function billingWire({ root, supabase, prof, rows, h, notify, reload, formDialog, run }) {
 const d = billingData(prof, rows);
 // New rows hang off the client account when there is one, so they stay put if other records are split off.
 const lead = prof.clients.find(c => c.status === 'active') || prof.clients[0];
 const anchor = lead ? 'ag_clients:' + lead.id : prof.key;
 const money = (v, name) => { if (!v) return { ok: true, cents: null }; const c = toCents(v); if (c === null) { notify('Please enter ' + name + ' as a number, like 12 or 12.50.'); return { ok: false }; } return { ok: true, cents: c }; };
 const normUrl = v => { if (!v) return { ok: true, url: null }; let u = String(v).trim(); if (!/^https?:\/\//i.test(u) && !u.startsWith('/office')) u = 'https://' + u; u = u.replace(/^http:\/\//i, 'https://'); if (!safeUrl(u)) { notify('Please enter a web address, like dpughconcrete.com.'); return { ok: false }; } return { ok: true, url: u }; };
 const featureDialog = f => {
  const isNew = !f; f = f || {};
  const mv = menuValue(f, d.menuById);
  formDialog({ title: isNew ? 'Add a service for ' + prof.name : f.label, submit: isNew ? 'Add' : 'Save', h,
   note: (mv ? 'Service menu price: ' + both(mv.once, mv.monthly) + '. ' : '') + 'Leave our cost blank if you do not know it yet; it shows as "not known yet" and stays out of the totals.',
   fields: [['label', 'Service', { required: true, value: f.label }], ['status', 'State', { options: STATUS, value: f.status || 'to_do' }],
    ['work_url', 'Where the work is (web address, optional)', { max: 500, value: f.work_url }], ['vendor', 'Who we pay (optional)', { max: 120, value: f.vendor }],
    ['cost', 'Our cost, in dollars (blank = not known)', { value: dollars(f.cost_cents) }], ['cost_period', 'Our cost is', { options: PERIODS, value: f.cost_period || 'monthly' }], ['cost_note', 'Where the cost comes from (optional)', { max: 600, value: f.cost_note }],
    ['charge', 'How we charge for it', { options: CHARGES, value: f.charge || 'own' }], ['charge_amt', 'If charged on its own: amount in dollars', { value: dollars(f.charge_cents) }], ['charge_period', 'If charged on its own: billed', { options: PERIODS, value: f.charge_period || 'one_time' }],
    ['monthly_amt', 'If charged on its own: plus a monthly amount (optional)', { value: dollars(f.monthly_charge_cents) }],
    ['notes', 'Note (optional)', { type: 'textarea', max: 1000, value: f.notes }]],
   onSubmit: async v => {
    if (!v.label) return false;
    const cost = money(v.cost, 'our cost'), amt = money(v.charge_amt, 'the charge'), mo = money(v.monthly_amt, 'the monthly amount'), link = normUrl(v.work_url);
    if (!cost.ok || !amt.ok || !mo.ok || !link.ok) return false;
    if (v.charge === 'own' && amt.cents === null && mo.cents === null) { notify('Please enter what we charge for it (0 for free), or pick another way we charge.'); return false; }
    const own = v.charge === 'own';
    const row = { label: String(v.label).slice(0, 200), status: v.status || 'to_do', work_url: link.url, vendor: v.vendor, cost_cents: cost.cents, cost_period: v.cost_period || 'monthly', cost_note: v.cost_note, charge: v.charge || 'own',
     charge_cents: own ? amt.cents : null, charge_period: own && amt.cents !== null ? (v.charge_period || 'one_time') : null, monthly_charge_cents: own ? mo.cents : null, notes: v.notes, updated_at: new Date().toISOString() };
    const ok = isNew ? await run('Could not add', () => supabase.from(FEATURES).insert({ ...row, profile_key: anchor, sort_order: Math.max(0, ...d.features.map(x => x.sort_order || 0)) + 1 }))
     : await run('Could not save', () => supabase.from(FEATURES).update(row).eq('id', f.id));
    if (!ok) return false; notify(isNew ? 'Service added.' : 'Saved.'); await reload(); return true;
   } });
  if (!isNew) {
   const box = document.querySelector('.dialog:last-child .dialog-buttons');
   const rm = document.createElement('button'); rm.type = 'button'; rm.className = 'btn alt danger'; rm.textContent = 'Delete';
   rm.title = 'Deletes it for good. To take it off the bill and keep the record, untick it instead.';
   rm.onclick = async () => { if (!confirm('Delete "' + f.label + '" from ' + prof.name + ' for good? To take it off the bill and keep the record, untick it instead.')) return; if (await run('Could not delete', () => supabase.from(FEATURES).delete().eq('id', f.id))) { document.querySelector('.dialog:last-child')?.remove(); notify('Deleted.'); await reload(); } };
   box?.prepend(rm);
  }
 };
 root.querySelector('[data-bill-feature-add]')?.addEventListener('click', () => featureDialog(null));
 root.querySelectorAll('[data-bill-feature-edit]').forEach(b => b.onclick = () => { const f = d.features.find(x => x.id === b.dataset.billFeatureEdit); if (f) featureDialog(f); });
 // Untick: off the bill, kept under Stopped. Tick a stopped one: back on, as not started.
 const clientId = lead ? lead.id : null;
 const syncTasks = async (feature, on) => {
  try {
   if (on) { const r = await tasksOnTick({ supabase, rows, feature, clientId, info: d.info, userId: null }); return r.skipped ? ' Its tasks were already on the list, so none were added.' : r.added || r.back ? ' ' + (r.added + r.back) + ' task' + (r.added + r.back === 1 ? '' : 's') + ' on the task list.' : ''; }
   const n = await tasksOnUntick({ supabase, rows, feature }); return n ? ' ' + n + ' unfinished task' + (n === 1 ? '' : 's') + ' taken off the task list.' : '';
  } catch (e) { return ' The task list could not be updated: ' + (e.message || e) + '.'; }
 };
 root.querySelectorAll('[data-bill-svc-toggle]').forEach(c => c.onchange = async () => {
  const f = d.features.find(x => x.id === c.dataset.billSvcToggle); if (!f) return;
  c.disabled = true;
  const status = c.checked ? 'to_do' : 'stopped';
  if (await run('Could not save', () => supabase.from(FEATURES).update({ status, updated_at: new Date().toISOString() }).eq('id', f.id))) {
   const extra = await syncTasks({ ...f, status }, c.checked);
   notify((c.checked ? f.label + ' is back on the bill, marked not started.' : f.label + ' is off the bill. It is kept under Stopped.') + extra); await reload();
  } else { c.checked = !c.checked; c.disabled = false; }
 });
 root.querySelectorAll('[data-bill-svc-live]').forEach(b => b.onclick = async () => {
  const f = d.features.find(x => x.id === b.dataset.billSvcLive); if (!f) return;
  b.disabled = true;
  if (await run('Could not save', () => supabase.from(FEATURES).update({ status: 'live', updated_at: new Date().toISOString() }).eq('id', f.id))) { notify(f.label + ' is marked live.'); await reload(); } else b.disabled = false;
 });
 // This month's tasks for running monthly services.
 monthlyTasks({ supabase, rows, features: d.features, clientId, info: d.info, userId: null }).then(n => { if (n) { notify(n + ' task' + (n === 1 ? '' : 's') + ' for this month added to the task list.'); reload(); } });
 // Tick a service from the menu: covered by the package fee when there is one for that kind of charge, otherwise billed at the menu price.
 root.querySelectorAll('[data-bill-svc-add]').forEach(c => c.onchange = async () => {
  if (!c.checked) return;
  const s = d.menuById.get(c.dataset.billSvcAdd); if (!s) return;
  c.disabled = true;
  const once = has(s.price_cents) ? Number(s.price_cents) : null, mo = has(s.monthly_cents) ? Number(s.monthly_cents) : null;
  const charge = 'own';
  const site = (prof.websites || []).find(Boolean);
  const url = site && /website|hosting|demo/i.test(s.name) ? normUrl(site).url : null;
  const old = d.features.find(f => f.status === 'stopped' && f.billable_item_id === s.id);
  let feature = null;
  if (old) { if (await run('Could not add', () => supabase.from(FEATURES).update({ status: 'to_do', updated_at: new Date().toISOString() }).eq('id', old.id))) feature = { ...old, status: 'to_do' }; }
  else {
   const res = await supabase.from(FEATURES).insert({ profile_key: anchor, label: s.name, status: 'to_do', billable_item_id: s.id, work_url: url,
    cost_cents: has(s.cost_cents) ? Number(s.cost_cents) : null, cost_period: mo !== null && once === null ? 'monthly' : 'one_time',
    charge, charge_cents: charge === 'own' ? (once !== null ? once * Math.max(1, Number(s.min_quantity) || 1) : mo) : null, charge_period: charge === 'own' ? (once !== null ? 'one_time' : 'monthly') : null,
    monthly_charge_cents: charge === 'own' && once !== null && mo !== null ? mo : null, sort_order: Math.max(0, ...d.features.map(x => x.sort_order || 0)) + 1 }).select().single();
   if (res?.error) notify('Could not add: ' + res.error.message); else feature = res.data;
  }
  if (feature) { const extra = await syncTasks(feature, true); notify(s.name + ' added, billed at ' + priceText(s) + '.' + extra + ' Use Edit to change it.'); await reload(); }
  else { c.checked = false; c.disabled = false; }
 });
 root.querySelector('[data-bill-info-edit]')?.addEventListener('click', () => {
  const i = d.info || {}, c = prof.clients.find(x => x.status === 'active') || prof.clients[0] || {};
  formDialog({ title: 'Billing details for ' + prof.name, h, note: 'Who pays and how. Never type card or bank numbers here; Stripe keeps those.',
   fields: [['bill_to', 'Bill to (business or person)', { value: i.bill_to || prof.names[0] || prof.name }], ['contact_name', 'Billing contact', { value: i.contact_name || c.contact_name || prof.people[0] }],
    ['email', 'Billing email', { type: 'email', max: 320, value: i.email || c.contact_email }], ['phone', 'Billing phone', { max: 40, value: i.phone || c.phone || prof.phones[0] }], ['address', 'Billing address', { type: 'textarea', max: 500, value: i.address }],
    ['pay_method', 'How they pay', { options: PAY, value: i.pay_method || 'unknown' }], ['autopay', 'Auto-pay for the monthly fee', { options: AUTOPAY, value: i.autopay || 'not_set_up' }],
    ['setup_paid_on', 'Setup fee paid on', { type: 'date', value: i.setup_paid_on }], ['monthly_starts', 'Monthly fee starts', { type: 'date', value: i.monthly_starts }],
    ['stripe_customer_id', 'Stripe customer ID (optional, starts with cus_)', { max: 70, value: i.stripe_customer_id }], ['notes', 'Notes', { type: 'textarea', max: 2000, value: i.notes }]],
   onSubmit: async v => {
    if (v.stripe_customer_id && !/^cus_[A-Za-z0-9]{6,60}$/.test(v.stripe_customer_id)) { notify('A Stripe customer ID starts with cus_. Leave it blank if you do not have one.'); return false; }
    if ([v.bill_to, v.address, v.notes].some(x => /[0-9]{12,}/.test(String(x || '').replace(/[\s.-]/g, '')))) { notify('That looks like a card or bank number. Please leave those out; Stripe keeps them.'); return false; }
    const row = { profile_key: d.info?.profile_key || anchor, ...v, pay_method: v.pay_method || 'unknown', autopay: v.autopay || 'not_set_up', updated_at: new Date().toISOString() };
    if (!(await run('Could not save', () => supabase.from(BILLING).upsert(row, { onConflict: 'profile_key' })))) return false;
    notify('Billing details saved.'); await reload(); return true;
   } });
 });
}
