// Office CRM billing: per client, the features we turn on, what each costs us, what we bill,
// clear totals, and who pays and how. Also the same totals across every active client.
// Amounts only, except the payment link (js/office-billing-links.js), which staff make and send themselves. No card or bank numbers are
// ever stored (the database rejects long runs of digits in the billing text fields). Staff only.
import { menuItems, menuGroups, priceText, toCents, dollars, toHours, hoursText, costOf, wageCents } from '/js/office-services.js';
import { PROMOS, saleNow } from '/js/promo-price.js';
import { linkPanel, linkWire } from '/js/office-billing-links.js';
import { tasksOnTick, tasksOnUntick, monthlyTasks, serviceProgress } from '/js/office-service-tasks.js';

export const FEATURES = 'ag_crm_features', BILLING = 'ag_crm_billing';
const STATUS = [['live', 'Live / done'], ['in_progress', 'In progress'], ['to_do', 'Not started'], ['planned', 'Planned'], ['unconfirmed', 'Not checked yet'], ['stopped', 'Stopped']];
const STATUS_LABEL = Object.fromEntries(STATUS);
const PERIODS = [['monthly', 'Monthly'], ['yearly', 'Yearly'], ['one_time', 'One-time']];
const CHARGES = [['monthly', 'Covered by the monthly fee'], ['setup', 'Covered by the setup fee'], ['own', 'Charged on its own'], ['none', 'Not charged']];
const PAY = [['unknown', 'Not set yet'], ['stripe_card', 'Stripe, card'], ['stripe_bank', 'Stripe, bank account (ACH)'], ['check', 'Check'], ['cash', 'Cash'], ['zelle', 'Zelle'], ['venmo', 'Venmo'], ['other', 'Other']];
const AUTOPAY = [['not_set_up', 'Not set up'], ['link_sent', 'Sign-up link sent'], ['active', 'On (charges automatically)'], ['paused', 'Paused'], ['cancelled', 'Cancelled']];
// The Service menu box on a client's record stays open, and stays put on screen, while services are ticked in it.
const menuBox = { openFor: null, spot: null };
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
// The service menu's current standard price for a service, or null when it is not on the menu
// (or the menu has no price for it). Per-item services count their minimum quantity.
function stdFee(f, menuById) {
 const s = f.billable_item_id && menuById.get(f.billable_item_id);
 if (!s || (!has(s.price_cents) && !has(s.monthly_cents))) return null;
 return { once: has(s.price_cents) ? Number(s.price_cents) * Math.max(1, Number(s.min_quantity) || 1) : null, monthly: has(s.monthly_cents) ? Number(s.monthly_cents) : null, item: s };
}
// The standard price as it is saved on a client's row.
const stdColumns = std => std.once !== null ? { charge: 'own', charge_cents: std.once, charge_period: 'one_time', monthly_charge_cents: std.monthly }
 : { charge: 'own', charge_cents: std.monthly, charge_period: 'monthly', monthly_charge_cents: null };
// What a client gets when a service is added while a promotion is on: its sale price and the promotion it came from, or null.
export function saleColumns(rows, item) {
 const sale = item && saleNow(item, rows[PROMOS], rows[FEATURES]); if (!sale) return null;
 return { ...stdColumns({ once: has(sale.once) ? sale.once * Math.max(1, Number(item.min_quantity) || 1) : null, monthly: sale.monthly }), special_case: false, promotion_id: sale.promo.id };
}
const promoName = (rows, id) => (rows[PROMOS] || []).find(p => p.id === id)?.name || 'Promotion';
const rowPrice = f => [has(f.charge_cents) ? cash(f.charge_cents) + per(f.charge_period) : '', has(f.monthly_charge_cents) ? cash(f.monthly_charge_cents) + '/mo' : ''].filter(Boolean).join(' + ');
// Special case is one switch per client. Off: a menu service bills the menu's current price, so a menu
// change reaches the client. On: a service with a price typed for this client bills that instead.
// Typed prices stay saved while the switch is off. Services not on the menu always bill their own price.
// A price from a promotion (promotion_id) is theirs to keep, with the switch on or off.
const followsMenu = (f, menuById) => !f.promotion_id && !(f.clientSpecial && f.special_case) && !!stdFee(f, menuById);
// The row at what it bills now, and the saved form of a price typed over it. A typed price equal to
// the standard one is saved as standard, so it keeps following the menu.
const billedAs = (f, menuById) => followsMenu(f, menuById) ? { ...f, ...stdColumns(stdFee(f, menuById)) } : f;
function typedPrice(f, menuById, change) {
 const b = billedAs(f, menuById), own = b.charge === 'own', std = stdFee(f, menuById);
 const row = { charge: 'own', charge_cents: own && has(b.charge_cents) ? Number(b.charge_cents) : 0, charge_period: (own && b.charge_period) || 'one_time', monthly_charge_cents: own && has(b.monthly_charge_cents) ? Number(b.monthly_charge_cents) : null, ...change };
 const now = std && stdColumns(std);
 return { ...row, special_case: !!now && Object.keys(now).some(k => row[k] !== now[k]) };
}
// What a service bills, by how it is billed: { once, monthly, yearly }. Lines from before this layout
// that said "covered by the setup/monthly fee" bill nothing on their own.
function ownCharge(f, menuById) {
 const o = { once: 0, monthly: 0, yearly: 0 };
 if (followsMenu(f, menuById)) { const std = stdFee(f, menuById); o.once = std.once || 0; o.monthly = std.monthly || 0; return o; }
 if (f.charge !== 'own') return o;
 if (has(f.charge_cents)) o[f.charge_period === 'monthly' ? 'monthly' : f.charge_period === 'yearly' ? 'yearly' : 'once'] += Number(f.charge_cents);
 if (has(f.monthly_charge_cents)) o.monthly += Number(f.monthly_charge_cents);
 return o;
}
// What a service costs us for this client: { once, monthly, yearly, hours, hoursMonthly, known }. Hours and outside costs
// follow the Service menu until this client has their own. An outside cost typed here replaces the menu's.
function ownCost(f, menuById, wage) {
 const s = (f.billable_item_id && menuById.get(f.billable_item_id)) || {}, qty = Math.max(1, Number(s.min_quantity) || 1);
 const times = v => has(v) ? Number(v) * qty : null;
 const hours = has(f.cost_hours) ? Number(f.cost_hours) : times(s.cost_hours), hoursMonthly = has(f.cost_hours_monthly) ? Number(f.cost_hours_monthly) : has(s.cost_hours_monthly) ? Number(s.cost_hours_monthly) : null;
 const typed = has(f.cost_cents), at = p => f.cost_period === p ? Number(f.cost_cents) : null;
 const c = costOf({ cost_hours: hours, cost_hours_monthly: hoursMonthly, cost_cents: typed ? at('one_time') : times(s.cost_cents), cost_monthly_cents: typed ? at('monthly') : s.cost_monthly_cents }, wage);
 const yearly = typed ? at('yearly') : null;
 return { once: c.once || 0, monthly: c.monthly || 0, yearly: yearly || 0, hours: hours || 0, hoursMonthly: hoursMonthly || 0, known: [c.once, c.monthly, yearly].some(has) };
}
const monthStart = d => new Date(d.getFullYear(), d.getMonth(), 1);
const addMonths = (d, n) => new Date(d.getFullYear(), d.getMonth() + n, 1);
const monthName = d => d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
const asDate = s => s ? new Date(String(s).slice(0, 10) + 'T12:00:00') : null;

// What a row bills now, for pages outside the billing sheet (js/office-rentals.js), so both show the same figure.
export const feesNow = (f, info, menuById) => ownCharge({ ...f, clientSpecial: !!info?.special_case }, menuById);
export function billingData(p, rows) {
 const keys = p.records.map(r => r.key);
 const features = (rows[FEATURES] || []).filter(f => keys.includes(f.profile_key)).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0) || String(a.created_at).localeCompare(String(b.created_at)));
 const info = (rows[BILLING] || []).filter(b => keys.includes(b.profile_key)).sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)))[0] || null;
 const menu = menuItems(rows), menuById = new Map(menu.map(s => [s.id, s])), wage = wageCents(rows);
 const special = !!info?.special_case; features.forEach((f, i) => { features[i] = { ...f, clientSpecial: special }; });
 // Old charge lines that now sit on a service are shown there, not again as their own lines.
 const copied = new Set(features.map(f => f.source_value_item_id).filter(Boolean));
 const charges = (p.valueItems || []).filter(i => !copied.has(i.id));
 const totals = billingTotals(features, charges, menuById, info, wage);
 // Our own sites: the same services and costs, but nobody is billed, so nothing here is owed or earned.
 const ours = p.status === 'brand';
 if (ours) notBilled(totals);
 return { rows, features, info, special: special && !ours, ours, charges, menu, menuById, wage, totals };
}

// Totals: what we charge, what it costs us and the profit, for one-time, monthly, yearly and the first year.
// Every ticked service counts; stopped ones do not. Our cost is our own time at the hourly wage, plus what we pay others.
export function billingTotals(features, charges, menuById = new Map(), info = null, wage = 4500, today = new Date()) {
 const t = { charge: { once: 0, monthly: 0, yearly: 0 }, cost: { once: 0, monthly: 0, yearly: 0 }, std: { once: 0, monthly: 0 }, unknown: 0, unk: { once: 0, monthly: 0, yearly: 0 }, services: 0 };
 for (const i of charges) {
  const c = chargeOf(i, menuById), v = valueOf(i, menuById), k = i.billing === 'monthly' ? 'monthly' : 'once';
  if (has(c)) t.charge[k] += c; t.std[k] += has(v) ? v : has(c) ? c : 0;
  if (has(i.cost_cents)) t.cost[k] += Number(i.cost_cents) * (Number(i.quantity) || 1);
 }
 for (const f of features) {
  if (f.status === 'stopped') continue;
  t.services++;
  const o = ownCharge(f, menuById); for (const k of ['once', 'monthly', 'yearly']) t.charge[k] += o[k];
  const std = stdFee(f, menuById); t.std.once += std ? std.once || 0 : o.once; t.std.monthly += std ? std.monthly || 0 : o.monthly;
  const c = ownCost(f, menuById, wage);
  if (!c.known) { t.unknown++; t.unk[f.cost_period === 'monthly' ? 'monthly' : f.cost_period === 'yearly' ? 'yearly' : 'once']++; continue; }
  for (const k of ['once', 'monthly', 'yearly']) t.cost[k] += c[k];
 }
 // First year: 12 months from when billing started (setup paid, or the first monthly fee), else this month.
 const start = monthStart([asDate(info?.setup_paid_on), asDate(info?.monthly_starts), today].filter(Boolean).sort((a, b) => a - b)[0]);
 const end = addMonths(start, 11), feeStart = info?.monthly_starts ? monthStart(asDate(info.monthly_starts)) : start;
 const billedMonths = Math.max(0, Math.min(12, (end.getFullYear() - feeStart.getFullYear()) * 12 + end.getMonth() - feeStart.getMonth() + 1));
 t.year = { start, end, billedMonths, label: monthName(start) + ' to ' + monthName(end),
  charge: t.charge.once + t.charge.monthly * billedMonths + t.charge.yearly,
  cost: t.cost.once + t.cost.monthly * 12 + t.cost.yearly };
 for (const k of ['once', 'monthly', 'yearly']) t[k + 'Profit'] = t.charge[k] - t.cost[k];
 t.year.profit = t.year.charge - t.year.cost;
 // Kept for the older callers and the all-clients strip.
 t.billOnce = t.charge.once; t.billMonthly = t.charge.monthly; t.costOnce = t.cost.once; t.costMonthly = t.cost.monthly;
 t.giftOnce = Math.max(0, t.std.once - t.charge.once); t.giftMonthly = Math.max(0, t.std.monthly - t.charge.monthly);
 return t;
}

function notBilled(t) {
 for (const k of ['once', 'monthly', 'yearly']) { t.charge[k] = 0; t[k + 'Profit'] = -t.cost[k]; }
 t.year.charge = 0; t.year.profit = -t.year.cost; t.billOnce = 0; t.billMonthly = 0; t.giftOnce = 0; t.giftMonthly = 0;
}

const both = (once, mo) => [once || !mo ? cash(once) + (mo ? ' once' : '') : '', mo ? cash(mo) + '/mo' : ''].filter(Boolean).join(' + ');
const BOTH = 'Setup, then monthly';
const BILLED = [['one_time', 'One time'], ['monthly', 'Monthly'], ['yearly', 'Annually']];
const safeUrl = u => /^https:\/\/[^\s"'<>]+$/.test(String(u || '')) || /^\/office[^\s"'<>]*$/.test(String(u || '')) ? String(u) : '';
const stdPrice = std => [std.once !== null ? cash(std.once) : '', std.monthly !== null ? cash(std.monthly) + '/mo' : ''].filter(Boolean).join(' + ');
const stdBilled = std => std.once === null ? 'Monthly' : std.monthly === null ? 'One time' : BOTH;
function costHtml(f, d, h) {
 const c = ownCost(f, d.menuById, d.wage);
 if (!c.known) return 'Not known';
 const sum = [c.once || !(c.monthly || c.yearly) ? cash(c.once) : '', c.monthly ? cash(c.monthly) + '/mo' : '', c.yearly ? cash(c.yearly) + '/yr' : ''].filter(Boolean).join(' + ');
 const time = [c.hours ? hoursText(c.hours) : '', c.hoursMonthly ? hoursText(c.hoursMonthly) + ' a month' : ''].filter(Boolean).join(', then ');
 return h(sum) + (time ? '<small>' + h(time) + '</small>' : '');
}

// When every task for a service is done, offer to mark it Live. Never set on its own: Live means someone confirmed it.
function liveHint(f, d, h) {
 if (f.status === 'live' || f.status === 'stopped') return '';
 const pr = serviceProgress(d.rows, f);
 if (!pr.total) return '';
 return pr.done === pr.total ? ' <button type="button" class="link bill-golive" data-bill-svc-live="' + h(f.id) + '">All tasks done · Mark live?</button>' : ' <small class="bill-tasks">' + pr.done + '/' + pr.total + ' tasks</small>';
}

function serviceRow(f, d, h) {
 const on = f.status !== 'stopped', url = safeUrl(f.work_url), off = on ? '' : ' disabled';
 const name = url ? '<a href="' + h(url) + '" target="_blank" rel="noopener" class="bill-work">' + h(f.label) + ' ↗</a>' : '<strong>' + h(f.label) + '</strong>';
 const std = stdFee(f, d.menuById);
 const b = billedAs(f, d.menuById), own = b.charge === 'own', amt = own && has(b.charge_cents) ? dollars(b.charge_cents) : own ? '' : '0';
 const period = own && b.charge_period ? b.charge_period : 'one_time', typed = !d.ours && (d.special || !std);
 // A setup price and a monthly price together read "Setup, then monthly", the same with Special case on or off.
 const twoPart = has(b.monthly_charge_cents), offerBoth = twoPart || (std && std.once !== null && std.monthly !== null);
 const billed = twoPart && period === 'one_time' ? 'both' : period, choices = offerBoth ? [['both', BOTH], ...BILLED] : BILLED;
 const field = (attr, value, what, before = '', after = '') => '<span class="bill-money">' + before + '$<input type="text" inputmode="decimal" ' + attr + '="' + h(f.id) + '" value="' + h(value) + '" aria-label="' + h(what + ' ' + f.label) + '"' + off + '>' + after + '</span>';
 const price = field('data-bill-charge', amt, 'What we charge for') + (twoPart ? field('data-bill-charge-mo', dollars(b.monthly_charge_cents), 'Monthly amount for', '+', '/mo') : '');
 // A promotion price, with a way back to the standard one; or the sale on now, for a service not finished yet.
 const sale = on && !d.ours && std && !f.promotion_id && ['to_do', 'planned', 'in_progress'].includes(f.status) && followsMenu(f, d.menuById) ? saleColumns(d.rows, std.item) : null;
 const promo = f.promotion_id && std ? '<s>' + h(stdPrice(std)) + '</s> <strong>' + h(rowPrice(f)) + '</strong><span class="bill-promo">' + h(promoName(d.rows, f.promotion_id)) + '</span>' + (on ? '<button type="button" class="link" data-bill-promo-off="' + h(f.id) + '">Use standard price</button>' : '')
  : sale ? h(stdPrice(std)) + '<button type="button" class="link" data-bill-promo-on="' + h(f.id) + '">Use sale price, ' + h(rowPrice(sale)) + '</button>' : '';
 return '<div class="bill-row bill-svc' + (on ? '' : ' is-stopped') + '" role="row">' +
  '<span role="cell" class="bill-tick"><input type="checkbox" data-bill-svc-toggle="' + h(f.id) + '"' + (on ? ' checked' : '') + ' aria-label="' + h((on ? 'Providing and billing ' : 'Start again: ') + f.label) + '"></span>' +
  '<span role="cell" class="bill-name">' + name + '<span class="bill-meta"><span class="bill-status bill-' + h(f.status) + '">' + h(STATUS_LABEL[f.status] || f.status) + '</span>' + liveHint(f, d, h) +
   ' <button type="button" class="link bill-edit" data-bill-feature-edit="' + h(f.id) + '">Edit</button></span></span>' +
  '<span role="cell" data-l="Our cost" class="bill-cost">' + costHtml(f, d, h) + '</span>' +
  '<span role="cell" data-l="Standard price" class="bill-std">' + (promo ? promo : std ? h(stdPrice(std)) : (d.special || d.ours ? '' : price) + '<small>Not on the menu</small>') + '</span>' +
  (d.special ? '<span role="cell" data-l="Special price" class="bill-charge">' + price + '</span>' : '') +
  '<span role="cell" data-l="Billed">' + (typed ? '<select data-bill-period="' + h(f.id) + '" aria-label="' + h('How ' + f.label + ' is billed') + '"' + off + '>' + choices.map(([v, l]) => '<option value="' + v + '"' + (v === billed ? ' selected' : '') + '>' + l + '</option>').join('') + '</select>' : '<span class="bill-same">' + (d.ours ? 'Not billed' : h(stdBilled(std))) + '</span>') + '</span></div>';
}

function figuresHtml(t, wageText, h) {
 const unk = n => n ? ' <small>before ' + n + ' unknown cost' + (n > 1 ? 's' : '') + '</small>' : '';
 const line = (k, c, o, p, sfx, n) => '<div class="bill-fig-row" role="row"><span role="rowheader">' + k + '</span><span role="cell" data-l="We charge">' + h(c + sfx) + '</span><span role="cell" data-l="Our cost">' + h(o + sfx) + '</span><span role="cell" data-l="Profit" class="' + (p < 0 ? 'bill-neg' : 'bill-pos') + '">' + h(cash(p) + sfx) + unk(n) + '</span></div>';
 const rows = [
  line('One time', cash(t.charge.once), cash(t.cost.once), t.onceProfit, '', t.unk.once),
  line('Monthly', cash(t.charge.monthly), cash(t.cost.monthly), t.monthlyProfit, '/mo', t.unk.monthly),
  ...(t.charge.yearly || t.cost.yearly || t.unk.yearly ? [line('Annually', cash(t.charge.yearly), cash(t.cost.yearly), t.yearlyProfit, '/yr', t.unk.yearly)] : []),
  line('First year', cash(t.year.charge), cash(t.year.cost), t.year.profit, '', t.unknown)
 ].join('');
 const yearNote = 'First year is ' + t.year.label + (t.charge.monthly ? ': the monthly fees for ' + t.year.billedMonths + ' month' + (t.year.billedMonths === 1 ? '' : 's') + ' of it' : '') + (t.charge.once ? ', plus the one-time charges' : '') + (t.charge.yearly ? ' and annual charges' : '') + '. Costs count all 12 months. Our cost includes our own time at ' + wageText + ' an hour.';
 return '<div class="bill-figs" role="table" aria-label="Totals"><div class="bill-fig-row bill-fig-head" role="row"><span></span><span role="columnheader">We charge</span><span role="columnheader">Our cost</span><span role="columnheader">Profit</span></div>' + rows + '</div><p class="tiny muted">' + h(yearNote) + '</p>';
}

export function billingSection(p, rows, h, section) {
 const d = billingData(p, rows), t = d.totals, info = d.info || {};
 const ours = d.ours, atStandard = both(t.std.once, t.std.monthly);
 const autopayOn = info.autopay === 'active';
 const billsNothing = !t.charge.once && !t.charge.monthly && !t.charge.yearly;
 const gift = billsNothing && (t.giftOnce || t.giftMonthly) ? '<p class="bill-warn bill-gift">Free trial. At our standard prices this would be ' + h(both(t.giftOnce, t.giftMonthly)) + '.</p>' : '';

 const active = d.features.filter(f => f.status !== 'stopped').sort((a, b) => (ORDER[a.status] ?? 5) - (ORDER[b.status] ?? 5) || (a.sort_order || 0) - (b.sort_order || 0));
 const stopped = d.features.filter(f => f.status === 'stopped');
 const head = '<div class="bill-row bill-svc bill-head" role="row"><span></span><span role="columnheader">Service</span><span role="columnheader">Our cost<small>our time + what we pay others</small></span><span role="columnheader">Standard price</span>' + (d.special ? '<span role="columnheader">Special price</span>' : '') + '<span role="columnheader">Billed</span></div>';
 const cls = 'bill-table' + (d.special ? '' : ' is-standard');
 // What this client pays in total, right under the list.
 const totals = ours ? '<p class="tiny muted">Our own site, so nobody is billed. At our standard prices this would be ' + h(atStandard) + '.</p>' : '<dl class="bill-totals"><div><dt>Total one-time payment</dt><dd>' + h(cash(t.charge.once)) + '</dd></div><div><dt>Total monthly payment</dt><dd>' + h(cash(t.charge.monthly)) + '/mo</dd></div>' + (t.charge.yearly ? '<div><dt>Total yearly payment</dt><dd>' + h(cash(t.charge.yearly)) + '/yr</dd></div>' : '') + '</dl>';
 const list = active.length ? '<div class="' + cls + '" role="table" aria-label="Services they want">' + head + active.map(f => serviceRow(f, d, h)).join('') + '</div>' + totals
  : '<p class="tiny muted">No services ticked yet. Pick them from the service menu below.</p>';
 const stoppedHtml = stopped.length ? '<details class="bill-fold"><summary>Stopped (' + stopped.length + '): ' + (ours ? '' : 'off the bill, ') + 'kept for the record</summary><div class="' + cls + '" role="table">' + stopped.map(f => serviceRow(f, d, h)).join('') + '</div></details>' : '';
 const using = new Set(active.map(f => f.billable_item_id).filter(Boolean));
 // The whole menu, so it matches the Service menu page. What the client already has stays in place, ticked; unticking it here is the same as unticking it in the list above.
 const offered = d.menu.filter(s => s.active !== false), have = offered.filter(s => using.has(s.id)).length, onRow = id => active.find(f => f.billable_item_id === id);
 const menuHtml = offered.length ? '<details class="bill-fold bill-menu"' + (menuBox.openFor === p.key ? ' open' : '') + '><summary>Service menu (' + offered.length + ')' + (have ? ': ' + have + ' ticked' : '') + '</summary>' + menuGroups(offered).map(([g, items]) =>
  '<p class="bill-menu-g">' + h(g) + '</p><ul class="bill-menu-list">' + items.map(s => using.has(s.id) ? '<li class="is-on" data-menu-item="' + h(s.id) + '"><label><input type="checkbox" checked data-bill-svc-toggle="' + h(onRow(s.id).id) + '"><span>' + h(s.name) + '</span></label><small>' + h(priceText(s)) + '</small></li>' : '<li data-menu-item="' + h(s.id) + '"><label><input type="checkbox" data-bill-svc-add="' + h(s.id) + '"><span>' + h(s.name) + '</span></label><small>' + h(priceText(s)) + '</small></li>').join('') + '</ul>').join('') +
  '<p class="tiny muted">' + (ours ? 'Ticking a service adds it and its tasks, marked not started. It is never billed.' : 'Ticking a service adds it at its standard price, or its sale price while a promotion is on, marked not started. For a different price, tick Special case above the list.') + ' Untick one to take it off; it is kept under Stopped.</p></details>' : '';
 // Charge lines from before services carried their own charges.
 const fees = d.charges.length ? '<h4 class="bill-h">Other charges</h4><ul class="crm-lines bill-charges">' + d.charges.map(i => {
  const c = chargeOf(i, d.menuById), m = i.billing === 'monthly';
  return '<li><span><strong>' + h(i.label) + '</strong><small>' + (m ? 'Monthly' : 'One time') + '</small></span><span class="crm-line-side"><strong>' + h(has(c) ? cash(c) + (m ? '/mo' : '') : 'no price') + '</strong> <button type="button" class="link" data-crm-value-edit="' + h(i.id) + '">Edit</button></span></li>';
 }).join('') + '</ul>' : '';

 const keys = p.records.map(r => r.key), got = (rows.ag_payments || []).filter(x => keys.includes(x.profile_key));
 const fact = (k, v) => v ? '<div><dt>' + h(k) + '</dt><dd>' + h(v) + '</dd></div>' : '';
 const warn = t.charge.monthly && !autopayOn ? '<p class="bill-warn">Auto-pay is not on yet' + (info.monthly_starts ? '. The monthly fee starts ' + h(day(info.monthly_starts)) : '') + '.</p>' : '';
 const infoHtml = warn + (d.info ? '<dl class="crm-facts">' + fact('Bill to', info.bill_to) + fact('Contact', info.contact_name) + fact('Email', info.email) + fact('Phone', info.phone) + fact('Address', info.address) +
  fact('How they pay', label(PAY, info.pay_method)) + fact('Auto-pay', label(AUTOPAY, info.autopay)) + fact('Setup paid', day(info.setup_paid_on)) + fact('Received so far', got.length ? cash(got.reduce((t, x) => t + Number(x.amount_cents), 0)) + ', last on ' + day(got.map(x => x.paid_on).sort().pop()) : '') + fact('Monthly fee starts', day(info.monthly_starts)) +
  fact('Stripe customer', info.stripe_customer_id) + fact('Notes', info.notes) + '</dl>' : '<p class="tiny muted">No billing details yet.</p>') +
  '<div class="crm-actions"><button type="button" class="btn alt small" data-bill-info-edit>' + (d.info ? 'Edit billing details' : '+ Add billing details') + '</button></div>' + (ours ? '' : linkPanel(p, rows, t.charge, h));

 const count = d.charges.length || d.features.length ? both(t.charge.once, t.charge.monthly) + (t.charge.yearly ? ' + ' + cash(t.charge.yearly) + '/yr' : '') : 'nothing yet';
 // Two sections: the services and their prices first, then what it adds up to and how they pay.
 if (ours) return section('services', 'Services we provide', t.services ? t.services + ' service' + (t.services === 1 ? '' : 's') : 'none yet',
  list + stoppedHtml + menuHtml + '<div class="crm-actions"><button type="button" class="btn alt small" data-bill-feature-add>+ Add a service just for this site</button></div>' +
  '<p class="tiny muted">A tick means we do this for the site, and its tasks go on the list above. Nothing here is billed, owed or counted as income. Tap a service name to open the work.</p>', { open: true }, h) +
  section('billing', 'What it costs us', t.services ? both(t.cost.once, t.cost.monthly) + (t.cost.yearly ? ' + ' + cash(t.cost.yearly) + '/yr' : '') : 'nothing ticked yet',
   t.services ? '<dl class="bill-totals"><div><dt>One time</dt><dd>' + h(cash(t.cost.once)) + '</dd></div><div><dt>Monthly</dt><dd>' + h(cash(t.cost.monthly)) + '/mo</dd></div>' + (t.cost.yearly ? '<div><dt>Yearly</dt><dd>' + h(cash(t.cost.yearly)) + '/yr</dd></div>' : '') + '</dl><p class="tiny muted">Our hours at ' + h(cash(d.wage).replace(/\.00$/, '')) + ' an hour, plus what we pay others' + (t.unknown ? ', before ' + h(t.unknown) + ' cost' + (t.unknown > 1 ? 's' : '') + ' we do not know yet' : '') + '.</p>' : '<p class="tiny muted">Tick a service above to see what it costs us. Nobody is billed for our own sites.</p>', {}, h);
 return section('services', 'Services they want', t.services ? t.services + ' service' + (t.services === 1 ? '' : 's') : 'none yet',
  '<div class="bill-svc-head"><label class="bill-special"><input type="checkbox" data-bill-special' + (d.special ? ' checked' : '') + '> Special case</label></div>' + list + stoppedHtml + menuHtml +
  '<div class="crm-actions"><button type="button" class="btn alt small" data-bill-feature-add>+ Add a service just for this client</button></div>' +
  '<p class="tiny muted">A tick means we provide it and it is on their bill. Untick to take it off; it is kept under Stopped. Standard prices come from the Service menu and follow it when it changes. Tick Special case above the list to type prices just for this client; untick it to put them back on standard prices. Typed prices are kept in case you tick it again. Clear a special price to use the standard one. Our cost is our hours at the hourly wage, plus what we pay others. It follows the Service menu; use Edit to change it for this client. It is not what the client pays. Tap a service name to open the work.</p>', { open: true }, h) +
 section('billing', 'Services & billing', count,
  figuresHtml(t, cash(d.wage).replace(/\.00$/, ''), h) + gift +
  fees + (fees ? '<div class="crm-actions"><button type="button" class="btn alt small" data-crm-value-custom>+ Add a charge</button></div>' : '') +
  '<h4 class="bill-h">Billing details</h4>' + infoHtml +
  '<p class="tiny muted">Prices and ticks here never charge anyone. Only a payment link does, once the client uses it. Never type card or bank numbers into The Office.</p>', { open: true }, h);
}

// Totals across every active client, for the CRM list page.
export function allClientsBilling(model, rows, h) {
 const active = model.profiles.filter(p => p.status === 'active');
 const sum = { n: 0, chargeOnce: 0, chargeMonthly: 0, costOnce: 0, costMonthly: 0, yearCharge: 0, yearCost: 0, unknown: 0, monthlyClients: 0, autopay: 0 };
 const lines = [];
 for (const p of active) {
  const d = billingData(p, rows), t = d.totals;
  if (!d.charges.length && !d.features.length) continue;
  sum.n++; sum.chargeOnce += t.charge.once; sum.chargeMonthly += t.charge.monthly; sum.costOnce += t.cost.once; sum.costMonthly += t.cost.monthly;
  sum.yearCharge += t.year.charge; sum.yearCost += t.year.cost; sum.unknown += t.unknown;
  if (t.charge.monthly > 0) { sum.monthlyClients++; if (d.info?.autopay === 'active') sum.autopay++; }
  lines.push({ p, t });
 }
 if (!sum.n) return '';
 lines.sort((a, b) => b.t.year.charge - a.t.year.charge);
 const unk = sum.unknown ? ' (before ' + sum.unknown + ' unknown cost' + (sum.unknown > 1 ? 's' : '') + ')' : '';
 const fig = (k, c, o, sfx = '') => '<div class="bill-fig-row" role="row"><span role="rowheader">' + k + '</span><span role="cell" data-l="We charge">' + h(cash(c) + sfx) + '</span><span role="cell" data-l="Our cost">' + h(cash(o) + sfx) + '</span><span role="cell" data-l="Profit" class="' + (c - o < 0 ? 'bill-neg' : 'bill-pos') + '">' + h(cash(c - o) + sfx) + '</span></div>';
 return '<details class="card bill-all"><summary><strong>Billing across clients</strong> <span class="muted">' + h(sum.n) + ' client' + (sum.n > 1 ? 's' : '') + ' · ' + h(both(sum.chargeOnce, sum.chargeMonthly)) + ' · first-year profit ' + h(cash(sum.yearCharge - sum.yearCost)) + h(unk) + ' · auto-pay ' + h(sum.autopay) + ' of ' + h(sum.monthlyClients) + '</span></summary>' +
  '<div class="bill-figs" role="table"><div class="bill-fig-row bill-fig-head" role="row"><span></span><span role="columnheader">We charge</span><span role="columnheader">Our cost</span><span role="columnheader">Profit</span></div>' +
  fig('One time', sum.chargeOnce, sum.costOnce) + fig('Monthly', sum.chargeMonthly, sum.costMonthly, '/mo') + fig('First year', sum.yearCharge, sum.yearCost) + '</div>' +
  '<ul class="crm-lines">' + lines.map(({ p, t }) => '<li><span><button type="button" class="link" data-crm-open="' + h(p.key) + '"><strong>' + h(p.name) + '</strong></button><small>first year ' + h(cash(t.year.charge)) + ' charged, ' + h(cash(t.year.cost)) + ' cost' + (t.unknown ? ', ' + h(t.unknown) + ' unknown' : '') + '</small></span><span class="crm-line-side"><strong>' + h(both(t.charge.once, t.charge.monthly)) + '</strong></span></li>').join('') + '</ul>' +
  '<p class="tiny muted">Each client\u2019s first year runs 12 months from when their billing started. Our cost includes our own time at the hourly wage set on the Service menu page' + (sum.unknown ? ', before the costs we do not know yet' : '') + '.</p></details>';
}

export function billingWire({ root, supabase, prof, rows, h, notify, reload, formDialog, run }) {
 const d = billingData(prof, rows);
 const box = root.querySelector('.bill-menu');
 if (box) {
  const itemAt = id => [...box.querySelectorAll('[data-menu-item]')].find(li => li.dataset.menuItem === id);
  box.addEventListener('toggle', () => { if (box.isConnected) menuBox.openFor = box.open ? prof.key : null; });
  box.addEventListener('change', e => { const li = e.target.closest('[data-menu-item]'); if (li) menuBox.spot = { id: li.dataset.menuItem, top: li.getBoundingClientRect().top }; }, true);
  // The list above grew or shrank by a row: bring the ticked service back to where it was.
  const li = menuBox.spot && box.open && itemAt(menuBox.spot.id);
  if (li) window.scrollBy(0, li.getBoundingClientRect().top - menuBox.spot.top);
 }
 menuBox.spot = null;
 // New rows hang off the client account when there is one, so they stay put if other records are split off.
 const lead = prof.clients.find(c => c.status === 'active') || prof.clients[0];
 const anchor = lead ? 'ag_clients:' + lead.id : prof.key;
 linkWire({ root, supabase, prof, rows, anchor, billing: d, h, notify, reload, formDialog });
 const money = (v, name) => { if (!v) return { ok: true, cents: null }; const c = toCents(v); if (c === null) { notify('Please enter ' + name + ' as a number, like 12 or 12.50.'); return { ok: false }; } return { ok: true, cents: c }; };
 const normUrl = v => { if (!v) return { ok: true, url: null }; let u = String(v).trim(); if (!/^https?:\/\//i.test(u) && !u.startsWith('/office')) u = 'https://' + u; u = u.replace(/^http:\/\//i, 'https://'); if (!safeUrl(u)) { notify('Please enter a web address, like dpughconcrete.com.'); return { ok: false }; } return { ok: true, url: u }; };
 const featureDialog = f => {
  const isNew = !f; f = f || {};
  const std = isNew ? null : stdFee(f, d.menuById), cur = isNew ? f : billedAs(f, d.menuById), typed = !d.ours && (!std || d.special);
  const item = std?.item, menuHint = v => has(v) ? ' (blank = ' + hoursText(v) + ' from the menu)' : '';
  const hoursOf = k => !item || !has(item[k]) ? null : Number(item[k]) * (k === 'cost_hours' ? Math.max(1, Number(item.min_quantity) || 1) : 1);
  formDialog({ title: isNew ? 'Add a service for ' + prof.name : f.label, submit: isNew ? 'Add' : 'Save', h,
   note: (std ? 'Standard price on the Service menu: ' + stdPrice(std) + '. ' + (typed || d.ours ? '' : 'To type a different price, tick Special case above the list first. ') : '') + (std ? 'Leave the cost fields blank to use the Service menu\u2019s estimate.' : 'Our cost is our hours at the hourly wage, plus what we pay others.'),
   fields: [['label', 'Service', { required: true, value: f.label }], ['status', 'State', { options: STATUS, value: f.status || 'to_do' }],
    ['work_url', 'Where the work is (web address, optional)', { max: 500, value: f.work_url }], ['vendor', 'Who we pay (optional)', { max: 120, value: f.vendor }],
    ['cost_hours', 'Our hours, one time' + menuHint(hoursOf('cost_hours')), { value: String(f.cost_hours ?? '') }], ['cost_hours_monthly', 'Our hours each month' + menuHint(hoursOf('cost_hours_monthly')), { value: String(f.cost_hours_monthly ?? '') }],
    ['cost', 'What we pay others, in dollars' + (std ? ' (blank = the menu\u2019s estimate)' : ''), { value: dollars(f.cost_cents) }], ['cost_period', 'What we pay others is', { options: PERIODS, value: f.cost_period || 'monthly' }], ['cost_note', 'Where the cost comes from (optional)', { max: 600, value: f.cost_note }],
    ...(typed ? [['charge_amt', 'What we charge this client, in dollars (0 for free)', { value: cur.charge === 'own' ? dollars(cur.charge_cents) : '0' }], ['charge_period', 'Billed', { options: BILLED, value: cur.charge === 'own' && cur.charge_period ? cur.charge_period : 'one_time' }],
    ['monthly_amt', 'Plus a monthly amount (optional, for services with a setup and a monthly fee)', { value: dollars(cur.monthly_charge_cents) }]] : []),
    ['notes', 'Note (optional)', { type: 'textarea', max: 1000, value: f.notes }]],
   onSubmit: async v => {
    if (!v.label) return false;
    const cost = money(v.cost, 'our cost'), amt = money(v.charge_amt, 'the charge'), mo = money(v.monthly_amt, 'the monthly amount'), link = normUrl(v.work_url);
    if (!cost.ok || !amt.ok || !mo.ok || !link.ok) return false;
    if (['cost_hours', 'cost_hours_monthly'].some(k => v[k] && toHours(v[k]) === null)) { notify('Please enter hours as a number, like 2 or 1.5.'); return false; }
    const row = { label: String(v.label).slice(0, 200), status: v.status || 'to_do', work_url: link.url, vendor: v.vendor, cost_hours: toHours(v.cost_hours), cost_hours_monthly: toHours(v.cost_hours_monthly), cost_cents: cost.cents, cost_period: v.cost_period || 'monthly', cost_note: v.cost_note, ...(typed ? typedPrice(f, d.menuById, { charge_cents: amt.cents === null ? 0 : amt.cents, charge_period: v.charge_period || 'one_time', monthly_charge_cents: mo.cents }) : {}), notes: v.notes, updated_at: new Date().toISOString() };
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
   notify((c.checked ? f.label + (d.ours ? ' is back on the list, marked not started.' : ' is back on the bill, marked not started.') : f.label + (d.ours ? ' is off the list. It is kept under Stopped.' : ' is off the bill. It is kept under Stopped.')) + extra); await reload();
  } else { c.checked = !c.checked; c.disabled = false; }
 });
 root.querySelectorAll('[data-bill-svc-live]').forEach(b => b.onclick = async () => {
  const f = d.features.find(x => x.id === b.dataset.billSvcLive); if (!f) return;
  b.disabled = true;
  if (await run('Could not save', () => supabase.from(FEATURES).update({ status: 'live', updated_at: new Date().toISOString() }).eq('id', f.id))) { notify(f.label + ' is marked live.'); await reload(); } else b.disabled = false;
 });
 // Special case, one switch per client: on shows the Special price column, off puts every menu service on
 // its standard price. Typed prices are not erased, so a mis-click loses nothing.
 root.querySelector('[data-bill-special]')?.addEventListener('change', async e => {
  const c = e.target, row = { special_case: c.checked, updated_at: new Date().toISOString() };
  c.disabled = true;
  if (await run('Could not save', () => d.info ? supabase.from(BILLING).update(row).eq('profile_key', d.info.profile_key) : supabase.from(BILLING).insert({ profile_key: anchor, ...row }))) {
   notify(c.checked ? 'Special prices are on for ' + prof.name + '.' : prof.name + ' is on standard prices. Tick Special case again to bring the special prices back.'); await reload();
  } else { c.checked = !c.checked; c.disabled = false; }
 });
 root.querySelectorAll('[data-bill-promo-off],[data-bill-promo-on]').forEach(b => b.onclick = async () => {
  const off = b.dataset.billPromoOff, f = d.features.find(x => x.id === (off || b.dataset.billPromoOn)), std = f && stdFee(f, d.menuById); if (!std) return;
  const row = off ? { ...stdColumns(std), special_case: false, promotion_id: null } : saleColumns(rows, std.item);
  if (!row) { notify('That promotion has just ended.'); await reload(); return; }
  b.disabled = true;
  if (await run('Could not save', () => supabase.from(FEATURES).update({ ...row, updated_at: new Date().toISOString() }).eq('id', f.id))) { notify(f.label + (off ? ': standard price, ' + stdPrice(std) + '.' : ': sale price, ' + rowPrice(row) + '. They keep it after the promotion ends.')); await reload(); } else b.disabled = false;
 });
 // The typed price and how it is billed, edited right in the row. Only this client changes, never the menu.
 const savePrice = async (el, f, change, said) => {
  el.disabled = true;
  if (await run('Could not save', () => supabase.from(FEATURES).update({ ...typedPrice(f, d.menuById, change), updated_at: new Date().toISOString() }).eq('id', f.id))) { notify(said); await reload(); }
  else el.disabled = false;
 };
 const wirePrice = (attr, key, col, sfx) => root.querySelectorAll('[' + attr + ']').forEach(inp => inp.onchange = () => {
  const f = d.features.find(x => x.id === inp.dataset[key]); if (!f) return;
  const raw = String(inp.value || '').trim(), std = stdFee(f, d.menuById), c = toCents(raw);
  if (raw && c === null) { notify('Please enter an amount, like 100 or 99.50.'); inp.value = dollars(billedAs(f, d.menuById)[col]); return; }
  if (!raw && std) { // Cleared: back to the standard price, only this part of it when the service has a setup and a monthly price.
   const now = stdColumns(std), one = col === 'monthly_charge_cents' || billedAs(f, d.menuById).charge_period === now.charge_period;
   return savePrice(inp, f, one ? { [col]: now[col] } : { ...now, ...(f.promotion_id ? { promotion_id: null } : {}) }, f.label + ': standard price is ' + stdPrice(std) + '.');
  }
  return savePrice(inp, f, { [col]: raw ? c : col === 'charge_cents' ? 0 : null }, f.label + ': ' + cash(c) + sfx + '.');
 });
 wirePrice('data-bill-charge', 'billCharge', 'charge_cents', '');
 wirePrice('data-bill-charge-mo', 'billChargeMo', 'monthly_charge_cents', '/mo');
 root.querySelectorAll('[data-bill-period]').forEach(sel => sel.onchange = () => {
  const f = d.features.find(x => x.id === sel.dataset.billPeriod); if (!f) return;
  const b = billedAs(f, d.menuById), std = stdFee(f, d.menuById), split = has(b.monthly_charge_cents), to = sel.value;
  // Each price keeps its meaning: a monthly amount stays monthly when a setup price is added or dropped.
  const change = to === 'both' ? (split ? { charge_period: 'one_time' } : b.charge_period === 'monthly' ? { charge_period: 'one_time', charge_cents: 0, monthly_charge_cents: Number(b.charge_cents) || 0 } : { charge_period: 'one_time', monthly_charge_cents: std?.monthly ?? 0 })
   : to === 'monthly' && split ? { charge_period: 'monthly', charge_cents: Number(b.monthly_charge_cents), monthly_charge_cents: null } : { charge_period: to, monthly_charge_cents: null };
  savePrice(sel, f, change, f.label + ' is billed: ' + (to === 'both' ? BOTH : label(BILLED, to)).toLowerCase() + '.');
 });
 // This month's tasks for running monthly services.
 monthlyTasks({ supabase, rows, features: d.features, clientId, info: d.info, userId: null }).then(n => { if (n) { notify(n + ' task' + (n === 1 ? '' : 's') + ' for this month added to the task list.'); reload(); } });
 // Tick a service from the menu: billed at the menu's standard price.
 root.querySelectorAll('[data-bill-svc-add]').forEach(c => c.onchange = async () => {
  if (!c.checked) return;
  const s = d.menuById.get(c.dataset.billSvcAdd); if (!s) return;
  c.disabled = true;
  const once = has(s.price_cents) ? Number(s.price_cents) : null, mo = has(s.monthly_cents) ? Number(s.monthly_cents) : null;
  const std = stdFee({ billable_item_id: s.id }, d.menuById), sale = d.ours ? null : saleColumns(rows, s);
  const site = (prof.websites || []).find(Boolean);
  const url = site && /website|hosting|demo/i.test(s.name) ? normUrl(site).url : null;
  const old = d.features.find(f => f.status === 'stopped' && f.billable_item_id === s.id);
  let feature = null;
  if (old) { if (await run('Could not add', () => supabase.from(FEATURES).update({ status: 'to_do', updated_at: new Date().toISOString() }).eq('id', old.id))) feature = { ...old, status: 'to_do' }; }
  else {
   const res = await supabase.from(FEATURES).insert({ profile_key: anchor, label: s.name, status: 'to_do', billable_item_id: s.id, work_url: url,
    cost_period: has(s.price_cents) || !has(s.monthly_cents) ? 'one_time' : 'monthly',
    ...(sale || (std ? stdColumns(std) : { charge: 'own', charge_cents: 0, charge_period: 'one_time' })), sort_order: Math.max(0, ...d.features.map(x => x.sort_order || 0)) + 1 }).select().single();
   if (res?.error) notify('Could not add: ' + res.error.message); else feature = res.data;
  }
  if (feature) { const extra = await syncTasks(feature, true); notify(d.ours ? s.name + ' added. Our own site, so it is not billed.' + extra : feature.promotion_id ? s.name + ' added at its promotion price, ' + rowPrice(feature) + ' (' + promoName(rows, feature.promotion_id) + '). They keep it after the promotion ends.' + extra : s.name + (d.special && feature.special_case ? ' is back, at its special price for this client.' : ' added at ' + (std ? 'the standard price, ' + stdPrice(std) : '$0') + '. ' + (d.special ? 'Type a special price in its row if it differs.' : 'For a different price, tick Special case above the list.')) + extra); await reload(); }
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
