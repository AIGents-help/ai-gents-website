// The two rental lines, each with its own page in the Office menu.
//  * Digital Properties: lead sites AI Gents owns (ag_lead_sites). One contractor rents a site and gets its leads.
//  * Off the Rack: which client uses which template, and what they pay.
// Who rents and what they pay is a service line on the client's own profile (ag_crm_features), so the rent and
// fees here are the same figures as on their Services & billing sheet. Leads are counted from saved website
// requests. Nothing here charges anyone. Staff only.
import { buildProfiles, crmSetOpen } from '/js/office-crm.js';
import { feesNow, saleColumns } from '/js/office-crm-billing.js';
import { priceText, toCents, dollars } from '/js/office-services.js';
import { tasksOnTick, tasksOnUntick } from '/js/office-service-tasks.js';

export const SITES = 'ag_lead_sites', ORDERS = 'ag_template_orders';
const FEATURES = 'ag_crm_features';
// Fixed ids of the two entries on the Service menu (see supabase/migrations/20261225080000_ag_rentals.sql).
export const OFF_THE_RACK = '0ff7e4ac-0000-4000-8000-000000000099', TAILORED = '0ff7e4ac-0000-4000-8000-000000000299';
export const TEMPLATES = [['auto', 'Auto repair'], ['home', 'Home services'], ['salon', 'Hair salon'], ['lawn', 'Landscaping'],
 ['stamp-and-pour', 'Concrete (Stamp & Pour)'], ['tap-and-flame', 'Plumbing and heating (Tap & Flame)'], ['mow-and-mulch', 'Lawn care and landscaping (Mow & Mulch)'], ['brake-and-tread', 'Auto repair (Brake & Tread)'], ['comb-and-gloss', 'Hair salon (Comb & Gloss)']];
// These five started as lead sites and became templates on Dec 27, 2026 (Tony). Their web addresses show the design.
const TEMPLATE_SITES = { 'stamp-and-pour': 'stampandpour.com', 'tap-and-flame': 'tapandflame.com', 'mow-and-mulch': 'mowandmulch.com', 'brake-and-tread': 'brakeandtread.com', 'comb-and-gloss': 'combandgloss.com' };
const templateUrl = k => TEMPLATE_SITES[k] ? 'https://' + TEMPLATE_SITES[k] : '/templates/demo?t=' + k;
// Tony, Dec 26, 2026: what AI Gents owns shows as AIGP. A lead site gets it once it is online (saved as 'live').
const AIGP = 'AIGP (AI Gents Property)';
const aigp = '<abbr class="crm-pill rent-aigp" title="AI Gents Property">AIGP</abbr>';
const SITE_STATUS = [['building', 'Being built'], ['live', AIGP], ['paused', 'Paused']];
const STATE = [['to_do', 'Not started'], ['in_progress', 'In progress'], ['live', 'Live'], ['planned', 'Planned'], ['unconfirmed', 'Not checked yet'], ['stopped', 'Stopped']];
const label = (list, v) => (list.find(x => x[0] === v) || [v, v || ''])[1];
const has = v => v !== null && v !== undefined;
const cash = c => { const n = Number(c) || 0; return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'usd', minimumFractionDigits: n % 100 ? 2 : 0, maximumFractionDigits: 2 }).format(n / 100); };
const day = s => s ? new Date(s).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
const plural = (n, one, many = one + 's') => n + ' ' + (n === 1 ? one : many);
const running = f => f.status !== 'stopped';

// "[Town] Media" lines from a request's message.
const field = (message, name) => { const m = String(message || '').match(new RegExp('^\\[' + name + '\\] (.+)$', 'm')); return m ? m[1].trim() : ''; };
const isTest = r => /^test\b/i.test(String(r.first_name || '').trim()) || /^test\b/i.test(field(r.message, 'Name'));
export function leadsFor(site, rows) {
 const want = String(site.lead_source || '').toLowerCase();
 return (rows.inquiries || []).filter(r => String(r.source || '').toLowerCase() === want && !isTest(r)).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
}
const people = (rows, staffEmail) => {
 const m = buildProfiles(rows, { staffEmail });
 const of = f => m.profileOf.get(f.profile_key) || null;
 const menu = new Map((rows.ag_billable_items || []).map(s => [s.id, s]));
 const info = f => { const p = of(f), keys = p ? p.records.map(r => r.key) : [f.profile_key]; return (rows.ag_crm_billing || []).filter(b => keys.includes(b.profile_key)).sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)))[0] || null; };
 return { ...m, menu, of, info, fees: f => feesNow(f, info(f), menu) }; };
const anchorOf = p => { const c = p.clients.find(x => x.status === 'active') || p.clients[0]; return { key: c ? 'ag_clients:' + c.id : p.key, clientId: c ? c.id : null }; };
const choices = model => model.profiles.filter(p => !['internal', 'brand'].includes(p.status)).sort((a, b) => a.name.localeCompare(b.name)).map(p => [p.key, p.name + (p.status === 'prospect' ? ' (prospect)' : '')]);

const off = (title, h) => '<div class="crm rent"><div class="section-head"><div><p class="eyebrow">AI Gents</p><h2>' + h(title) + '</h2></div></div><section class="card"><p class="muted">This page is built but not switched on yet. Its database tables still have to be added.</p></section></div>';
const cell = (name, html, cls = '') => '<span role="cell" data-l="' + name + '"' + (cls ? ' class="' + cls + '"' : '') + '>' + html + '</span>';
const openClient = (f, m, h) => { const p = m.of(f); return p ? '<button type="button" class="link" data-view="crm" data-rent-client="' + h(p.key) + '">' + h(p.name) + '</button>' : '<span class="muted">Client not found</span>'; };

// ---------- Digital Properties ----------
export function leadSitesPage({ rows, escape: h, staffEmail }) {
 if (rows.__missing?.includes(SITES)) return off('Digital Properties', h);
 const m = people(rows, staffEmail), rentedNow = s => (rows[FEATURES] || []).some(x => x.lead_site_id === s.id && running(x));
 const sites = (rows[SITES] || []).filter(s => rentedNow(s) || !Object.values(TEMPLATE_SITES).includes(s.domain)).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)) || a.name.localeCompare(b.name));
 let rented = 0, rent = 0, web = 0, all = 0;
 const lines = sites.map(s => {
  const f = (rows[FEATURES] || []).find(x => x.lead_site_id === s.id && running(x)), leads = leadsFor(s, rows);
  const fees = f ? m.fees(f) : null; if (f) { rented++; rent += fees.monthly; } web += Number(s.domain_cost_cents) || 0; all += leads.length;
  const name = s.domain && s.status === 'live' ? '<a class="bill-work" href="https://' + h(s.domain) + '" target="_blank" rel="noopener">' + h(s.name) + ' ↗</a>' : '<strong>' + h(s.name) + '</strong>';
  const list = leads.length ? '<details class="rent-leads"><summary>' + plural(leads.length, 'lead') + ', newest ' + h(day(leads[0].created_at)) + '</summary><ul class="crm-lines">' + leads.slice(0, 50).map(r =>
   '<li><span><strong>' + h(field(r.message, 'Name') || r.first_name || 'No name') + '</strong><small>' + h([field(r.message, 'Project') || r.industry, field(r.message, 'Town')].filter(Boolean).join(' · ')) + '</small></span><span class="crm-line-side">' + h([field(r.message, 'Phone'), day(r.created_at)].filter(Boolean).join(' · ')) + '</span></li>').join('') + '</ul></details>' : '';
  return '<div class="rent-item"><div class="rent-row rent-sites" role="row">' +
   '<span role="cell" class="rent-name">' + name + '<small>' + h([s.trade, s.domain, s.notes].filter(Boolean).join(' · ')) + '</small></span>' +
   cell('Area', s.area ? h(s.area) : '<span class="muted">Not set</span>') +
   cell('Status', s.status === 'live' ? aigp : h(label(SITE_STATUS, s.status))) +
   cell('Contractor', f ? openClient(f, m, h) + ' <button type="button" class="link rent-quiet" data-rent-contractor="' + h(s.id) + '">Change</button>' : '<button type="button" class="link" data-rent-contractor="' + h(s.id) + '">+ Set contractor</button>') +
   cell('Rent', f ? h(cash(fees.monthly)) + '/mo' : '<span class="muted">None yet</span>') +
   cell('Leads', String(leads.length)) +
   cell('Web address', has(s.domain_cost_cents) ? h(cash(s.domain_cost_cents)) + '/yr' : '<span class="muted">' + (s.domain ? 'Not known' : 'Not bought') + '</span>') +
   '<span role="cell"><button type="button" class="link" data-rent-site="' + h(s.id) + '">Edit</button></span></div>' + list + '</div>';
 }).join('');
 const head = '<div class="rent-row rent-sites rent-head" role="row">' + ['Site', 'Area', 'Status', 'Contractor', 'Rent', 'Leads', 'Web address', ''].map(x => '<span role="columnheader">' + x + '</span>').join('') + '</div>';
 return '<div class="crm rent"><div class="section-head"><div><p class="eyebrow">AI Gents</p><h2>Digital Properties</h2><p class="muted">Lead sites we own. One contractor rents each site and gets its leads. AIGP means AI Gents Property.</p></div><div class="crm-actions"><button type="button" class="btn small" data-rent-site="">+ Add a site</button></div></div>' +
  '<p class="rent-sum">' + [plural(sites.length, 'site'), rented + ' rented', cash(rent) + ' a month in rent', plural(all, 'lead') + ' received', cash(web) + ' a year in web addresses'].map(h).join('<i> · </i>') + '</p>' +
  '<section class="card">' + (sites.length ? '<div class="rent-table" role="table" aria-label="Lead sites">' + head + lines + '</div>' : '<p class="muted">No lead sites right now. The five trade sites are templates now, under <button type="button" class="link" data-view="offtherack">Off the Rack</button>.</p>') + '</section>' +
  '<p class="tiny muted">Test requests are left out of the lead count. The rent is on the contractor\u2019s Services &amp; billing sheet.</p></div>';
}

// ---------- Off the Rack ----------
const isTemplateLine = f => !!f.template_key || [OFF_THE_RACK, TAILORED].includes(f.billable_item_id);
export function offTheRackPage({ rows, escape: h, staffEmail }) {
 if (rows.__missing?.includes(ORDERS)) return off('Off the Rack', h);
 const m = people(rows, staffEmail), menu = m.menu;
 const lines = (rows[FEATURES] || []).filter(isTemplateLine).sort((a, b) => (a.status === 'stopped') - (b.status === 'stopped') || String(b.created_at).localeCompare(String(a.created_at)));
 const on = lines.filter(running), monthly = on.reduce((t, f) => t + m.fees(f).monthly, 0);
 const row = f => { const fees = m.fees(f), url = /^https:\/\/[^\s"'<>]+$/.test(f.work_url || '') ? f.work_url : '';
  return '<div class="rent-item"><div class="rent-row rent-tpl' + (running(f) ? '' : ' is-stopped') + '" role="row"><span role="cell" class="rent-name">' + openClient(f, m, h) + (url ? '<small><a href="' + h(url) + '" target="_blank" rel="noopener">' + h(url.replace(/^https:\/\/|\/$/g, '')) + ' ↗</a></small>' : '') + '</span>' +
   cell('Template', f.template_key ? '<a href="' + h(templateUrl(f.template_key)) + '" target="_blank" rel="noopener">' + h(label(TEMPLATES, f.template_key)) + ' ↗</a>' : '<span class="muted">Not set</span>') +
   cell('Version', f.billable_item_id === TAILORED ? 'Tailored' : 'Off the Rack') + cell('Setup fee', fees.once ? h(cash(fees.once)) : 'None') + cell('Monthly fee', h(cash(fees.monthly)) + '/mo') +
   cell('Status', h(label(STATE, f.status))) + '<span role="cell"><button type="button" class="link" data-rent-tpl="' + h(f.id) + '">Edit</button></span></div></div>'; };
 const head = '<div class="rent-row rent-tpl rent-head" role="row">' + ['Client', 'Template', 'Version', 'Setup fee', 'Monthly fee', 'Status', ''].map(x => '<span role="columnheader">' + x + '</span>').join('') + '</div>';
 const orders = rows[ORDERS] || [], SUB = { active: 'Paying', trialing: 'Paying', past_due: 'Card failed', unpaid: 'Card failed', canceled: 'Cancelled' };
 const sale = o => '<li><span><strong>' + h(o.business) + '</strong>' + (o.livemode ? '' : ' <span class="crm-pill">Test, no money taken</span>') + '<small>' + h([o.plan === 'tailored' ? 'Tailored' : 'Off the Rack', label(TEMPLATES, o.template_key) + ' template', o.trade, o.contact_name, o.email, o.phone].filter(Boolean).join(' · ')) + '</small></span><span class="crm-line-side">' +
  h(cash(o.paid_cents) + ' paid ' + day(o.created_at) + ' · ' + (o.ends_at && o.subscription_status !== 'canceled' ? 'Ends ' + day(o.ends_at) : SUB[o.subscription_status] || o.subscription_status)) + (o.client_id ? ' <button type="button" class="link" data-view="crm" data-rent-client="ag_clients:' + h(o.client_id) + '">Open client</button>' : '') + '</span></li>';
 const fee = id => { const s = menu.get(id); return s ? '<li><span><strong>' + h(s.name) + '</strong><small>' + h(s.description || '') + '</small></span><span class="crm-line-side"><strong>' + h(priceText(s)) + '</strong></span></li>' : ''; };
 const address = k => { const s = (rows[SITES] || []).find(x => x.domain === TEMPLATE_SITES[k]); return TEMPLATE_SITES[k] + (s && has(s.domain_cost_cents) ? ', ' + cash(s.domain_cost_cents) + ' a year' : ''); };
 const count = k => on.filter(f => f.template_key === k).length;
 return '<div class="crm rent"><div class="section-head"><div><p class="eyebrow">AI Gents</p><h2>Off the Rack</h2><p class="muted">Ready-made website and Command Center templates that clients use for a monthly fee. AIGP means AI Gents Property.</p></div><div class="crm-actions"><button type="button" class="btn small" data-rent-tpl="">+ Add a client</button></div></div>' +
  '<p class="rent-sum">' + [plural(on.length, 'client'), cash(monthly) + ' a month'].map(h).join('<i> · </i>') + '</p>' +
  '<section class="card"><h3>Clients using a template</h3>' + (lines.length ? '<div class="rent-table" role="table" aria-label="Clients using a template">' + head + lines.map(row).join('') + '</div>' : '<p class="muted">No client is using a template yet.</p>') + '</section>' +
  (orders.length ? '<section class="card"><h3>Bought on the website</h3><ul class="crm-lines">' + orders.map(sale).join('') + '</ul></section>' : '') +
  '<section class="card"><h3>Templates</h3><ul class="crm-lines">' + TEMPLATES.map(([k, l]) => '<li><span><strong><a href="' + h(templateUrl(k)) + '" target="_blank" rel="noopener">' + h(l) + ' ↗</a></strong> ' + aigp + (TEMPLATE_SITES[k] ? '<small>' + h(address(k)) + '</small>' : '') + '</span><span class="crm-line-side">' + plural(count(k), 'client') + '</span></li>').join('') + '</ul>' +
  '<h3>Prices</h3><ul class="crm-lines">' + fee(OFF_THE_RACK) + fee(TAILORED) + '</ul><p class="tiny muted">Prices come from the <button type="button" class="link" data-view="services">Service menu</button>. <a href="/templates" target="_blank" rel="noopener">See the public page ↗</a></p></section></div>';
}

// ---------- Dialogs ----------
function dialog({ title, note = '', fields, submit = 'Save', extra = null, h, onSubmit }) {
 const el = document.createElement('div'); el.className = 'dialog';
 el.innerHTML = '<div class="dialog-card" role="dialog" aria-modal="true"><h2>' + h(title) + '</h2>' + (note ? '<p class="tiny muted">' + h(note) + '</p>' : '') + '<form>' + fields.map(([name, text, o = {}]) => '<label class="form-field">' + h(text) +
  (o.options ? '<select name="' + name + '"' + (o.required ? ' required' : '') + '>' + o.options.map(([v, l]) => '<option value="' + h(v) + '"' + (String(v) === String(o.value ?? '') ? ' selected' : '') + '>' + h(l) + '</option>').join('') + '</select>'
   : '<input name="' + name + '" maxlength="' + (o.max || 200) + '"' + (o.money ? ' inputmode="decimal"' : '') + (o.required ? ' required' : '') + ' value="' + h(o.value ?? '') + '">') + '</label>').join('') +
  '<div class="dialog-buttons">' + (extra ? '<button type="button" class="btn alt danger" data-extra>' + h(extra.label) + '</button>' : '') + '<button type="button" class="btn alt" data-cancel>Cancel</button><button type="submit" class="btn">' + h(submit) + '</button></div></form></div>';
 document.body.appendChild(el);
 const close = () => el.remove();
 el.querySelector('[data-cancel]').onclick = close; el.addEventListener('click', e => { if (e.target === el) close(); });
 if (extra) el.querySelector('[data-extra]').onclick = async e => { e.target.disabled = true; if (await extra.run()) close(); else e.target.disabled = false; };
 el.querySelector('input,select')?.focus();
 el.querySelector('form').onsubmit = async e => {
  e.preventDefault(); const b = e.target.querySelector('[type=submit]'); b.disabled = true;
  const v = Object.fromEntries([...new FormData(e.target)].map(([k, x]) => [k, String(x).trim() || null]));
  if (await onSubmit(v)) close(); else b.disabled = false;
 };
 return el;
}

export function rentalsWire({ root, supabase, rows, escape: h, notify, reload, staffEmail }) {
 const m = people(rows, staffEmail), now = () => new Date().toISOString();
 const save = async q => { const r = await q; if (r?.error) { notify('Could not save: ' + (r.error.code === '23505' ? 'that is already taken. One contractor per site, one entry per site.' : r.error.message)); return null; } return r?.data || true; };
 const money = (v, name) => { if (!v) return 0; const c = toCents(v); if (c === null) { notify('Please enter ' + name + ' as a number, like 99 or 99.50.'); return null; } return c; };
 const webHost = v => { if (!v) return ''; const d = String(v).toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split(/[/?#]/)[0]; return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d) ? d : null; };
 const nextOrder = key => Math.max(0, ...(rows[FEATURES] || []).filter(f => f.profile_key === key).map(f => f.sort_order || 0)) + 1;
 // A client's name opens their profile: the menu button's own click then shows the CRM.
 root.querySelectorAll('[data-rent-client]').forEach(b => b.addEventListener('click', () => { crmSetOpen(b.dataset.rentClient); }, true));

 root.querySelectorAll('[data-rent-site]').forEach(b => b.addEventListener('click', () => {
  const s = (rows[SITES] || []).find(x => x.id === b.dataset.rentSite) || {}, isNew = !s.id;
  dialog({ title: isNew ? 'Add a lead site' : s.name, h, submit: isNew ? 'Add site' : 'Save',
   note: isNew ? 'Leads are counted from requests the site\u2019s form sends in under this name.' : '',
   fields: [['name', 'Name', { required: true, max: 120, value: s.name }], ['domain', 'Web address (blank if not bought)', { value: s.domain }], ['trade', 'Trade', { max: 160, value: s.trade }], ['area', 'Area it covers', { value: s.area }],
    ['status', 'Status', { options: SITE_STATUS, value: s.status || 'building' }], ['cost', 'What the web address costs a year, in dollars', { money: true, value: dollars(s.domain_cost_cents) }], ['notes', 'Note (optional)', { max: 1000, value: s.notes }]],
   onSubmit: async v => {
    const domain = webHost(v.domain), cost = v.cost ? money(v.cost, 'the yearly cost') : null;
    if (domain === null) { notify('Please enter a web address, like stampandpour.com.'); return false; }
    if (v.cost && cost === null) return false;
    const row = { name: v.name, domain: domain || null, trade: v.trade, area: v.area, status: v.status, domain_cost_cents: cost, notes: v.notes, updated_at: now() };
    const ok = await save(isNew ? supabase.from(SITES).insert({ ...row, lead_source: v.name + ' lead' }) : supabase.from(SITES).update(row).eq('id', s.id));
    if (!ok) return false;
    // The renter's billing sheet carries the same web address cost.
    const f = (rows[FEATURES] || []).find(x => x.lead_site_id === s.id && running(x));
    if (!isNew && f && f.cost_cents !== cost) await save(supabase.from(FEATURES).update({ cost_cents: cost, cost_period: 'yearly', updated_at: now() }).eq('id', f.id));
    notify(isNew ? v.name + ' added.' : 'Saved.'); await reload(); return true;
   } });
 }));

 root.querySelectorAll('[data-rent-contractor]').forEach(b => b.addEventListener('click', () => {
  const s = (rows[SITES] || []).find(x => x.id === b.dataset.rentContractor); if (!s) return;
  const f = (rows[FEATURES] || []).find(x => x.lead_site_id === s.id && running(x)), who = f && m.of(f);
  const stop = () => save(supabase.from(FEATURES).update({ status: 'stopped', updated_at: now() }).eq('id', f.id));
  dialog({ title: 'Who rents ' + s.name + '?', h, note: 'This puts the rent on their Services & billing sheet. It charges and tells nobody. If they are not in the list, add them in the CRM first.',
   fields: [['who', 'Contractor', { required: true, options: [['', 'Choose one'], ...choices(m)], value: who?.key }], ['rent', 'Rent a month, in dollars (0 for a free trial)', { required: true, money: true, value: f ? dollars(m.fees(f).monthly) : '' }],
    ['status', 'State', { options: STATE.filter(x => ['to_do', 'in_progress', 'live'].includes(x[0])), value: f?.status || 'to_do' }]],
   extra: f ? { label: 'End the rental', run: async () => { if (!confirm('Take ' + (who?.name || 'this contractor') + ' off ' + s.name + '? It stays under Stopped on their billing sheet.')) return false; if (!await stop()) return false; notify(s.name + ' has no contractor now.'); await reload(); return true; } } : null,
   onSubmit: async v => {
    const p = m.profiles.find(x => x.key === v.who), rent = money(v.rent, 'the rent'); if (!p || rent === null) return false;
    const bill = { status: v.status, charge: 'own', charge_cents: rent, charge_period: 'monthly', monthly_charge_cents: null, updated_at: now() };
    if (f && who && who.key === p.key) { if (!await save(supabase.from(FEATURES).update(bill).eq('id', f.id))) return false; }
    else {
     if (f && !await stop()) return false;
     const { key } = anchorOf(p);
     if (!await save(supabase.from(FEATURES).insert({ ...bill, profile_key: key, label: 'Lead site: ' + s.name, lead_site_id: s.id, work_url: s.domain ? 'https://' + s.domain : null, cost_cents: s.domain_cost_cents ?? null, cost_period: 'yearly', sort_order: nextOrder(key) }))) return false;
    }
    notify(p.name + ' rents ' + s.name + ' for ' + cash(rent) + ' a month.'); await reload(); return true;
   } });
 }));

 root.querySelectorAll('[data-rent-tpl]').forEach(b => b.addEventListener('click', () => {
  const f = (rows[FEATURES] || []).find(x => x.id === b.dataset.rentTpl) || null, item = id => m.menu.get(id) || {};
  const versions = [[OFF_THE_RACK, 'Off the Rack'], [TAILORED, 'Tailored']];
  dialog({ title: f ? (m.of(f)?.name || 'Template') : 'Add a client to a template', h, submit: f ? 'Save' : 'Add', note: 'The price comes from the Service menu, or the promotion that is on. For a different one, use Special case on their profile. The steps go on their task list. Nothing here charges anyone.',
   fields: [...(f ? [] : [['who', 'Client', { required: true, options: [['', 'Choose one'], ...choices(m)] }]]), ['tpl', 'Template', { required: true, options: [['', 'Choose one'], ...TEMPLATES], value: f?.template_key }],
    ['version', 'Version', { options: versions.map(([id, l]) => [id, l + ', ' + priceText(item(id))]), value: f?.billable_item_id || OFF_THE_RACK }],
    ['url', 'Their web address (optional)', { value: f?.work_url }], ['status', 'State', { options: f ? STATE : STATE.filter(x => x[0] !== 'stopped'), value: f?.status || 'to_do' }]],
   onSubmit: async v => {
    const host = webHost(v.url), once = has(item(v.version).price_cents) ? Number(item(v.version).price_cents) : null, mo = Number(item(v.version).monthly_cents) || 0;
    if (host === null) { notify('Please enter a web address, like example.com.'); return false; }
    const row = { template_key: v.tpl, billable_item_id: v.version, label: label(versions, v.version), status: v.status, work_url: host ? 'https://' + host : null, updated_at: now(),
     ...(f && f.billable_item_id === v.version ? {} : { charge: 'own', charge_cents: once ?? mo, charge_period: once !== null ? 'one_time' : 'monthly', monthly_charge_cents: once !== null ? mo : null, special_case: false, ...(f?.promotion_id ? { promotion_id: null } : {}), ...saleColumns(rows, item(v.version)) }) };
    const was = !!f && running(f); let feature, clientId, name;
    if (f) {
     feature = { ...f, ...row }; name = m.of(f)?.name || 'Client'; clientId = m.of(f) ? anchorOf(m.of(f)).clientId : null;
     if (!await save(supabase.from(FEATURES).update(row).eq('id', f.id))) return false;
    } else {
     const p = m.profiles.find(x => x.key === v.who); if (!p) return false;
     const a = anchorOf(p); clientId = a.clientId; name = p.name;
     feature = await save(supabase.from(FEATURES).insert({ ...row, profile_key: a.key, cost_period: 'monthly', sort_order: nextOrder(a.key) }).select().single()); if (!feature) return false;
    }
    try {
     if (was && v.status === 'stopped') await tasksOnUntick({ supabase, rows, feature });
     else if (v.status !== 'stopped' && !was) await tasksOnTick({ supabase, rows, feature, clientId, info: m.info(feature), userId: null });
    } catch (e) { notify('Saved, but the task list could not be updated: ' + (e.message || e)); await reload(); return true; }
    notify(f ? 'Saved.' : name + ' added.'); await reload(); return true;
   } });
 }));
}
