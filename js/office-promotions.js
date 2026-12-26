// Promotions: sale prices that start and end by themselves, on the website and in the CRM.
// Each one says what is on sale, the deal, when it runs and, if wanted, how many clients can have it.
// The rules are in js/promo-price.js. Nothing here charges anyone, and clients who already bought keep their price.
import { menuItems, menuGroups, priceText, cash, toCents, dollars } from '/js/office-services.js';
import { PROMOS, promoState, promoClients, saleFor, covers } from '/js/promo-price.js';

const DEALS = [['set_price', 'Set a sale price ($)'], ['amount_off', 'Dollars off ($)'], ['percent_off', 'Percent off (%)']];
const PARTS = [['once', 'One-time price'], ['monthly', 'Monthly price'], ['both', 'Both prices']];
const ENDS = [['days', 'After a number of days'], ['date', 'On a date and time'], ['never', 'No end date']];
const GROUPS = [['running', 'On now'], ['full', 'All spots taken'], ['scheduled', 'Coming up'], ['off', 'Switched off'], ['ended', 'Ended']];
const has = v => v !== null && v !== undefined;
const DAY = 86400000;
const when = s => new Date(s).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
// A date for <input type="datetime-local">, in this computer's own time zone.
const local = d => { const x = new Date(d); return new Date(x - x.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
const onMenu = rows => menuItems(rows, { includeOff: false });
const FREE = s => !Number(s.price_cents) && !Number(s.monthly_cents);
const priceOf = (s, sale) => priceText({ ...s, price_cents: sale.once, monthly_cents: sale.monthly });

export function dealText(p) {
 const part = p.applies_to === 'monthly' ? ' the monthly price' : p.applies_to === 'both' ? ' one-time and monthly prices' : ' the one-time price';
 if (p.deal === 'set_price') return cash(p.value_cents) + (p.applies_to === 'monthly' ? ' a month' : ' one time');
 return (p.deal === 'percent_off' ? Number(p.value_percent) + '%' : cash(p.value_cents)) + ' off' + part;
}
const timeText = (p, state) => state === 'scheduled' ? 'Starts ' + when(p.starts_at) + (p.ends_at ? ', ends ' + when(p.ends_at) : ', no end date')
 : state === 'ended' ? 'Ended ' + when(p.ends_at) : p.ends_at ? 'Ends ' + when(p.ends_at) : 'No end date';

export function promotionsPage({ rows, escape: h }) {
 const head = '<div class="section-head"><div><p class="eyebrow">AI Gents</p><h2>Promotions</h2><p class="muted">Sale prices that start and end by themselves, on the website and in the CRM.</p></div>';
 if (rows.__missing?.includes(PROMOS)) return '<div class="crm">' + head + '</div><section class="card"><p class="muted">This page is built but not switched on yet. Its database table still has to be added.</p></section></div>';
 const items = onMenu(rows), features = rows.ag_crm_features || [], promos = rows[PROMOS] || [];
 const card = p => {
  const state = promoState(p, features), used = promoClients(p, features), sales = items.filter(s => covers(p, s)).map(s => [s, saleFor(s, p)]).filter(x => x[1]);
  const line = ([s, sale]) => '<li><span>' + h(s.name) + '</span><span class="crm-line-side"><s>' + h(priceText(s)) + '</s> <strong>' + h(priceOf(s, sale)) + '</strong></span></li>';
  const list = '<ul class="crm-lines">' + sales.map(line).join('') + '</ul>';
  return '<section class="card promo-card promo-is-' + state + '"><div class="promo-top"><div><h3>' + h(p.name) + '</h3><p>' + h(dealText(p) + (p.all_services ? ', every service' : '')) + '</p></div><div class="crm-actions">' +
   '<button type="button" class="btn alt small" data-promo-edit="' + h(p.id) + '">Edit</button>' +
   (state === 'running' || state === 'full' ? '<button type="button" class="btn alt small" data-promo-end="' + h(p.id) + '">End now</button>' : state === 'scheduled' ? '<button type="button" class="btn alt small" data-promo-switch="' + h(p.id) + '">Switch off</button>' : state === 'off' ? '<button type="button" class="btn small" data-promo-switch="' + h(p.id) + '">Switch on</button>' : '') +
   '<button type="button" class="link" data-promo-copy="' + h(p.id) + '">Copy</button></div></div>' +
   '<p class="promo-facts">' + [timeText(p, state), has(p.max_clients) ? used + ' of ' + p.max_clients + ' spots used' : used + (used === 1 ? ' client' : ' clients') + ' so far', p.show_banner ? 'Banner on the website' : 'No banner'].map(x => '<span>' + h(x) + '</span>').join('') + '</p>' +
   (has(p.max_clients) ? '<progress max="' + h(p.max_clients) + '" value="' + h(Math.min(used, p.max_clients)) + '" aria-label="Spots used"></progress>' : '') +
   (sales.length > 4 ? '<details><summary>' + sales.length + ' services on sale</summary>' + list + '</details>' : sales.length ? list : '<p class="tiny muted">None of its services is cheaper than its regular price now.</p>') + '</section>';
 };
 const by = new Map(GROUPS.map(([k]) => [k, []])); for (const p of promos) by.get(promoState(p, features)).push(p);
 return '<div class="crm promos">' + head + '<div class="crm-actions"><button type="button" class="btn small" data-promo-add>+ New promotion</button></div></div>' +
  (promos.length ? GROUPS.filter(([k]) => by.get(k).length).map(([k, l]) => '<h3 class="promo-group">' + h(l) + '</h3>' + by.get(k).map(card).join('')).join('') : '<section class="card"><p class="muted">No promotions yet. Add one and choose when it starts and ends.</p></section>') +
  '<p class="tiny muted">A spot is used when you tick the service on a client\u2019s profile during the promotion, or when someone buys it on the website. Unticking it gives the spot back. If two promotions cover the same service, the client gets the cheaper one, never both added together. Regular prices are set on the <button type="button" class="link" data-view="services">Service menu</button>.</p></div>';
}

function promoDialog({ supabase, rows, h, notify, reload, promo = null, copy = false }) {
 const items = onMenu(rows).filter(s => !FREE(s)), features = rows.ag_crm_features || [], isNew = !promo || copy;
 const p = promo || { deal: 'set_price', applies_to: 'once', item_ids: [], show_banner: true, show_countdown: true, show_spots: true };
 const start = isNew ? new Date() : new Date(p.starts_at), len = p.ends_at ? (new Date(p.ends_at) - new Date(p.starts_at)) / DAY : null;
 const endMode = !promo ? 'days' : !p.ends_at ? 'never' : copy ? 'days' : 'date', days = len && copy ? Math.max(1, Math.round(len)) : 7;
 const opts = (list, v) => list.map(([k, l]) => '<option value="' + k + '"' + (k === v ? ' selected' : '') + '>' + h(l) + '</option>').join('');
 const check = (name, text, on) => '<label class="svc-switch"><input type="checkbox" name="' + name + '"' + (on ? ' checked' : '') + '> ' + text + '</label>';
 const el = document.createElement('div'); el.className = 'dialog';
 el.innerHTML = '<div class="dialog-card svc-dialog promo-dialog" role="dialog" aria-modal="true" aria-labelledby="promo-title"><h2 id="promo-title">' + (isNew ? 'New promotion' : 'Edit promotion') + '</h2><form novalidate>' +
  '<label class="form-field svc-wide">Name (visitors see it in the banner unless you type banner words below)<input name="name" maxlength="120" value="' + h(copy ? p.name + ' (copy)' : p.name || '') + '" placeholder="Kick-Start launch offer"></label>' +
  '<fieldset><legend>What is on sale</legend>' + check('all_services', 'Every service', p.all_services) +
   '<div data-pick><input type="search" placeholder="Find a service" aria-label="Find a service" data-find><div class="promo-pick">' + menuGroups(items).map(([g, list]) => '<div data-g><p class="bill-menu-g">' + h(g) + '</p>' + list.map(s => '<label class="promo-item"><input type="checkbox" name="item" value="' + h(s.id) + '"' + ((p.item_ids || []).includes(s.id) ? ' checked' : '') + '><span>' + h(s.name) + '</span><small>' + h(priceText(s)) + '</small></label>').join('') + '</div>').join('') + '</div></div></fieldset>' +
  '<fieldset><legend>The deal</legend><div class="svc-cost-grid"><label class="form-field">Kind of deal<select name="deal">' + opts(DEALS, p.deal) + '</select></label>' +
   '<label class="form-field"><span data-value-label>Sale price in dollars</span><input name="value" inputmode="decimal" value="' + h(p.deal === 'percent_off' ? Number(p.value_percent) : dollars(p.value_cents)) + '"></label>' +
   '<label class="form-field">Which price it changes<select name="applies_to">' + opts(PARTS, p.applies_to) + '</select></label></div>' +
   '<p class="tiny muted" data-monthly hidden>Clients who sign up during the promotion keep the lower monthly price for as long as they stay.</p></fieldset>' +
  '<fieldset><legend>When it runs</legend><div class="svc-cost-grid"><label class="form-field">Starts<input type="datetime-local" name="starts" value="' + local(start) + '"></label>' +
   '<label class="form-field">Ends<select name="end_mode">' + opts(ENDS, endMode) + '</select></label>' +
   '<label class="form-field" data-end="days">Number of days<input type="number" name="days" min="1" max="3650" step="1" value="' + days + '"></label>' +
   '<label class="form-field" data-end="date">End date and time<input type="datetime-local" name="ends" value="' + local(p.ends_at && !copy ? p.ends_at : start.getTime() + 7 * DAY) + '"></label></div></fieldset>' +
  '<fieldset><legend>How many clients</legend><label class="form-field">Stop after this many clients (blank for no limit)<input type="number" name="max_clients" min="1" max="100000" step="1" value="' + h(p.max_clients ?? '') + '"></label></fieldset>' +
  '<fieldset><legend>On the website</legend><div class="promo-checks">' + check('show_banner', 'Show a banner at the top of every page', p.show_banner) + check('show_countdown', 'Count down to the end in the banner', p.show_countdown) + check('show_spots', 'Show how many spots are left', p.show_spots) + '</div>' +
   '<label class="form-field">Banner words (optional)<input name="headline" maxlength="160" value="' + h(p.headline || '') + '" placeholder="Google Review Kick-Start is $299 for our first 10 clients"></label></fieldset>' +
  '<div class="promo-preview svc-wide" aria-live="polite" data-preview></div>' +
  '<div class="dialog-buttons">' + (!isNew && !features.some(f => f.promotion_id === p.id) ? '<button type="button" class="btn alt danger" data-delete>Delete</button>' : '') + '<button type="button" class="btn alt" data-cancel>Cancel</button><button type="submit" class="btn">' + (isNew ? 'Save and switch on' : 'Save') + '</button></div></form></div>';
 document.body.appendChild(el);
 const form = el.querySelector('form'), f = form.elements, close = () => el.remove();
 el.querySelector('[data-cancel]').onclick = close; el.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });

 // The promotion as typed, or { error }.
 const read = () => {
  const deal = f.deal.value, all = f.all_services.checked, ids = [...form.querySelectorAll('[name=item]:checked')].map(x => x.value), raw = f.value.value.trim();
  if (!all && !ids.length) return { error: 'Choose at least one service.' };
  const pct = Number(raw.replace('%', '')), cents = toCents(raw);
  if (deal === 'percent_off' ? !raw || !(pct > 0 && pct <= 100) : cents === null || (deal === 'amount_off' && !cents)) return { error: deal === 'percent_off' ? 'Type a percent from 1 to 100.' : 'Type the amount in dollars, like 299.' };
  // An unchanged start keeps its exact time; the box only shows minutes.
  const s = !isNew && f.starts.value === local(start) ? start : new Date(f.starts.value); if (isNaN(s)) return { error: 'Choose when it starts.' };
  let end = null;
  if (f.end_mode.value === 'days') { const n = Number(f.days.value); if (!Number.isInteger(n) || n < 1 || n > 3650) return { error: 'Type the number of days, like 7.' }; end = new Date(s); end.setDate(end.getDate() + n); }
  if (f.end_mode.value === 'date') { end = !isNew && p.ends_at && f.ends.value === local(p.ends_at) ? new Date(p.ends_at) : new Date(f.ends.value); if (isNaN(end)) return { error: 'Choose when it ends.' }; if (end <= s) return { error: 'The end has to be after the start.' }; }
  const lim = f.max_clients.value.trim(), max = lim ? Number(lim) : null; if (f.max_clients.validity.badInput || (lim && (!Number.isInteger(max) || max < 1 || max > 100000))) return { error: 'Type the number of clients as a whole number, like 10.' };
  const row = { name: f.name.value.trim(), all_services: all, item_ids: all ? [] : ids, deal, value_cents: deal === 'percent_off' ? null : cents, value_percent: deal === 'percent_off' ? Math.round(pct * 100) / 100 : null, applies_to: f.applies_to.value,
   starts_at: s.toISOString(), ends_at: end ? end.toISOString() : null, max_clients: max, headline: f.headline.value.trim() || null, show_banner: f.show_banner.checked, show_countdown: f.show_countdown.checked, show_spots: f.show_spots.checked };
  const chosen = items.filter(x => covers(row, x)), sales = chosen.map(x => [x, saleFor(x, row)]);
  if (!sales.some(x => x[1])) return { error: 'This deal does not lower the price of what you chose. Check the amount and which price it changes.' };
  return { row, sales };
 };
 const paint = () => {
  const deal = f.deal.value; el.querySelector('[data-value-label]').textContent = deal === 'percent_off' ? 'Percent off' : deal === 'amount_off' ? 'Dollars off' : 'Sale price in dollars';
  const both = f.applies_to.querySelector('[value=both]'); both.disabled = deal === 'set_price'; if (both.disabled && f.applies_to.value === 'both') f.applies_to.value = 'once';
  el.querySelector('[data-monthly]').hidden = f.applies_to.value === 'once';
  el.querySelector('[data-pick]').hidden = f.all_services.checked;
  el.querySelectorAll('[data-end]').forEach(x => { x.hidden = x.dataset.end !== f.end_mode.value; });
  const r = read(), box = el.querySelector('[data-preview]');
  if (r.error) { box.innerHTML = '<p class="muted">' + h(r.error) + '</p>'; return; }
  const good = r.sales.filter(x => x[1]), not = r.sales.length - good.length, p2 = r.row, starts = new Date(p2.starts_at) > Date.now() ? 'From ' + when(p2.starts_at) : 'Now';
  box.innerHTML = '<p><strong>' + h(starts + (p2.ends_at ? ' until ' + when(p2.ends_at) : ', until you end it') + (p2.max_clients ? ', for the first ' + p2.max_clients + ' client' + (p2.max_clients === 1 ? '' : 's') : '')) + '</strong></p><ul class="crm-lines">' +
   good.slice(0, 5).map(([s, sale]) => '<li><span>' + h(s.name) + '</span><span class="crm-line-side"><s>' + h(priceText(s)) + '</s> <strong>' + h(priceOf(s, sale)) + '</strong></span></li>').join('') + '</ul>' +
   (good.length > 5 ? '<p class="tiny muted">and ' + (good.length - 5) + ' more</p>' : '') + (not ? '<p class="tiny muted">' + not + ' of the chosen services would not change price.</p>' : '');
 };
 form.addEventListener('input', paint); form.addEventListener('change', paint);
 el.querySelector('[data-find]').addEventListener('input', e => { const q = e.target.value.trim().toLowerCase(); el.querySelectorAll('[data-g]').forEach(g => { let any = false; g.querySelectorAll('.promo-item').forEach(x => { x.hidden = !!q && !x.textContent.toLowerCase().includes(q); any ||= !x.hidden; }); g.hidden = !any; }); });
 paint(); f.name.focus();
 const problem = text => { let n = el.querySelector('.promo-error'); if (!n) { n = document.createElement('p'); n.className = 'promo-error error'; n.setAttribute('role', 'alert'); el.querySelector('.dialog-buttons').before(n); } n.textContent = text; };
 el.querySelector('[data-delete]')?.addEventListener('click', async () => {
  if (!confirm('Delete "' + p.name + '"? Nobody has bought under it.')) return;
  const res = await supabase.from(PROMOS).delete().eq('id', p.id); if (res?.error) return problem('Could not delete: ' + res.error.message);
  close(); notify('Deleted.'); await reload();
 });
 form.onsubmit = async e => {
  e.preventDefault(); if (!f.name.value.trim()) { f.name.focus(); return problem('Give the promotion a name.'); }
  const r = read(); if (r.error) return problem(r.error);
  const b = form.querySelector('[type=submit]'); b.disabled = true;
  const row = { ...r.row, updated_at: new Date().toISOString() };
  const res = isNew ? await supabase.from(PROMOS).insert({ ...row, enabled: true }) : await supabase.from(PROMOS).update(row).eq('id', p.id);
  if (res?.error) { b.disabled = false; return problem('Could not save: ' + res.error.message); }
  close(); notify(row.name + (isNew ? new Date(row.starts_at) > Date.now() ? ' is set to start ' + when(row.starts_at) + '.' : ' is on.' : ' is saved.')); await reload();
 };
}

let again = 0;
export function promotionsWire({ root, supabase, rows, escape: h, notify, reload }) {
 const find = id => (rows[PROMOS] || []).find(p => p.id === id), ctx = { supabase, rows, h, notify, reload };
 const save = async (p, change, said) => { const res = await supabase.from(PROMOS).update({ ...change, updated_at: new Date().toISOString() }).eq('id', p.id); if (res?.error) notify('Could not save: ' + res.error.message); else { notify(said); await reload(); } };
 root.querySelector('[data-promo-add]')?.addEventListener('click', () => promoDialog(ctx));
 root.querySelectorAll('[data-promo-edit]').forEach(b => b.onclick = () => promoDialog({ ...ctx, promo: find(b.dataset.promoEdit) }));
 root.querySelectorAll('[data-promo-copy]').forEach(b => b.onclick = () => promoDialog({ ...ctx, promo: find(b.dataset.promoCopy), copy: true }));
 root.querySelectorAll('[data-promo-end]').forEach(b => b.onclick = () => { const p = find(b.dataset.promoEnd); if (confirm('End "' + p.name + '" now? The website goes back to regular prices. Clients who already bought keep their price.')) save(p, { ends_at: new Date().toISOString() }, p.name + ' has ended.'); });
 root.querySelectorAll('[data-promo-switch]').forEach(b => b.onclick = () => { const p = find(b.dataset.promoSwitch); save(p, { enabled: !p.enabled }, p.name + (p.enabled ? ' is switched off.' : ' is switched on.')); });
 // Redraw when one starts or ends while this page is open.
 clearTimeout(again); const next = Math.min(...(rows[PROMOS] || []).flatMap(p => [p.starts_at, p.ends_at]).filter(Boolean).map(t => new Date(t) - Date.now()).filter(ms => ms > 0));
 if (next < DAY) again = setTimeout(() => { if (root.querySelector('.promos') && !document.querySelector('.dialog')) reload(); }, next + 500);
}
