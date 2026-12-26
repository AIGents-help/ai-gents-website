// Billing / Accounting. Billing: who pays us, who owes us, and a list of payments received.
// Accounting: money in, money out, profit, taxes to set aside, and a file for the tax preparer.
// The sums are in js/money-math.js. Nothing here charges, invoices or contacts anyone. Staff only.
import { buildProfiles, crmSetOpen } from '/js/office-crm.js';
import { billingData } from '/js/office-crm-billing.js';
import { cash, toCents, dollars } from '/js/office-services.js';
import { moneyIn, moneyOut, total, clientAccount, monthOf, plusMonths, dueDays, todayText, csv } from '/js/money-math.js';

export const PAYMENTS = 'ag_payments', EXPENSES = 'ag_expenses';
const WHAT = [['one_time', 'One-time or setup'], ['monthly', 'Monthly fee'], ['yearly', 'Yearly fee'], ['other', 'Something else']];
const WHAT_TEXT = { ...Object.fromEntries(WHAT), merch: 'Merchandise', scan: 'AI Scan report', website: 'Website order', invoice: 'Invoice' };
const HOW = [['cash', 'Cash'], ['check', 'Check'], ['zelle', 'Zelle'], ['venmo', 'Venmo'], ['stripe', 'Stripe'], ['card', 'Card'], ['bank', 'Bank transfer'], ['other', 'Other']];
const CATEGORY = [['software', 'Software and subscriptions'], ['domains', 'Domains and hosting'], ['contractors', 'Contractor pay'], ['supplies', 'Supplies'], ['advertising', 'Advertising'], ['insurance', 'Insurance and licenses'], ['travel', 'Travel and events'], ['fees', 'Bank and payment fees'], ['other', 'Other']];
const CATEGORY_TEXT = { ...Object.fromEntries(CATEGORY), merch: 'Merchandise bought' };
const REPEATS = [['one_time', 'One time'], ['monthly', 'Every month'], ['yearly', 'Every year']];
const ui = { tab: 'billing', year: null };

const day = s => s ? new Date(s + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
const month = s => new Date(s.slice(0, 7) + '-15T12:00:00').toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
const text = (list, v) => (list.find(x => x[0] === v) || [v, v || ''])[1];
export const tiles = (list, h) => '<div class="crm-figures">' + list.map(([k, v, note]) => '<div><span>' + h(k) + '</span><strong>' + h(v) + '</strong>' + (note ? '<small>' + h(note) + '</small>' : '') + '</div>').join('') + '</div>';
export const clientLink = (key, name, h) => key ? '<button type="button" class="link" data-view="crm" data-money-client="' + h(key) + '">' + h(name) + '</button>' : h(name);
// cells are ready-made HTML
export const table = (heads, lines, h) => '<div class="metrics-table money-table"><table><thead><tr>' + heads.map(x => '<th>' + h(x) + '</th>').join('') + '</tr></thead><tbody>' + lines.map(l => '<tr>' + l.map((c, i) => c ? '<td data-l="' + h(heads[i]) + '">' + c + '</td>' : '<td class="is-empty"></td>').join('') + '</tr>').join('') + '</tbody></table></div>';
export const missingPage = (title, h) => '<div class="crm"><div class="section-head"><div><p class="eyebrow">AI Gents</p><h2>' + h(title) + '</h2></div></div><section class="card"><p class="muted">This page is built but not switched on yet. Its database tables still have to be added.</p></section></div>';

// Real clients only: our own brands and test records never count as somebody who pays us.
export function moneyModel(rows, staffEmail, today = todayText()) {
 const profiles = buildProfiles(rows, { staffEmail }).profiles, byKey = new Map(profiles.flatMap(p => p.records.map(r => [r.key, p])));
 const people = profiles.filter(p => !['internal', 'brand'].includes(p.status));
 const clients = people.map(p => {
  const payments = (rows[PAYMENTS] || []).filter(x => x.profile_key && byKey.get(x.profile_key) === p), d = billingData(p, rows);
  const acct = clientAccount({ fees: d.totals.charge, info: d.info, payments, today });
  const merch = (rows.ag_merch_moves || []).filter(m => m.kind === 'sold' && !m.paid_on && m.profile_key && byKey.get(m.profile_key) === p).reduce((t, m) => t + Number(m.total_cents || 0), 0);
  return { p, info: d.info, yearly: d.totals.charge.yearly, payments, merch, ...acct };
 }).filter(c => c.p.status === 'active' ? c.monthly || c.once || c.yearly || c.payments.length || c.merch : c.payments.length || c.merch);
 const inn = moneyIn(rows), out = moneyOut(rows, today);
 const looseMerch = (rows.ag_merch_moves || []).filter(m => m.kind === 'sold' && !m.paid_on && !byKey.get(m.profile_key)).reduce((t, m) => t + Number(m.total_cents || 0), 0);
 const active = clients.filter(c => c.p.status === 'active'), sum = (l, f) => l.reduce((t, c) => t + f(c), 0);
 return { profiles, people, byKey, clients, inn, out, today,
  monthlyNow: sum(active.filter(c => c.started), c => c.monthly), monthlyLater: sum(active.filter(c => !c.started), c => c.monthly),
  owed: sum(active, c => c.owed) + sum(clients, c => c.merch) + looseMerch, looseMerch, onceLeft: sum(active, c => c.onceLeft) };
}

function billingTab(m, h) {
 const thisMonth = monthOf(m.today), got = m.inn.filter(x => monthOf(x.day) === thisMonth);
 const status = c => {
  const bits = [];
  if (c.p.status === 'active' && c.unpaid.length) bits.push('<strong class="money-late">Owes ' + h(cash(c.owed)) + '</strong><small>' + h(c.unpaid.slice(0, 3).map(month).join(', ') + (c.unpaid.length > 3 ? ' and ' + (c.unpaid.length - 3) + ' more' : '')) + '</small>');
  if (c.merch) bits.push('<strong class="money-late">' + h(cash(c.merch)) + ' of merchandise not paid</strong>');
  if (c.p.status === 'active' && c.onceLeft) bits.push(h(cash(c.onceLeft)) + ' one-time not collected yet');
  if (c.amountMissing) bits.push('Setup marked paid ' + h(day(c.info.setup_paid_on)) + ', but no amount was written down');
  if (c.p.status === 'active' && c.monthly && !c.start) bits.push('Monthly start date not set');
  return bits.length ? bits.map(b => '<div>' + b + '</div>').join('') : '<span class="muted">' + (c.monthly || c.once || c.payments.length ? 'Paid up' : 'Nothing to pay') + '</span>';
 };
 const order = [...m.clients].sort((a, b) => b.owed + b.merch - a.owed - a.merch || b.monthly - a.monthly || a.p.name.localeCompare(b.p.name));
 const list = order.length ? table(['Client', 'Monthly', 'One time', 'Received so far', 'Where it stands', ''], order.map(c => [
  clientLink(c.p.key, c.p.name, h),
  c.monthly ? h(cash(c.monthly)) + '/mo<small>' + h(c.start ? (c.started ? 'since ' : 'starts ') + day(c.start) : '') + '</small>' : '<span class="muted">none</span>',
  h(cash(c.once)) + (c.yearly ? '<small>+ ' + h(cash(c.yearly)) + ' a year</small>' : ''),
  h(cash(total(m.inn.filter(x => m.byKey.get(x.key) === c.p)))),
  status(c),
  '<button type="button" class="btn alt small" data-money-pay="' + h(c.p.key) + '">Record payment</button>'
 ]), h) : '<p class="muted">No client has a price on their record yet.</p>';
 const recent = m.inn.slice(0, 200);
 return tiles([['Owed to us now', cash(m.owed), 'late monthly fees and unpaid merchandise'], ['Monthly income', cash(m.monthlyNow) + '/mo', m.monthlyLater ? '+ ' + cash(m.monthlyLater) + '/mo not started yet' : ''], ['Received this month', cash(total(got)), got.length + ' payment' + (got.length === 1 ? '' : 's')], ['One-time, not collected', cash(m.onceLeft), 'from client service lists']], h) +
  '<section class="card"><h3>Clients</h3>' + list + '<p class="tiny muted">Prices come from each client\u2019s record. A month counts as paid once a payment is recorded for it.</p></section>' +
  '<section class="card"><h3>Payments received</h3>' + (recent.length ? table(['Date', 'From', 'For', 'How', 'Amount', ''], recent.map(x => [
   h(day(x.day)), clientLink(m.byKey.get(x.key)?.key, m.byKey.get(x.key)?.name || x.who, h), h(x.detail || WHAT_TEXT[x.what] || x.what) + (x.month ? '<small>' + h(month(x.month)) + '</small>' : '') + (x.notes ? '<small>' + h(x.notes) + '</small>' : ''), h(text(HOW, x.how)), '<strong>' + h(cash(x.cents)) + '</strong>',
   x.from === 'payment' ? '<button type="button" class="link" data-money-pay-edit="' + h(x.id) + '">Edit</button>' : x.from === 'merch' ? '<button type="button" class="link" data-view="merch">Merchandise</button>' : '<span class="muted">Automatic</span>'
  ]), h) : '<p class="muted">No payments recorded yet.</p>') + '</section>';
}

function accountingTab(m, rows, h) {
 const years = [...new Set([m.today.slice(0, 4), ...m.inn.map(x => x.day.slice(0, 4)), ...m.out.map(x => x.day.slice(0, 4))])].sort().reverse();
 if (!years.includes(ui.year)) ui.year = years[0];
 const inYear = l => l.filter(x => x.day.startsWith(ui.year)), inn = inYear(m.inn), out = inYear(m.out), profit = total(inn) - total(out);
 const raw = (rows.ag_cost_settings || [])[0]?.tax_percent, pct = raw === null || raw === undefined ? null : Number(raw);
 const months = [...new Set([...inn, ...out].map(x => monthOf(x.day)))].sort().reverse();
 const cls = v => v < 0 ? 'bill-neg' : 'bill-pos';
 const byCat = CATEGORY.concat([['merch', CATEGORY_TEXT.merch]]).map(([k, l]) => [l, total(out.filter(x => x.category === k))]).filter(x => x[1]).sort((a, b) => b[1] - a[1]);
 const paidPeople = [...out.filter(x => x.category === 'contractors').reduce((t, x) => t.set(x.who || x.label, (t.get(x.who || x.label) || 0) + x.cents), new Map())];
 const per = m.people.map(p => { const keys = x => x.key && m.byKey.get(x.key) === p, i = total(inn.filter(keys)), o = total(out.filter(keys)); return { p, i, o }; }).filter(x => x.i || x.o).sort((a, b) => b.i - b.o - a.i + a.o);
 const list = [...(rows[EXPENSES] || [])].sort((a, b) => Number(ended(a, m.today)) - Number(ended(b, m.today)) || String(b.starts_on).localeCompare(String(a.starts_on)));
 const steady = list.filter(e => !ended(e, m.today)).reduce((t, e) => t + (e.repeats === 'monthly' ? e.amount_cents : e.repeats === 'yearly' ? e.amount_cents / 12 : 0), 0);
 return '<div class="money-bar"><label>Year <select data-money-year>' + years.map(y => '<option' + (y === ui.year ? ' selected' : '') + '>' + h(y) + '</option>').join('') + '</select></label><button type="button" class="btn alt small" data-money-csv>Download for tax preparer</button></div>' +
  tiles([['Money in', cash(total(inn)), ui.year], ['Money out', cash(total(out)), 'repeating costs now ' + cash(Math.round(steady)) + '/mo'], ['Profit', cash(profit), 'before our own time'], ['Set aside for taxes', pct === null ? 'Not set' : cash(Math.round(Math.max(0, profit) * pct / 100)), pct === null ? 'choose a percentage below' : pct + '% of profit']], h) +
  '<section class="card"><h3>By month</h3>' + (months.length ? table(['Month', 'Money in', 'Money out', 'Profit'], months.map(k => { const i = total(inn.filter(x => monthOf(x.day) === k)), o = total(out.filter(x => monthOf(x.day) === k)); return [h(month(k)), h(cash(i)), h(cash(o)), '<strong class="' + cls(i - o) + '">' + h(cash(i - o)) + '</strong>']; }), h) : '<p class="muted">Nothing in ' + h(ui.year) + ' yet.</p>') + '</section>' +
  '<section class="card"><div class="section-head"><h3>Expenses</h3><button type="button" class="btn small" data-money-expense>+ Add expense</button></div>' + (list.length ? table(['Expense', 'Kind', 'Amount', 'When', ''], list.map(e => { const p = m.byKey.get(e.profile_key), next = nextDue(e, m.today); return [
   '<strong>' + h(e.label) + '</strong>' + (e.paid_to ? '<small>' + h(e.paid_to) + '</small>' : '') + (p ? '<small>for ' + h(p.name) + '</small>' : '') + (e.notes ? '<small>' + h(e.notes) + '</small>' : ''), h(CATEGORY_TEXT[e.category]), h(cash(e.amount_cents) + (e.repeats === 'monthly' ? '/mo' : e.repeats === 'yearly' ? '/yr' : '')),
   e.repeats === 'one_time' ? h(day(e.starts_on)) : ended(e, m.today) ? '<span class="muted">Stopped ' + h(day(e.ends_on)) + '</span>' : (next ? 'Next ' + h(day(next)) : 'Ends ' + h(day(e.ends_on))) + '<small>since ' + h(day(e.starts_on)) + '</small>',
   '<button type="button" class="link" data-money-expense-edit="' + h(e.id) + '">Edit</button>']; }), h) : '<p class="muted">No expenses yet. Add your subscriptions first, set to repeat, and they count themselves each month.</p>') +
   '<p class="tiny muted">Stock you buy is added on the Merchandise page and counted here by itself.</p></section>' +
  (byCat.length ? '<section class="card"><h3>Where it went in ' + h(ui.year) + '</h3>' + table(['Kind', 'Total'], byCat.map(([l, c]) => [h(l), h(cash(c))]), h) + (paidPeople.length ? '<h4>Paid to contractors</h4>' + table(['Who', 'Total in ' + ui.year], paidPeople.map(([w, c]) => [h(w), h(cash(c))]), h) : '') + '</section>' : '') +
  (per.length ? '<section class="card"><h3>Profit per client in ' + h(ui.year) + '</h3>' + table(['Client', 'Received', 'Spent on them', 'Profit'], per.map(x => [clientLink(x.p.key, x.p.name, h), h(cash(x.i)), h(cash(x.o)), '<strong class="' + cls(x.i - x.o) + '">' + h(cash(x.i - x.o)) + '</strong>']), h) + '<p class="tiny muted">Only money that moved. Our own hours are on each client\u2019s record.</p></section>' : '') +
  '<section class="card"><h3>Taxes</h3><label class="money-tax">Set aside <input type="text" inputmode="decimal" data-money-tax value="' + h(pct ?? '') + '" aria-label="Percent of profit to set aside for taxes">% of profit</label><p class="tiny muted">Ask your tax preparer which percentage to use. This page is a summary, not your official books.</p></section>';
}
const ended = (e, today) => !!e.ends_on && e.ends_on < today;
function nextDue(e, today) {
 const past = dueDays(e.starts_on, e.repeats, today), step = e.repeats === 'yearly' ? 12 : 1, d = past[past.length - 1] === today ? today : plusMonths(e.starts_on, past.length * step);
 return e.ends_on && d > e.ends_on ? null : d;
}

export function moneyPage({ rows, escape: h, staffEmail }) {
 if ([PAYMENTS, EXPENSES, 'ag_merch_moves'].some(t => rows.__missing?.includes(t))) return missingPage('Billing / Accounting', h);
 const m = moneyModel(rows, staffEmail);
 return '<div class="crm money"><div class="section-head"><div><p class="eyebrow">AI Gents</p><h2>Billing / Accounting</h2><p class="muted">Who pays us, what we spend and what is left. Nothing here charges anyone.</p></div><div class="crm-actions"><button type="button" class="btn small" data-money-pay="">+ Record payment</button></div></div>' +
  '<div class="crm-tabs" role="tablist">' + [['billing', 'Billing'], ['accounting', 'Accounting']].map(([k, l]) => '<button type="button" role="tab" aria-selected="' + (ui.tab === k) + '" class="' + (ui.tab === k ? 'active' : '') + '" data-money-tab="' + k + '">' + l + '</button>').join('') + '</div>' +
  (ui.tab === 'billing' ? billingTab(m, h) : accountingTab(m, rows, h)) + '</div>';
}

// A small form in a dialog, shared with Merchandise. Fields: [name, label, { type, value, options, required, placeholder, show(values), hint }].
// save(values) returns an error message, or nothing when it worked. remove works the same way.
export function moneyDialog({ title, note = '', fields, save, remove = null, removeText = 'Delete', change = null, h }) {
 const el = document.createElement('div'); el.className = 'dialog';
 const field = ([name, label, o = {}]) => '<label class="form-field" data-f="' + name + '">' + h(label) + (o.options ? '<select name="' + name + '">' + o.options.map(([v, l]) => '<option value="' + h(v) + '"' + (String(v) === String(o.value ?? '') ? ' selected' : '') + '>' + h(l) + '</option>').join('') + '</select>'
  : '<input name="' + name + '" type="' + (o.type || 'text') + '"' + (o.type === 'money' ? ' inputmode="decimal"' : '') + (o.type === 'number' ? ' step="1" min="0"' : '') + ' maxlength="' + (o.max || 200) + '" value="' + h(o.value ?? '') + '" placeholder="' + h(o.placeholder || '') + '">').replace('type="money"', 'type="text"') + (o.hint ? '<small class="muted">' + h(o.hint) + '</small>' : '') + '</label>';
 el.innerHTML = '<div class="dialog-card" role="dialog" aria-modal="true" aria-labelledby="money-title"><h2 id="money-title">' + h(title) + '</h2>' + (note ? '<p class="tiny muted">' + h(note) + '</p>' : '') + '<form novalidate>' + fields.map(field).join('') + '<p class="promo-error error" role="alert" hidden></p><div class="dialog-buttons">' + (remove ? '<button type="button" class="btn alt danger" data-delete>' + h(removeText) + '</button>' : '') + '<button type="button" class="btn alt" data-cancel>Cancel</button><button type="submit" class="btn">Save</button></div></form></div>';
 document.body.appendChild(el);
 const form = el.querySelector('form'), box = el.querySelector('.promo-error'), close = () => el.remove(), values = () => Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, String(v).trim()]));
 const problem = t => { box.textContent = t; box.hidden = false; };
 const paint = () => { const v = values(); for (const [name, , o = {}] of fields) if (o.show) el.querySelector('[data-f="' + name + '"]').hidden = !o.show(v); };
 form.addEventListener('input', e => { change?.(e.target.name, form.elements); paint(); }); paint();
 el.querySelector('[data-cancel]').onclick = close; el.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
 el.querySelector('[data-delete]')?.addEventListener('click', async () => { if (!confirm(removeText + ' this? It cannot be undone.')) return; const bad = await remove(); if (bad) problem(bad); else close(); });
 form.onsubmit = async e => { e.preventDefault(); const v = values(), b = form.querySelector('[type=submit]'), miss = fields.find(([k, , o = {}]) => o.required && (!o.show || o.show(v)) && !v[k]); if (miss) { form.elements[miss[0]].focus(); return problem('Fill in: ' + miss[1] + '.'); } b.disabled = true; const bad = await save(v); if (bad) { b.disabled = false; problem(bad); } else close(); };
 (form.querySelector('input:not([type=date])') || form.elements[0]).focus();
}
export const clientOptions = (people, none) => [['', none], ...[...people].sort((a, b) => a.name.localeCompare(b.name)).map(p => [p.key, p.name + (p.status === 'prospect' ? ' (prospect)' : '')])];
export const failed = res => res?.error ? 'Could not save: ' + (/no_numbers/.test(res.error.message) ? 'please leave out card, bank and other long numbers.' : res.error.message) : '';
export const wireClientLinks = root => root.querySelectorAll('[data-money-client]').forEach(b => b.addEventListener('click', () => crmSetOpen(b.dataset.moneyClient), true));

function paymentDialog({ supabase, rows, m, h, notify, reload, key = '', payment = null }) {
 const x = payment || {}, client = k => m.clients.find(c => c.p.key === k), prof = payment ? m.byKey.get(x.profile_key) : m.byKey.get(key);
 // The best guess for this client: the oldest unpaid month, else the one-time balance, else the next month.
 const guess = k => { const c = client(k); if (!c) return { what: 'one_time', amount: '', month: monthOf(m.today) }; const paid = new Set(c.payments.filter(p => p.what === 'monthly').map(p => monthOf(p.for_month)));
  if (c.unpaid.length) return { what: 'monthly', amount: dollars(c.monthly), month: monthOf(c.unpaid[0]) }; if (c.onceLeft || c.amountMissing || !c.monthly) return { what: 'one_time', amount: c.onceLeft ? dollars(c.onceLeft) : '', month: monthOf(m.today) };
  let d = c.start && c.start > m.today ? c.start : m.today; while (paid.has(monthOf(d))) d = plusMonths(d.slice(0, 8) + '01', 1); return { what: 'monthly', amount: dollars(c.monthly), month: monthOf(d) }; };
 const g = payment ? { what: x.what, amount: dollars(x.amount_cents), month: monthOf(x.for_month) || monthOf(m.today) } : guess(key), people = prof && !m.people.includes(prof) ? [...m.people, prof] : m.people;
 moneyDialog({ h, title: payment ? 'Edit payment' : 'Record a payment', note: 'This only writes it down. Orders paid on the website and merchandise sales are counted by themselves, so leave those out.',
  change: (name, f) => { if (name === 'client' && !payment) { const n = guess(f.client.value); f.what.value = n.what; f.amount.value = n.amount; f.month.value = n.month; } },
  fields: [['client', 'Client', { options: clientOptions(people, 'Somebody not in the CRM'), value: prof?.key || '' }], ['payer', 'Who paid', { value: prof ? '' : x.payer, required: true, show: v => !v.client }],
   ['what', 'What for', { options: WHAT, value: g.what }], ['month', 'Which month', { type: 'month', value: g.month, required: true, show: v => v.what === 'monthly' }],
   ['amount', 'Amount in dollars', { type: 'money', value: g.amount, required: true }], ['paid_on', 'Date received', { type: 'date', value: x.paid_on || m.today, required: true }],
   ['method', 'How they paid', { options: HOW, value: x.method || 'cash' }], ['notes', 'Notes (never card or bank numbers)', { value: x.notes, max: 1000 }]],
  remove: payment ? async () => { const bad = failed(await supabase.from(PAYMENTS).delete().eq('id', x.id)); if (!bad) { notify('Payment deleted.'); await reload(); } return bad; } : null,
  save: async v => {
   const cents = toCents(v.amount); if (!cents) return 'Type the amount in dollars, like 100.'; if (v.paid_on > m.today) return 'The date received cannot be in the future.';
   if (v.what === 'monthly' && !/^\d{4}-(0[1-9]|1[0-2])$/.test(v.month)) return 'Type the month as year and month, like 2027-02.';
   const p = m.byKey.get(v.client), row = { profile_key: v.client || null, payer: (p?.name || v.payer).slice(0, 200), amount_cents: cents, paid_on: v.paid_on, what: v.what, for_month: v.what === 'monthly' ? v.month + '-01' : null, method: v.method, notes: v.notes || null, updated_at: new Date().toISOString() };
   const bad = failed(payment ? await supabase.from(PAYMENTS).update(row).eq('id', x.id) : await supabase.from(PAYMENTS).insert(row)); if (bad) return bad;
   // The one-time amount is now fully paid: say so on the client record too.
   const c = client(v.client); let extra = '';
   if (!payment && c && v.what === 'one_time' && c.once && !c.info?.setup_paid_on && c.oncePaid + cents >= c.once) { const r = await supabase.from('ag_crm_billing').upsert({ profile_key: c.info?.profile_key || c.p.key, setup_paid_on: v.paid_on, updated_at: new Date().toISOString() }, { onConflict: 'profile_key' }); extra = r?.error ? ' Their record could not be marked setup paid.' : ' Their record now says setup paid.'; }
   notify(cash(cents) + ' from ' + row.payer + ' saved.' + extra); await reload();
  } });
}

function expenseDialog({ supabase, m, h, notify, reload, expense = null }) {
 const x = expense || {}, prof = m.byKey.get(x.profile_key), people = prof && !m.people.includes(prof) ? [...m.people, prof] : m.people;
 moneyDialog({ h, title: expense ? 'Edit expense' : 'Add an expense', note: expense && x.repeats !== 'one_time' ? 'If the price changed, put the last day at the old price in "Stopped on" and add the new price as a new expense, so past months stay right.' : '',
  fields: [['label', 'What is it', { value: x.label, required: true, placeholder: 'Vercel Pro' }], ['paid_to', 'Who you pay (optional)', { value: x.paid_to }], ['category', 'Kind', { options: CATEGORY, value: x.category || 'software' }],
   ['amount', 'Amount in dollars', { type: 'money', value: dollars(x.amount_cents), required: true }], ['repeats', 'How often', { options: REPEATS, value: x.repeats || 'monthly' }],
   ['starts_on', 'Date paid (the first time, if it repeats)', { type: 'date', value: x.starts_on || m.today, required: true }], ['ends_on', 'Stopped on (leave blank if it is still running)', { type: 'date', value: x.ends_on, show: v => v.repeats !== 'one_time' }],
   ['client', 'For one client only (optional)', { options: clientOptions(people, 'The whole business'), value: prof?.key || '' }], ['notes', 'Notes (never card or bank numbers)', { value: x.notes, max: 1000 }]],
  remove: expense ? async () => { const bad = failed(await supabase.from(EXPENSES).delete().eq('id', x.id)); if (!bad) { notify('Expense deleted.'); await reload(); } return bad; } : null,
  save: async v => {
   const cents = toCents(v.amount); if (!cents) return 'Type the amount in dollars, like 20.'; const ends = v.repeats === 'one_time' ? null : v.ends_on || null; if (ends && ends < v.starts_on) return 'The stop date is before the first date.';
   const row = { label: v.label, paid_to: v.paid_to || null, category: v.category, amount_cents: cents, repeats: v.repeats, starts_on: v.starts_on, ends_on: ends, profile_key: v.client || null, notes: v.notes || null, updated_at: new Date().toISOString() };
   const bad = failed(expense ? await supabase.from(EXPENSES).update(row).eq('id', x.id) : await supabase.from(EXPENSES).insert(row)); if (bad) return bad;
   notify(v.label + ' saved.'); await reload();
  } });
}

export function moneyWire({ root, supabase, rows, escape: h, notify, reload, staffEmail, render }) {
 if (!root.querySelector('.money')) return;
 const m = moneyModel(rows, staffEmail), ctx = { supabase, rows, m, h, notify, reload };
 wireClientLinks(root);
 root.querySelectorAll('[data-money-tab]').forEach(b => b.onclick = () => { ui.tab = b.dataset.moneyTab; render(); });
 root.querySelectorAll('[data-money-pay]').forEach(b => b.onclick = () => paymentDialog({ ...ctx, key: b.dataset.moneyPay }));
 root.querySelectorAll('[data-money-pay-edit]').forEach(b => b.onclick = () => paymentDialog({ ...ctx, payment: rows[PAYMENTS].find(x => x.id === b.dataset.moneyPayEdit) }));
 root.querySelector('[data-money-expense]')?.addEventListener('click', () => expenseDialog(ctx));
 root.querySelectorAll('[data-money-expense-edit]').forEach(b => b.onclick = () => expenseDialog({ ...ctx, expense: rows[EXPENSES].find(x => x.id === b.dataset.moneyExpenseEdit) }));
 const year = root.querySelector('[data-money-year]'); if (year) year.onchange = () => { ui.year = year.value; render(); };
 const tax = root.querySelector('[data-money-tax]'); if (tax) tax.onchange = async () => {
  const t = tax.value.replace('%', '').trim(), v = t === '' ? null : Number(t); if (v !== null && !(v >= 0 && v <= 100)) { notify('Type a percent from 0 to 100.'); return; }
  const res = await supabase.from('ag_cost_settings').upsert({ id: 'main', tax_percent: v, updated_at: new Date().toISOString() }); if (res?.error) { notify(failed(res)); return; } notify(v === null ? 'Tax percentage cleared.' : 'Setting aside ' + v + '% of profit.'); await reload();
 };
 root.querySelector('[data-money-csv]')?.addEventListener('click', () => {
  const inYear = l => l.filter(x => x.day.startsWith(ui.year));
  const lines = [...inYear(m.inn).map(x => [x.day, 'Money in', m.byKey.get(x.key)?.name || x.who, (x.detail || WHAT_TEXT[x.what] || x.what) + (x.month ? ', ' + month(x.month) : ''), text(HOW, x.how), x.cents / 100, x.notes]), ...inYear(m.out).map(x => [x.day, 'Money out', x.who || '', x.label, CATEGORY_TEXT[x.category], -x.cents / 100, ''])].sort((a, b) => a[0].localeCompare(b[0]));
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + csv([['Date', 'In or out', 'Who', 'What', 'Paid by / kind', 'Amount', 'Notes'], ...lines])], { type: 'text/csv' })); a.download = 'AI-Gents-' + ui.year + '.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
 });
}
