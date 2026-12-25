// Client profile checklist: what is done and what is still to do, per client.
// Prints as a one-page client sign-off / receipt (native Print → Save as PDF).
// Staff only. Database RLS (ag_client_checklist_items) is authoritative.

const TABLE = 'ag_client_checklist_items';

// Editable starting points only. Wording follows the service pages on aigents.help.
export const CHECKLIST_TEMPLATES = {
 'Google Review Kick-Start': [
  'Look up the business on Google, Apple Maps, Bing and Yelp and agree on what needs fixing',
  'Google Business Profile: categories, services, hours, description, photos and contact details',
  'Google Business Profile verified (with the client, codes come to their phone)',
  'Apple Business Connect listing claimed or created',
  'Bing Places listing claimed or created',
  'Yelp page claimed and completed',
  'Facebook page details matched',
  'Review link created',
  'QR code made',
  'Review request messages written',
  'Reply templates handed over'
 ],
 'Website': [
  'Goals and pages agreed',
  'Content and photos gathered',
  'Design approved by client',
  'Pages built',
  'Contact form tested',
  'Checked on phone and desktop',
  'Domain connected',
  'Site launched',
  'Logins and handover notes given to client'
 ],
 'General': [
  'Kickoff meeting held',
  'Account access received from client',
  'Final walkthrough with client',
  'Handover complete'
 ]
};

const sortItems = (a, b) => (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0) || String(a.created_at || '').localeCompare(String(b.created_at || ''));
const day = s => s ? new Date(s).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
const inputDay = s => { if (!s) return ''; const d = new Date(s); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
// Noon local time so the saved date never shifts a day across time zones.
const fromInputDay = v => v ? new Date(v + 'T12:00:00').toISOString() : null;
// Tasks of a service that was unticked are kept but hidden; they come back if it is ticked again.
const itemsFor = (rows, clientId) => (rows[TABLE] || []).filter(i => i.client_id === clientId && !i.hidden_at).sort(sortItems);
const serviceName = (rows, i) => (i.feature_id && (rows.ag_crm_features || []).find(f => f.id === i.feature_id)?.label) || i.service || 'General';
const monthName = p => p ? ' · ' + new Date(p + '-15T12:00:00').toLocaleDateString('en-US', { month: 'short', year: 'numeric' }) : '';

export function checklistPanel({ rows, clientId, escape }) {
 const h = escape, items = itemsFor(rows, clientId);
 const done = items.filter(i => i.done_at), open = items.filter(i => !i.done_at);
 const pct = items.length ? Math.round(done.length / items.length * 100) : 0;
 const row = i => '<li class="checklist-item' + (i.done_at ? ' is-done' : '') + '">' +
  '<label class="checklist-check"><input type="checkbox" data-checklist-toggle="' + h(i.id) + '"' + (i.done_at ? ' checked' : '') + ' aria-label="Mark ' + h(i.title) + (i.done_at ? ' not done' : ' done') + '">' +
  '<span><strong>' + h(i.title) + '</strong><small>' + h(serviceName(rows, i) + monthName(i.period)) + (i.done_at ? ' · Done ' + h(day(i.done_at)) : '') + (i.notes ? ' · ' + h(i.notes) : '') + '</small></span></label>' +
  '<span class="checklist-item-actions"><button type="button" class="link" data-checklist-edit="' + h(i.id) + '">Edit</button><button type="button" class="link danger" data-checklist-remove="' + h(i.id) + '">Remove</button></span></li>';
 const options = Object.keys(CHECKLIST_TEMPLATES).map(k => '<option value="' + h(k) + '">' + h(k) + '</option>').join('');
 return '<div class="office-client-checklist" data-checklist-client="' + h(clientId) + '">' +
  '<div class="section-head checklist-head"><div><strong>To do</strong><p class="tiny muted">' + (items.length ? done.length + ' of ' + items.length + ' done · ' + open.length + ' still to do' : 'No items yet. Add your own or start from a service list.') + '</p></div>' +
  '<div class="action-area"><button type="button" class="btn alt small" data-checklist-add="' + h(clientId) + '">+ Add item</button>' +
  '<select class="checklist-template" aria-label="Add starter items" data-checklist-template="' + h(clientId) + '"><option value="">Add starter items…</option>' + options + '</select>' +
  '<button type="button" class="btn small" data-checklist-print="' + h(clientId) + '"' + (items.length ? '' : ' disabled') + '>Print sign-off</button></div></div>' +
  (items.length ? '<div class="progress checklist-progress" aria-hidden="true"><span style="width:' + pct + '%"></span></div>' +
   // Still-to-do items first; finished items fold away underneath (newest first) and open with a tap.
   (open.length ? '<ul class="checklist-list">' + open.map(row).join('') + '</ul>' : '<p class="tiny muted">Nothing left to do.</p>') +
   (done.length ? '<details class="checklist-done"><summary>Completed (' + done.length + ')</summary><ul class="checklist-list">' + done.slice().sort((a, b) => String(b.done_at).localeCompare(String(a.done_at))).map(row).join('') + '</ul></details>' : '') : '') +
  '</div>';
}

export function checklistWire({ root, supabase, rows, escape, notify, userId }) {
 const h = escape;
 if (!rows[TABLE]) rows[TABLE] = [];
 const clients = rows.ag_clients || [];
 const findItem = id => rows[TABLE].find(i => i.id === id);
 const refresh = clientId => {
  const panel = root.querySelector('[data-checklist-client="' + CSS.escape(clientId) + '"]');
  if (!panel) return;
  panel.outerHTML = checklistPanel({ rows, clientId, escape });
  wirePanel(root.querySelector('[data-checklist-client="' + CSS.escape(clientId) + '"]'));
 };
 const nextOrder = clientId => itemsFor(rows, clientId).reduce((m, i) => Math.max(m, Number(i.sort_order) || 0), 0) + 1;

 function itemDialog(clientId, item) {
  const services = [...new Set(['General', ...Object.keys(CHECKLIST_TEMPLATES), ...itemsFor(rows, clientId).map(i => i.service).filter(Boolean)])];
  const el = document.createElement('div'); el.className = 'dialog';
  el.innerHTML = '<div class="dialog-card" role="dialog" aria-modal="true"><h2>' + (item ? 'Edit checklist item' : 'Add checklist item') + '</h2>' +
   '<form><label class="form-field">Item<input name="title" maxlength="300" required value="' + h(item?.title || '') + '"></label>' +
   '<label class="form-field">Service<input name="service" maxlength="120" list="checklist-services" value="' + h(item?.service || 'General') + '"><datalist id="checklist-services">' + services.map(s => '<option value="' + h(s) + '">').join('') + '</datalist></label>' +
   '<label class="form-field">Notes (optional, prints on the sign-off)<textarea name="notes" maxlength="2000">' + h(item?.notes || '') + '</textarea></label>' +
   '<label class="form-field">Date done (leave blank if still to do)<input type="date" name="done_on" value="' + h(inputDay(item?.done_at)) + '"></label>' +
   '<div class="dialog-buttons"><button type="button" class="btn alt" data-cancel>Cancel</button><button type="submit" class="btn">Save</button></div></form></div>';
  document.body.appendChild(el);
  const close = () => el.remove();
  el.querySelector('[data-cancel]').onclick = close;
  el.addEventListener('click', e => { if (e.target === el) close(); });
  el.querySelector('input[name=title]').focus();
  el.querySelector('form').onsubmit = async e => {
   e.preventDefault();
   const b = e.target.querySelector('[type=submit]'), v = Object.fromEntries(new FormData(e.target));
   const title = String(v.title || '').trim(), service = String(v.service || '').trim() || 'General', notes = String(v.notes || '').trim() || null;
   if (!title) return;
   const done_at = v.done_on ? fromInputDay(String(v.done_on)) : null;
   b.disabled = true;
   const payload = { title, service, notes, done_at, done_by: done_at ? (item?.done_at && item.done_by ? item.done_by : userId) : null, updated_at: new Date().toISOString() };
   const res = item
    ? await supabase.from(TABLE).update(payload).eq('id', item.id).select().single()
    : await supabase.from(TABLE).insert({ ...payload, client_id: clientId, sort_order: nextOrder(clientId), created_by: userId }).select().single();
   if (res.error || !res.data) { notify(res.error?.message || 'Unable to save the checklist item.'); b.disabled = false; return; }
   if (item) Object.assign(item, res.data); else rows[TABLE].push(res.data);
   close(); refresh(clientId);
  };
 }

 function printDialog(clientId) {
  const client = clients.find(c => c.id === clientId); if (!client) return;
  const items = itemsFor(rows, clientId);
  const services = [...new Set(items.map(i => i.service || 'General'))];
  const el = document.createElement('div'); el.className = 'dialog';
  el.innerHTML = '<div class="dialog-card" role="dialog" aria-modal="true"><h2>Print sign-off</h2><p>Opens a one-page sheet you can print or save as a PDF.</p>' +
   '<form><label class="form-field">Include<select name="service"><option value="">All services (' + items.length + ' items)</option>' + services.map(s => '<option value="' + h(s) + '">' + h(s) + ' (' + items.filter(i => (i.service || 'General') === s).length + ' items)</option>').join('') + '</select></label>' +
   '<label class="form-field">Service / package shown on the sheet<input name="pkg" maxlength="160" value="' + h(services.join(', ')) + '"></label>' +
   '<div class="dialog-buttons"><button type="button" class="btn alt" data-cancel>Cancel</button><button type="submit" class="btn">Open printable sheet</button></div></form></div>';
  document.body.appendChild(el);
  const close = () => el.remove();
  el.querySelector('[data-cancel]').onclick = close;
  el.addEventListener('click', e => { if (e.target === el) close(); });
  const pick = el.querySelector('select[name=service]'), pkg = el.querySelector('input[name=pkg]');
  pick.onchange = () => { pkg.value = pick.value || services.join(', '); };
  el.querySelector('form').onsubmit = e => {
   e.preventDefault();
   const chosen = pick.value, list = chosen ? items.filter(i => (i.service || 'General') === chosen) : items;
   if (!openChecklistPrint({ client, items: list, pkg: pkg.value.trim() })) { notify('Allow pop-ups for this site to open the printable sheet.'); return; }
   close();
  };
 }

 function wirePanel(panel) {
  if (!panel) return;
  const clientId = panel.dataset.checklistClient;
  if (!clients.some(c => c.id === clientId)) return;
  panel.querySelectorAll('[data-checklist-toggle]').forEach(box => box.onchange = async () => {
   const item = findItem(box.dataset.checklistToggle); if (!item) return;
   const done_at = box.checked ? new Date().toISOString() : null;
   box.disabled = true;
   const res = await supabase.from(TABLE).update({ done_at, done_by: done_at ? userId : null, updated_at: new Date().toISOString() }).eq('id', item.id).select().single();
   if (res.error || !res.data) { notify(res.error?.message || 'Unable to update the item.'); box.checked = !box.checked; box.disabled = false; return; }
   Object.assign(item, res.data); refresh(clientId);
  });
  panel.querySelectorAll('[data-checklist-edit]').forEach(b => b.onclick = () => { const item = findItem(b.dataset.checklistEdit); if (item) itemDialog(clientId, item); });
  panel.querySelectorAll('[data-checklist-remove]').forEach(b => b.onclick = async () => {
   const item = findItem(b.dataset.checklistRemove); if (!item) return;
   if (!confirm('Remove "' + item.title + '" from this checklist?')) return;
   b.disabled = true;
   const res = await supabase.from(TABLE).delete().eq('id', item.id).select('id').single();
   if (res.error || !res.data) { notify(res.error?.message || 'Unable to remove the item.'); b.disabled = false; return; }
   rows[TABLE] = rows[TABLE].filter(i => i.id !== item.id); refresh(clientId);
  });
  panel.querySelector('[data-checklist-add]')?.addEventListener('click', () => itemDialog(clientId, null));
  panel.querySelector('[data-checklist-print]')?.addEventListener('click', () => printDialog(clientId));
  const tpl = panel.querySelector('[data-checklist-template]');
  if (tpl) tpl.onchange = async () => {
   const service = tpl.value; tpl.value = '';
   const titles = CHECKLIST_TEMPLATES[service]; if (!titles) return;
   const have = new Set(itemsFor(rows, clientId).filter(i => i.service === service).map(i => i.title.toLowerCase()));
   const add = titles.filter(t => !have.has(t.toLowerCase()));
   if (!add.length) { notify('The ' + service + ' starter items are already on this checklist.'); return; }
   let order = nextOrder(clientId);
   tpl.disabled = true;
   const res = await supabase.from(TABLE).insert(add.map(title => ({ client_id: clientId, service, title, sort_order: order++, created_by: userId }))).select();
   if (res.error) { notify(res.error.message); tpl.disabled = false; return; }
   rows[TABLE].push(...(res.data || [])); refresh(clientId);
   notify('Added ' + add.length + ' ' + service + ' items. Edit or remove any that don’t apply.');
  };
 }

 root.querySelectorAll('[data-checklist-client]').forEach(wirePanel);
}

export function openChecklistPrint({ client, items, pkg }) {
 const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' }[c]));
 const sorted = [...items].sort(sortItems);
 const done = sorted.filter(i => i.done_at), open = sorted.filter(i => !i.done_at);
 const prepared = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
 const line = (i, isDone) => '<tr><td class="box">' + (isDone ? '&#9745;' : '&#9744;') + '</td><td><strong>' + esc(i.title) + '</strong>' + (i.notes ? '<small>' + esc(i.notes) + '</small>' : '') + '</td><td class="svc">' + esc(i.service || 'General') + '</td><td class="date">' + (isDone ? esc(day(i.done_at)) : '') + '</td></tr>';
 const table = (list, isDone) => '<table><thead><tr><th class="box"></th><th>Item</th><th class="svc">Service</th><th class="date">' + (isDone ? 'Completed' : '') + '</th></tr></thead><tbody>' + list.map(i => line(i, isDone)).join('') + '</tbody></table>';
 const doc = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
  '<title>' + esc(client.company) + ' | AI Gents checklist sign-off</title><style>' +
  '@page{size:letter;margin:.55in}*{box-sizing:border-box}body{color:#202024;font-family:Arial,Helvetica,sans-serif;max-width:860px;margin:0 auto;line-height:1.45;padding:30px;font-size:12.5px}' +
  'header{padding-bottom:16px;border-bottom:3px solid #c8a96e;margin-bottom:16px;display:flex;justify-content:space-between;align-items:flex-end;gap:20px}.brand{font:700 20px Georgia,serif;letter-spacing:.12em;color:#242424}.brand b{color:#b28d4d}.tag{font-size:9.5px;letter-spacing:.2em;text-transform:uppercase;color:#666;margin-top:4px}' +
  'h1{font:500 24px Georgia,serif;margin:0;text-align:right}h2{font:500 16px Georgia,serif;border-bottom:1px solid #ddd;padding-bottom:5px;margin:18px 0 6px}' +
  '.meta{display:grid;grid-template-columns:1fr 1fr;gap:4px 24px;margin-bottom:6px}.meta div span{display:block;font-size:9.5px;letter-spacing:.12em;text-transform:uppercase;color:#777}.meta div b{font-size:13px}' +
  '.summary{background:#f7f4ed;border-radius:6px;padding:8px 12px;margin:10px 0 0}' +
  'table{border-collapse:collapse;width:100%}th{text-align:left;font-size:9.5px;letter-spacing:.08em;text-transform:uppercase;color:#777;padding:4px 6px;border-bottom:1px solid #ccc}td{vertical-align:top;border-bottom:1px solid #eee;padding:6px}td small{display:block;color:#666;margin-top:2px}' +
  '.box{width:22px;font-size:15px;line-height:1}.svc{width:28%;color:#555}.date{width:16%;white-space:nowrap;text-align:right}tr{break-inside:avoid}' +
  '.ack{margin-top:22px;border-top:2px solid #b28d4d;padding-top:10px;break-inside:avoid}.ack p{margin:0 0 6px}.sign{display:grid;grid-template-columns:2fr 1.4fr 1fr;gap:18px;margin-top:30px}.sign div{border-top:1px solid #333;padding-top:4px;font-size:10px;color:#555}' +
  'footer{border-top:1px solid #ddd;font-size:10px;margin-top:22px;padding-top:8px;color:#666;display:flex;justify-content:space-between;gap:12px}' +
  '.toolbar{display:flex;gap:12px;margin-bottom:18px;padding:12px;background:#f7f4ed;border-radius:8px}.toolbar button{border:0;padding:9px 16px;border-radius:5px;background:#1b1a18;color:#fff;cursor:pointer}.toolbar span{font-size:12px;color:#444;margin:auto 0}' +
  '@media print{body{max-width:none;padding:0}.toolbar{display:none}h2{break-after:avoid}}' +
  '</style></head><body><div class="toolbar"><button onclick="window.print()">Print / Save as PDF</button><span>Check the items and dates before you print.</span></div>' +
  '<header><div><div class="brand">AI <b>GENTS</b></div><div class="tag">Checklist · Sign-off · Receipt</div></div><h1>Work checklist</h1></header>' +
  '<div class="meta"><div><span>Client</span><b>' + esc(client.company) + '</b></div><div><span>Prepared</span><b>' + esc(prepared) + '</b></div>' +
  '<div><span>Contact</span><b>' + esc(client.contact_name || '—') + '</b></div><div><span>Service / package</span><b>' + esc(pkg || '—') + '</b></div></div>' +
  '<div class="summary"><b>' + done.length + ' of ' + sorted.length + '</b> items completed' + (open.length ? ' · <b>' + open.length + '</b> still to do' : ' · all items completed') + '</div>' +
  (done.length ? '<h2>Completed</h2>' + table(done, true) : '') +
  (open.length ? '<h2>Still to do</h2>' + table(open, false) : '') +
  '<section class="ack"><h2 style="margin-top:0">Client acknowledgement</h2><p>I have reviewed this checklist. The items marked completed were done as listed, and the items under Still to do remain open. This sheet records the status of the work on the date signed. It is not an invoice and does not change any agreement.</p>' +
  '<div class="sign"><div>Client signature</div><div>Printed name</div><div>Date</div></div>' +
  '<div class="sign"><div>AI Gents representative</div><div>Printed name</div><div>Date</div></div></section>' +
  '<footer><span>AI Gents · aigents.help · contact@aigents.help</span><span>' + esc(client.company) + ' · ' + esc(prepared) + '</span></footer></body></html>';
 const popup = window.open('', '_blank');
 if (!popup) return false;
 popup.opener = null;
 popup.document.open(); popup.document.write(doc); popup.document.close(); popup.focus();
 return true;
}
