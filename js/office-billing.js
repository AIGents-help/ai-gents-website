// Billing section of The Office: billing plans (what each client is on), invoice records and
// payments. Staff can add, edit and delete plans and any invoice that is not linked to Stripe.
// Nothing here sends an invoice, emails a client or charges a card.

const KINDS = [['monthly', 'Monthly'], ['quarterly', 'Quarterly'], ['annual', 'Annual'], ['one_time', 'One-time'], ['milestone', 'Milestone']];
const PLAN_STATUSES = [['draft', 'Draft (not billing yet)'], ['active', 'Active'], ['paused', 'Paused'], ['ended', 'Ended']];
const INVOICE_STATUSES = [['draft', 'Draft'], ['open', 'Sent, awaiting payment'], ['paid', 'Paid'], ['void', 'Void'], ['uncollectible', 'Uncollectible']];
const METHODS = [['', 'Not set'], ['stripe', 'Stripe'], ['card', 'Card'], ['ach', 'ACH / bank transfer'], ['check', 'Check'], ['cash', 'Cash'], ['other', 'Other']];
const label = (list, v) => (list.find(x => x[0] === v) || [v, v || ''])[1];
const money = (cents, cur = 'usd') => new Intl.NumberFormat('en-US', { style: 'currency', currency: cur || 'usd' }).format((Number(cents) || 0) / 100);
const monthly = p => p.kind === 'monthly' ? p.amount_cents : p.kind === 'quarterly' ? p.amount_cents / 3 : p.kind === 'annual' ? p.amount_cents / 12 : 0;
const manual = i => !i.external_stripe_invoice_id;
const today = () => new Date().toISOString().slice(0, 10);

export function billingSummary(rows) {
 const plans = rows.ag_billing_plans || [], invoices = rows.ag_invoices || [], year = String(new Date().getFullYear());
 return {
  mrr: plans.filter(p => p.status === 'active').reduce((s, p) => s + monthly(p), 0),
  activePlans: plans.filter(p => p.status === 'active').length,
  open: invoices.filter(i => i.status === 'open').reduce((s, i) => s + Number(i.amount_cents || 0), 0),
  overdue: invoices.filter(i => i.status === 'open' && i.due_date && i.due_date < today()).length,
  paidYear: invoices.filter(i => i.status === 'paid' && String(i.paid_at || i.created_at || '').startsWith(year)).reduce((s, i) => s + Number(i.amount_cents || 0), 0),
  drafts: invoices.filter(i => i.status === 'draft').length
 };
}

export function billingPage({ rows, staff, escape, clientName, projectName }) {
 const h = escape, invoices = rows.ag_invoices || [], plans = rows.ag_billing_plans || [];
 const preparations = rows.ag_stripe_invoice_preparations || [], allocations = rows.ag_scope_invoice_allocations || [], scopes = rows.ag_scope_packages || [];
 if (!staff) {
  return '<div class="section-head"><div><h2>Billing</h2><p>Your invoices and payments.</p></div></div><section class="card">' + (invoices.length ? invoices.map(i =>
   '<div class="item"><div><strong>' + h(i.invoice_number || i.description || 'Invoice') + '</strong><small>' + h(label(INVOICE_STATUSES, i.status)) + (i.due_date ? ' · due ' + h(i.due_date) : '') + (i.paid_at ? ' · paid ' + h(i.paid_at) : '') + '</small></div><div class="action-area"><strong>' + h(money(i.amount_cents, i.currency)) + '</strong>' +
   (typeof i.hosted_invoice_url === 'string' && /^https:\/\//.test(i.hosted_invoice_url) ? '<a class="btn alt small" target="_blank" rel="noopener noreferrer" href="' + h(i.hosted_invoice_url) + '">View invoice ↗</a>' : '') + '</div></div>').join('') : '<div class="empty">No invoices yet.</div>') + '</section>';
 }
 const s = billingSummary(rows);
 const tile = (title, value, note) => '<div class="card"><div class="eyebrow">' + h(title) + '</div><div class="stat">' + h(value) + '</div><small class="muted">' + h(note) + '</small></div>';
 const planRow = p => '<div class="item"><div><strong>' + h(clientName(p.client_id)) + ' · ' + h(p.name) + '</strong><small>' + h(label(KINDS, p.kind)) + ' · ' + h(label(PLAN_STATUSES, p.status).replace(/ \(.*\)/, '')) +
  (p.project_id ? ' · ' + h(projectName(p.project_id)) : '') + (p.next_bill_date ? ' · next bill ' + h(p.next_bill_date) : '') + (p.payment_method ? ' · ' + h(label(METHODS, p.payment_method)) : '') + '</small>' + (p.notes ? '<small>' + h(p.notes) + '</small>' : '') + '</div>' +
  '<div class="action-area"><strong>' + h(money(p.amount_cents, p.currency)) + (['monthly', 'quarterly', 'annual'].includes(p.kind) ? '<span class="tiny muted"> / ' + h({ monthly: 'mo', quarterly: 'qtr', annual: 'yr' }[p.kind]) + '</span>' : '') + '</strong>' +
  '<button class="btn small" type="button" data-plan-invoice="' + h(p.id) + '">Create invoice</button><button class="btn alt small" type="button" data-plan-edit="' + h(p.id) + '">Edit</button><button class="btn alt small" type="button" data-plan-delete="' + h(p.id) + '">Delete</button></div></div>';
 const invRow = i => {
  const alloc = allocations.find(a => a.invoice_id === i.id), plan = plans.find(p => p.id === i.plan_id);
  return '<div class="item"><div><strong>' + h(i.invoice_number || i.description || 'Billing draft') + ' · ' + h(clientName(i.client_id)) + '</strong><small>' + h(label(INVOICE_STATUSES, i.status)) +
   (i.project_id ? ' · ' + h(projectName(i.project_id)) : '') + (plan ? ' · plan: ' + h(plan.name) : '') + ' · due ' + h(i.due_date || 'not scheduled') + (i.status === 'open' && i.due_date && i.due_date < today() ? ' · OVERDUE' : '') +
   (i.paid_at ? ' · paid ' + h(i.paid_at) + (i.payment_method ? ' by ' + h(label(METHODS, i.payment_method)) : '') : '') + '</small>' +
   (i.description && i.invoice_number ? '<small>' + h(i.description) + '</small>' : '') +
   (alloc ? '<small>Accepted scope v' + h(scopes.find(p => p.id === alloc.package_id)?.version || '?') + ' · ' + h(alloc.milestone_label || 'Milestone') + '</small>' : '') + '</div>' +
   '<div class="action-area"><strong>' + h(money(i.amount_cents, i.currency)) + '</strong>' +
   (manual(i) ? (i.status === 'draft' ? '<button class="btn alt small" type="button" data-inv-status="' + h(i.id) + '" data-to="open">Mark sent</button>' : '') +
    (['draft', 'open'].includes(i.status) ? '<button class="btn small" type="button" data-inv-paid="' + h(i.id) + '">Record payment</button>' : '') +
    '<button class="btn alt small" type="button" data-inv-edit="' + h(i.id) + '">Edit</button><button class="btn alt small" type="button" data-inv-delete="' + h(i.id) + '">Delete</button>'
    : '<span class="pill">Stripe-linked</span>') +
   (i.status === 'draft' && manual(i) && !preparations.some(p => p.invoice_id === i.id) ? '<button class="btn alt small" type="button" data-stripe-test-draft="' + h(i.id) + '" hidden>Prepare TEST Stripe draft</button>' : '') +
   (i.external_stripe_invoice_id && i.stripe_livemode === false ? '<span class="pill">Stripe test draft</span>' : '') +
   (preparations.some(p => p.invoice_id === i.id && p.state === 'needs_reconciliation') ? '<span class="pill">Reconciliation needed</span>' : '') +
   (preparations.some(p => p.invoice_id === i.id && p.state === 'started') ? '<span class="pill">Preparation pending</span>' : '') +
   (i.status !== 'draft' && typeof i.hosted_invoice_url === 'string' && /^https:\/\//.test(i.hosted_invoice_url) ? '<a class="btn alt small" target="_blank" rel="noopener noreferrer" href="' + h(i.hosted_invoice_url) + '">Stripe invoice ↗</a>' : '') + '</div></div>';
 };
 const filters = '<div class="action-area" style="margin:0 0 12px">' + [['all', 'All'], ['draft', 'Drafts'], ['open', 'Awaiting payment'], ['paid', 'Paid'], ['void', 'Void']].map(([v, l], n) => '<button class="btn alt small" type="button" data-inv-filter="' + v + '" aria-pressed="' + (n === 0) + '">' + l + '</button>').join('') + '</div>';
 return '<div class="section-head"><div><h2>Billing</h2><p>What each client is on, what has been invoiced, and what has been paid.</p></div><div class="action-area"><button class="btn" type="button" data-new-plan>+ Billing plan</button><button class="btn alt" type="button" data-new-invoice>+ Invoice</button></div></div>' +
  '<div class="grid" style="margin-bottom:18px">' + tile('Monthly recurring', money(s.mrr), s.activePlans + ' active plan' + (s.activePlans === 1 ? '' : 's')) + tile('Awaiting payment', money(s.open), s.overdue ? s.overdue + ' overdue' : 'none overdue') + tile('Paid this year', money(s.paidYear), 'recorded payments') + tile('Drafts', String(s.drafts), 'not sent yet') + '</div>' +
  '<section class="card" style="margin-bottom:18px"><div class="section-head"><h3 style="margin:0">Billing plans</h3><span class="tiny muted">Draft plans do not count toward recurring revenue.</span></div>' +
  (plans.length ? plans.map(planRow).join('') : '<div class="empty">No billing plans yet. Add one per client: what they pay, how often, and how.</div>') + '</section>' +
  '<section class="card"><div class="section-head"><h3 style="margin:0">Invoices &amp; payments</h3></div>' + filters +
  (invoices.length ? invoices.map(i => '<div data-inv-row="' + h(i.status) + '">' + invRow(i) + '</div>').join('') : '<div class="empty">No invoices yet. Create one from a billing plan or with + Invoice. Nothing is sent to the client.</div>') + '</section>' +
  '<p class="tiny muted" style="margin-top:12px">Records only: no invoice is emailed and no card is charged from here. <span id="stripe-gateway-status">Checking Stripe test gateway…</span></p>';
}

function dialog({ title, note = '', body, submit = 'Save', onSubmit, h }) {
 const el = document.createElement('div'); el.className = 'dialog';
 el.innerHTML = '<div class="dialog-card" role="dialog" aria-modal="true"><h2>' + h(title) + '</h2>' + (note ? '<p class="tiny muted">' + h(note) + '</p>' : '') + '<form>' + body + '<div class="dialog-buttons"><button type="button" class="btn alt" data-cancel>Cancel</button><button type="submit" class="btn">' + h(submit) + '</button></div></form></div>';
 document.body.appendChild(el);
 const close = () => el.remove(), f = el.querySelector('form');
 el.querySelector('[data-cancel]').onclick = close; el.addEventListener('click', e => { if (e.target === el) close(); });
 f.onsubmit = async e => { e.preventDefault(); const b = f.querySelector('[type=submit]'); b.disabled = true; const v = Object.fromEntries([...new FormData(f)].map(([k, x]) => [k, String(x).trim()])); if (await onSubmit(v, f)) close(); else b.disabled = false; };
 return f;
}
const opt = (list, cur) => list.map(([v, l]) => '<option value="' + v + '"' + (String(cur ?? '') === v ? ' selected' : '') + '>' + l + '</option>').join('');
const cents = v => { const n = Math.round(Number(String(v || '').replace(/[$,]/g, '')) * 100); return Number.isSafeInteger(n) && n >= 0 ? n : null; };
const blank = v => v === '' || v == null ? null : v;

export function billingWire({ root, supabase, staff, reload, notify, rows = {}, escape }) {
 if (!staff) return;
 const h = escape || (s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
 const clients = rows.ag_clients || [], projects = rows.ag_projects || [], plans = rows.ag_billing_plans || [], invoices = rows.ag_invoices || [];
 const clientOpts = cur => '<option value="">Select client</option>' + clients.slice().sort((a, b) => String(a.company).localeCompare(String(b.company))).map(c => '<option value="' + h(c.id) + '"' + (c.id === cur ? ' selected' : '') + '>' + h(c.company) + '</option>').join('');
 const projectOpts = cur => '<option value="">No linked project</option>' + projects.map(p => '<option value="' + h(p.id) + '" data-client-id="' + h(p.client_id) + '"' + (p.id === cur ? ' selected' : '') + '>' + h(p.title) + '</option>').join('');
 const planOpts = cur => '<option value="">No plan</option>' + plans.map(p => '<option value="' + h(p.id) + '" data-client-id="' + h(p.client_id) + '"' + (p.id === cur ? ' selected' : '') + '>' + h(p.name) + '</option>').join('');
 const linkFilter = f => { const c = f.elements.client_id; const sync = () => ['project_id', 'plan_id'].forEach(n => { const s = f.elements[n]; if (!s) return; for (const o of s.options) o.hidden = !!o.value && o.dataset.clientId !== c.value; if (s.selectedOptions[0]?.hidden) s.value = ''; }); c.addEventListener('change', sync); sync(); };
 const run = async (msg, q) => { const { error } = await q; if (error) { notify(msg + ': ' + error.message); return false; } return true; };

 // Stripe test gateway (unchanged behaviour: TEST drafts only, never live).
 (async () => {
  const info = root.querySelector('#stripe-gateway-status');
  const { data, error } = await supabase.functions.invoke('ag-office-stripe-test', { body: { action: 'status' } });
  if (!info || !info.isConnected) return;
  const ready = !error && data?.test_ready === true;
  info.textContent = ready ? 'Stripe test draft gateway ready. Live billing remains disabled.' : 'Stripe gateway not configured yet.';
  root.querySelectorAll('[data-stripe-test-draft]').forEach(button => {
   button.hidden = !ready;
   button.onclick = async () => {
    if (!confirm('Create a TEST-only Stripe draft for this internal invoice? No email or charge will be sent.')) return;
    button.disabled = true;
    const result = await supabase.functions.invoke('ag-office-stripe-test', { body: { action: 'prepare_test_draft', invoice_id: button.dataset.stripeTestDraft } });
    if (result.error || result.data?.error) { notify(result.data?.error || 'Test draft preparation failed.'); button.disabled = false; }
    else { notify('Stripe test draft prepared. No customer email or charge was sent.'); await reload(); }
   };
  });
 })();

 root.querySelectorAll('[data-inv-filter]').forEach(b => b.onclick = () => {
  root.querySelectorAll('[data-inv-filter]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  root.querySelectorAll('[data-inv-row]').forEach(r => { r.hidden = b.dataset.invFilter !== 'all' && r.dataset.invRow !== b.dataset.invFilter; });
 });

 // ----- Billing plans -----
 const planForm = (p = {}) => dialog({ h, title: p.id ? 'Edit billing plan' : 'New billing plan', note: 'A plan records what the client pays and how often. It does not bill anyone by itself.', submit: p.id ? 'Save plan' : 'Add plan',
  body: '<label class="form-field">Client<select name="client_id" required>' + clientOpts(p.client_id) + '</select></label>' +
   '<label class="form-field">Plan name<input name="name" maxlength="200" required value="' + h(p.name || '') + '" placeholder="e.g. Command Center, monthly care"></label>' +
   '<label class="form-field">Billing<select name="kind">' + opt(KINDS, p.kind || 'monthly') + '</select></label>' +
   '<label class="form-field">Amount per period (USD)<input name="amount" inputmode="decimal" required value="' + (p.amount_cents != null ? (p.amount_cents / 100).toFixed(2) : '') + '"></label>' +
   '<label class="form-field">Status<select name="status">' + opt(PLAN_STATUSES, p.status || 'draft') + '</select></label>' +
   '<label class="form-field">Project (optional)<select name="project_id">' + projectOpts(p.project_id) + '</select></label>' +
   '<label class="form-field">Start date<input type="date" name="start_date" value="' + h(p.start_date || '') + '"></label>' +
   '<label class="form-field">Next bill date<input type="date" name="next_bill_date" value="' + h(p.next_bill_date || '') + '"></label>' +
   '<label class="form-field">End date<input type="date" name="end_date" value="' + h(p.end_date || '') + '"></label>' +
   '<label class="form-field">Billing contact<input name="billing_contact" maxlength="200" value="' + h(p.billing_contact || '') + '"></label>' +
   '<label class="form-field">Billing email<input type="email" name="billing_email" maxlength="320" value="' + h(p.billing_email || '') + '"></label>' +
   '<label class="form-field">Payment method<select name="payment_method">' + opt(METHODS, p.payment_method || '') + '</select></label>' +
   '<label class="form-field">Notes<textarea name="notes" maxlength="2000">' + h(p.notes || '') + '</textarea></label>',
  onSubmit: async v => {
   const amount_cents = cents(v.amount); if (amount_cents == null) { notify('Enter a valid amount.'); return false; }
   const row = { client_id: v.client_id, name: v.name, kind: v.kind, amount_cents, status: v.status, project_id: blank(v.project_id), start_date: blank(v.start_date), next_bill_date: blank(v.next_bill_date), end_date: blank(v.end_date), billing_contact: blank(v.billing_contact), billing_email: blank(v.billing_email), payment_method: blank(v.payment_method), notes: blank(v.notes), updated_at: new Date().toISOString() };
   const ok = await run('Could not save the plan', p.id ? supabase.from('ag_billing_plans').update(row).eq('id', p.id) : supabase.from('ag_billing_plans').insert(row));
   if (ok) { notify(p.id ? 'Plan saved.' : 'Plan added.'); await reload(); }
   return ok;
  } });
 root.querySelector('[data-new-plan]')?.addEventListener('click', () => { if (!clients.length) { notify('Add a client before creating a billing plan.'); return; } linkFilter(planForm()); });
 root.querySelectorAll('[data-plan-edit]').forEach(b => b.onclick = () => { const p = plans.find(x => x.id === b.dataset.planEdit); if (p) linkFilter(planForm(p)); });
 root.querySelectorAll('[data-plan-delete]').forEach(b => b.onclick = async () => {
  const p = plans.find(x => x.id === b.dataset.planDelete); if (!p) return;
  if (!confirm('Delete the billing plan "' + p.name + '"? Invoices made from it are kept and simply lose the link.')) return;
  b.disabled = true; if (await run('Could not delete the plan', supabase.from('ag_billing_plans').delete().eq('id', p.id))) { notify('Plan deleted.'); await reload(); } else b.disabled = false;
 });

 // ----- Invoices -----
 const invForm = (i = {}) => dialog({ h, title: i.id ? 'Edit invoice' : 'New invoice', note: 'Record only. Nothing is emailed or charged.', submit: i.id ? 'Save invoice' : 'Save draft',
  body: '<label class="form-field">Client<select name="client_id" required>' + clientOpts(i.client_id) + '</select></label>' +
   '<label class="form-field">Billing plan (optional)<select name="plan_id">' + planOpts(i.plan_id) + '</select></label>' +
   '<label class="form-field">Project (optional)<select name="project_id">' + projectOpts(i.project_id) + '</select></label>' +
   '<label class="form-field">Invoice number<input name="invoice_number" maxlength="100" value="' + h(i.invoice_number || '') + '" placeholder="AG-001"></label>' +
   '<label class="form-field">Description<input name="description" maxlength="500" value="' + h(i.description || '') + '" placeholder="e.g. December Command Center care"></label>' +
   '<label class="form-field">Amount (USD)<input name="amount" inputmode="decimal" required value="' + (i.amount_cents != null ? (i.amount_cents / 100).toFixed(2) : '') + '"></label>' +
   '<label class="form-field">Due date<input type="date" name="due_date" value="' + h(i.due_date || '') + '"></label>' +
   (i.id ? '<label class="form-field">Status<select name="status">' + opt(INVOICE_STATUSES, i.status) + '</select></label>' +
    '<label class="form-field">Paid on<input type="date" name="paid_at" value="' + h(i.paid_at || '') + '"></label>' +
    '<label class="form-field">Paid by<select name="payment_method">' + opt(METHODS, i.payment_method || '') + '</select></label>' : ''),
  onSubmit: async v => {
   const amount_cents = cents(v.amount); if (amount_cents == null) { notify('Enter a valid amount.'); return false; }
   const row = { client_id: v.client_id, plan_id: blank(v.plan_id), project_id: blank(v.project_id), invoice_number: blank(v.invoice_number), description: blank(v.description), amount_cents, due_date: blank(v.due_date) };
   if (i.id) Object.assign(row, { status: v.status, paid_at: v.status === 'paid' ? (blank(v.paid_at) || today()) : blank(v.paid_at), payment_method: blank(v.payment_method) });
   const ok = await run('Could not save the invoice', i.id ? supabase.from('ag_invoices').update(row).eq('id', i.id) : supabase.from('ag_invoices').insert({ ...row, currency: 'usd', status: 'draft' }));
   if (ok) { notify(i.id ? 'Invoice saved.' : 'Invoice draft saved. Nothing was sent.'); await reload(); }
   return ok;
  } });
 root.querySelector('[data-new-invoice]')?.addEventListener('click', () => { if (!clients.length) { notify('Add a client before creating an invoice.'); return; } linkFilter(invForm()); });
 root.querySelectorAll('[data-plan-invoice]').forEach(b => b.onclick = () => {
  const p = plans.find(x => x.id === b.dataset.planInvoice); if (!p) return;
  const n = invoices.length + 1;
  linkFilter(invForm({ client_id: p.client_id, plan_id: p.id, project_id: p.project_id, amount_cents: p.amount_cents, due_date: p.next_bill_date, description: p.name + (p.next_bill_date ? ' (' + p.next_bill_date + ')' : ''), invoice_number: 'AG-' + String(n).padStart(3, '0') }));
 });
 root.querySelectorAll('[data-inv-edit]').forEach(b => b.onclick = () => { const i = invoices.find(x => x.id === b.dataset.invEdit); if (i) linkFilter(invForm(i)); });
 root.querySelectorAll('[data-inv-status]').forEach(b => b.onclick = async () => {
  b.disabled = true; if (await run('Could not update', supabase.from('ag_invoices').update({ status: b.dataset.to }).eq('id', b.dataset.invStatus))) { notify('Marked as sent. (Nothing was emailed from here.)'); await reload(); } else b.disabled = false;
 });
 root.querySelectorAll('[data-inv-paid]').forEach(b => b.onclick = () => {
  const i = invoices.find(x => x.id === b.dataset.invPaid); if (!i) return;
  dialog({ h, title: 'Record payment', note: money(i.amount_cents, i.currency) + ' · ' + (i.invoice_number || i.description || 'Invoice'), submit: 'Mark paid',
   body: '<label class="form-field">Paid on<input type="date" name="paid_at" required value="' + today() + '"></label><label class="form-field">Paid by<select name="payment_method">' + opt(METHODS, i.payment_method || '') + '</select></label>',
   onSubmit: async v => { const ok = await run('Could not record payment', supabase.from('ag_invoices').update({ status: 'paid', paid_at: v.paid_at, payment_method: blank(v.payment_method) }).eq('id', i.id)); if (ok) { notify('Payment recorded.'); await reload(); } return ok; } });
 });
 root.querySelectorAll('[data-inv-delete]').forEach(b => b.onclick = async () => {
  const i = invoices.find(x => x.id === b.dataset.invDelete); if (!i) return;
  if (!confirm('Delete invoice ' + (i.invoice_number || i.description || '') + ' for ' + money(i.amount_cents, i.currency) + '? This cannot be undone. To keep a record, set it to Void instead.')) return;
  b.disabled = true; if (await run('Could not delete the invoice', supabase.from('ag_invoices').delete().eq('id', i.id))) { notify('Invoice deleted.'); await reload(); } else b.disabled = false;
 });
}
