// Office CRM billing: per client, the features we turn on, what each costs us, what we bill,
// clear totals, and who pays and how. Also the same totals across every active client.
// Amounts only: nothing here charges, invoices or contacts anyone. No card or bank numbers are
// ever stored (the database rejects long runs of digits in the billing text fields). Staff only.
import { menuItems, toCents, dollars } from '/js/office-services.js';

export const FEATURES = 'ag_crm_features', BILLING = 'ag_crm_billing';
const STATUS = [['live', 'Live'], ['in_progress', 'In progress'], ['to_do', 'To do'], ['planned', 'Planned'], ['stopped', 'Stopped']];
const STATUS_LABEL = Object.fromEntries(STATUS);
const PERIODS = [['monthly', 'Monthly'], ['yearly', 'Yearly'], ['one_time', 'One-time']];
const CHARGES = [['monthly', 'Included in the monthly fee'], ['setup', 'Included in the setup fee'], ['own', 'Charged on its own'], ['none', 'Not charged']];
const PAY = [['unknown', 'Not set yet'], ['stripe_card', 'Stripe, card'], ['stripe_bank', 'Stripe, bank account (ACH)'], ['check', 'Check'], ['cash', 'Cash'], ['zelle', 'Zelle'], ['venmo', 'Venmo'], ['other', 'Other']];
const AUTOPAY = [['not_set_up', 'Not set up'], ['link_sent', 'Sign-up link sent'], ['active', 'On (charges automatically)'], ['paused', 'Paused'], ['cancelled', 'Cancelled']];
const label = (list, v) => (list.find(x => x[0] === v) || [v, v])[1];
const cash = c => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'usd' }).format((Number(c) || 0) / 100);
const day = s => s ? new Date(String(s).length === 10 ? s + 'T12:00:00' : s).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
const has = v => v !== null && v !== undefined;
const per = p => p === 'monthly' ? '/mo' : p === 'yearly' ? '/yr' : '';
const CURRENT = ['live', 'in_progress'];

// A charge line (ag_crm_value_items) at what we actually charge, in its own period.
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

export function billingData(p, rows) {
 const keys = p.records.map(r => r.key);
 const features = (rows[FEATURES] || []).filter(f => keys.includes(f.profile_key)).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0) || String(a.created_at).localeCompare(String(b.created_at)));
 const info = (rows[BILLING] || []).filter(b => keys.includes(b.profile_key)).sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)))[0] || null;
 const menuById = new Map(menuItems(rows).map(s => [s.id, s]));
 const charges = p.valueItems || [];
 return { features, info, charges, menuById, totals: billingTotals(features, charges, menuById) };
}

export function billingTotals(features, charges, menuById = new Map()) {
 const t = { billOnce: 0, billMonthly: 0, valueOnce: 0, valueMonthly: 0, costOnce: 0, costMonthly: 0, costYearly: 0, unknown: 0, comingMonthly: 0, comingOnce: 0, coming: 0 };
 for (const i of charges) {
  const m = i.billing === 'monthly', c = chargeOf(i, menuById), v = valueOf(i, menuById);
  if (has(c)) t[m ? 'billMonthly' : 'billOnce'] += c;
  if (has(v)) t[m ? 'valueMonthly' : 'valueOnce'] += v;
 }
 for (const f of features) {
  if (f.status === 'stopped') continue;
  const current = CURRENT.includes(f.status);
  if (f.charge === 'own' && has(f.charge_cents) && current) {
   if (f.charge_period === 'monthly') t.billMonthly += Number(f.charge_cents);
   else if (f.charge_period === 'yearly') t.billMonthly += Math.round(Number(f.charge_cents) / 12);
   else t.billOnce += Number(f.charge_cents);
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

function chargeText(f) {
 if (f.charge === 'own') return has(f.charge_cents) ? cash(f.charge_cents) + per(f.charge_period) : 'Amount not set';
 return label(CHARGES, f.charge);
}
function costText(f) {
 if (!has(f.cost_cents)) return 'Not known yet';
 if (Number(f.cost_cents) === 0) return '$0';
 return cash(f.cost_cents) + per(f.cost_period) + (CURRENT.includes(f.status) || f.status === 'stopped' ? '' : ' when it starts');
}

export function billingSection(p, rows, h, section) {
 const d = billingData(p, rows), t = d.totals, info = d.info || {};
 const monthlyLines = d.charges.some(i => i.billing === 'monthly') || d.features.some(f => f.charge === 'own' && f.charge_period !== 'one_time');
 const autopayOn = info.autopay === 'active';
 const fig = (k, v, sub = '') => '<div><span>' + h(k) + '</span><strong>' + h(v) + '</strong>' + (sub ? '<small>' + h(sub) + '</small>' : '') + '</div>';
 const figures = '<div class="crm-figures bill-figures">' +
  fig('We bill them', both(t.billOnce, t.billMonthly)) +
  fig('It costs us', both(t.costOnce, t.costMonthly), [t.costYearly ? cash(t.costYearly) + '/yr counted as ' + cash(Math.round(t.costYearly / 12)) + '/mo' : '', t.unknown ? t.unknown + ' cost' + (t.unknown > 1 ? 's' : '') + ' not known yet' : ''].filter(Boolean).join(' · ')) +
  fig('We keep each month', monthlyLines || t.costMonthly ? cash(t.keepMonthly) + '/mo' : '—', t.unknown ? 'before the unknown costs' : '') +
  (t.giftOnce || t.giftMonthly ? fig('Giving away (trial)', both(t.giftOnce, t.giftMonthly)) : '') + '</div>' +
  (t.coming ? '<p class="tiny muted">Coming later, not counted yet: ' + h(both(t.comingOnce, t.comingMonthly)) + ' when ' + h(t.coming > 1 ? 'those features start' : 'that feature starts') + '.</p>' : '');

 const charges = d.charges.length ? '<ul class="crm-lines bill-charges">' + d.charges.map(i => {
  const c = chargeOf(i, d.menuById), v = valueOf(i, d.menuById), m = i.billing === 'monthly';
  const free = has(c) && c === 0 && has(v) && v > 0;
  return '<li><span><strong>' + h(i.label) + '</strong><small>' + (m ? 'Monthly' : 'One-time') + (free ? ' · free (worth ' + h(cash(v) + (m ? '/mo' : '')) + ')' : '') + (i.notes ? ' · ' + h(i.notes) : '') + '</small></span><span class="crm-line-side"><strong>' + h(has(c) ? cash(c) + (m ? '/mo' : '') : 'no price') + '</strong> <button type="button" class="link" data-crm-value-edit="' + h(i.id) + '">Edit</button></span></li>';
 }).join('') + '</ul>' : '<p class="tiny muted">Nothing billed yet.</p>';

 const feats = d.features.length ? '<div class="bill-table" role="table" aria-label="Features and costs"><div class="bill-row bill-head" role="row"><span role="columnheader">Feature</span><span role="columnheader">Status</span><span role="columnheader">Our cost</span><span role="columnheader">We charge</span><span></span></div>' +
  d.features.map(f => '<div class="bill-row' + (f.status === 'stopped' ? ' is-stopped' : '') + '" role="row"><span role="cell" data-l="Feature"><strong>' + h(f.label) + '</strong>' + (f.vendor || f.cost_note || f.notes ? '<small>' + h([f.vendor, f.cost_note, f.notes].filter(Boolean).join(' · ')) + '</small>' : '') + '</span>' +
   '<span role="cell" data-l="Status"><span class="bill-status bill-' + h(f.status) + '">' + h(STATUS_LABEL[f.status] || f.status) + '</span></span>' +
   '<span role="cell" data-l="Our cost"' + (has(f.cost_cents) ? '' : ' class="bill-unknown"') + '>' + h(costText(f)) + '</span>' +
   '<span role="cell" data-l="We charge">' + h(chargeText(f)) + '</span>' +
   '<span role="cell"><button type="button" class="link" data-bill-feature-edit="' + h(f.id) + '">Edit</button></span></div>').join('') + '</div>'
  : '<p class="tiny muted">No features listed yet. Add each thing we turn on for them, like the website, domain, Google profile or database, with what it costs us.</p>';

 const fact = (k, v) => v ? '<div><dt>' + h(k) + '</dt><dd>' + h(v) + '</dd></div>' : '';
 const warn = monthlyLines && !autopayOn ? '<p class="bill-warn">Auto-pay is not on yet' + (info.monthly_starts ? '. The monthly fee starts ' + h(day(info.monthly_starts)) : '') + '.</p>' : '';
 const infoHtml = warn + (d.info ? '<dl class="crm-facts">' + fact('Bill to', info.bill_to) + fact('Contact', info.contact_name) + fact('Email', info.email) + fact('Phone', info.phone) + fact('Address', info.address) +
  fact('How they pay', label(PAY, info.pay_method)) + fact('Auto-pay', label(AUTOPAY, info.autopay)) + fact('Setup paid', day(info.setup_paid_on)) + fact('Monthly fee starts', day(info.monthly_starts)) +
  fact('Stripe customer', info.stripe_customer_id) + fact('Notes', info.notes) + '</dl>' : '<p class="tiny muted">No billing details yet.</p>') +
  '<div class="crm-actions"><button type="button" class="btn alt small" data-bill-info-edit>' + (d.info ? 'Edit billing details' : '+ Add billing details') + '</button></div>';

 const head = d.charges.length || d.features.length ? 'bills ' + both(t.billOnce, t.billMonthly) + ' · costs ' + both(t.costOnce, t.costMonthly) + (t.unknown ? ' + ' + t.unknown + ' unknown' : '') : 'nothing yet';
 return section('billing', 'Billing', head,
  figures +
  '<h4 class="bill-h">What we bill</h4>' + charges +
  '<h4 class="bill-h">Features and what they cost us</h4>' + feats +
  '<div class="crm-actions"><button type="button" class="btn alt small" data-bill-feature-add>+ Add feature</button><button type="button" class="btn alt small" data-crm-value-custom>+ Add charge</button></div>' +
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
 const featureDialog = f => {
  const isNew = !f; f = f || {};
  formDialog({ title: isNew ? 'Add a feature for ' + prof.name : f.label, submit: isNew ? 'Add' : 'Save', h,
   note: 'Leave our cost blank if you do not know it yet. It shows as "not known yet" and stays out of the totals.',
   fields: [['label', 'Feature', { required: true, value: f.label, placeholder: '' }], ['status', 'Status', { options: STATUS, value: f.status || 'to_do' }], ['vendor', 'Who we pay (optional)', { max: 120, value: f.vendor }],
    ['cost', 'Our cost, in dollars (blank = not known)', { value: dollars(f.cost_cents) }], ['cost_period', 'Our cost is', { options: PERIODS, value: f.cost_period || 'monthly' }], ['cost_note', 'Where the cost comes from (optional)', { max: 600, value: f.cost_note }],
    ['charge', 'How we charge for it', { options: CHARGES, value: f.charge || 'monthly' }], ['charge_amt', 'If charged on its own: amount in dollars', { value: dollars(f.charge_cents) }], ['charge_period', 'If charged on its own: billed', { options: PERIODS, value: f.charge_period || 'monthly' }],
    ['notes', 'Note (optional)', { type: 'textarea', max: 1000, value: f.notes }]],
   onSubmit: async v => {
    if (!v.label) return false;
    const cost = money(v.cost, 'our cost'), amt = money(v.charge_amt, 'the charge'); if (!cost.ok || !amt.ok) return false;
    if (v.charge === 'own' && amt.cents === null) { notify('Please enter what we charge for it, or pick another way we charge.'); return false; }
    const row = { label: String(v.label).slice(0, 200), status: v.status || 'to_do', vendor: v.vendor, cost_cents: cost.cents, cost_period: v.cost_period || 'monthly', cost_note: v.cost_note, charge: v.charge || 'monthly',
     charge_cents: v.charge === 'own' ? amt.cents : null, charge_period: v.charge === 'own' ? (v.charge_period || 'monthly') : null, notes: v.notes, updated_at: new Date().toISOString() };
    const ok = isNew ? await run('Could not add', () => supabase.from(FEATURES).insert({ ...row, profile_key: anchor, sort_order: Math.max(0, ...d.features.map(x => x.sort_order || 0)) + 1 }))
     : await run('Could not save', () => supabase.from(FEATURES).update(row).eq('id', f.id));
    if (!ok) return false; notify(isNew ? 'Feature added.' : 'Saved.'); await reload(); return true;
   } });
  if (!isNew) {
   const box = document.querySelector('.dialog:last-child .dialog-buttons');
   const rm = document.createElement('button'); rm.type = 'button'; rm.className = 'btn alt danger'; rm.textContent = 'Remove';
   rm.onclick = async () => { if (!confirm('Remove "' + f.label + '" from ' + prof.name + '\u2019s billing?')) return; if (await run('Could not remove', () => supabase.from(FEATURES).delete().eq('id', f.id))) { document.querySelector('.dialog:last-child')?.remove(); notify('Removed.'); await reload(); } };
   box?.prepend(rm);
  }
 };
 root.querySelector('[data-bill-feature-add]')?.addEventListener('click', () => featureDialog(null));
 root.querySelectorAll('[data-bill-feature-edit]').forEach(b => b.onclick = () => { const f = d.features.find(x => x.id === b.dataset.billFeatureEdit); if (f) featureDialog(f); });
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
