// The AI Gents service menu: one master list of every service and product, with its price,
// description and an on/off switch. Each client's checklist in the CRM pulls from this list,
// and a client's price can be overridden on their own profile. Staff only. Amounts only:
// nothing here sends, charges or invoices anyone.
import { STEPS, stepsFor } from '/js/office-service-tasks.js';
import { STEP_DETAILS } from '/js/office-task-explanations.js';
import { PACKAGE_GROUP, openPackageSheet } from '/js/office-package-sheet.js';
export const MENU = 'ag_billable_items';
export const FULFIL = [['ai_gents', 'AI Gents'], ['vendor', 'Outside vendor'], ['alongside', 'AlongSide']];
export const UNITS = [['flat', 'Flat price'], ['each', 'Per item'], ['hour', 'Per hour'], ['article', 'Per article']];
const UNIT_WORD = { each: ' each', hour: '/hr', article: ' per article', flat: '' };

export const cash = c => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'usd', maximumFractionDigits: Number(c) % 100 ? 2 : 0 }).format((Number(c) || 0) / 100);
export const toCents = v => { const t = String(v ?? '').replace(/[$,\s]/g, ''); if (t === '') return null; const n = Number(t); return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null; };
export const dollars = c => c === null || c === undefined ? '' : (Number(c) / 100).toFixed(2).replace(/\.00$/, '');

// "$750 + $99/mo", "$29 each", "$149/mo", "Free"
export function priceText(s) {
 const once = s.price_cents, mo = s.monthly_cents, unit = UNIT_WORD[s.unit] || '';
 const parts = [];
 if (once !== null && once !== undefined) parts.push(cash(once) + unit);
 if (mo !== null && mo !== undefined) parts.push(cash(mo) + '/mo');
 if (!parts.length) return 'No price set';
 if (parts.length === 1 && Number(once) === 0 && (mo === null || mo === undefined)) return 'Free';
 return parts.join(' + ') + (Number(s.min_quantity) > 1 ? ' (min ' + s.min_quantity + ')' : '');
}

// What a service costs us (what we pay others). It is a monthly cost when the service has a monthly price,
// otherwise it is paid once, or once per item. Staff only: never on the client package sheet.
export const hasCost = s => s.cost_cents !== null && s.cost_cents !== undefined;
export const costIsMonthly = s => s.monthly_cents !== null && s.monthly_cents !== undefined;
export const costUnit = s => costIsMonthly(s) ? '/mo' : UNIT_WORD[s.unit] || '';

export function menuItems(rows, { includeOff = true } = {}) {
 return (rows[MENU] || []).filter(s => includeOff || s.active !== false)
  .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0) || String(a.name).localeCompare(String(b.name)));
}
export function menuGroups(items) {
 const out = new Map();
 for (const s of items) { const g = s.group_name || 'Other services'; (out.get(g) || out.set(g, []).get(g)).push(s); }
 return [...out.entries()];
}

// ---------- The Service menu page ----------
const ui = { showOff: false, q: '' };
export function servicesPage({ rows, escape: h }) {
 const all = menuItems(rows), on = all.filter(s => s.active !== false);
 const used = new Map(); for (const v of rows.ag_crm_value_items || []) if (v.billable_item_id) used.set(v.billable_item_id, (used.get(v.billable_item_id) || new Set()).add(v.profile_key));
 const shown = all;
 const row = s => '<li class="svc-row' + (s.active === false ? ' svc-off' : '') + '"><span class="svc-name"><strong>' + h(s.name) + '</strong>' + (s.active === false ? ' <span class="crm-pill">Off</span>' : '') +
  '<small>' + h(s.description || '') + (s.notes ? ' · ' + h(s.notes) : '') + (s.fulfilled_by && s.fulfilled_by !== 'ai_gents' ? ' · by ' + h(FULFIL.find(f => f[0] === s.fulfilled_by)?.[1] || s.fulfilled_by) + (s.supplier ? ' (' + h(s.supplier) + ')' : '') : '') +
  (used.get(s.id)?.size ? ' · on ' + used.get(s.id).size + ' client' + (used.get(s.id).size > 1 ? 's' : '') : '') + '</small></span>' +
  '<span class="svc-cost" data-l="Our cost"><span class="bill-money"><i>$</i><input type="text" inputmode="decimal" data-svc-cost="' + h(s.id) + '" value="' + h(dollars(s.cost_cents)) + '" placeholder="Not known" aria-label="' + h('Our cost for ' + s.name + ', in dollars') + '"></span><small>' + h(costUnit(s).trim()) + '</small></span>' +
  '<strong class="svc-price" data-l="Price">' + h(priceText(s)) + '</strong>' +
  '<span class="svc-acts"><label class="svc-switch"><input type="checkbox" data-svc-toggle="' + h(s.id) + '"' + (s.active !== false ? ' checked' : '') + '> On</label> <button type="button" class="link" data-svc-steps="' + h(s.id) + '">Steps (' + stepsFor(rows, s.id).length + ')</button> <button type="button" class="link" data-svc-edit="' + h(s.id) + '">Edit</button></span></li>';
 const groups = menuGroups(shown), unknown = on.filter(s => !hasCost(s)).length;
 const head = '<li class="svc-row svc-head" aria-hidden="true"><span>Service</span><span>Our cost</span><span>Price</span><span></span></li>';
 return '<div class="crm svc"><div class="section-head"><div><p class="eyebrow">AI Gents</p><h2>Service menu</h2><p class="tiny muted">' + on.length + ' services on, ' + (all.length - on.length) + ' off. Each client\u2019s checklist in the CRM pulls from this list, and you can change a price for one client on their profile. Amounts only: nothing here bills anyone.</p><p class="tiny muted">Our cost is what we pay others to provide the service. It never prints on the client sheet. ' + (unknown ? unknown + ' of ' + on.length + ' costs are not known yet: type one in and it saves.' : 'Type over one to change it.') + ' Clients who already have the service keep the cost on their own record.</p></div>' +
  '<div class="crm-actions"><button type="button" class="btn small" data-svc-add>+ Add service</button></div></div>' +
  '<div class="crm-toolbar svc-toolbar"><input type="search" placeholder="Search services" value="' + h(ui.q) + '" data-svc-search aria-label="Search services"><label class="svc-switch"><input type="checkbox" data-svc-showoff' + (ui.showOff ? ' checked' : '') + '> Show services that are off</label></div>' +
  (groups.length ? groups.map(([g, items]) => '<section class="card svc-group"><div class="svc-group-head"><h3>' + h(g) + ' <span class="crm-count">' + items.length + '</span></h3>' + (g === PACKAGE_GROUP ? '<button type="button" class="btn small" data-svc-packages title="One-page package sheet to hand to a client">Print client packages</button>' : '') + '</div><ul class="crm-lines svc-list">' + head + items.map(row).join('') + '</ul></section>').join('') : '<section class="card"><p class="tiny muted">No services match.</p></section>') + '</div>';
}

export function serviceDialog({ supabase, notify, reload, h, item = null, groups = [] }) {
 const s = item || { active: true, unit: 'flat', min_quantity: 1, fulfilled_by: 'ai_gents', kind: 'service' };
 const el = document.createElement('div'); el.className = 'dialog';
 const opt = (list, v) => list.map(([k, l]) => '<option value="' + h(k) + '"' + (k === v ? ' selected' : '') + '>' + h(l) + '</option>').join('');
 el.innerHTML = '<div class="dialog-card" role="dialog" aria-modal="true"><h2>' + (item ? 'Edit ' + h(s.name) : 'Add a service') + '</h2><form>' +
  '<label class="form-field">Name<input name="name" maxlength="200" required value="' + h(s.name || '') + '"></label>' +
  '<label class="form-field">Group<input name="group_name" maxlength="120" list="svc-groups" value="' + h(s.group_name || '') + '"><datalist id="svc-groups">' + groups.map(g => '<option value="' + h(g) + '">').join('') + '</datalist></label>' +
  '<label class="form-field">What the client gets<textarea name="description" maxlength="600" rows="3">' + h(s.description || '') + '</textarea></label>' +
  '<label class="form-field">One-time price in dollars (blank if none)<input name="price" inputmode="decimal" value="' + h(dollars(s.price_cents)) + '"></label>' +
  '<label class="form-field">Monthly price in dollars (blank if none)<input name="monthly" inputmode="decimal" value="' + h(dollars(s.monthly_cents)) + '"></label>' +
  '<label class="form-field">Priced<select name="unit">' + opt(UNITS, s.unit || 'flat') + '</select></label>' +
  '<label class="form-field">Minimum quantity<input name="min_quantity" type="number" min="1" max="9999" value="' + h(s.min_quantity || 1) + '"></label>' +
  '<label class="form-field">Our cost, in dollars (blank = not known). Per month if there is a monthly price, otherwise one time or per item<input name="cost" inputmode="decimal" value="' + h(dollars(s.cost_cents)) + '"></label>' +
  '<label class="form-field">Who provides it<select name="fulfilled_by">' + opt(FULFIL, s.fulfilled_by || 'ai_gents') + '</select></label>' +
  '<label class="form-field">Vendor or supplier (optional)<input name="supplier" maxlength="200" value="' + h(s.supplier || '') + '"></label>' +
  '<label class="form-field">Note (optional)<input name="notes" maxlength="1000" value="' + h(s.notes || '') + '"></label>' +
  '<label class="svc-switch"><input type="checkbox" name="active"' + (s.active !== false ? ' checked' : '') + '> On: show it on client checklists</label>' +
  '<div class="dialog-buttons"><button type="button" class="btn alt" data-cancel>Cancel</button><button type="submit" class="btn">' + (item ? 'Save' : 'Add service') + '</button></div></form></div>';
 document.body.appendChild(el);
 const close = () => el.remove(); el.querySelector('[data-cancel]').onclick = close; el.addEventListener('click', e => { if (e.target === el) close(); });
 el.querySelector('[name=name]').focus();
 el.querySelector('form').onsubmit = async e => {
  e.preventDefault(); const f = new FormData(e.target), b = e.target.querySelector('[type=submit]');
  const name = String(f.get('name') || '').trim().slice(0, 200); if (!name) return;
  for (const k of ['price', 'monthly', 'cost']) if (String(f.get(k) || '').trim() && toCents(f.get(k)) === null) { notify('Please enter prices as numbers, like 149 or 149.50.'); return; }
  const row = { name, group_name: String(f.get('group_name') || '').trim().slice(0, 120) || null, description: String(f.get('description') || '').trim().slice(0, 600) || null,
   price_cents: toCents(f.get('price')), monthly_cents: toCents(f.get('monthly')), unit: UNITS.some(u => u[0] === f.get('unit')) ? f.get('unit') : 'flat',
   min_quantity: Math.min(9999, Math.max(1, parseInt(f.get('min_quantity'), 10) || 1)), cost_cents: toCents(f.get('cost')),
   fulfilled_by: FULFIL.some(x => x[0] === f.get('fulfilled_by')) ? f.get('fulfilled_by') : 'ai_gents', supplier: String(f.get('supplier') || '').trim().slice(0, 200) || null,
   notes: String(f.get('notes') || '').trim().slice(0, 1000) || null, active: f.get('active') === 'on', updated_at: new Date().toISOString() };
  row.billing = row.price_cents === null && row.monthly_cents !== null ? 'monthly' : 'one_time';
  row.kind = /physical|product/i.test(row.group_name || '') ? 'product' : (s.kind || 'service');
  b.disabled = true;
  const res = item ? await supabase.from(MENU).update(row).eq('id', item.id) : await supabase.from(MENU).insert({ ...row, sort_order: 9999 });
  if (res?.error) { notify('Could not save: ' + res.error.message); b.disabled = false; return; }
  close(); notify(item ? 'Saved ' + name + '.' : name + ' added to the service menu.'); await reload();
 };
}

export function servicesWire({ root, supabase, rows, escape: h, notify, reload }) {
 const all = menuItems(rows), groups = [...new Set(all.map(s => s.group_name).filter(Boolean))];
 root.querySelector('[data-svc-add]')?.addEventListener('click', () => serviceDialog({ supabase, notify, reload, h, groups }));
 root.querySelector('[data-svc-packages]')?.addEventListener('click', () => { if (!openPackageSheet({ rows })) notify('Allow pop-ups for this site to open the printable sheet.'); });
 root.querySelectorAll('[data-svc-edit]').forEach(b => b.onclick = () => { const s = all.find(x => x.id === b.dataset.svcEdit); if (s) serviceDialog({ supabase, notify, reload, h, item: s, groups }); });
 root.querySelectorAll('[data-svc-steps]').forEach(b => b.onclick = () => { const s = all.find(x => x.id === b.dataset.svcSteps); if (s) stepsDialog({ supabase, rows, notify, reload, h, item: s }); });
 root.querySelectorAll('[data-svc-toggle]').forEach(c => c.onchange = async () => {
  const s = all.find(x => x.id === c.dataset.svcToggle); if (!s) return; c.disabled = true;
  const res = await supabase.from(MENU).update({ active: c.checked, updated_at: new Date().toISOString() }).eq('id', s.id);
  if (res?.error) { notify('Could not change ' + s.name + ': ' + res.error.message); c.checked = !c.checked; c.disabled = false; return; }
  notify(s.name + (c.checked ? ' is on.' : ' is off. Clients who already have it keep it on their sheet.')); await reload();
 });
 // Our cost, typed right in the row. Blank means not known. Saves in place, so filling in a list of them keeps your spot.
 root.querySelectorAll('[data-svc-cost]').forEach(inp => inp.onchange = async () => {
  const s = all.find(x => x.id === inp.dataset.svcCost); if (!s) return;
  const raw = inp.value.trim(), cents = toCents(raw);
  if (raw && (cents === null || cents > 100000000)) { notify('Please enter the cost as a number, like 12 or 12.50.'); inp.value = dollars(s.cost_cents); return; }
  const res = await supabase.from(MENU).update({ cost_cents: cents, updated_at: new Date().toISOString() }).eq('id', s.id);
  if (res?.error) { notify('Could not save the cost: ' + res.error.message); inp.value = dollars(s.cost_cents); return; }
  s.cost_cents = cents; inp.value = dollars(cents);
  notify(s.name + ': our cost is ' + (cents === null ? 'not known.' : cash(cents) + costUnit(s) + '.'));
 });
 // Search and the off switch filter in place, so typing never loses focus.
 const apply = () => {
  const term = ui.q.trim().toLowerCase();
  root.querySelectorAll('.svc-row:not(.svc-head)').forEach(li => { li.hidden = (!ui.showOff && li.classList.contains('svc-off')) || (!!term && !li.textContent.toLowerCase().includes(term)); });
  root.querySelectorAll('.svc-group').forEach(g => { const n = [...g.querySelectorAll('.svc-row:not(.svc-head)')].filter(li => !li.hidden).length; g.hidden = !n; g.querySelector('.crm-count').textContent = n; });
 };
 const q = root.querySelector('[data-svc-search]'); if (q) q.oninput = () => { ui.q = q.value; apply(); };
 const off = root.querySelector('[data-svc-showoff]'); if (off) off.onchange = () => { ui.showOff = off.checked; apply(); };
 apply();
}

// The steps a service puts on a client's task list when it is ticked, each with its standard
// explanation (what it involves, how to do it, what counts as done). A step can repeat monthly.
export function stepsDialog({ supabase, rows, notify, reload, h, item }) {
 const steps = stepsFor(rows, item.id);
 const rowHtml = (s = {}) => '<li class="step-edit"><input name="title" maxlength="300" placeholder="Step, like: Build the site and get client approval" value="' + h(s.title || '') + '">' +
  '<textarea name="details" rows="2" maxlength="2000" placeholder="What it involves, how to do it, and what counts as done">' + h(s.details || (s.title ? STEP_DETAILS[item.name + '|' + s.title] || '' : '')) + '</textarea>' +
  '<span class="step-edit-foot"><label class="svc-switch"><input type="checkbox" name="monthly"' + (s.repeats === 'monthly' ? ' checked' : '') + '> Repeats every month</label> <button type="button" class="link danger" data-step-del>Remove step</button></span></li>';
 const el = document.createElement('div'); el.className = 'dialog';
 el.innerHTML = '<div class="dialog-card step-dialog" role="dialog" aria-modal="true"><h2>Steps for ' + h(item.name) + '</h2>' +
  '<p class="tiny muted">Ticking this service on a client\u2019s profile puts these steps on their task list, in this order. The explanation shows when someone opens the task. Changes apply to every client; a client\u2019s own special instructions stay with that client.</p>' +
  '<form><ol class="step-list">' + (steps.length ? steps.map(rowHtml).join('') : rowHtml()) + '</ol>' +
  '<button type="button" class="btn alt small" data-step-add>+ Add a step</button>' +
  '<div class="dialog-buttons"><button type="button" class="btn alt" data-cancel>Cancel</button><button type="submit" class="btn">Save steps</button></div></form></div>';
 document.body.appendChild(el);
 const list = el.querySelector('.step-list');
 const wireDel = () => list.querySelectorAll('[data-step-del]').forEach(b => b.onclick = () => b.closest('li').remove());
 wireDel();
 el.querySelector('[data-step-add]').onclick = () => { list.insertAdjacentHTML('beforeend', rowHtml()); wireDel(); list.lastElementChild.querySelector('input').focus(); };
 const close = () => el.remove(); el.querySelector('[data-cancel]').onclick = close; el.addEventListener('click', e => { if (e.target === el) close(); });
 el.querySelector('form').onsubmit = async e => {
  e.preventDefault(); const b = e.target.querySelector('[type=submit]'); b.disabled = true;
  const lines = [...list.querySelectorAll('li')].map(li => ({ title: li.querySelector('[name=title]').value.trim().slice(0, 300), details: li.querySelector('[name=details]').value.trim().slice(0, 2000) || null, repeats: li.querySelector('[name=monthly]').checked ? 'monthly' : 'once' })).filter(x => x.title).slice(0, 25);
  // Keep each step's identity where its place in the list stays, so tasks already made stay matched.
  const now = new Date().toISOString(); let err = null;
  for (let i = 0; i < lines.length && !err; i++) {
   const old = steps[i], row = { ...lines[i], sort_order: i + 1, updated_at: now };
   const res = old ? await supabase.from(STEPS).update(row).eq('id', old.id) : await supabase.from(STEPS).insert({ ...row, billable_item_id: item.id });
   if (res?.error) err = res.error;
  }
  const gone = steps.slice(lines.length).map(s => s.id);
  if (!err && gone.length) { const res = await supabase.from(STEPS).delete().in('id', gone); if (res?.error) err = res.error; }
  if (err) { notify('Could not save the steps: ' + err.message); b.disabled = false; return; }
  close(); notify('Saved ' + lines.length + ' step' + (lines.length === 1 ? '' : 's') + ' for ' + item.name + '.'); await reload();
 };
}
