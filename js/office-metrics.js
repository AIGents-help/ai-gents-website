// AI Gents business metrics for staff (owners, admins and managers). Every figure is counted
// from records already in The Office; nothing is estimated. Sections with no records say so.
import { buildProfiles } from '/js/office-crm.js';
import { billingData } from '/js/office-crm-billing.js';
import { moneyModel } from '/js/office-money.js';
import { total } from '/js/money-math.js';
import { checklistCount } from '/js/office-client-checklist.js';

const DAY = 86400000;
const cash = (cents, cur = 'usd') => new Intl.NumberFormat('en-US', { style: 'currency', currency: cur || 'usd', maximumFractionDigits: 0 }).format((Number(cents) || 0) / 100);
const day = s => s ? new Date(s).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
const sum = (arr, k = 'amount_cents') => arr.reduce((t, x) => t + (Number(x[k]) || 0), 0);
const within = (s, days) => s && Date.now() - new Date(s).getTime() <= days * DAY;
const lc = s => String(s || '').toLowerCase();
const PAID = ['paid'], OPEN = ['open', 'sent', 'draft', 'unpaid', 'overdue', 'uncollectible'];

function block(id, title, summary, body, h, open = false) {
 return '<details class="crm-section metrics-section" data-metrics="' + h(id) + '"' + (open ? ' open' : '') + '><summary><span>' + h(title) + '</span><span class="crm-count">' + h(summary) + '</span></summary><div class="crm-section-body">' + body + '</div></details>';
}
const tiles = (list, h) => '<div class="crm-figures">' + list.map(([k, v, note]) => '<div><span>' + h(k) + '</span><strong>' + h(v) + '</strong>' + (note ? '<small>' + h(note) + '</small>' : '') + '</div>').join('') + '</div>';
const table = (heads, rows, h) => rows.length ? '<div class="metrics-table"><table><thead><tr>' + heads.map(x => '<th>' + h(x) + '</th>').join('') + '</tr></thead><tbody>' + rows.map(r => '<tr>' + r.map(c => '<td>' + h(c) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>' : '';
const none = (what, h) => '<p class="tiny muted">No ' + h(what) + ' in The Office yet, so there is nothing to count.</p>';
const countBy = (arr, f) => arr.reduce((m, x) => { const k = f(x) || 'not set'; m[k] = (m[k] || 0) + 1; return m; }, {});

export function businessMetrics(rows, staffEmail) {
 const model = buildProfiles(rows, { staffEmail });
 const internal = new Set(model.profiles.filter(p => ['internal', 'brand'].includes(p.status)).flatMap(p => p.records.map(r => r.key)));
 const real = (table, list) => (list || []).filter(r => !internal.has(table + ':' + r.id));
 return { model, internal, real };
}

// Service value across client sheets (Services & billing on each profile): full value of what
// clients have, what is charged, and what is given away on trials. Planning amounts, not money in.
function serviceValueBlock(model, rows, h) {
 // The same prices and special cases as each client's Services & billing section.
 const totals = p => {
  const d = billingData(p, rows), t = d.totals;
  if (!d.features.length && !d.charges.length) return null;
  const v = { valueOnce: t.std.once, valueMonthly: t.std.monthly, chargedOnce: t.charge.once, chargedMonthly: t.charge.monthly, giftOnce: t.giftOnce, giftMonthly: t.giftMonthly };
  return { ...v, firstYearValue: v.valueOnce + 12 * v.valueMonthly, firstYearCharged: v.chargedOnce + 12 * v.chargedMonthly + t.charge.yearly, firstYearGift: v.giftOnce + 12 * v.giftMonthly };
 };
 const per = model.profiles.filter(p => !['internal', 'brand'].includes(p.status))
  .map(p => ({ p, t: totals(p) })).filter(x => x.t).sort((a, b) => b.t.firstYearValue - a.t.firstYearValue);
 if (!per.length) return block('service-value', 'Service value', 'no sheets yet', '<p class="tiny muted">No client has services ticked under Services they want yet.</p>', h);
 const tot = per.reduce((a, { t }) => { for (const k of ['valueOnce', 'valueMonthly', 'chargedOnce', 'chargedMonthly', 'giftOnce', 'giftMonthly', 'firstYearValue', 'firstYearCharged', 'firstYearGift']) a[k] = (a[k] || 0) + t[k]; return a; }, {});
 const both = (o, m) => [o || !m ? cash(o) : '', m ? cash(m) + '/mo' : ''].filter(Boolean).join(' + ');
 const body = tiles([['Full value', both(tot.valueOnce, tot.valueMonthly)], ['Charging', both(tot.chargedOnce, tot.chargedMonthly)], ['Giving away', both(tot.giftOnce, tot.giftMonthly)], ['First-year value', cash(tot.firstYearValue)], ['First-year charged', cash(tot.firstYearCharged)], ['First-year given away', cash(tot.firstYearGift)]], h) +
  table(['Client', 'First-year value', 'Charged', 'Given away'], per.map(({ p, t }) => [p.name, cash(t.firstYearValue), cash(t.firstYearCharged), cash(t.firstYearGift)]), h) +
  '<p class="tiny muted">From each client\u2019s Services & billing sheet. These are planned amounts, not money collected.</p>';
 return block('service-value', 'Service value', cash(tot.firstYearGift) + ' given away (first year)', body, h);
}

export function metricsPage({ rows, escape, staffEmail }) {
 const h = escape, { model, real } = businessMetrics(rows, staffEmail);
 const L = k => rows[k] || [];
 const profiles = model.profiles.filter(p => !['internal', 'brand'].includes(p.status));
 const byStatus = countBy(profiles, p => p.status);
 const clientIds = new Set(profiles.flatMap(p => p.clients.map(c => c.id)));
 const invoices = L('ag_invoices').filter(i => clientIds.has(i.client_id));
 const paid = invoices.filter(i => PAID.includes(lc(i.status))), open = invoices.filter(i => OPEN.includes(lc(i.status)) || !i.status);
 const today = new Date().toISOString().slice(0, 10), overdue = open.filter(i => i.due_date && i.due_date < today);
 const scans = real('ai_visibility_scans', L('ai_visibility_scans')), paidScans = scans.filter(s => s.paid_at);
 const subs = real('subscribers', L('subscribers')), inquiries = real('inquiries', L('inquiries')), prospects = real('ag_prospects', L('ag_prospects'));
 const course = subs.filter(s => /mastery|course/i.test(s.lead_magnet || '') || s.course_started_at);
 const projectIds = new Set(profiles.flatMap(p => p.projects.map(x => x.id)));
 const projects = L('ag_projects').filter(p => projectIds.has(p.id)), openProjects = projects.filter(p => !['completed'].includes(p.status));
 const tasks = L('ag_tasks').filter(t => projectIds.has(t.project_id)), openTasks = tasks.filter(t => t.status !== 'done');
 const lateTasks = openTasks.filter(t => t.due_date && t.due_date < today);
 const proposals = L('ag_proposals').filter(p => projectIds.has(p.project_id));
 const accepted = proposals.filter(p => ['accepted', 'approved', 'signed'].includes(lc(p.status))), sent = proposals.filter(p => p.published_at);
 const checklist = L('ag_client_checklist_items').filter(i => clientIds.has(i.client_id));
 const posts = L('ag_marketing_posts');
 const owners = countBy(profiles.filter(p => p.settings?.owner), p => p.settings.owner);
 const lateSteps = profiles.filter(p => p.settings?.next_step_due && p.settings.next_step_due < today);
 const cur = invoices[0]?.currency || 'usd';
 const scanRevenue = sum(paidScans, 'paid_amount_cents');

 const money = moneyModel(rows, staffEmail);
 const glance = tiles([
  ['Active clients', byStatus.active || 0], ['Prospects', byStatus.prospect || 0], ['Revenue collected', cash(total(money.inn), cur), 'from Billing & Accounting'],
  ['Still owed', cash(money.owed + sum(open), cur), overdue.length ? overdue.length + ' overdue' : ''], ['Open projects', openProjects.length], ['Leads last 30 days', scans.filter(s => within(s.created_at, 30)).length + subs.filter(s => within(s.created_at, 30)).length + inquiries.filter(s => within(s.created_at, 30)).length, 'AI Checks, sign-ups, inquiries']
 ], h);

 const revenue = (money.inn.length ? tiles([['Received in all', cash(total(money.inn), cur)], ['Monthly income', cash(money.monthlyNow, cur) + '/mo'], ['Owed to us now', cash(money.owed, cur)]], h) + '<p><button type="button" class="link" data-view="money">Open Billing & Accounting →</button></p>' : '') + ((invoices.length || paidScans.length) ? tiles([['Invoiced', cash(sum(invoices), cur)], ['Paid invoices', cash(sum(paid), cur)], ['Paid in last 30 days', cash(sum(paid.filter(i => within(i.stripe_synced_at || i.created_at, 30))), cur)], ['Paid AI Scans', paidScans.length + ' · ' + cash(scanRevenue)]], h) +
  table(['Client', 'Invoiced', 'Paid', 'Still owed'], profiles.filter(p => p.invoices.length).map(p => [p.name, cash(sum(p.invoices), cur), cash(sum(p.invoices.filter(i => PAID.includes(lc(i.status)))), cur), cash(sum(p.invoices.filter(i => OPEN.includes(lc(i.status)) || !i.status)), cur)]), h) +
  (overdue.length ? '<p class="eyebrow">Overdue</p>' + table(['Invoice', 'Client', 'Due', 'Amount'], overdue.map(i => [i.invoice_number || i.description || 'Invoice', profiles.find(p => p.clients.some(c => c.id === i.client_id))?.name || '', day(i.due_date + 'T12:00:00'), cash(i.amount_cents, i.currency)]), h) : '')
  : money.inn.length ? '' : none('payments', h));

 const pipeline = tiles([['Prospects', byStatus.prospect || 0], ['Proposals sent', sent.length + (sent.length ? ' · ' + cash(sum(sent)) : '')], ['Proposals accepted', accepted.length + (accepted.length ? ' · ' + cash(sum(accepted)) : '')], ['Next steps overdue', lateSteps.length]], h) +
  table(['Prospect list status', 'Count'], Object.entries(countBy(prospects, p => p.status)).sort((a, b) => b[1] - a[1]), h) +
  (lateSteps.length ? '<p class="eyebrow">Next steps past due</p>' + table(['Profile', 'Next step', 'Due', 'Owner'], lateSteps.map(p => [p.name, p.settings.next_step || '', day(p.settings.next_step_due + 'T12:00:00'), p.settings.owner || '']), h) : '') +
  (proposals.length ? '' : none('proposals', h));

 const leads = (scans.length || subs.length || inquiries.length) ? tiles([
  ['AI Scans run', scans.length, scans.filter(s => within(s.created_at, 30)).length + ' in last 30 days'], ['Reports unlocked', scans.filter(s => s.unlocked_at).length, 'gave an email'],
  ['Email sign-ups', subs.length, subs.filter(s => within(s.created_at, 30)).length + ' in last 30 days'], ['Course started', course.length, course.filter(s => s.completed_at).length + ' finished'],
  ['Website inquiries', inquiries.length, inquiries.filter(s => within(s.created_at, 30)).length + ' in last 30 days']], h) +
  '<p class="tiny muted">Your own test entries and team accounts are left out of these counts.</p>' : none('leads', h);

 const delivery = projects.length || checklist.length ? tiles([['Open projects', openProjects.length], ['Average progress', openProjects.length ? Math.round(openProjects.reduce((t, p) => t + (Number(p.progress) || 0), 0) / openProjects.length) + '%' : '—'], ['Open tasks', openTasks.length, lateTasks.length ? lateTasks.length + ' overdue' : ''], ['Checklist items done', checklist.filter(i => i.done_at).length + ' of ' + checklist.length]], h) +
  table(['Project', 'Client', 'Status', 'Progress', 'Target'], projects.map(x => [x.title, profiles.find(p => p.projects.includes(x))?.name || '', String(x.status || '').replaceAll('_', ' '), (x.progress ?? 0) + '%', x.target_date ? day(x.target_date + 'T12:00:00') : '']), h) : none('client projects', h);

 const marketing = posts.length ? tiles([['Posted', posts.filter(p => p.status === 'posted').length], ['Ready to post', posts.filter(p => ['ready', 'approved'].includes(p.status)).length], ['Ideas', posts.filter(p => p.status === 'idea').length], ['Posted last 30 days', posts.filter(p => p.status === 'posted' && within(p.updated_at || p.created_at, 30)).length]], h) : none('marketing posts', h);

 const team = Object.keys(owners).length ? table(['Owner', 'Profiles', 'Next steps overdue'], Object.entries(owners).sort((a, b) => b[1] - a[1]).map(([o, n]) => [o, n, lateSteps.filter(p => p.settings.owner === o).length]), h) : '<p class="tiny muted">No profile has an owner yet. Set one in a profile\'s "Contact & next step" section.</p>';

 return '<div class="metrics">' + '<div class="section-head"><div><h2>Business metrics</h2><p>AI Gents totals counted from the records in The Office. Open a section for the details.</p></div></div>' +
  block('glance', 'At a glance', 'totals', glance, h, true) +
  serviceValueBlock(model, rows, h) +
  block('revenue', 'Revenue & billing', cash(total(money.inn), cur) + ' collected', revenue, h) +
  block('pipeline', 'Sales pipeline', (byStatus.prospect || 0) + ' prospects', pipeline, h) +
  block('leads', 'Lead generation', scans.length + subs.length + inquiries.length + ' leads', leads, h) +
  block('delivery', 'Delivery', openProjects.length + ' open projects', delivery, h) +
  block('marketing', 'Marketing', posts.length + ' posts', marketing, h) +
  block('team', 'Owners & workload', Object.keys(owners).length + ' owners', team, h) + '</div>';
}

// The two numbers at the top of the Overview. Clients = the CRM's active clients (same figure as the
// Business metrics card). Open tasks = what is still to do on client profiles, plus open project tasks.
export function overviewCounts({ rows, staffEmail }) {
 const profiles = businessMetrics(rows, staffEmail).model.profiles.filter(p => !['internal', 'brand'].includes(p.status));
 return {
  clients: profiles.filter(p => p.status === 'active').length,
  openTasks: checklistCount(rows, profiles.flatMap(p => p.clients.map(c => c.id))).open + profiles.flatMap(p => p.tasks).filter(t => t.status !== 'done').length
 };
}

export function metricsOverviewCard({ rows, escape, staffEmail }) {
 const h = escape, { model } = businessMetrics(rows, staffEmail);
 const profiles = model.profiles.filter(p => !['internal', 'brand'].includes(p.status)), by = countBy(profiles, p => p.status);
 const clientIds = new Set(profiles.flatMap(p => p.clients.map(c => c.id))), inv = (rows.ag_invoices || []).filter(i => clientIds.has(i.client_id)), money = moneyModel(rows, staffEmail);
 return '<section class="card" style="margin-bottom:20px"><div class="section-head"><div><h2>Business metrics</h2><p>Clients, money in, pipeline and leads.</p></div><button type="button" class="btn alt small" data-view="metrics">Open metrics →</button></div>' +
  tiles([['Active clients', by.active || 0], ['Prospects', by.prospect || 0], ['Money received', cash(total(money.inn))], ['Still owed', cash(money.owed + sum(inv.filter(i => OPEN.includes(lc(i.status)) || !i.status)))]], h) + '</section>';
}
