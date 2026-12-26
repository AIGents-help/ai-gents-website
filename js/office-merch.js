// Merchandise: our own branded merch, stocked items we sell, and items customized for a client.
// Only the first two are counted. A custom item is made to order: one order writes its cost and its sale together.
// Items and prices are the Service menu's own physical items, so a price is only ever set in one place.
// Paid sales and stock bought are counted in Billing / Accounting by themselves. Staff only.
import { cash, toCents, dollars, priceText, menuItems, MENU } from '/js/office-services.js';
import { stockOf } from '/js/money-math.js';
import { moneyModel, moneyDialog, clientOptions, failed, wireClientLinks, clientLink, table, tiles, missingPage } from '/js/office-money.js';

export const MOVES = 'ag_merch_moves';
const KIND = { bought: 'Stock in', sold: 'Sold', used: 'Given or included', count: 'Count corrected' };
export const TYPES = [['own', 'AI Gents merch', 'Our own branded items, to sell or give away.'], ['stock', 'Stocked items to sell', 'Ready-made items we keep on hand.'], ['custom', 'Custom for clients', 'Made to order with the client\u2019s branding, so there is no stock to count.']];
const typeOf = i => i.merch_type || 'stock';
const variantsOf = i => i.variants || [];
// Stock of one color. Rows from before an item had colors have none, and count as not sorted.
const ofVariant = (i, moves, v) => stockOf(i, moves.filter(x => (x.variant || '') === v)).stock;
const day = s => s ? new Date(s + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
const itemsOf = rows => { const used = new Set((rows[MOVES] || []).map(m => m.item_id)); return menuItems(rows).filter(s => s.kind === 'product' && (s.merch_type || s.active !== false || used.has(s.id))); };

// Newest first. The cost row of a custom order shows inside its sale row, not on a line of its own.
const history = (moves, max) => moves.filter(x => !(x.order_id && x.kind === 'bought')).sort((a, b) => b.moved_on.localeCompare(a.moved_on) || String(b.created_at).localeCompare(String(a.created_at))).slice(0, max);
// `who` makes the Who cell; without it the column is left out.
function moveTable(list, moves, items, h, who = null) {
 const name = new Map(items.map(i => [i.id, i.name])), cost = new Map(moves.filter(x => x.order_id && x.kind === 'bought').map(x => [x.order_id, x.total_cents]));
 return table(['Date', 'What happened', 'Item', ...(who ? ['Who'] : []), 'Amount', ''], list.map(x => [h(day(x.moved_on)), h(x.order_id ? 'Custom order' : KIND[x.kind]),
  h((x.kind === 'count' ? (x.quantity > 0 ? '+' : '') + x.quantity : Math.abs(x.quantity)) + ' × ' + (name.get(x.item_id) || 'Item') + (x.variant ? ', ' + x.variant.toLowerCase() : '')) + (x.notes ? '<small>' + h(x.notes) + '</small>' : ''), ...(who ? [who(x)] : []),
  x.total_cents === null || x.total_cents === undefined ? '' : h(cash(x.total_cents)) + (x.kind === 'sold' && x.total_cents ? x.paid_on ? '<small>paid ' + h(day(x.paid_on)) + '</small>' : '<small><button type="button" class="link" data-merch-paid="' + h(x.id) + '">Mark paid</button></small>' : '') + (x.order_id ? '<small>cost us ' + h(cash(cost.get(x.order_id))) + '</small>' : ''),
  '<button type="button" class="link" data-merch-delete="' + h(x.id) + '">Undo</button>']), h);
}

// The merchandise block on a client's CRM profile: the same rows as the Merchandise page, for this client only.
export function merchSection(p, rows, h, section) {
 if (rows.__missing?.includes(MOVES)) return '';
 const keys = new Set(p.records.map(r => r.key)), moves = (rows[MOVES] || []).filter(x => keys.has(x.profile_key)), list = history(moves, 200);
 if (!list.length && (!p.clients.length || ['internal', 'brand'].includes(p.status))) return '';
 const sold = list.filter(x => x.kind === 'sold'), sum = l => l.reduce((t, x) => t + (x.total_cents || 0), 0), owed = sum(sold.filter(x => !x.paid_on));
 return section('merch', 'Merchandise', list.length ? list.length + (list.length === 1 ? ' order' : ' orders') + (owed ? ', ' + cash(owed) + ' not paid' : '') : 'none yet',
  '<div class="money merch" data-merch-client="' + h(p.key) + '">' + (list.length ? '<p class="tiny muted">' + h(cash(sum(sold))) + ' ordered so far. Not part of the setup and monthly totals above.</p>' + moveTable(list, moves, menuItems(rows), h) : '<p class="tiny muted">Yard signs, business cards, apparel and other items with this client\u2019s branding.</p>') +
  '<div class="crm-actions"><button type="button" class="btn small" data-merch="order">+ New order</button></div></div>', { open: list.length > 0, tab: 'merch', tabLabel: 'Merchandise' }, h);
}

export function merchPage({ rows, escape: h, staffEmail }) {
 if (rows.__missing?.includes(MOVES)) return missingPage('Merchandise', h);
 const items = itemsOf(rows), moves = rows[MOVES] || [], byId = new Map(items.map(i => [i.id, i])), m = moneyModel(rows, staffEmail);
 const all = items.map(i => ({ i, s: stockOf(i, moves) })), low = all.filter(x => x.s.low && typeOf(x.i) !== 'custom'), sum = f => all.reduce((t, x) => t + f(x.s), 0);
 const unpaid = moves.filter(x => x.kind === 'sold' && !x.paid_on && x.total_cents);
 const nameCell = i => '<strong>' + h(i.name) + '</strong>' + (i.supplier ? '<small>' + h(i.supplier) + '</small>' : '') + '<small><button type="button" class="link" data-merch-edit="' + h(i.id) + '" aria-label="' + h('Edit ' + i.name) + '">Edit</button></small>';
 const costCell = s => s.unitCost === null ? '<span class="muted">Not known</span>' : h(cash(Math.round(s.unitCost)));
 const priceCell = i => i.price_cents === null || i.price_cents === undefined ? '<span class="muted">' + (typeOf(i) === 'custom' ? 'Priced per job' : 'No price yet') + '</span>' : h(priceText(i));
 const soldCell = s => s.sold ? h(s.sold) + ' for ' + h(cash(s.soldCents)) + (s.profit === null ? '' : '<small>' + h(cash(s.profit)) + ' profit</small>') : '<span class="muted">none yet</span>';
 const button = (kind, i, text, cls) => '<button type="button" class="' + cls + '" data-merch="' + kind + '" data-id="' + h(i.id) + '">' + text + '</button>';
 const split = i => { const vs = variantsOf(i); if (!vs.length) return ''; const parts = vs.map(v => ofVariant(i, moves, v) + ' ' + v.toLowerCase()), rest = stockOf(i, moves).stock - vs.reduce((t, v) => t + ofVariant(i, moves, v), 0); return '<small>' + h(parts.concat(rest ? [rest + ' not sorted'] : []).join(', ')) + '</small>'; };
 const stocked = list => table(['Item', 'On hand', 'Costs us', 'Price', 'Sold', ''], list.map(({ i, s }) => [nameCell(i),
  (s.moves ? '<strong' + (s.low || s.stock < 0 ? ' class="money-late"' : '') + '>' + h(s.stock) + '</strong>' : '<span class="muted">Not counted</span>') + (s.moves ? split(i) : '') + (s.stock < 0 ? '<small>below zero, needs a count</small>' : s.moves && s.low ? '<small>time to reorder</small>' : ''),
  costCell(s), priceCell(i), soldCell(s), '<div class="crm-actions">' + button('sold', i, 'Sell', 'btn small') + button('bought', i, 'Add stock', 'btn alt small') + button('used', i, 'Give out', 'link') + button('count', i, 'Count', 'link') + '</div>']), h);
 const custom = list => table(['Item', 'Costs us', 'Price', 'Ordered', ''], list.map(({ i, s }) => [nameCell(i), costCell(s), priceCell(i), soldCell(s), '<div class="crm-actions">' + button('order', i, 'New order', 'btn small') + '</div>']), h);
 const sections = TYPES.map(([type, title, note]) => { const list = all.filter(x => typeOf(x.i) === type); return '<section class="card" data-merch-type="' + type + '"><div class="section-head"><div><h3>' + h(title) + '</h3><p class="tiny muted">' + h(note) + '</p></div><button type="button" class="btn alt small" data-merch-new="' + type + '">+ New item</button></div>' + (list.length ? (type === 'custom' ? custom : stocked)(list) : '<p class="muted">Nothing here yet.</p>') + '</section>'; }).join('');
 const recent = history(moves, 200);
 return '<div class="crm money merch"><div class="section-head"><div><p class="eyebrow">AI Gents</p><h2>Merchandise</h2><p class="muted">Physical items: what is on hand, what it costs and who bought it.</p></div></div>' +
  tiles([['Sales', cash(sum(s => s.soldCents)), sum(s => s.sold) + ' items sold'], ['Profit', cash(sum(s => s.profit || 0)), 'after what the items cost'], ['Not paid yet', cash(unpaid.reduce((t, x) => t + x.total_cents, 0)), unpaid.length + ' sale' + (unpaid.length === 1 ? '' : 's')], ['To reorder', low.length, low.map(x => x.i.name).join(', ')]], h) +
  sections +
  '<section class="card"><h3>Orders, sales and stock</h3>' + (recent.length ? moveTable(recent, moves, items, h, x => { const p = m.byKey.get(x.profile_key); return clientLink(p?.key, p?.name || x.who || '', h); }) : '<p class="muted">Nothing yet. Tap Count on a stocked item to put in what you have today, or New order on a custom one.</p>') + '</section></div>';
}

const whole = v => /^\d+$/.test(v) && Number(v) <= 1000000 ? Number(v) : null;
export function merchWire({ root, supabase, rows, escape: h, notify, reload, staffEmail }) {
 const box = root.querySelector('.merch'); if (!box) return;
 const client = box.dataset.merchClient || null; // set on a client's profile, where the client is already known
 const items = itemsOf(rows), moves = rows[MOVES] || [], m = moneyModel(rows, staffEmail), add = row => supabase.from(MOVES).insert(row);
 if (!client) wireClientLinks(root);
 root.querySelectorAll('[data-merch]').forEach(b => b.onclick = () => {
  const kind = b.dataset.merch, custom = items.filter(x => typeOf(x) === 'custom'), i = items.find(x => x.id === b.dataset.id) || custom[0]; if (!i) return notify('Add a custom item on the Merchandise page first.');
  const colors = variantsOf(i), color = colors.length ? [['variant', 'Color or version', { options: colors.map(v => [v, v]) }]] : [];
  const s = stockOf(i, moves), min = Math.max(1, i.min_quantity || 1);
  const who = [['client', 'Client', { options: clientOptions(m.people, 'Somebody not in the CRM') }], ['who', 'Who (optional)', { show: v => !v.client }]], date = ['moved_on', 'Date', { type: 'date', value: m.today, required: true }], notes = ['notes', 'Notes (optional)', { max: 1000 }];
  const each = kind === 'sold' ? i.price_cents : i.cost_cents, price = q => each === null || each === undefined || !q ? '' : dollars(each * q);
  // The total follows the quantity until somebody types their own total.
  let typed = false; const change = (name, f) => { if (name === 'total') typed = true; if (name === 'quantity' && !typed && f.total) f.total.value = price(whole(f.quantity.value)); };
  if (kind === 'count') return moneyDialog({ h, title: 'Count: ' + i.name, change: (name, f) => { if (name === 'variant') f.quantity.value = Math.max(0, ofVariant(i, moves, f.variant.value)); }, note: s.moves ? 'The Office thinks there are ' + s.stock + (colors.length ? ' in all. Count one color at a time.' : '.') : '', fields: [...color, ['quantity', 'How many are there now', { type: 'number', value: s.moves ? Math.max(0, colors.length ? ofVariant(i, moves, colors[0]) : s.stock) : '', required: true }], ['reorder_at', 'Remind me to reorder at (blank for no reminder)', { type: 'number', value: i.reorder_at }]], save: async v => {
   const q = whole(v.quantity), at = v.reorder_at === '' ? null : whole(v.reorder_at); if (q === null || (v.reorder_at !== '' && at === null)) return 'Type whole numbers, like 10.';
   if (at !== (i.reorder_at ?? null)) { const bad = failed(await supabase.from(MENU).update({ reorder_at: at, updated_at: new Date().toISOString() }).eq('id', i.id)); if (bad) return bad; }
   const had = colors.length ? ofVariant(i, moves, v.variant) : s.stock;
   if (q !== had) { const bad = failed(await add({ item_id: i.id, variant: v.variant || null, kind: 'count', quantity: q - had, moved_on: m.today })); if (bad) return bad; }
   notify(i.name + (v.variant ? ', ' + v.variant.toLowerCase() : '') + ': ' + q + ' on hand.'); await reload(); } });
  if (kind === 'order') {
   // On a profile the item is picked in the form, so prices follow both the item and the quantity until typed over.
   const hand = { total: false, cost: false }, picked = f => client ? custom.find(x => x.id === f.item_id.value) : i, at = (c, q) => c === null || c === undefined || !q ? '' : dollars(c * q);
   const sync = (name, f) => { if (name in hand) hand[name] = true; const x = picked(f); if (name === 'item_id') f.quantity.value = Math.max(1, x.min_quantity || 1); if (name === 'item_id' || name === 'quantity') for (const [k, c] of [['total', x.price_cents], ['cost', x.cost_cents]]) if (!hand[k]) f[k].value = at(c, whole(f.quantity.value)); };
   return moneyDialog({ h, change: sync, title: client ? 'New order for ' + (m.byKey.get(client)?.name || 'this client') : 'New order: ' + i.name, note: 'The cost counts as money out in Accounting by itself, so do not add it there again. If the client\u2019s setup price already covers this, type 0 as the price.',
    fields: [...(client ? [['item_id', 'Item', { value: i.id, options: custom.map(x => [x.id, x.name]) }]] : [who[0], who[1]]), ['notes', 'What they want: size, color, design (optional)', { max: 1000 }], ['quantity', 'How many', { type: 'number', value: min, required: true }], ['total', 'Total price to the client in dollars', { type: 'money', value: at(i.price_cents, min), required: true }], ['cost', 'Total it costs us in dollars', { type: 'money', value: at(i.cost_cents, min), required: true }], ['made_by', 'Made by (optional)', { value: client ? '' : i.supplier }], ['moved_on', 'Order date', { type: 'date', value: m.today, required: true }], ['paid', 'Paid already?', { options: [['no', 'Not yet'], ['yes', 'Yes']] }]],
    save: async v => {
     const q = whole(v.quantity), total = toCents(v.total), cost = toCents(v.cost); if (!q) return 'Type how many as a whole number, like 10.'; if (total === null || cost === null) return 'Type amounts in dollars, like 150.'; if (v.moved_on > m.today) return 'The date cannot be in the future.';
     // Both rows go in together or not at all.
     const x = client ? custom.find(y => y.id === v.item_id) : i, key = client || v.client || null, order = { item_id: x.id, order_id: crypto.randomUUID(), moved_on: v.moved_on, profile_key: key }, bad = failed(await add([
      { ...order, kind: 'bought', quantity: q, total_cents: cost, paid_on: null, who: v.made_by || null, notes: null },
      { ...order, kind: 'sold', quantity: -q, total_cents: total, paid_on: v.paid === 'yes' ? v.moved_on : null, who: (m.byKey.get(key)?.name || v.who || '').slice(0, 200) || null, notes: v.notes || null }])); if (bad) return bad;
     notify('Order saved: ' + q + ' \u00d7 ' + x.name + '.'); await reload(); } });
  }
  const sold = kind === 'sold', start = kind === 'used' ? 1 : min;
  moneyDialog({ h, change, title: (sold ? 'Sell: ' : kind === 'used' ? 'Give out: ' : 'Add stock: ') + i.name, note: sold ? (i.notes ? i.notes.replace(/\.?$/, '. ') : '') + 'If this is already in the client\u2019s setup price, use Give out instead, so the money is not counted twice.' : kind === 'used' ? 'For free samples, and items already included in a client\u2019s service.' : 'What you paid counts as money out in Accounting. Do not add it there again.',
   fields: [...color, ['quantity', 'How many', { type: 'number', value: start, required: true }], ...(kind === 'used' ? [] : [['total', sold ? 'Total price in dollars' : 'Total you paid in dollars', { type: 'money', value: price(start), required: true }]]), ...(kind === 'bought' ? [['who', 'Bought from (optional)', { value: i.supplier }]] : who), date, ...(sold ? [['paid', 'Paid already?', { options: [['yes', 'Yes'], ['no', 'Not yet']] }]] : []), notes],
   save: async v => {
    const q = whole(v.quantity), cents = kind === 'used' ? null : toCents(v.total); if (!q) return 'Type how many as a whole number, like 10.'; if (kind !== 'used' && cents === null) return 'Type the total in dollars, like 150.'; if (v.moved_on > m.today) return 'The date cannot be in the future.';
    const p = m.byKey.get(v.client), bad = failed(await add({ item_id: i.id, variant: v.variant || null, kind, quantity: kind === 'bought' ? q : -q, total_cents: cents, moved_on: v.moved_on, paid_on: sold && v.paid === 'yes' ? v.moved_on : null, profile_key: v.client || null, who: (p?.name || v.who || '').slice(0, 200) || null, notes: v.notes || null })); if (bad) return bad;
    notify(q + ' × ' + i.name + (sold ? ' sold.' : kind === 'used' ? ' given out.' : ' added.')); await reload(); } });
 });
 root.querySelectorAll('[data-merch-paid]').forEach(b => b.onclick = () => { const x = moves.find(y => y.id === b.dataset.merchPaid); moneyDialog({ h, title: 'Mark paid: ' + cash(x.total_cents), fields: [['paid_on', 'Date received', { type: 'date', value: m.today, required: true }]], save: async v => { if (v.paid_on > m.today) return 'The date cannot be in the future.'; const bad = failed(await supabase.from(MOVES).update({ paid_on: v.paid_on, updated_at: new Date().toISOString() }).eq('id', x.id)); if (bad) return bad; notify('Marked paid.'); await reload(); } }); });
 root.querySelectorAll('[data-merch-delete]').forEach(b => b.onclick = async () => { const x = moves.find(y => y.id === b.dataset.merchDelete); if (!confirm('Undo this entry? Stock and money go back to what they were before it.')) return; const bad = failed(await (x.order_id ? supabase.from(MOVES).delete().eq('order_id', x.order_id) : supabase.from(MOVES).delete().eq('id', x.id))); if (bad) notify(bad); else { notify('Entry removed.'); await reload(); } });
 const types = TYPES.map(([k, l]) => [k, l]);
 const itemDialog = (i, type) => { const mine = i ? moves.some(x => x.item_id === i.id) : false; return moneyDialog({ h, title: i ? 'Edit: ' + i.name : 'New item', note: i ? 'The name and price are the same ones the Service menu uses.' : type === 'own' ? 'This stays off the Service menu, so it does not show on client records.' : 'With a price, it also goes on the Service menu so you can add it to a client.',
  fields: [['name', 'Name', { value: i?.name, required: true, placeholder: type === 'custom' ? 'Vehicle magnets' : 'T-shirt' }], ['merch_type', 'Kind', { value: type, options: types }], ['price', 'Price each in dollars (blank if it depends on the job)', { type: 'money', value: dollars(i?.price_cents) }], ['cost', 'What one costs us in dollars (optional)', { type: 'money', value: dollars(i?.cost_cents) }], ['supplier', 'Where we get it (optional)', { value: i?.supplier }], ['variants', 'Colors or versions we stock, with commas between (optional)', { value: variantsOf(i || {}).join(', '), placeholder: 'White, Black', show: v => v.merch_type !== 'custom' }], ['min_quantity', 'Smallest order', { type: 'number', value: i?.min_quantity || 1, required: true }], ['reorder_at', 'Remind me to reorder at (optional)', { type: 'number', value: i?.reorder_at, show: v => v.merch_type !== 'custom' }], ...(i ? [['on_menu', 'On the Service menu, so it can go on a client', { value: i.active === false ? 'no' : 'yes', options: [['yes', 'Yes'], ['no', 'No']] }]] : [])],
  removeText: 'Remove item', remove: i && !mine ? async () => { const bad = failed(await supabase.from(MENU).update({ merch_type: null, active: false, updated_at: new Date().toISOString() }).eq('id', i.id)); if (bad) return bad; notify(i.name + ' removed.'); await reload(); } : null,
  save: async v => {
   const price = toCents(v.price), cost = toCents(v.cost), min = whole(v.min_quantity), at = v.reorder_at === '' ? null : whole(v.reorder_at); if ((v.price && price === null) || (v.cost && cost === null)) return 'Type amounts in dollars, like 25.'; if (!min || min > 9999 || (v.reorder_at !== '' && at === null)) return 'Type whole numbers, like 10.';
   if (v.on_menu === 'yes' && price === null) return 'Set a price first, or choose No for the Service menu.';
   const variants = [...new Set((v.variants || '').split(',').map(x => x.trim()).filter(Boolean))]; if (variants.length > 20 || variants.some(x => x.length > 60)) return 'Use up to 20 short color names.';
   const row = { name: v.name, variants: variants.length && v.merch_type !== 'custom' ? variants : null, merch_type: v.merch_type, price_cents: price, cost_cents: cost, supplier: v.supplier || null, min_quantity: min, reorder_at: at, active: i ? v.on_menu === 'yes' : v.merch_type !== 'own' && price !== null };
   const group = items.find(x => x.group_name)?.group_name || 'Physical and outside items', bad = failed(await (i ? supabase.from(MENU).update({ ...row, updated_at: new Date().toISOString() }).eq('id', i.id) : supabase.from(MENU).insert({ ...row, kind: 'product', billing: 'one_time', group_name: group, unit: 'each', sort_order: 9999 }))); if (bad) return bad;
   notify(v.name + (i ? ' saved.' : ' added.')); await reload(); } }); };
 root.querySelectorAll('[data-merch-new]').forEach(b => b.onclick = () => itemDialog(null, b.dataset.merchNew));
 root.querySelectorAll('[data-merch-edit]').forEach(b => b.onclick = () => { const i = items.find(x => x.id === b.dataset.merchEdit); itemDialog(i, typeOf(i)); });
}
