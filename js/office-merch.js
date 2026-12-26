// Merchandise: physical items, how many are on hand, what they cost and who bought them.
// Items and prices are the Service menu's own physical items, so a price is only ever set in one place.
// Paid sales and stock bought are counted in Billing & Accounting by themselves. Staff only.
import { cash, toCents, dollars, priceText, menuItems, MENU } from '/js/office-services.js';
import { stockOf } from '/js/money-math.js';
import { moneyModel, moneyDialog, clientOptions, failed, wireClientLinks, clientLink, table, tiles, missingPage } from '/js/office-money.js';

export const MOVES = 'ag_merch_moves';
const KIND = { bought: 'Stock in', sold: 'Sold', used: 'Given or included', count: 'Count corrected' };
const day = s => s ? new Date(s + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
const itemsOf = rows => { const used = new Set((rows[MOVES] || []).map(m => m.item_id)); return menuItems(rows).filter(s => s.kind === 'product' && (s.active !== false || used.has(s.id))); };

export function merchPage({ rows, escape: h, staffEmail }) {
 if (rows.__missing?.includes(MOVES)) return missingPage('Merchandise', h);
 const items = itemsOf(rows), moves = rows[MOVES] || [], byId = new Map(items.map(i => [i.id, i])), m = moneyModel(rows, staffEmail);
 const all = items.map(i => ({ i, s: stockOf(i, moves) })), low = all.filter(x => x.s.low), sum = f => all.reduce((t, x) => t + f(x.s), 0);
 const unpaid = moves.filter(x => x.kind === 'sold' && !x.paid_on && x.total_cents);
 const list = all.length ? table(['Item', 'On hand', 'Costs us', 'Price', 'Sold', ''], all.map(({ i, s }) => [
  '<strong>' + h(i.name) + '</strong>' + (i.supplier ? '<small>' + h(i.supplier) + '</small>' : ''),
  (s.moves ? '<strong' + (s.low || s.stock < 0 ? ' class="money-late"' : '') + '>' + h(s.stock) + '</strong>' : '<span class="muted">Not counted</span>') + (s.stock < 0 ? '<small>below zero, needs a count</small>' : s.moves && s.low ? '<small>time to reorder</small>' : ''),
  s.unitCost === null ? '<span class="muted">Not known</span>' : h(cash(Math.round(s.unitCost))), h(priceText(i)),
  s.sold ? h(s.sold) + ' for ' + h(cash(s.soldCents)) + (s.profit === null ? '' : '<small>' + h(cash(s.profit)) + ' profit</small>') : '<span class="muted">none yet</span>',
  '<div class="crm-actions"><button type="button" class="btn small" data-merch="sold" data-id="' + h(i.id) + '">Sell</button><button type="button" class="btn alt small" data-merch="bought" data-id="' + h(i.id) + '">Add stock</button><button type="button" class="link" data-merch="used" data-id="' + h(i.id) + '">Give out</button><button type="button" class="link" data-merch="count" data-id="' + h(i.id) + '">Count</button></div>'
 ]), h) : '<p class="muted">No physical items yet.</p>';
 const recent = [...moves].sort((a, b) => b.moved_on.localeCompare(a.moved_on) || String(b.created_at).localeCompare(String(a.created_at))).slice(0, 200);
 return '<div class="crm money merch"><div class="section-head"><div><p class="eyebrow">AI Gents</p><h2>Merchandise</h2><p class="muted">Physical items: what is on hand, what it costs and who bought it.</p></div><div class="crm-actions"><button type="button" class="btn small" data-merch-new>+ New item</button></div></div>' +
  tiles([['Sales', cash(sum(s => s.soldCents)), sum(s => s.sold) + ' items sold'], ['Profit', cash(sum(s => s.profit || 0)), 'after what the items cost'], ['Not paid yet', cash(unpaid.reduce((t, x) => t + x.total_cents, 0)), unpaid.length + ' sale' + (unpaid.length === 1 ? '' : 's')], ['To reorder', low.length, low.map(x => x.i.name).join(', ')]], h) +
  '<section class="card"><h3>Items</h3>' + list + '<p class="tiny muted">Prices are set on the <button type="button" class="link" data-view="services">Service menu</button>. For something made to order, add the stock and the sale together.</p></section>' +
  '<section class="card"><h3>In and out</h3>' + (recent.length ? table(['Date', 'What happened', 'Item', 'Who', 'Amount', ''], recent.map(x => { const p = m.byKey.get(x.profile_key); return [h(day(x.moved_on)), h(KIND[x.kind]), h((x.kind === 'count' ? (x.quantity > 0 ? '+' : '') + x.quantity : Math.abs(x.quantity)) + ' × ' + (byId.get(x.item_id)?.name || 'Item')) + (x.notes ? '<small>' + h(x.notes) + '</small>' : ''), clientLink(p?.key, p?.name || x.who || '', h),
   x.total_cents === null || x.total_cents === undefined ? '' : h(cash(x.total_cents)) + (x.kind === 'sold' && x.total_cents ? x.paid_on ? '<small>paid ' + h(day(x.paid_on)) + '</small>' : '<small><button type="button" class="link" data-merch-paid="' + h(x.id) + '">Mark paid</button></small>' : ''), '<button type="button" class="link" data-merch-delete="' + h(x.id) + '">Undo</button>']; }), h) : '<p class="muted">Nothing yet. Tap Count on each item to put in what you have today.</p>') + '</section></div>';
}

const whole = v => /^\d+$/.test(v) && Number(v) <= 1000000 ? Number(v) : null;
export function merchWire({ root, supabase, rows, escape: h, notify, reload, staffEmail }) {
 if (!root.querySelector('.merch')) return;
 const items = itemsOf(rows), moves = rows[MOVES] || [], m = moneyModel(rows, staffEmail), add = row => supabase.from(MOVES).insert(row);
 wireClientLinks(root);
 root.querySelectorAll('[data-merch]').forEach(b => b.onclick = () => {
  const kind = b.dataset.merch, i = items.find(x => x.id === b.dataset.id), s = stockOf(i, moves), min = Math.max(1, i.min_quantity || 1);
  const who = [['client', 'Client', { options: clientOptions(m.people, 'Somebody not in the CRM') }], ['who', 'Who (optional)', { show: v => !v.client }]], date = ['moved_on', 'Date', { type: 'date', value: m.today, required: true }], notes = ['notes', 'Notes (optional)', { max: 1000 }];
  const each = kind === 'sold' ? i.price_cents : i.cost_cents, price = q => each === null || each === undefined || !q ? '' : dollars(each * q);
  // The total follows the quantity until somebody types their own total.
  let typed = false; const change = (name, f) => { if (name === 'total') typed = true; if (name === 'quantity' && !typed && f.total) f.total.value = price(whole(f.quantity.value)); };
  if (kind === 'count') return moneyDialog({ h, title: 'Count: ' + i.name, note: s.moves ? 'The Office thinks there are ' + s.stock + '.' : '', fields: [['quantity', 'How many are there now', { type: 'number', value: s.moves ? Math.max(0, s.stock) : '', required: true }], ['reorder_at', 'Remind me to reorder at (blank for no reminder)', { type: 'number', value: i.reorder_at }]], save: async v => {
   const q = whole(v.quantity), at = v.reorder_at === '' ? null : whole(v.reorder_at); if (q === null || (v.reorder_at !== '' && at === null)) return 'Type whole numbers, like 10.';
   if (at !== (i.reorder_at ?? null)) { const bad = failed(await supabase.from(MENU).update({ reorder_at: at, updated_at: new Date().toISOString() }).eq('id', i.id)); if (bad) return bad; }
   if (q !== s.stock) { const bad = failed(await add({ item_id: i.id, kind: 'count', quantity: q - s.stock, moved_on: m.today })); if (bad) return bad; }
   notify(i.name + ': ' + q + ' on hand.'); await reload(); } });
  const sold = kind === 'sold', start = kind === 'used' ? 1 : min;
  moneyDialog({ h, change, title: (sold ? 'Sell: ' : kind === 'used' ? 'Give out: ' : 'Add stock: ') + i.name, note: sold ? 'If this is already in the client\u2019s setup price, use Give out instead, so the money is not counted twice.' : kind === 'used' ? 'For free samples, and items already included in a client\u2019s service.' : 'What you paid counts as money out in Accounting. Do not add it there again.',
   fields: [['quantity', 'How many', { type: 'number', value: start, required: true }], ...(kind === 'used' ? [] : [['total', sold ? 'Total price in dollars' : 'Total you paid in dollars', { type: 'money', value: price(start), required: true }]]), ...(kind === 'bought' ? [['who', 'Bought from (optional)', { value: i.supplier }]] : who), date, ...(sold ? [['paid', 'Paid already?', { options: [['yes', 'Yes'], ['no', 'Not yet']] }]] : []), notes],
   save: async v => {
    const q = whole(v.quantity), cents = kind === 'used' ? null : toCents(v.total); if (!q) return 'Type how many as a whole number, like 10.'; if (kind !== 'used' && cents === null) return 'Type the total in dollars, like 150.'; if (v.moved_on > m.today) return 'The date cannot be in the future.';
    const p = m.byKey.get(v.client), bad = failed(await add({ item_id: i.id, kind, quantity: kind === 'bought' ? q : -q, total_cents: cents, moved_on: v.moved_on, paid_on: sold && v.paid === 'yes' ? v.moved_on : null, profile_key: v.client || null, who: (p?.name || v.who || '').slice(0, 200) || null, notes: v.notes || null })); if (bad) return bad;
    notify(q + ' × ' + i.name + (sold ? ' sold.' : kind === 'used' ? ' given out.' : ' added.')); await reload(); } });
 });
 root.querySelectorAll('[data-merch-paid]').forEach(b => b.onclick = () => { const x = moves.find(y => y.id === b.dataset.merchPaid); moneyDialog({ h, title: 'Mark paid: ' + cash(x.total_cents), fields: [['paid_on', 'Date received', { type: 'date', value: m.today, required: true }]], save: async v => { if (v.paid_on > m.today) return 'The date cannot be in the future.'; const bad = failed(await supabase.from(MOVES).update({ paid_on: v.paid_on, updated_at: new Date().toISOString() }).eq('id', x.id)); if (bad) return bad; notify('Marked paid.'); await reload(); } }); });
 root.querySelectorAll('[data-merch-delete]').forEach(b => b.onclick = async () => { if (!confirm('Undo this entry? Stock and money go back to what they were before it.')) return; const bad = failed(await supabase.from(MOVES).delete().eq('id', b.dataset.merchDelete)); if (bad) notify(bad); else { notify('Entry removed.'); await reload(); } });
 root.querySelector('[data-merch-new]')?.addEventListener('click', () => moneyDialog({ h, title: 'New item', note: 'It also goes on the Service menu, under physical items, so you can add it to a client.', fields: [['name', 'Name', { required: true, placeholder: 'T-shirt' }], ['price', 'Price each in dollars', { type: 'money', required: true }], ['cost', 'What one costs us in dollars (optional)', { type: 'money' }], ['supplier', 'Where we get it (optional)', {}], ['min_quantity', 'Smallest order', { type: 'number', value: 1, required: true }], ['reorder_at', 'Remind me to reorder at (optional)', { type: 'number' }]], save: async v => {
  const price = toCents(v.price), cost = toCents(v.cost), min = whole(v.min_quantity), at = v.reorder_at === '' ? null : whole(v.reorder_at); if (price === null || (v.cost && cost === null)) return 'Type amounts in dollars, like 25.'; if (!min || min > 9999 || (v.reorder_at !== '' && at === null)) return 'Type whole numbers, like 10.';
  const group = items.find(i => i.group_name)?.group_name || 'Physical and outside items', bad = failed(await supabase.from(MENU).insert({ name: v.name, kind: 'product', billing: 'one_time', group_name: group, price_cents: price, cost_cents: cost, supplier: v.supplier || null, unit: 'each', min_quantity: min, reorder_at: at, sort_order: 9999 })); if (bad) return bad;
  notify(v.name + ' added.'); await reload(); } }));
}
