// The sums behind Billing / Accounting and Merchandise. No page code here, so tests/money.mjs can run it.
// Dates are plain 'YYYY-MM-DD' text all the way through, so a time zone can never move a payment to another day.
const n = v => Number(v) || 0;
const pad = x => String(x).padStart(2, '0');
// A saved time becomes the day it was here.
export const dayOf = s => { if (!s) return ''; if (String(s).length === 10) return String(s); const d = new Date(s); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
export const todayText = () => dayOf(new Date());
export const monthOf = s => String(s || '').slice(0, 7);
const lastDay = (y, m) => new Date(y, m, 0).getDate();
// The same day n months later. The 31st becomes the last day of a shorter month.
export function plusMonths(day, k) {
 const [y, m, d] = day.split('-').map(Number), t = y * 12 + m - 1 + k, yy = Math.floor(t / 12), mm = t % 12 + 1;
 return yy + '-' + pad(mm) + '-' + pad(Math.min(d, lastDay(yy, mm)));
}
// Every day a repeating thing falls on, from its start up to and including `until`.
export function dueDays(start, repeats, until) {
 if (!start || start > until) return [];
 if (repeats === 'one_time') return [start];
 const step = repeats === 'yearly' ? 12 : 1, out = [];
 for (let i = 0; i < 2400; i++) { const d = plusMonths(start, i * step); if (d > until) break; out.push(d); }
 return out;
}

// Money in: { day, cents, who, key, what, how, from, id }. Each source is counted once.
export function moneyIn(rows) {
 const out = [], items = new Map((rows.ag_billable_items || []).map(i => [i.id, i]));
 for (const p of rows.ag_payments || []) out.push({ day: p.paid_on, cents: n(p.amount_cents), who: p.payer, key: p.profile_key, what: p.what, month: p.for_month, how: p.method, notes: p.notes, from: 'payment', id: p.id });
 for (const m of rows.ag_merch_moves || []) if (m.kind === 'sold' && m.paid_on && n(m.total_cents)) out.push({ day: m.paid_on, cents: n(m.total_cents), who: m.who || 'Merchandise sale', key: m.profile_key, what: 'merch', detail: items.get(m.item_id)?.name, from: 'merch', id: m.id });
 for (const s of rows.ai_visibility_scans || []) if (s.paid_at && n(s.paid_amount_cents)) out.push({ day: dayOf(s.paid_at), cents: n(s.paid_amount_cents), who: s.business_name, key: 'ai_visibility_scans:' + s.id, what: 'scan', how: 'stripe', from: 'scan', id: s.id });
 for (const o of rows.ag_template_orders || []) if (o.livemode && n(o.paid_cents)) out.push({ day: dayOf(o.created_at), cents: n(o.paid_cents), who: o.business, key: o.client_id ? 'ag_clients:' + o.client_id : null, what: 'website', how: 'stripe', from: 'order', id: o.id });
 for (const i of rows.ag_invoices || []) if (String(i.status).toLowerCase() === 'paid' && i.stripe_livemode !== false) out.push({ day: dayOf(i.stripe_synced_at || i.created_at), cents: n(i.amount_cents), who: 'Invoice ' + (i.invoice_number || ''), key: 'ag_clients:' + i.client_id, what: 'invoice', how: 'stripe', from: 'invoice', id: i.id });
 return out.sort((a, b) => b.day.localeCompare(a.day));
}
// Money out: every expense on each day it was due so far, plus merchandise bought.
export function moneyOut(rows, today = todayText()) {
 const out = [], items = new Map((rows.ag_billable_items || []).map(i => [i.id, i]));
 for (const e of rows.ag_expenses || []) {
  const until = e.ends_on && e.ends_on < today ? e.ends_on : today;
  for (const d of dueDays(e.starts_on, e.repeats, until)) out.push({ day: d, cents: n(e.amount_cents), label: e.label, who: e.paid_to, category: e.category, key: e.profile_key, from: 'expense', id: e.id });
 }
 for (const m of rows.ag_merch_moves || []) if (m.kind === 'bought' && n(m.total_cents)) out.push({ day: m.moved_on, cents: n(m.total_cents), label: items.get(m.item_id)?.name || 'Merchandise', who: m.who, category: 'merch', key: m.profile_key, from: 'merch', id: m.id });
 return out.sort((a, b) => b.day.localeCompare(a.day));
}
export const total = list => list.reduce((t, x) => t + x.cents, 0);

// What one client should have paid by today. `fees` = what the services on their record add up to now.
// A month counts as paid once a payment is recorded for it, so a later price change never reopens old months.
export function clientAccount({ fees, info, payments, today = todayText() }) {
 const monthly = n(fees.monthly), once = n(fees.once), start = info?.monthly_starts || null;
 const paidMonths = new Set(payments.filter(p => p.what === 'monthly').map(p => monthOf(p.for_month)));
 const started = !!start && start <= today;
 const unpaid = monthly && start ? dueDays(start, 'monthly', today).filter(d => !paidMonths.has(monthOf(d))) : [];
 const oncePaid = payments.filter(p => p.what === 'one_time').reduce((t, p) => t + n(p.amount_cents), 0);
 const markedPaid = !!info?.setup_paid_on;
 return { monthly, once, start, started, unpaid, owed: unpaid.length * monthly, oncePaid,
  onceLeft: markedPaid ? 0 : Math.max(0, once - oncePaid),
  // Marked paid on the client record, but nobody wrote down how much.
  amountMissing: markedPaid && !oncePaid };
}

// Stock and sales per item.
export function stockOf(item, moves) {
 const mine = moves.filter(m => m.item_id === item.id), sum = (kind, k) => mine.filter(m => m.kind === kind).reduce((t, m) => t + n(m[k]), 0);
 const boughtQty = sum('bought', 'quantity'), boughtCents = sum('bought', 'total_cents');
 const stock = mine.reduce((t, m) => t + n(m.quantity), 0), known = item.cost_cents !== null && item.cost_cents !== undefined;
 const unitCost = boughtQty ? boughtCents / boughtQty : known ? n(item.cost_cents) : null;
 const sold = -sum('sold', 'quantity'), soldCents = sum('sold', 'total_cents'), used = -sum('used', 'quantity');
 return { stock, sold, used, soldCents, unitCost, moves: mine.length, profit: unitCost === null ? null : soldCents - Math.round(unitCost * sold),
  low: item.reorder_at !== null && item.reorder_at !== undefined && stock <= item.reorder_at };
}

// A spreadsheet file. Text that a spreadsheet would run as a formula is made plain text.
export const csv = lines => lines.map(l => l.map(v => { let s = String(v ?? ''); if (typeof v !== 'number' && /^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',')).join('\r\n');
