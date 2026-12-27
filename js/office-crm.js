// The Office CRM: one profile per person or business, built from the existing tables
// (clients, prospects, inquiries, AI Scans, subscribers) plus everything linked to them
// (projects, proposals, tasks, invoices, checklist). Records change only through the edit
// buttons and the owner-only Delete in a profile; merging and splitting never change records. People's decisions live in ag_crm_profile_settings and ag_crm_links. Staff only.
import { checklistPanel, checklistWire, checklistCount } from '/js/office-client-checklist.js';
import { clientAccessPage, clientAccessWire } from '/js/office-client-access.js';
import { costOf, wageCents, menuItems, menuGroups, priceText, toCents, dollars } from '/js/office-services.js';
import { brandStats, brandCount, brandPlaceholder, brandWire } from '/js/office-brand-library.js';
import { billingSection, billingWire, allClientsBilling } from '/js/office-crm-billing.js';
import { investigatePanel, investigateWire } from '/js/office-investigate.js';
import { accountsSection, accountsWire } from '/js/office-crm-accounts.js';
import { finishedScans, gradeText, reportUrl, scanSection, scanWire } from '/js/office-ai-scan.js';
import { merchSection, merchWire } from '/js/office-merch.js';
import { siteStatsSection, siteStatsWire } from '/js/office-site-stats.js';
import { avatarHtml, snapshotUrl, siteUrl, uploadAvatar, pickImage } from '/js/office-avatars.js';

const SETTINGS = 'ag_crm_profile_settings', LINKS = 'ag_crm_links', INV = 'ag_crm_investigations';

// Record sources, in order of which record "leads" a profile.
const SOURCES = [
 { table: 'ag_clients', label: 'Client account', tab: 'clients', fields: r => ({ name: r.company, email: r.contact_email, person: r.contact_name, phone: r.phone }) },
 { table: 'ag_prospects', label: 'Prospect list', tab: 'prospects', fields: r => ({ name: r.business_name, person: r.contact_name, phone: r.phone, website: r.website, city: r.city }) },
 { table: 'inquiries', label: 'Website inquiry', tab: null, fields: r => ({ name: r.company, email: r.email, person: [r.first_name, r.last_name].filter(Boolean).join(' ') }) },
 { table: 'ai_visibility_scans', label: 'AI Scan', tab: null, fields: r => ({ name: r.business_name, email: r.email, person: r.first_name, phone: r.phone, website: r.website, city: [r.city, r.state].filter(Boolean).join(', ') }) },
 { table: 'subscribers', label: 'Subscriber', tab: 'subscribers', fields: r => ({ name: r.company, email: r.email, person: [r.first_name, r.last_name].filter(Boolean).join(' '), city: r.town }) }
];
const SOURCE = Object.fromEntries(SOURCES.map((s, i) => [s.table, { ...s, rank: i }]));

const STATUS = { active: 'Active', prospect: 'Prospect', past: 'Past client', brand: 'Our brand', internal: 'Team & internal' };
const DOCS = 'ag_crm_documents', VALUE = 'ag_crm_value_items';
// Each value-sheet line either follows a service on the AI Gents service menu (billable_item_id,
// with the menu's price unless value_override is set for this client) or stands alone (custom or
// an older build component, priced by value_cents). charged_cents null = charging the full value.
export function lineValue(i, menuById) {
 if (i.billable_item_id && !i.value_override) {
  const s = menuById.get(i.billable_item_id);
  if (!s) return i.value_cents ?? null;
  const v = i.billing === 'monthly' ? s.monthly_cents : s.price_cents;
  return v === undefined ? null : v;
 }
 return i.value_cents ?? null;
}
export const lineCharged = (i, menuById) => i.charged_cents === null || i.charged_cents === undefined ? lineValue(i, menuById) : Number(i.charged_cents);
export function valueTotals(items, menuById = new Map()) {
 const t = { valueOnce: 0, valueMonthly: 0, chargedOnce: 0, chargedMonthly: 0, costOnce: 0, costMonthly: 0, unpriced: 0 };
 for (const i of items) {
  const q = Number(i.quantity) || 1, m = i.billing === 'monthly', v = lineValue(i, menuById), c = lineCharged(i, menuById);
  if (v === null || v === undefined) t.unpriced++;
  else t[m ? 'valueMonthly' : 'valueOnce'] += Number(v) * q;
  if (c !== null && c !== undefined) t[m ? 'chargedMonthly' : 'chargedOnce'] += Number(c) * q;
  if (i.cost_cents !== null && i.cost_cents !== undefined) t[m ? 'costMonthly' : 'costOnce'] += Number(i.cost_cents) * q;
 }
 t.giftOnce = Math.max(0, t.valueOnce - t.chargedOnce); t.giftMonthly = Math.max(0, t.valueMonthly - t.chargedMonthly);
 t.firstYearValue = t.valueOnce + 12 * t.valueMonthly; t.firstYearGift = t.giftOnce + 12 * t.giftMonthly;
 t.firstYearCharged = t.chargedOnce + 12 * t.chargedMonthly;
 return t;
}

const kb = n => n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
const STOP = new Set(['llc', 'inc', 'co', 'corp', 'corporation', 'company', 'ltd', 'the', 'office', 'offices', 'pllc', 'pc', 'llp', 'and']);
const GENERIC_DOMAINS = new Set(['facebook.com', 'instagram.com', 'google.com', 'goo.gl', 'g.page', 'business.site', 'sites.google.com', 'linktr.ee', 'yelp.com', 'linkedin.com', 'x.com', 'twitter.com', 'tiktok.com', 'youtube.com', 'wixsite.com', 'godaddysites.com', 'square.site']);
const CLOSED_PROJECT = ['completed', 'cancelled', 'canceled', 'archived', 'closed'];
const CLIENT_STATUSES = [['lead', 'Lead'], ['active', 'Active'], ['paused', 'Paused'], ['archived', 'Archived']];
const PROSPECT_STATUSES = [['new', 'New'], ['contacted', 'Contacted'], ['talking', 'Talking'], ['won', 'Won'], ['not_a_fit', 'Not a fit']];
const SUB_STATUSES = [['active', 'Active'], ['customer', 'Customer'], ['unsubscribed', 'Unsubscribed'], ['bounced', 'Bounced']];
const TASK_STATUSES = [['todo', 'To do'], ['in_progress', 'In progress'], ['blocked', 'Blocked'], ['done', 'Done']];
const REPORT = 'https://aigents.help/ai-check?r=';
const select = (attr, id, opts, current, label, h) => '<select class="crm-inline-select" ' + attr + '="' + h(id) + '" aria-label="' + h(label) + '">' + opts.map(([v, l]) => '<option value="' + v + '"' + (v === current ? ' selected' : '') + '>' + h(l) + '</option>').join('') + '</select>';

export const normName = s => String(s || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(w => w && !STOP.has(w)).join(' ');
export const domainOf = s => {
 const raw = String(s || '').trim().toLowerCase();
 if (!raw) return '';
 const host = raw.replace(/^[a-z]+:\/\//, '').replace(/^www\./, '').split(/[\/?#:]/)[0];
 if (!host.includes('.') || GENERIC_DOMAINS.has(host) || [...GENERIC_DOMAINS].some(g => host.endsWith('.' + g))) return '';
 return host;
};
const cleanEmail = s => String(s || '').trim().toLowerCase();
const looksInternal = n => /\bai ?gents\b/.test(n) || /\btest\b/.test(n) || /\bqa\b/.test(n);
const when = r => r ? (r.updated_at || r.last_active_at || r.created_at || null) : null;
const latest = arr => arr.map(when).filter(Boolean).sort().pop() || null;
const day = s => s ? new Date(s).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
const cash = (cents, cur = 'usd') => new Intl.NumberFormat('en-US', { style: 'currency', currency: cur || 'usd' }).format((Number(cents) || 0) / 100);
const uniq = arr => [...new Set(arr.map(v => String(v || '').trim()).filter(Boolean))];
const pairKey = (a, b) => a < b ? a + '|' + b : b + '|' + a;

// ---------- Matching ----------
// Confident matches join automatically: same business name, or same website or email
// when only one side names a business. Anything less certain becomes a suggestion.
export function buildProfiles(rows, { staffEmail = '' } = {}) {
 const internalEmail = e => !e || e.endsWith('@aigents.help') || e === cleanEmail(staffEmail) || /@(test|example)\.(com|org)$/.test(e);
 const links = rows[LINKS] || [];
 const records = [];
 for (const src of SOURCES) for (const r of rows[src.table] || []) {
  const f = src.fields(r), key = src.table + ':' + r.id;
  const email = cleanEmail(f.email);
  records.push({ key, table: src.table, row: r, src, ...f, n: normName(f.name), domain: domainOf(f.website), email, matchEmail: internalEmail(email) ? '' : email });
 }
 const byKey = new Map(records.map(r => [r.key, r]));
 const parent = new Map(records.map(r => [r.key, r.key]));
 const find = k => { while (parent.get(k) !== k) { parent.set(k, parent.get(parent.get(k))); k = parent.get(k); } return k; };
 const union = (a, b) => { const x = find(a), y = find(b); if (x !== y) parent.set(y, x); };
 const blocked = new Set(), loner = new Set();
 for (const l of links) if (l.kind === 'separate') { if (l.target_key === '*') loner.add(l.record_key); else blocked.add(pairKey(l.record_key, l.target_key)); }
 const autoOk = (a, b) => !loner.has(a.key) && !loner.has(b.key) && !blocked.has(pairKey(a.key, b.key));
 const hints = [];
 const bucket = (keyFn) => { const m = new Map(); for (const r of records) { const k = keyFn(r); if (k) (m.get(k) || m.set(k, []).get(k)).push(r); } return m; };

 for (const group of bucket(r => r.n.length >= 3 ? r.n : '').values()) for (let i = 1; i < group.length; i++) if (autoOk(group[0], group[i])) union(group[0].key, group[i].key);
 const sideMatch = (keyFn, reason) => {
  for (const group of bucket(keyFn).values()) for (let i = 0; i < group.length; i++) for (let j = i + 1; j < group.length; j++) {
   const a = group[i], b = group[j];
   if (!autoOk(a, b)) continue;
   if (!a.n || !b.n || a.n === b.n) union(a.key, b.key); else hints.push({ a: a.key, b: b.key, reason });
  }
 };
 sideMatch(r => r.domain, 'same website');
 sideMatch(r => r.matchEmail, 'same email');
 // Similar names (one is the other plus extra words), e.g. "Bartholf" and "Bartholf Law".
 for (const group of bucket(r => r.n.split(' ')[0]).values()) for (let i = 0; i < group.length; i++) for (let j = i + 1; j < group.length; j++) {
  const a = group[i], b = group[j];
  if (a.n !== b.n && a.n.length >= 4 && b.n.length >= 4 && (a.n.startsWith(b.n + ' ') || b.n.startsWith(a.n + ' ')) && autoOk(a, b)) hints.push({ a: a.key, b: b.key, reason: 'similar name' });
 }
 for (const l of links) if (l.kind === 'merge' && byKey.has(l.record_key) && byKey.has(l.target_key)) union(l.target_key, l.record_key);

 const clusters = new Map();
 for (const r of records) { const root = find(r.key); (clusters.get(root) || clusters.set(root, []).get(root)).push(r); }
 const settingsRows = rows[SETTINGS] || [];
 rows.__aiScans = {};
 const profiles = [...clusters.values()].map(members => profileFrom(members, rows, settingsRows));
 const profileOf = new Map(); profiles.forEach(p => p.records.forEach(r => profileOf.set(r.key, p)));

 // Suggestions between different profiles, one per pair of profiles.
 const seen = new Map();
 for (const h of hints) {
  const pa = profileOf.get(h.a), pb = profileOf.get(h.b);
  if (!pa || !pb || pa === pb || pa.status === 'internal' || pb.status === 'internal') continue;
  const k = pairKey(pa.key, pb.key);
  const s = seen.get(k) || seen.set(k, { a: pa, b: pb, reasons: new Set(), pairs: [] }).get(k);
  s.reasons.add(h.reason); s.pairs.push([h.a, h.b]);
 }
 const suggestions = [...seen.values()].map(s => ({ ...s, reasons: [...s.reasons] }));
 profiles.forEach(p => { p.suggestions = suggestions.filter(s => s.a === p || s.b === p); });
 profiles.sort((a, b) => String(b.last || '').localeCompare(String(a.last || '')) || a.name.localeCompare(b.name));
 return { profiles, suggestions, profileOf };
}

function profileFrom(members, rows, settingsRows) {
 members.sort((a, b) => a.src.rank - b.src.rank || String(a.row.created_at || '').localeCompare(String(b.row.created_at || '')));
 const lead = members[0], of = t => members.filter(m => m.table === t).map(m => m.row);
 const clients = of('ag_clients'), clientIds = clients.map(c => c.id);
 const projects = (rows.ag_projects || []).filter(p => clientIds.includes(p.client_id));
 const projectIds = projects.map(p => p.id);
 const proposals = (rows.ag_proposals || []).filter(p => projectIds.includes(p.project_id));
 const tasks = (rows.ag_tasks || []).filter(t => projectIds.includes(t.project_id));
 const invoices = (rows.ag_invoices || []).filter(i => clientIds.includes(i.client_id));
 const checklist = (rows.ag_client_checklist_items || []).filter(i => clientIds.includes(i.client_id));
 const scans = of('ai_visibility_scans'), subs = of('subscribers'), inquiries = of('inquiries'), prospects = of('ag_prospects');
 const keys = members.map(m => m.key);
 const settings = settingsRows.find(s => s.profile_key === lead.key) || settingsRows.filter(s => keys.includes(s.profile_key)).sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)))[0] || null;
 const names = uniq(members.map(m => m.name));
 const name = names[0] || uniq(members.map(m => m.person))[0] || uniq(members.map(m => m.email))[0] || 'Unnamed';
 const internal = members.every(m => looksInternal(normName(m.name || m.person)) || (!m.name && !m.matchEmail && m.email));
 const paidScan = scans.some(s => s.paid_at);
 const openProjects = projects.filter(p => !CLOSED_PROJECT.includes(String(p.status || '').toLowerCase()));
 // Anyone without a client account, open project or payment is a prospect. That includes people who
 // found the site on their own and signed up for the course; team and test records are kept out as internal.
 let auto = 'prospect';
 if (internal) auto = 'internal';
 else if (clients.some(c => !c.status || c.status === 'active' || c.status === 'paused') || openProjects.length || paidScan || subs.some(s => s.status === 'customer') || prospects.some(x => x.status === 'won')) auto = 'active';
 else if (clients.some(c => c.status === 'archived')) auto = 'past';
 const status = settings?.status_override || auto;
 const category = settings?.category || prospects.map(x => x.category).find(Boolean) || scans.map(x => x.category).find(Boolean) || '';
 const brand = settings?.brand || (status === 'brand' ? names[0] || '' : '');
 const docs = (rows[DOCS] || []).filter(d => keys.includes(d.profile_key));
 const runs = (rows[INV] || []).filter(r => keys.includes(r.profile_key)).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
 const brandLib = brandStats(rows.ag_brand_summary, keys);
 const valueItems = (rows[VALUE] || []).filter(v => keys.includes(v.profile_key)).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0) || String(a.created_at).localeCompare(String(b.created_at)));
 const course = subs.filter(s => /mastery|course/i.test(s.lead_magnet || '') || s.course_started_at || Number(s.progress_pct) > 0);
 const listSubs = subs.filter(s => !course.includes(s));
 const doneItems = checklist.filter(i => i.done_at).length;
 const openTasks = tasks.filter(t => t.status !== 'done');
 const pills = [];
 if (status === 'brand') pills.push(['Our brand', 'brand']); else if (clients.length) pills.push(['Client', 'client']);
 if (docs.length) pills.push([docs.length + ' doc' + (docs.length > 1 ? 's' : ''), 'docs']);
 if (brandLib.total) pills.push(['Brand ' + brandLib.onFile + '/8', 'brandlib']);
 if (projects.length) pills.push([projects.length > 1 ? projects.length + ' projects' : 'Project', 'project']);
 if (proposals.length) pills.push([proposals.length > 1 ? proposals.length + ' proposals' : 'Proposal', 'proposal']);
 if (openTasks.length) pills.push([openTasks.length + ' open task' + (openTasks.length > 1 ? 's' : ''), 'task']);
 if (checklist.length) pills.push(['Checklist ' + doneItems + '/' + checklist.length, 'checklist']);
 if (invoices.length) pills.push([invoices.length > 1 ? invoices.length + ' invoices' : 'Invoice', 'invoice']);
 if (scans.length) pills.push([scanLabel(scans), 'aicheck']);
 if (course.length) pills.push(['Course', 'course']);
 if (listSubs.length) pills.push(['Email list', 'subscriber']);
 if (inquiries.length) pills.push(['Inquiry', 'inquiry']);
 if (prospects.length) pills.push(['Prospect list', 'prospect']);
 // Active clients owe an AI Scan before and after the work. It goes on the one list their tasks are on.
 const websites = uniq([...members.map(m => m.website), settings?.website]), cities = uniq(members.map(m => m.city));
 const taskClient = status !== 'active' ? null : clients.find(c => checklist.some(i => i.client_id === c.id && !i.hidden_at)) || clients.find(c => c.status === 'active') || clients[0];
 if (taskClient) rows.__aiScans[taskClient.id] = { scans, name: taskClient.company, category, city: cities[0] || '', website: websites[0] || '' };
 const last = latest([...members.map(m => m.row), ...projects, ...proposals, ...tasks, ...invoices, ...checklist, ...docs, settings].filter(Boolean));
 return {
  key: lead.key, records: members, lead, name, names, status, autoStatus: auto, settings, pills, last, category, brand, brandLib, docs, valueItems, runs,
  people: uniq(members.map(m => m.person)), emails: uniq(members.map(m => m.email)), phones: uniq(members.map(m => m.phone)),
  websites, cities,
  clients, projects, openProjects, proposals, tasks, invoices, checklist, scans, subs, course, inquiries, prospects
 };
}

// ---------- Rendering ----------
const state = { filter: 'everyone', pill: '', owner: '', category: '', brand: '', sort: 'recent', q: '', open: null, showMatches: false };
export function crmSetOpen(recordKey) { state.open = recordKey || null; }
export function crmOpenKey() { return state.open || ''; }

const statusBadge = (s, h) => '<span class="crm-status crm-status-' + h(s) + '">' + h(STATUS[s] || s) + '</span>';
const pillHtml = (p, h) => '<span class="crm-pill crm-pill-' + h(p[1]) + '">' + h(p[0]) + '</span>';

function filtered(profiles) {
 const q = state.q.trim().toLowerCase();
 return profiles.filter(p => {
  // Our own sites stay out of the client list and its count, but a search finds them.
  if (state.filter === 'everyone' ? p.status === 'internal' || (p.status === 'brand' && !q) : state.filter !== 'all' && p.status !== state.filter) return false;
  if (state.pill && !p.pills.some(x => x[1] === state.pill)) return false;
  if (state.owner && (p.settings?.owner || '') !== state.owner) return false;
  if (state.category && p.category !== state.category) return false;
  if (state.brand && p.brand !== state.brand) return false;
  if (!q) return true;
  return [p.name, ...p.names, ...p.people, ...p.emails, ...p.phones, ...p.websites, ...p.cities, p.settings?.address, p.category, p.brand, p.settings?.owner, p.settings?.notes, ...p.docs.map(d => d.file_name)].some(v => String(v || '').toLowerCase().includes(q));
 }).sort(SORTS[state.sort] || SORTS.recent);
}
const byText = f => (a, b) => (f(a) ? 0 : 1) - (f(b) ? 0 : 1) || String(f(a) || '').localeCompare(String(f(b) || ''), 'en', { sensitivity: 'base' }) || a.name.localeCompare(b.name, 'en', { sensitivity: 'base' });
const SORTS = {
 recent: (a, b) => String(b.last || '').localeCompare(String(a.last || '')) || a.name.localeCompare(b.name),
 name: byText(p => p.name),
 owner: byText(p => p.settings?.owner),
 category: byText(p => p.category),
 brand: byText(p => p.brand),
 status: (a, b) => Object.keys(STATUS).indexOf(a.status) - Object.keys(STATUS).indexOf(b.status) || a.name.localeCompare(b.name)
};
const SORT_LABELS = [['recent', 'Last activity'], ['name', 'Name A–Z'], ['owner', 'Owner'], ['category', 'Category'], ['brand', 'Our brand'], ['status', 'Status']];

// The list shows only status, the course and the AI Scan (Tony's three pills). Everything else
// (documents, brand library, projects, checks...) stays inside the profile and in the Any activity filter.
function scanLabel(scans) {
 const last = finishedScans(scans).pop();
 return last ? 'AI Scan · ' + (last.grade || '?') + ' ' + (last.score ?? '') : 'AI Scan · not finished';
}
function courseLabel(course) {
 if (course.some(c => c.completed_at)) return 'Course · finished';
 const pct = Math.max(0, ...course.map(c => Number(c.progress_pct) || 0));
 return pct > 0 ? 'Course · ' + pct + '% done' : 'Course · signed up';
}

const extraPills = (p, h) => (p.course.length ? pillHtml([courseLabel(p.course), 'course'], h) : '') + (p.scans.length ? pillHtml([scanLabel(p.scans), 'aicheck'], h) : '');
function rowHtml(p, h) {
 const sub = uniq([p.status === 'brand' ? String(p.websites[0] || '').replace(/^https?:\/\//i, '').replace(/\/$/, '') : '', p.category, p.brand && p.brand !== p.name ? 'for ' + p.brand : '', p.people[0], p.emails.find(e => !e.endsWith('@aigents.help')), p.cities[0]]).join(' · ');
 return '<li><button type="button" class="crm-row' + (p.status === 'active' ? ' is-active' : '') + '" data-crm-open="' + h(p.key) + '">' + avatarHtml({ name: p.name, image: p.settings?.logo_url, website: p.websites[0], size: 40, h }) +
  '<span class="crm-row-main"><strong>' + h(p.name) + '</strong><small>' + h(sub || 'No contact details yet') + '</small>' + '</span>' +
  '<span class="crm-row-side"><span class="crm-pills">' + statusBadge(p.status, h) + extraPills(p, h) + '</span>' +
  '<small class="muted">' + (p.settings?.owner ? 'Owner: ' + h(p.settings.owner) + ' · ' : '') + (p.last ? 'Last activity ' + h(day(p.last)) : '') + '</small></span></button></li>';
}

function listBody(model, h) {
 const rows = filtered(model.profiles);
 return rows.length ? '<ul class="crm-list">' + rows.map(p => rowHtml(p, h)).join('') + '</ul>' : '<div class="empty">No one matches these filters.</div>';
}

function matchesPanel(model, h) {
 if (!model.suggestions.length) return '<div class="empty">No possible duplicates right now.</div>';
 return '<ul class="crm-matches">' + model.suggestions.map((s, i) =>
  '<li><span><strong>' + h(s.a.name) + '</strong> and <strong>' + h(s.b.name) + '</strong><small>' + h(s.reasons.join(', ')) + ' · ' + h(s.a.records.length + s.b.records.length) + ' records</small></span>' +
  '<span class="crm-actions"><button type="button" class="btn small" data-crm-merge="' + i + '">Same, merge</button><button type="button" class="btn alt small" data-crm-separate="' + i + '">Different, keep apart</button></span></li>').join('') + '</ul>';
}

export function crmPage({ rows, escape, staffEmail, pretty = s => String(s || ''), owner = false, userId = null }) {
 const h = escape, model = buildProfiles(rows, { staffEmail });
 if (state.open) {
  const p = model.profileOf.get(state.open);
  if (p) return profilePage(p, model, rows, h, { pretty, owner, userId });
  state.open = null;
 }
 const count = s => model.profiles.filter(p => s === 'everyone' ? !['internal', 'brand'].includes(p.status) : s === 'all' || p.status === s).length;
 const tabs = [['everyone', 'Clients & prospects'], ['active', 'Active'], ['prospect', 'Prospects'], ['past', 'Past clients'], ['brand', 'Our brands'], ['internal', 'Team & internal'], ['all', 'All']];
 const pillKinds = [['', 'Any activity'], ['client', 'Client account'], ['brandlib', 'Brand library'], ['project', 'Project'], ['proposal', 'Proposal'], ['task', 'Open tasks'], ['checklist', 'Checklist'], ['invoice', 'Invoice'], ['aicheck', 'AI Scan'], ['course', 'Course'], ['subscriber', 'Email list'], ['inquiry', 'Inquiry'], ['prospect', 'Prospect list']];
 const owners = uniq(model.profiles.map(p => p.settings?.owner)), cats = uniq(model.profiles.map(p => p.category)).sort(), brands = uniq(model.profiles.map(p => p.brand)).sort();
 const pick = (attr, label, any, list, cur) => '<select ' + attr + ' aria-label="' + label + '"><option value="">' + any + '</option>' + list.map(o => '<option' + (cur === o ? ' selected' : '') + '>' + h(o) + '</option>').join('') + '</select>';
 return '<div class="crm">' +
  '<div class="section-head"><div><h2>CRM</h2><p>Every client and prospect in one list. Open a profile to see everything about them.</p></div>' +
  '<div class="crm-actions"><button type="button" class="btn alt small" data-crm-toggle-matches>' + (state.showMatches ? 'Hide' : 'Review') + ' possible duplicates (' + model.suggestions.length + ')</button><button type="button" class="btn alt small" data-view="services">Service menu</button><button type="button" class="btn alt small" data-crm-new-client>+ Add client</button><button type="button" class="btn small" data-crm-new>+ Add prospect</button></div></div>' +
  (state.showMatches ? '<section class="card crm-match-card"><h3>Possible duplicates</h3><p class="tiny muted">These look like the same business but I wasn\'t sure, so they stay apart until you decide. Nothing is deleted either way.</p>' + matchesPanel(model, h) + '</section>' : '') +
  allClientsBilling(model, rows, h) +
  '<div class="crm-tabs" role="tablist">' + tabs.map(([id, label]) => '<button type="button" role="tab" aria-selected="' + (state.filter === id) + '" class="' + (state.filter === id ? 'active' : '') + '" data-crm-filter="' + id + '">' + h(label) + ' <span>' + count(id) + '</span></button>').join('') + '</div>' +
  '<div class="crm-toolbar"><input type="search" placeholder="Search name, email, phone, notes…" value="' + h(state.q) + '" data-crm-search aria-label="Search the CRM">' +
  '<select data-crm-pill aria-label="Filter by activity">' + pillKinds.map(([v, l]) => '<option value="' + v + '"' + (state.pill === v ? ' selected' : '') + '>' + h(l) + '</option>').join('') + '</select>' +
  (owners.length ? pick('data-crm-owner', 'Filter by owner', 'Any owner', owners, state.owner) : '') +
  (cats.length ? pick('data-crm-category', 'Filter by category', 'Any category', cats, state.category) : '') +
  (brands.length ? pick('data-crm-brand', 'Filter by our brand', 'Any of our brands', brands, state.brand) : '') +
  '<label class="crm-sort">Sort<select data-crm-sort aria-label="Sort by">' + SORT_LABELS.map(([v, l]) => '<option value="' + v + '"' + (state.sort === v ? ' selected' : '') + '>' + h(l) + '</option>').join('') + '</select></label>' +
  (state.pill || state.owner || state.category || state.brand || state.q ? '<button type="button" class="link" data-crm-clear>Clear filters</button>' : '') + '</div>' +
  '<section class="card crm-list-card" data-crm-list>' + listBody(model, h) + '</section></div>';
}

// A website address as a link that opens in a new tab (http and https only)
function siteLink(raw, h) {
 const text = String(raw || '').trim();
 if (!text) return '';
 let url;
 try { url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) ? text : 'https://' + text); } catch { return h(text); }
 if (!/^https?:$/.test(url.protocol) || !url.hostname.includes('.')) return h(text);
 return '<a href="' + h(url.href) + '" target="_blank" rel="noopener noreferrer">' + h(text.replace(/^https?:\/\//i, '').replace(/\/$/, '')) + ' ↗</a>';
}

function section(id, title, count, body, { open = false, tab = null, tabLabel = '' } = {}, h) {
 return '<details class="crm-section" data-crm-section="' + h(id) + '"' + (open ? ' open' : '') + '><summary><span>' + h(title) + '</span>' + (count !== null ? '<span class="crm-count">' + h(count) + '</span>' : '') + '</summary><div class="crm-section-body">' + body +
  (tab ? '<p class="crm-tab-link"><button type="button" class="link" data-view="' + h(tab) + '">Open the full ' + h(tabLabel) + ' page →</button></p>' : '') + '</div></details>';
}
const line = (main, sub, side = '') => '<li><span><strong>' + main + '</strong>' + (sub ? '<small>' + sub + '</small>' : '') + '</span>' + (side ? '<span class="crm-line-side">' + side + '</span>' : '') + '</li>';

function profilePage(p, model, rows, h, ctx = {}) {
 const s = p.settings || {};
 // The main contact details, always on show at the top of the profile. What is missing says so.
 const mails = p.emails.filter(e => !e.endsWith('@aigents.help')), bill = (rows.ag_crm_billing || []).find(b => b.profile_key === s.profile_key || p.records.some(r => r.key === b.profile_key));
 const address = s.address || bill?.address || '', digits = v => v.replace(/[^0-9+]/g, '');
 const fact = (k, vals) => '<div><dt>' + h(k) + '</dt><dd>' + (vals.length ? vals.join('<br>') : '<span class="muted">Not on file</span>') + '</dd></div>';
 const contact = '<dl class="crm-facts">' +
  fact('Name', (p.names.length ? p.names : [p.name]).map(v => h(v))) + fact('Contact', p.people.map(v => h(v))) +
  fact('Email', (mails.length ? mails : p.emails).map(v => '<a href="mailto:' + h(v) + '">' + h(v) + '</a>')) +
  fact('Phone', p.phones.map(v => digits(v).length >= 7 ? '<a href="tel:' + h(digits(v)) + '">' + h(v) + '</a>' : h(v))) +
  fact('Address', address ? [h(address).replace(/\n/g, '<br>')] : p.cities.map(v => h(v))) + fact('Website', p.websites.map(w => siteLink(w, h))) + '</dl>';
 const owners = uniq([...(rows.ag_team_members || []).filter(m => m.active).map(m => m.email), ...model.profiles.map(x => x.settings?.owner)]);
 const plan = '<form class="crm-plan" data-crm-plan>' +
  '<label class="form-field">Status<select name="status_override"><option value="">Automatic (' + h(STATUS[p.autoStatus]) + ')</option>' + Object.entries(STATUS).map(([v, l]) => '<option value="' + v + '"' + (s.status_override === v ? ' selected' : '') + '>' + h(l) + '</option>').join('') + '</select></label>' +
  '<label class="form-field">Owner (who handles them)<input name="owner" maxlength="200" list="crm-owners" value="' + h(s.owner || '') + '" placeholder="e.g. Tony or Soni"><datalist id="crm-owners">' + owners.map(o => '<option value="' + h(o) + '">').join('') + '</datalist></label>' +
  (!p.clients.length && !p.prospects.length ? '<label class="form-field">Website<input name="website" maxlength="300" value="' + h(s.website || '') + '" placeholder="e.g. example.com"></label><label class="form-field">Address<input name="address" maxlength="500" value="' + h(s.address || '') + '"></label>' : '') +
  '<label class="form-field crm-wide">Notes<textarea name="notes" maxlength="5000" rows="3">' + h(s.notes || '') + '</textarea></label>' +
  '<div class="crm-wide"><button type="submit" class="btn small">Save</button>' + (s.updated_at ? ' <span class="tiny muted">Last saved ' + h(day(s.updated_at)) + '</span>' : '') + '</div></form>';

 const out = [];
 const edits = [...p.clients.map(c => '<button type="button" class="btn alt small" data-crm-edit-client="' + h(c.id) + '">Edit client details' + (p.clients.length > 1 ? ' (' + h(c.company) + ')' : '') + '</button>'),
  ...p.prospects.map(x => '<button type="button" class="btn alt small" data-crm-edit-prospect="' + h(x.id) + '">Edit prospect details' + (p.prospects.length > 1 ? ' (' + h(x.business_name) + ')' : '') + '</button>')].join('');
 // Finished AI Scan reports show here by themselves, read live from the scan (no second copy to keep in step).
 const reports = finishedScans(p.scans).reverse(), docCount = p.docs.length + reports.length;
 const reportLines = reports.map(x => line('AI Scan report · ' + h(gradeText(x)), 'doesaipromoteme.com · ' + h(day(x.created_at)) + (x.unlocked_at ? '' : ' · no email given, so the link opens the short version'),
   '<a class="link" href="' + h(reportUrl(x)) + '" target="_blank" rel="noopener">Open</a>')).join('');
 const docsHtml = (docCount ? '<ul class="crm-lines">' + reportLines + p.docs.map(d => line(h(d.file_name), h(kb(d.size_bytes)) + ' · added ' + h(day(d.created_at)) + (d.notes ? ' · ' + h(d.notes) : ''),
   '<button type="button" class="link" data-crm-doc-open="' + h(d.id) + '">Open</button><button type="button" class="link danger" data-crm-doc-remove="' + h(d.id) + '">Remove</button>')).join('') + '</ul>' : '<p class="tiny muted">No documents yet.</p>') +
  '<form class="crm-doc-upload" data-crm-doc-upload><label class="form-field">Add a document (up to 10 MB)<input type="file" name="file" required></label><label class="form-field">Note (optional)<input name="notes" maxlength="1000" placeholder="e.g. Signed scope, Dec 19"></label><button type="submit" class="btn small">Upload</button></form>' +
  '<p class="tiny muted">Staff only. Clients never see these files, even if they have a portal login.</p>';
 const docsSection = section('documents', 'Documents', docCount, docsHtml, { open: docCount > 0 }, h);
 const toolkit = section('investigate', 'Investigation toolkit · staff only', p.runs.length ? p.runs.length + ' deep check' + (p.runs.length > 1 ? 's' : '') : 'not run yet', investigatePanel({ p, rows, h }), {}, h);
 // Same layout for every client, in the order Tony and Soni use it day to day: tasks, billing,
 // documents, brand library. Contact and notes are in the card at the top. Everything else sits under "More" and only
 // shows when it has something in it.
 const more = [];
 // Tasks: the client checklist (check off, finished items fold away, printable sign-off).
 const taskClients = p.clients.filter(c => p.checklist.some(i => i.client_id === c.id && !i.hidden_at));
 const shownClients = taskClients.length ? taskClients : p.clients.filter(c => c.status === 'active').slice(0, 1).concat(p.clients.filter(c => c.status === 'active').length ? [] : p.clients.slice(0, 1));
 if (p.clients.length) {
  const open = p.checklist.filter(i => !i.done_at).length;
  out.push(section('checklist', 'Tasks', checklistCount(rows, shownClients.map(c => c.id)).text,
   shownClients.map(c => (shownClients.length > 1 ? '<p class="eyebrow">' + h(c.company) + '</p>' : '') + checklistPanel({ rows, clientId: c.id, escape: h, me: ctx.userId })).join(''), { open: true }, h));
 } else {
  out.push(section('checklist', 'Tasks', 'needs a client account', '<p class="tiny muted">Tasks and the printable sign-off attach to a client account. Make this profile a client to start one.</p><button type="button" class="btn small" data-crm-make-client>Make them a client</button>', {}, h));
 }
 out.push(scanSection(p, section, h, p.clients.length > 0 && p.status === 'active'));
 if (p.clients.length || p.valueItems.length || (rows.ag_crm_features || []).some(f => p.records.some(r => r.key === f.profile_key))) out.push(billingSection(p, rows, h, section));
 out.push(merchSection(p, rows, h, section));
 // The website's numbers and the accounts we work in: the same two panels for clients and our own sites.
 out.push(siteStatsSection(p, rows, h, section), accountsSection(p, rows, h, section));
 out.push(docsSection);
 out.push(section('brandlib', 'Brand library', brandCount(p.brandLib), brandPlaceholder(), { open: p.brandLib.total > 0 }, h));
 // Investigation toolkit: in the main column for prospects, under More for clients so their layout stays as it is.
 if (!p.clients.length) out.push(toolkit);

 // The old service menu checklist is now the Services they want list above.
 if (p.clients.length) {
  const ids = p.clients.map(c => c.id), by = k => (rows[k] || []).filter(r => ids.includes(r.client_id));
  const scoped = { ...rows, ag_clients: p.clients, ag_projects: p.projects, ag_client_invitations: by('ag_client_invitations'), ag_client_member_access: by('ag_client_member_access'), ag_client_users: by('ag_client_users'), ag_client_approvers: by('ag_client_approvers'), ag_team_client_assignments: by('ag_team_client_assignments'), ag_client_checklist_items: [], __aiScans: {} };
  const people = scoped.ag_client_users.length;
  more.push(section('access', 'Client portal login', people ? people + ' client login' + (people > 1 ? 's' : '') : 'no logins yet', '<div class="crm-access">' + clientAccessPage({ rows: scoped, escape: h, pretty: ctx.pretty || (x => x), owner: !!ctx.owner, userId: ctx.userId }) + '</div>', {}, h));
  more.push(section('projects', 'Projects', p.projects.length, (p.projects.length ? '<ul class="crm-lines">' + p.projects.map(x =>
   '<li><span><strong>' + h(x.title) + '</strong><small>' + h(String(x.status || 'planning').replaceAll('_', ' ')) + ' · ' + h(String(x.progress ?? 0)) + '% · target ' + h(day(x.target_date) || 'not set') + (p.clients.length > 1 ? ' · ' + h(p.clients.find(c => c.id === x.client_id)?.company || '') : '') + '</small></span><span class="crm-line-side"><button type="button" class="link" data-project="' + h(x.id) + '">Open project →</button></span></li>').join('') + '</ul>' : '<p class="tiny muted">No projects yet.</p>') +
   '<div class="crm-actions"><button type="button" class="btn small" data-crm-new-project>+ New project</button></div><p class="tiny muted">Open a project for its milestones, pricing, proposal, files and invoices.</p>', {}, h));
 }
 if (p.proposals.length) more.push(section('proposals', 'Proposals', p.proposals.length, '<ul class="crm-lines">' + p.proposals.map(x =>
  line(h(x.title || 'Proposal'), h(String(x.status || 'draft').replaceAll('_', ' ')) + (x.published_at ? ' · sent ' + h(day(x.published_at)) : ' · created ' + h(day(x.created_at))), h(cash(x.amount_cents, x.currency)))).join('') + '</ul><p class="tiny muted">Proposals are written and sent from inside the project.</p>', {}, h));
 if (p.tasks.length) more.push(section('tasks', 'Project tasks', p.tasks.filter(t => t.status !== 'done').length + ' open', '<ul class="crm-lines">' + p.tasks.map(t =>
  line(h(t.title), h(p.projects.find(x => x.id === t.project_id)?.title || '') + (t.due_date ? ' · due ' + h(day(t.due_date + 'T12:00:00')) : ''), select('data-crm-task-status', t.id, TASK_STATUSES, t.status || 'todo', 'Task status', h))).join('') + '</ul>' +
  '<div class="crm-actions"><button type="button" class="btn small" data-crm-new-task>+ New task</button></div>', {}, h));
 if (p.invoices.length) {
  const sum = arr => arr.reduce((t, x) => t + (Number(x.amount_cents) || 0), 0);
  const paid = p.invoices.filter(i => i.status === 'paid'), open = p.invoices.filter(i => ['open', 'sent', 'draft', 'unpaid', 'overdue', 'uncollectible'].includes(String(i.status || '').toLowerCase()) || (!i.status));
  const overdue = open.filter(i => i.due_date && i.due_date < new Date().toISOString().slice(0, 10));
  const cur = p.invoices[0]?.currency || 'usd';
  const figures = '<div class="crm-figures">' + [['Invoiced', cash(sum(p.invoices), cur)], ['Paid', cash(sum(paid), cur)], ['Still owed', cash(sum(open), cur)], ['Overdue', overdue.length ? cash(sum(overdue), cur) : '—']]
   .map(([k, v]) => '<div><span>' + h(k) + '</span><strong>' + h(v) + '</strong></div>').join('') + '</div>';
  (overdue.length ? out : more).push(section('invoices', 'Stripe invoices', p.invoices.length + ' invoice' + (p.invoices.length > 1 ? 's' : ''), figures + '<ul class="crm-lines">' + p.invoices.map(i =>
   line(h(i.invoice_number || i.description || 'Invoice') + (i.project_id ? ' · ' + h(p.projects.find(x => x.id === i.project_id)?.title || '') : ''), h(i.status || 'draft') + (i.due_date ? ' · due ' + h(day(i.due_date + 'T12:00:00')) : '') + ' · created ' + h(day(i.created_at)) + (i.stripe_livemode === false ? ' · test mode' : ''),
    h(cash(i.amount_cents, i.currency)) + (/^https:\/\//.test(i.hosted_invoice_url || '') ? ' <a class="link" href="' + h(i.hosted_invoice_url) + '" target="_blank" rel="noopener">View</a>' : ''))).join('') + '</ul>', { open: overdue.length > 0, tab: 'money', tabLabel: 'Billing / Accounting' }, h));
 }
 if (p.course.length) more.push(section('course', 'Online course', p.course.map(c => (c.progress_pct || 0) + '%').join(', '), '<ul class="crm-lines">' + p.course.map(c =>
  line(h([c.first_name, c.last_name].filter(Boolean).join(' ') || c.email), h(c.lead_magnet || 'Course') + ' · ' + h(c.progress_pct || 0) + '% done' + ((c.modules_completed || []).length ? ' · ' + h(c.modules_completed.length) + ' modules' : '') + (c.completed_at ? ' · finished ' + h(day(c.completed_at)) : '') + (c.last_active_at ? ' · last active ' + h(day(c.last_active_at)) : '') + ' · ' + h(c.email || ''), (c.certificate_id ? 'Certificate ' : '') + select('data-crm-sub-status', c.id, SUB_STATUSES, c.status, 'Email list status', h))).join('') + '</ul>', {}, h));
 const listSubs = p.subs.filter(x => !p.course.includes(x));
 if (listSubs.length) more.push(section('subscriber', 'Email list', listSubs.length, '<ul class="crm-lines">' + listSubs.map(c =>
  line(h(c.email), h(c.status || '') + ' · ' + h(c.lead_magnet || c.source || 'signup') + ' · joined ' + h(day(c.created_at)) + (c.consent_marketing ? ' · agreed to marketing' : ''), select('data-crm-sub-status', c.id, SUB_STATUSES, c.status, 'Email list status', h))).join('') + '</ul>', {}, h));
 if (p.inquiries.length) more.push(section('inquiries', 'Website inquiries', p.inquiries.length, '<ul class="crm-lines">' + p.inquiries.map(x =>
  line(h([x.first_name, x.last_name].filter(Boolean).join(' ') || x.email) + ' · ' + h(day(x.created_at)), h(String(x.message || '').slice(0, 400)) + (x.source ? ' · from ' + h(x.source) : ''))).join('') + '</ul>', {}, h));
 if (p.prospects.length) more.push(section('research', 'Prospect research', p.prospects.length, '<ul class="crm-lines">' + p.prospects.map(x =>
  line(h(x.business_name) + (x.category ? ' · ' + h(x.category) : ''), [x.signal && 'Why: ' + h(x.signal), x.pitch && 'Pitch: ' + h(x.pitch), x.notes && 'Notes: ' + h(x.notes)].filter(Boolean).join('<br>'), select('data-crm-prospect-status', x.id, PROSPECT_STATUSES, x.status || 'new', 'Prospect status', h))).join('') + '</ul>', {}, h));

 const recs = '<ul class="crm-lines">' + p.records.map(r => line(h(r.src.label) + ' · ' + h(r.name || r.person || r.email || 'record'), h([r.email, r.person, 'added ' + day(r.row.created_at)].filter(Boolean).join(' · ')),
  (p.records.length > 1 && r !== p.lead ? '<button type="button" class="link" data-crm-detach="' + h(r.key) + '">Not them, split off</button>' : '') +
  (ctx.owner && p.records.length > 1 && r !== p.lead ? '<button type="button" class="link danger" data-crm-delete-record="' + h(r.key) + '">Delete</button>' : ''))).join('') + '</ul>' +
  (ctx.owner ? '<div class="crm-actions" style="margin-top:10px"><button type="button" class="btn alt small" data-crm-delete-profile>Delete this whole profile</button></div>' : '');
 const sugg = p.suggestions.length ? '<p class="eyebrow" style="margin-top:14px">Might also be them</p><ul class="crm-matches">' + p.suggestions.map(sg => { const other = sg.a === p ? sg.b : sg.a, i = model.suggestions.indexOf(sg);
  return '<li><span><strong>' + h(other.name) + '</strong><small>' + h(sg.reasons.join(', ')) + ' · ' + h(other.pills.map(x => x[0]).join(', ') || other.records[0].src.label) + '</small></span><span class="crm-actions"><button type="button" class="btn small" data-crm-merge="' + i + '">Same, merge</button><button type="button" class="btn alt small" data-crm-separate="' + i + '">Different</button></span></li>'; }).join('') + '</ul>' : '';
 const attach = '<div class="crm-attach"><label class="form-field">Link another record to this profile<input type="search" data-crm-attach-search placeholder="Type a name or email"></label><ul class="crm-matches" data-crm-attach-results></ul></div>';
 (p.suggestions.length ? out : more).push(section('records', 'Linked records & matching', p.records.length + (p.suggestions.length ? ' · ' + p.suggestions.length + ' to review' : ''), '<p class="tiny muted">Everything above comes from these records. Merging or splitting only changes how they are grouped here. Delete removes a record for good.</p>' + recs + sugg + attach, { open: p.suggestions.length > 0 }, h));

 if (p.clients.length) more.push(toolkit);
 return '<div class="crm crm-profile" data-crm-profile="' + h(p.key) + '">' +
  '<button type="button" class="link crm-back" data-crm-back>← All profiles</button>' +
  '<div class="crm-contact card"><div class="crm-profile-head"><div><div class="crm-id">' + avatarHtml({ name: p.name, image: s.logo_url, website: p.websites[0], size: 64, h }) + '<h2>' + h(p.name) + '</h2></div>' +
  '<div class="crm-actions" style="margin:4px 0 10px"><button type="button" class="btn alt small" data-crm-logo>' + (s.logo_url ? 'Change logo' : 'Upload logo') + '</button>' + (s.logo_url ? '<button type="button" class="btn alt small" data-crm-logo-clear>' + (p.websites[0] ? 'Use website icon' : 'Remove logo') + '</button>' : '') + '</div>' +
  (p.websites[0] && snapshotUrl(p.websites[0]) ? '<a class="crm-snapshot" href="' + h(siteUrl(p.websites[0])) + '" target="_blank" rel="noopener noreferrer" title="Open their current website"><img src="' + h(snapshotUrl(p.websites[0])) + '" alt="Snapshot of ' + h(p.websites[0]) + '" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentNode.remove()"></a>' : '') +
  '<div class="crm-pills">' + statusBadge(p.status, h) + extraPills(p, h) + '</div></div>' +
  '<div class="crm-head-side">' + (s.owner ? '<p class="tiny muted">Owner: ' + h(s.owner) + '</p>' : '') +
  '<div class="crm-actions"><button type="button" class="btn alt small" data-crm-expand="1">Open all</button><button type="button" class="btn alt small" data-crm-expand="0">Close all</button><button type="button" class="btn alt small" data-crm-copylink>Copy link</button></div></div></div>' +
  contact + (edits ? '<div class="crm-actions crm-edit-row">' + edits + '</div>' : '') +
  section('contact', 'Notes & status', s.notes ? 'has notes' : null, plan, {}, h) + '</div>' +
  out.join('') + (more.length ? '<details class="crm-more"><summary>More: ' + h(more.length) + ' other section' + (more.length > 1 ? 's' : '') + ' <span class="muted">(portal login, projects, records…)</span></summary>' + more.join('') + '</details>' : '') + '</div>';
}

// Services & billing: the AI Gents service menu as a checklist on this profile. Ticking a service
// adds it at the menu price (overridable for this client); the totals show full value, what is
// charged and what is given away. Amounts only: nothing here sends, charges or invoices anyone.
function valueSection(p, rows, h) {
 const menu = menuItems(rows), menuById = new Map(menu.map(s => [s.id, s]));
 const items = p.valueItems || [], t = valueTotals(items, menuById);
 const money = c => cash(c), per = (once, mo) => [once || !mo ? money(once) : '', mo ? money(mo) + '/mo' : ''].filter(Boolean).join(' + ');
 const figures = '<div class="crm-figures">' + [
  ['Full value', per(t.valueOnce, t.valueMonthly)], ['Charging', per(t.chargedOnce, t.chargedMonthly)],
  ['Giving away', per(t.giftOnce, t.giftMonthly)], ['First-year value', money(t.firstYearValue)], ['First-year charged', money(t.firstYearCharged)],
  ...(t.costOnce || t.costMonthly ? [['Our cost (time, vendors, materials)', per(t.costOnce, t.costMonthly)]] : [])
 ].map(([k, v]) => '<div><span>' + h(k) + '</span><strong>' + h(v) + '</strong></div>').join('') + '</div>';
 const lineHtml = i => {
  const q = Number(i.quantity) || 1, m = i.billing === 'monthly', unit = m ? '/mo' : '', v = lineValue(i, menuById), c = lineCharged(i, menuById);
  const custom = i.billable_item_id && i.value_override, est = !i.billable_item_id && i.catalog_key && v !== null && v !== undefined;
  const charge = i.charged_cents === null || i.charged_cents === undefined ? 'full price' : Number(i.charged_cents) === 0 ? 'free' : money(c * q) + unit;
  return '<div class="svc-line"><span>' + (m ? 'Monthly' : 'One-time') + (q > 1 ? ' × ' + h(q) : '') + ' · value ' + h(v === null || v === undefined ? 'no price set' : money(v * q) + unit) + (custom ? ' <em>(price for this client)</em>' : est ? ' <em>(estimate)</em>' : '') + ' · charging ' + h(charge) +
   (i.cost_cents !== null && i.cost_cents !== undefined ? ' · our cost ' + h(money(i.cost_cents * q) + unit) : '') + (i.notes ? ' · ' + h(i.notes) : '') + '</span> <button type="button" class="link" data-crm-value-edit="' + h(i.id) + '">Edit</button></div>';
 };
 const byItem = new Map(); for (const i of items) if (i.billable_item_id) (byItem.get(i.billable_item_id) || byItem.set(i.billable_item_id, []).get(i.billable_item_id)).push(i);
 const shownMenu = menu.filter(s => s.active !== false || byItem.has(s.id));
 const groups = menuGroups(shownMenu).map(([g, list]) => {
  const ticked = list.filter(s => byItem.has(s.id)).length;
  return '<details class="svc-check-group"' + (ticked ? ' open' : '') + '><summary>' + h(g) + ' <span class="crm-count">' + (ticked ? ticked + ' of ' : '') + list.length + '</span></summary><ul class="crm-lines">' + list.map(s =>
   '<li class="svc-check' + (byItem.has(s.id) ? ' on' : '') + '"><label><input type="checkbox" data-crm-svc="' + h(s.id) + '"' + (byItem.has(s.id) ? ' checked' : '') + '> <strong>' + h(s.name) + '</strong></label> <small class="muted">' + h(priceText(s)) + (s.active === false ? ' · off in the service menu' : '') + '</small>' +
   (byItem.has(s.id) ? byItem.get(s.id).map(lineHtml).join('') : '') + '</li>').join('') + '</ul></details>';
 }).join('');
 const others = items.filter(i => !i.billable_item_id || !menuById.has(i.billable_item_id));
 const otherHtml = others.length ? '<p class="eyebrow" style="margin-top:14px">Other items</p><ul class="crm-lines">' + others.map(i => '<li class="svc-check on"><strong>' + h(i.label) + '</strong>' + lineHtml(i) + '</li>').join('') + '</ul>' : '';
 const count = items.length ? money(t.firstYearValue) + ' first-year value · ' + money(t.firstYearCharged) + ' charged' : 'nothing ticked yet';
 return section('value', 'Service menu checklist', count, figures +
  (t.unpriced ? '<p class="tiny muted">' + h(t.unpriced) + ' line' + (t.unpriced > 1 ? 's have' : ' has') + ' no price yet and ' + (t.unpriced > 1 ? 'are' : 'is') + ' left out of the totals.</p>' : '') +
  (menu.length ? groups : '<p class="tiny muted">The service menu is empty. Add services there first.</p>') + otherHtml +
  '<div class="crm-actions"><button type="button" class="btn alt small" data-crm-value-custom>+ Add custom item</button>' +
  (items.some(i => i.charged_cents !== null && i.charged_cents !== undefined) ? '<button type="button" class="btn alt small" data-crm-value-full>Charge full price on everything</button>' : '') +
  (items.some(i => i.charged_cents === null || i.charged_cents === undefined || Number(i.charged_cents) > 0) ? '<button type="button" class="btn alt small" data-crm-value-zero>Make everything free (trial)</button>' : '') +
  '<button type="button" class="btn alt small" data-view="services">Edit service menu</button></div>' +
  '<p class="tiny muted">Staff only. Tick a service to add it at the menu price, then use Edit to change the price, quantity or charge for this client. This sheet is for planning: it never sends, charges or invoices anyone.</p>',
  { open: items.length > 0 }, h);
}


// ---------- Wiring ----------
// One small form dialog for every add/edit in a profile. fields: [name, label, {type, value, options, required, max}]
function formDialog({ title, note = '', fields, submit = 'Save', h, onSubmit }) {
 const el = document.createElement('div'); el.className = 'dialog';
 const field = ([name, label, o = {}]) => '<label class="form-field">' + h(label) +
  (o.options ? '<select name="' + name + '">' + o.options.map(([v, l]) => '<option value="' + h(v) + '"' + (String(v) === String(o.value ?? '') ? ' selected' : '') + '>' + h(l) + '</option>').join('') + '</select>'
   : o.type === 'textarea' ? '<textarea name="' + name + '" maxlength="' + (o.max || 2000) + '">' + h(o.value || '') + '</textarea>'
   : '<input name="' + name + '" type="' + (o.type || 'text') + '" maxlength="' + (o.max || 200) + '"' + (o.required ? ' required' : '') + ' value="' + h(o.value || '') + '">') + '</label>';
 el.innerHTML = '<div class="dialog-card" role="dialog" aria-modal="true"><h2>' + h(title) + '</h2>' + (note ? '<p class="tiny muted">' + h(note) + '</p>' : '') + '<form>' + fields.map(field).join('') +
  '<div class="dialog-buttons"><button type="button" class="btn alt" data-cancel>Cancel</button><button type="submit" class="btn">' + h(submit) + '</button></div></form></div>';
 document.body.appendChild(el);
 const close = () => el.remove();
 el.querySelector('[data-cancel]').onclick = close; el.addEventListener('click', e => { if (e.target === el) close(); });
 el.querySelector('input,select,textarea')?.focus();
 el.querySelector('form').onsubmit = async e => {
  e.preventDefault(); const b = e.target.querySelector('[type=submit]'); b.disabled = true;
  const v = Object.fromEntries([...new FormData(e.target)].map(([k, x]) => [k, String(x).trim() || null]));
  if (await onSubmit(v)) close(); else b.disabled = false;
 };
}

export function crmWire({ root, supabase, rows, escape, notify, reload, userId, staffEmail, owner = false }) {
 const h = escape;
 const model = buildProfiles(rows, { staffEmail });
 const rerender = () => { root.dispatchEvent(new CustomEvent('crm:render')); };
 const go = key => { state.open = key; const u = new URL(location.href); u.searchParams.set('view', 'crm'); if (key) u.searchParams.set('p', key); else u.searchParams.delete('p'); history.replaceState(null, '', u); rerender(); window.scrollTo({ top: 0 }); };
 const run = async (label, fn) => { const res = await fn(); if (res?.error) { notify(label + ': ' + res.error.message); return false; } return true; };

 merchWire({ root, supabase, rows, escape, notify, reload, staffEmail });
 root.querySelectorAll('[data-crm-open]').forEach(b => b.onclick = () => go(b.dataset.crmOpen));
 root.querySelector('[data-crm-back]')?.addEventListener('click', () => go(null));
 root.querySelectorAll('[data-crm-filter]').forEach(b => b.onclick = () => { state.filter = b.dataset.crmFilter; rerender(); });
 const list = root.querySelector('[data-crm-list]');
 const refreshList = () => { if (!list) return; list.innerHTML = listBody(model, h); list.querySelectorAll('[data-crm-open]').forEach(b => b.onclick = () => go(b.dataset.crmOpen)); };
 const search = root.querySelector('[data-crm-search]'); if (search) search.oninput = () => { state.q = search.value; refreshList(); };
 const pill = root.querySelector('[data-crm-pill]'); if (pill) pill.onchange = () => { state.pill = pill.value; refreshList(); };
 const ownerSel = root.querySelector('[data-crm-owner]'); if (ownerSel) ownerSel.onchange = () => { state.owner = ownerSel.value; rerender(); };
 [['category', 'data-crm-category'], ['brand', 'data-crm-brand'], ['sort', 'data-crm-sort']].forEach(([k, attr]) => { const el = root.querySelector('[' + attr + ']'); if (el) el.onchange = () => { state[k] = el.value; rerender(); }; });
 if (pill) pill.onchange = () => { state.pill = pill.value; rerender(); };
 root.querySelector('[data-crm-clear]')?.addEventListener('click', () => { Object.assign(state, { pill: '', owner: '', category: '', brand: '', q: '' }); rerender(); });
 root.querySelector('[data-crm-toggle-matches]')?.addEventListener('click', () => { state.showMatches = !state.showMatches; rerender(); });

 root.querySelectorAll('[data-crm-merge]').forEach(b => b.onclick = async () => {
  const sg = model.suggestions[Number(b.dataset.crmMerge)]; if (!sg) return; b.disabled = true;
  if (await run('Could not merge', () => supabase.from(LINKS).upsert({ record_key: sg.b.key, target_key: sg.a.key, kind: 'merge', created_by: userId }, { onConflict: 'record_key,target_key,kind', ignoreDuplicates: true }))) { notify('Merged ' + sg.b.name + ' into ' + sg.a.name + '.'); await reload(); }
  else b.disabled = false;
 });
 root.querySelectorAll('[data-crm-separate]').forEach(b => b.onclick = async () => {
  const sg = model.suggestions[Number(b.dataset.crmSeparate)]; if (!sg) return; b.disabled = true;
  const payload = sg.pairs.map(([x, y]) => ({ record_key: x, target_key: y, kind: 'separate', created_by: userId }));
  if (await run('Could not save', () => supabase.from(LINKS).upsert(payload, { onConflict: 'record_key,target_key,kind', ignoreDuplicates: true }))) { notify('Kept ' + sg.a.name + ' and ' + sg.b.name + ' apart.'); await reload(); }
  else b.disabled = false;
 });


 const saveSettings = (key, patch) => supabase.from(SETTINGS).upsert({ profile_key: key, ...patch, updated_by: userId, updated_at: new Date().toISOString() }, { onConflict: 'profile_key' });
 const prof = state.open && model.profileOf.get(state.open);
 if (!prof) {
  root.querySelector('[data-crm-new]')?.addEventListener('click', () => newProspectDialog({ supabase, notify, reload, h }));
  root.querySelector('[data-crm-new-client]')?.addEventListener('click', () => formDialog({ title: 'Add a client', note: 'This adds a client account in The Office. It does not invite anyone or send anything.', submit: 'Add client', h,
   fields: [['company', 'Business name', { required: true }], ['contact_name', 'Contact name'], ['contact_email', 'Contact email', { type: 'email' }], ['phone', 'Phone', { max: 40 }], ['status', 'Status', { options: CLIENT_STATUSES, value: 'active' }]],
   onSubmit: async v => { const res = await supabase.from('ag_clients').insert(v).select().single(); if (res.error || !res.data) { notify(res.error?.message || 'Could not add the client.'); return false; } state.open = 'ag_clients:' + res.data.id; await reload(); return true; } }));
  return;
 }
 // The client portal panel is the Clients screen scoped to this profile; its header and its
 // copy of the checklist are dropped here because the profile already shows both.
 root.querySelectorAll('.crm-access').forEach(box => { box.querySelector(':scope > .section-head')?.remove(); box.querySelectorAll('.office-client-checklist').forEach(x => x.remove()); });
 if (prof.clients.length) clientAccessWire({ root, supabase, rows, userId, escape, reload, notify, owner, focusClientId: null });
 // Checklist panels inside the profile use the checklist module's own wiring.
 checklistWire({ root, supabase, rows, escape, notify, userId, reload });

 brandWire({ root, supabase, prof, h, notify, userId });
 billingWire({ root, supabase, prof, rows, h, notify, reload, formDialog, run });
 investigateWire({ root, supabase, p: prof, rows, h, notify });
 accountsWire({ root, supabase, prof, rows, h, notify, reload, formDialog, run, userId });
 siteStatsWire({ root });
 // Documents: bytes stay in the database row and are fetched only when opened.
 const upload = root.querySelector('[data-crm-doc-upload]');
 if (upload) upload.onsubmit = async e => {
  e.preventDefault(); const b = upload.querySelector('[type=submit]'), file = upload.querySelector('input[type=file]').files[0];
  if (!file) return;
  if (file.size > 10485760) { notify('That file is over 10 MB. Please upload a smaller copy.'); return; }
  b.disabled = true; b.textContent = 'Uploading…';
  const bytes = new Uint8Array(await file.arrayBuffer());
  let hex = '\\x'; for (let i = 0; i < bytes.length; i++) hex += bytes[i].toString(16).padStart(2, '0');
  const note = String(new FormData(upload).get('notes') || '').trim() || null;
  const res = await supabase.from(DOCS).insert({ profile_key: prof.key, file_name: file.name.slice(0, 255), content_type: (file.type || 'application/octet-stream').slice(0, 150), size_bytes: file.size, content: hex, notes: note, uploaded_by: userId }).select('id');
  if (res.error) { notify('Could not upload: ' + res.error.message); b.disabled = false; b.textContent = 'Upload'; return; }
  notify(file.name + ' added.'); await reload();
 };
 root.querySelectorAll('[data-crm-doc-open]').forEach(b => b.onclick = async () => {
  b.disabled = true;
  const { data, error } = await supabase.from(DOCS).select('file_name,content_type,content').eq('id', b.dataset.crmDocOpen).single();
  b.disabled = false;
  if (error || !data) { notify('Could not open the document: ' + (error?.message || 'not found')); return; }
  const hex = String(data.content || '').replace(/^\\x/, ''), bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.substr(i * 2, 2), 16);
  const url = URL.createObjectURL(new Blob([bytes], { type: data.content_type || 'application/octet-stream' }));
  const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener';
  if (!/^(application\/pdf|image\/|text\/plain)/.test(data.content_type || '')) a.download = data.file_name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
 });
 root.querySelectorAll('[data-crm-doc-remove]').forEach(b => b.onclick = async () => {
  const d = prof.docs.find(x => x.id === b.dataset.crmDocRemove); if (!d) return;
  if (!confirm('Remove "' + d.file_name + '" from this profile? This deletes the stored copy.')) return;
  b.disabled = true;
  if (await run('Could not remove', () => supabase.from(DOCS).delete().eq('id', d.id))) { notify('Removed ' + d.file_name + '.'); await reload(); } else b.disabled = false;
 });

 // Services & billing: tick a service from the menu, edit a line's price or charge for this client.
 const menu = menuItems(rows), menuById = new Map(menu.map(x => [x.id, x]));
 const lines = prof.valueItems || [];
 const nextSort = () => Math.max(0, ...lines.map(i => i.sort_order || 0)) + 1;
 root.querySelectorAll('[data-crm-svc]').forEach(c => c.onchange = async () => {
  const svc = menuById.get(c.dataset.crmSvc); if (!svc) return;
  const mine = lines.filter(i => i.billable_item_id === svc.id);
  c.disabled = true;
  if (c.checked) {
   const base = { profile_key: prof.key, billable_item_id: svc.id, label: svc.name, quantity: Math.max(1, Number(svc.min_quantity) || 1), value_override: false, charged_cents: null, notes: null }, cost = costOf(svc, wageCents(rows));
   const add = [];
   if (svc.price_cents !== null && svc.price_cents !== undefined || svc.monthly_cents === null || svc.monthly_cents === undefined) add.push({ ...base, billing: 'one_time', cost_cents: cost.once, sort_order: nextSort() });
   if (svc.monthly_cents !== null && svc.monthly_cents !== undefined) add.push({ ...base, billing: 'monthly', cost_cents: cost.monthly, sort_order: nextSort() + 1 });
   if (await run('Could not add ' + svc.name, () => supabase.from(VALUE).insert(add))) { notify(svc.name + ' added.'); await reload(); } else { c.checked = false; c.disabled = false; }
  } else {
   if (!confirm('Take ' + svc.name + ' off ' + prof.name + '\u2019s sheet?' + (mine.some(i => i.value_override || i.charged_cents !== null) ? ' The price or charge you set for this client goes with it.' : ''))) { c.checked = true; c.disabled = false; return; }
   if (await run('Could not remove ' + svc.name, () => supabase.from(VALUE).delete().in('id', mine.map(i => i.id)))) { notify(svc.name + ' removed.'); await reload(); } else { c.checked = true; c.disabled = false; }
  }
 });
 const editLine = i => {
  const svc = i.billable_item_id ? menuById.get(i.billable_item_id) : null, m = i.billing === 'monthly';
  const menuPrice = svc ? (m ? svc.monthly_cents : svc.price_cents) : null;
  const fields = [
   ...(svc ? [] : [['label', 'Item', { required: true, value: i.label }], ['billing', 'Billed', { options: [['one_time', 'One-time'], ['monthly', 'Monthly']], value: i.billing || 'one_time' }]]),
   ['quantity', 'Quantity', { type: 'number', value: String(i.quantity || 1) }],
   ['value', svc ? 'Price each for this client, in dollars (blank = menu price, ' + (menuPrice === null || menuPrice === undefined ? 'not set' : cash(menuPrice)) + ')' : 'Full price each, in dollars (blank if no price yet)', { value: svc ? (i.value_override ? dollars(i.value_cents) : '') : dollars(i.value_cents) }],
   ['charged', 'Charging each, in dollars (blank = full price, 0 = free)', { value: i.charged_cents === null || i.charged_cents === undefined ? '' : dollars(i.charged_cents) }],
   ['cost', 'Our cost each, in dollars (optional)', { value: dollars(i.cost_cents) }], ['notes', 'Note (optional)', { type: 'textarea', max: 1000, value: i.notes }]];
  formDialog({ title: (svc ? svc.name : i.label) + (svc && svc.price_cents !== null && svc.monthly_cents !== null ? (m ? ' (monthly)' : ' (one-time)') : ''), h, fields, note: 'Changes this client only. The service menu stays as it is.',
   onSubmit: async v => {
    for (const k of ['value', 'charged', 'cost']) if (v[k] && toCents(v[k]) === null) { notify('Please enter amounts as numbers, like 149 or 149.50.'); return false; }
    const patch = { quantity: Math.min(999, Math.max(1, parseInt(v.quantity, 10) || 1)), charged_cents: v.charged ? toCents(v.charged) : null, cost_cents: v.cost ? toCents(v.cost) : null, notes: v.notes ? String(v.notes).slice(0, 1000) : null, updated_at: new Date().toISOString() };
    if (svc) Object.assign(patch, { value_override: !!v.value, value_cents: v.value ? toCents(v.value) : null });
    else Object.assign(patch, { label: String(v.label || i.label).slice(0, 200), billing: v.billing === 'monthly' ? 'monthly' : 'one_time', value_cents: v.value ? toCents(v.value) : null });
    if (!(await run('Could not save', () => supabase.from(VALUE).update(patch).eq('id', i.id)))) return false;
    notify('Saved.'); await reload(); return true;
   } });
  if (!svc) {
   const card = document.querySelector('.dialog:last-child .dialog-buttons');
   const rm = document.createElement('button'); rm.type = 'button'; rm.className = 'btn alt danger'; rm.textContent = 'Remove';
   rm.onclick = async () => { if (!confirm('Remove "' + i.label + '" from this sheet?')) return; if (await run('Could not remove', () => supabase.from(VALUE).delete().eq('id', i.id))) { document.querySelector('.dialog:last-child')?.remove(); notify('Removed.'); await reload(); } };
   card?.prepend(rm);
  }
 };
 root.querySelectorAll('[data-crm-value-edit]').forEach(b => b.onclick = () => { const i = lines.find(x => x.id === b.dataset.crmValueEdit); if (i) editLine(i); });
 root.querySelectorAll('[data-crm-value-custom]').forEach(btn => btn.addEventListener('click', () => formDialog({ title: 'Add a custom item for ' + prof.name, submit: 'Add', h, note: 'For something not on the service menu. To offer it to every client, add it to the service menu instead.',
  fields: [['label', 'Item', { required: true }], ['billing', 'Billed', { options: [['one_time', 'One-time'], ['monthly', 'Monthly']], value: 'one_time' }], ['quantity', 'Quantity', { type: 'number', value: '1' }],
   ['value', 'Full price each, in dollars (blank if no price yet)', {}], ['charged', 'Charging each, in dollars (blank = full price, 0 = free)', {}], ['notes', 'Note (optional)', { type: 'textarea', max: 1000 }]],
  onSubmit: async v => {
   if (!v.label) return false;
   for (const k of ['value', 'charged']) if (v[k] && toCents(v[k]) === null) { notify('Please enter amounts as numbers, like 149 or 149.50.'); return false; }
   const row = { profile_key: prof.key, label: String(v.label).slice(0, 200), billing: v.billing === 'monthly' ? 'monthly' : 'one_time', quantity: Math.min(999, Math.max(1, parseInt(v.quantity, 10) || 1)), value_cents: v.value ? toCents(v.value) : null, charged_cents: v.charged ? toCents(v.charged) : null, notes: v.notes ? String(v.notes).slice(0, 1000) : null, sort_order: nextSort() };
   if (!(await run('Could not add', () => supabase.from(VALUE).insert(row)))) return false; notify('Added.'); await reload(); return true;
  } })));
 const setAll = async (toFull, b) => {
  const todo = lines.filter(i => toFull ? i.charged_cents !== null && i.charged_cents !== undefined : !(Number(i.charged_cents) === 0 && i.charged_cents !== null));
  if (!todo.length) return;
  if (!confirm(toFull ? 'Charge the full price on every line for ' + prof.name + '? This only changes the sheet. Nothing is sent or charged.' : 'Make every line free for ' + prof.name + '? The full values stay, so you still see what you are giving away.')) return;
  b.disabled = true; const now = new Date().toISOString();
  if (await run('Could not update', () => supabase.from(VALUE).update({ charged_cents: toFull ? null : 0, updated_at: now }).in('id', todo.map(i => i.id)))) notify(toFull ? 'Every line now charges full price.' : 'Every line is now free.');
  await reload();
 };
 root.querySelector('[data-crm-value-full]')?.addEventListener('click', e => setAll(true, e.currentTarget));
 root.querySelector('[data-crm-value-zero]')?.addEventListener('click', e => setAll(false, e.currentTarget));

 const save = async (table, id, patch, label) => { const res = await supabase.from(table).update(patch).eq('id', id); if (res.error) { notify(label + ': ' + res.error.message); return false; } return true; };
 root.querySelectorAll('[data-crm-edit-client]').forEach(b => b.onclick = () => {
  const c = prof.clients.find(x => x.id === b.dataset.crmEditClient); if (!c) return;
  const site = prof.settings?.website || '', addr = prof.settings?.address || '';
  formDialog({ title: 'Edit client details', h, fields: [['company', 'Business name', { required: true, value: c.company }], ['contact_name', 'Contact name', { value: c.contact_name }], ['contact_email', 'Contact email', { type: 'email', value: c.contact_email }], ['phone', 'Phone', { max: 40, value: c.phone }], ['address', 'Address', { max: 500, value: addr }], ['website', 'Website', { max: 300, value: site }], ['status', 'Status', { options: CLIENT_STATUSES, value: c.status || 'active' }]],
   onSubmit: async v => {
    const { website, address, ...client } = v;
    if (!(await save('ag_clients', c.id, client, 'Could not save'))) return false;
    const extra = { ...((website || '') !== site ? { website: website || null } : {}), ...((address || '') !== addr ? { address: address || null } : {}) };
    if (Object.keys(extra).length && !(await run('Could not save the address or website', () => saveSettings(prof.key, extra)))) return false;
    notify('Client details saved.'); await reload(); return true;
   } });
 });
 // Logo: uploaded image on the profile, else the website's icon, else initials.
 root.querySelector('[data-crm-logo]')?.addEventListener('click', async e => {
  const b = e.currentTarget, file = await pickImage(); if (!file) return; b.disabled = true;
  try { const url = await uploadAvatar(supabase, 'clients', prof.key.replace(/[^a-z0-9_-]+/gi, '-'), file); if (await run('Could not save the logo', () => saveSettings(prof.key, { logo_url: url }))) { notify('Logo saved.'); await reload(); } }
  catch (err) { notify('Upload failed: ' + (err.message || err)); }
  b.disabled = false;
 });
 root.querySelector('[data-crm-logo-clear]')?.addEventListener('click', async () => { if (await run('Could not update', () => saveSettings(prof.key, { logo_url: null }))) { notify('Logo removed.'); await reload(); } });

 // Delete (owner only). A single record can be deleted when it is not the one the profile is
 // built on; "Delete this whole profile" removes every record and the profile's own notes,
 // services, documents and accounts. Anything with money history (payments, expenses,
 // invoices, payment links, merchandise moves) blocks it: archive the client instead.
 const DELETABLE = { ag_clients: 'client account', ag_prospects: 'prospect', inquiries: 'website inquiry', ai_visibility_scans: 'AI Scan', subscribers: 'subscriber' };
 const MONEY = ['ag_payments', 'ag_expenses', 'ag_billing_links', 'ag_merch_moves'];
 const PROFILE_DATA = ['ag_crm_value_items', 'ag_crm_documents', 'ag_crm_accounts', 'ag_crm_features', 'ag_crm_investigations', 'ag_crm_billing', 'ag_site_stats', 'ag_brand_items'];
 const blockers = async recs => {
  const keys = recs.map(r => r.key), ids = recs.filter(r => r.table === 'ag_clients').map(r => r.row.id), found = [];
  for (const t of MONEY) { const { count } = await supabase.from(t).select('profile_key', { count: 'exact', head: true }).in('profile_key', keys); if (count) found.push(count + ' ' + t.replace('ag_', '').replace('_', ' ')); }
  if (ids.length) { const { count } = await supabase.from('ag_invoices').select('id', { count: 'exact', head: true }).in('client_id', ids); if (count) found.push(count + ' invoice(s)'); }
  return found;
 };
 const removeRecord = async r => {
  if (r.table === 'ag_clients' && !(await run('Could not delete its projects', () => supabase.from('ag_projects').delete().eq('client_id', r.row.id)))) return false;
  if (!(await run('Could not delete', () => supabase.from(r.table).delete().eq('id', r.row.id)))) return false;
  const links = (rows[LINKS] || []).filter(l => l.record_key === r.key || l.target_key === r.key).map(l => l.id);
  if (links.length) await supabase.from(LINKS).delete().in('id', links);
  return true;
 };
 const projectNote = recs => { const ids = recs.filter(r => r.table === 'ag_clients').map(r => r.row.id), n = (rows.ag_projects || []).filter(x => ids.includes(x.client_id)).length; return n ? '\n\nThis also deletes ' + n + ' project(s) with their tasks, files and reviews.' : ''; };
 root.querySelectorAll('[data-crm-delete-record]').forEach(b => b.onclick = async () => {
  if (!owner) return; const rec = prof.records.find(r => r.key === b.dataset.crmDeleteRecord); if (!rec || !DELETABLE[rec.table]) return;
  const block = await blockers([rec]); if (block.length) { notify('Not deleted: this ' + DELETABLE[rec.table] + ' has ' + block.join(', ') + '. Set it to Archived instead.'); return; }
  if (!confirm('Delete the ' + DELETABLE[rec.table] + ' "' + (rec.name || rec.email || '') + '" for good?' + projectNote([rec]) + '\n\nThis cannot be undone.')) return;
  b.disabled = true; if (await removeRecord(rec)) notify('Deleted.'); await reload();
 });
 root.querySelector('[data-crm-delete-profile]')?.addEventListener('click', async e => {
  if (!owner) return; const b = e.currentTarget, recs = prof.records.filter(r => DELETABLE[r.table]);
  const block = await blockers(prof.records); if (block.length) { notify('Not deleted: ' + prof.name + ' has ' + block.join(', ') + '. Set the client to Archived instead.'); return; }
  if (prompt('Delete "' + prof.name + '" and all ' + recs.length + ' linked record(s) for good, with its notes, services, documents and accounts?' + projectNote(recs) + '\n\nType DELETE to confirm.') !== 'DELETE') return;
  b.disabled = true;
  for (const t of PROFILE_DATA) { const { error } = await supabase.from(t).delete().eq('profile_key', prof.key); if (error) { notify('Could not clear ' + t + ': ' + error.message); b.disabled = false; return; } }
  for (const r of recs) if (!(await removeRecord(r))) { b.disabled = false; await reload(); return; }
  await supabase.from(SETTINGS).delete().eq('profile_key', prof.key);
  notify(prof.name + ' deleted.'); go(null); await reload();
 });

 root.querySelectorAll('[data-crm-edit-prospect]').forEach(b => b.onclick = () => {
  const x = prof.prospects.find(r => r.id === b.dataset.crmEditProspect); if (!x) return;
  formDialog({ title: 'Edit prospect details', h, fields: [['business_name', 'Business name', { required: true, value: x.business_name }], ['contact_name', 'Contact name', { value: x.contact_name }], ['contact_role', 'Contact role', { value: x.contact_role }], ['phone', 'Phone', { max: 40, value: x.phone }], ['address', 'Address', { max: 500, value: prof.settings?.address }], ['website', 'Website', { max: 300, value: x.website }], ['city', 'Town', { max: 120, value: x.city }], ['category', 'Category', { max: 120, value: x.category }], ['status', 'Status', { options: PROSPECT_STATUSES, value: x.status || 'new' }], ['notes', 'Notes', { type: 'textarea', value: x.notes }]],
   onSubmit: async ({ address, ...v }) => { if (!v.business_name) return false; if ((address || '') !== (prof.settings?.address || '') && !(await run('Could not save the address', () => saveSettings(prof.key, { address: address || null })))) return false; if (!(await save('ag_prospects', x.id, { ...v, status: v.status || 'new', updated_at: new Date().toISOString() }, 'Could not save'))) return false; notify('Prospect details saved.'); await reload(); return true; } });
 });
 root.querySelector('[data-crm-new-project]')?.addEventListener('click', () => {
  const clientField = prof.clients.length > 1 ? [['client_id', 'Client account', { options: prof.clients.map(c => [c.id, c.company]) }]] : [];
  formDialog({ title: 'New project for ' + prof.name, submit: 'Create project', h,
   fields: [['title', 'Project name', { required: true }], ...clientField, ['summary', 'Summary', { type: 'textarea' }], ['priority', 'Priority', { options: [['normal', 'Normal'], ['high', 'High'], ['low', 'Low']], value: 'normal' }], ['start_date', 'Start date', { type: 'date' }], ['target_date', 'Target date', { type: 'date' }]],
   onSubmit: async v => {
    if (v.start_date && v.target_date && v.target_date < v.start_date) { notify('The target date is before the start date.'); return false; }
    const res = await supabase.from('ag_projects').insert({ ...v, client_id: v.client_id || prof.clients[0].id, priority: v.priority || 'normal' }).select().single();
    if (res.error || !res.data) { notify(res.error?.message || 'Could not create the project.'); return false; }
    notify('Project created.'); await reload(); return true;
   } });
 });
 root.querySelector('[data-crm-new-task]')?.addEventListener('click', () => formDialog({ title: 'New task for ' + prof.name, submit: 'Add task', h,
  fields: [['title', 'Task', { required: true, max: 300 }], ['project_id', 'Project', { options: prof.projects.map(x => [x.id, x.title]) }], ['due_date', 'Due date', { type: 'date' }], ['description', 'Details', { type: 'textarea' }]],
  onSubmit: async v => { const res = await supabase.from('ag_tasks').insert(v); if (res.error) { notify('Could not add the task: ' + res.error.message); return false; } notify('Task added.'); await reload(); return true; } }));
 const statusSelect = (attr, table, label) => root.querySelectorAll('[' + attr + ']').forEach(sel => sel.onchange = async () => {
  sel.disabled = true; const ok = await save(table, sel.getAttribute(attr), table === 'ag_prospects' ? { status: sel.value, updated_at: new Date().toISOString() } : { status: sel.value }, label);
  if (ok) { notify('Status updated.'); await reload(); } else sel.disabled = false;
 });
 statusSelect('data-crm-task-status', 'ag_tasks', 'Could not update the task');
 statusSelect('data-crm-sub-status', 'subscribers', 'Could not update the email list status');
 statusSelect('data-crm-prospect-status', 'ag_prospects', 'Could not update the prospect');
 scanWire({ root, supabase, escape: h, notify });
 root.querySelectorAll('[data-crm-aic-copy]').forEach(b => b.onclick = async () => { const url = REPORT + b.dataset.crmAicCopy; try { await navigator.clipboard.writeText(url); notify('Report link copied.'); } catch { window.prompt('Copy this link', url); } });
 root.querySelectorAll('[data-crm-aic-resend]').forEach(b => b.onclick = async () => {
  const email = window.prompt('Email the AI Scan report to:', b.dataset.email || ''); if (email === null) return;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) { notify('Please enter a valid email address.'); return; }
  b.disabled = true;
  const { data: out, error } = await supabase.functions.invoke('ai-check-resend', { body: { id: b.dataset.crmAicResend, email: email.trim() } });
  if (error || !out?.ok) { let msg = out?.error; try { msg = msg || (await error?.context?.json())?.error; } catch { } notify(msg || 'Could not send.'); b.disabled = false; return; }
  notify('Report emailed to ' + out.email + '.'); await reload();
 });
 root.querySelectorAll('[data-crm-expand]').forEach(b => b.onclick = () => root.querySelectorAll('.crm-section').forEach(d => d.open = b.dataset.crmExpand === '1'));
 root.querySelector('[data-crm-copylink]')?.addEventListener('click', async () => { try { await navigator.clipboard.writeText(location.href); notify('Link copied. Anyone with Office access can open this profile with it.'); } catch { notify(location.href); } });

 const plan = root.querySelector('[data-crm-plan]');
 if (plan) plan.onsubmit = async e => {
  e.preventDefault(); const btn = plan.querySelector('[type=submit]'), v = Object.fromEntries(new FormData(plan));
  btn.disabled = true;
  const payload = { profile_key: prof.key, status_override: v.status_override || null, owner: String(v.owner || '').trim() || null, ...('website' in v ? { website: String(v.website || '').trim().slice(0, 300) || null, address: String(v.address || '').trim() || null } : {}), notes: String(v.notes || '').trim() || null, updated_by: userId, updated_at: new Date().toISOString() };
  if (await run('Could not save', () => supabase.from(SETTINGS).upsert(payload, { onConflict: 'profile_key' }))) { notify('Saved.'); await reload(); } else btn.disabled = false;
 };

 root.querySelectorAll('[data-crm-detach]').forEach(b => b.onclick = async () => {
  const key = b.dataset.crmDetach, rec = prof.records.find(r => r.key === key); if (!rec) return;
  if (!confirm('Split "' + (rec.name || rec.email || rec.src.label) + '" (' + rec.src.label + ') off into its own profile? The record itself is not changed.')) return;
  b.disabled = true;
  const merges = (rows[LINKS] || []).filter(l => l.kind === 'merge' && (l.record_key === key || l.target_key === key)).map(l => l.id);
  if (merges.length && !(await run('Could not split', () => supabase.from(LINKS).delete().in('id', merges)))) { b.disabled = false; return; }
  if (await run('Could not split', () => supabase.from(LINKS).upsert({ record_key: key, target_key: '*', kind: 'separate', created_by: userId }, { onConflict: 'record_key,target_key,kind', ignoreDuplicates: true }))) {
   if (key === state.open) state.open = prof.records.find(r => r.key !== key)?.key || null;
   notify('Split off. It now has its own profile.'); await reload();
  } else b.disabled = false;
 });

 const as = root.querySelector('[data-crm-attach-search]'), ar = root.querySelector('[data-crm-attach-results]');
 if (as && ar) as.oninput = () => {
  const q = as.value.trim().toLowerCase();
  if (q.length < 2) { ar.innerHTML = ''; return; }
  const hits = model.profiles.filter(o => o !== prof && [o.name, ...o.names, ...o.people, ...o.emails].some(x => String(x || '').toLowerCase().includes(q))).slice(0, 8);
  ar.innerHTML = hits.length ? hits.map(o => '<li><span><strong>' + h(o.name) + '</strong><small>' + h(STATUS[o.status]) + ' · ' + h(o.pills.map(x => x[0]).join(', ') || o.records[0].src.label) + '</small></span><span class="crm-actions"><button type="button" class="btn small" data-crm-attach="' + h(o.key) + '">Merge into this profile</button></span></li>').join('') : '<li><span class="tiny muted">No match.</span></li>';
  ar.querySelectorAll('[data-crm-attach]').forEach(btn => btn.onclick = async () => {
   const other = model.profiles.find(o => o.key === btn.dataset.crmAttach); if (!other) return;
   if (!confirm('Merge "' + other.name + '" into "' + prof.name + '"? You can split it off again later.')) return;
   btn.disabled = true;
   // Clear any "keep apart" marks between the two so the merge holds.
   const otherKeys = other.records.map(r => r.key), mine = prof.records.map(r => r.key);
   const stale = (rows[LINKS] || []).filter(l => l.kind === 'separate' && ((mine.includes(l.record_key) && otherKeys.includes(l.target_key)) || (otherKeys.includes(l.record_key) && mine.includes(l.target_key)))).map(l => l.id);
   if (stale.length) await supabase.from(LINKS).delete().in('id', stale);
   if (await run('Could not merge', () => supabase.from(LINKS).upsert({ record_key: other.key, target_key: prof.key, kind: 'merge', created_by: userId }, { onConflict: 'record_key,target_key,kind', ignoreDuplicates: true }))) { notify('Merged.'); await reload(); } else btn.disabled = false;
  });
 };

 root.querySelectorAll('[data-crm-make-client]').forEach(mk => mk.addEventListener('click', () => {
  const el = document.createElement('div'); el.className = 'dialog';
  el.innerHTML = '<div class="dialog-card" role="dialog" aria-modal="true"><h2>Make ' + h(prof.name) + ' a client</h2><p class="tiny muted">This adds a client account in The Office. It does not invite anyone or send anything.</p><form>' +
   '<label class="form-field">Business name<input name="company" required maxlength="200" value="' + h(prof.names[0] || prof.name) + '"></label>' +
   '<label class="form-field">Contact name<input name="contact_name" maxlength="200" value="' + h(prof.people[0] || '') + '"></label>' +
   '<label class="form-field">Contact email<input name="contact_email" type="email" maxlength="200" value="' + h(prof.emails.find(e => !e.endsWith('@aigents.help')) || '') + '"></label>' +
   '<label class="form-field">Phone<input name="phone" maxlength="40" value="' + h(prof.phones[0] || '') + '"></label>' +
   '<div class="dialog-buttons"><button type="button" class="btn alt" data-cancel>Cancel</button><button type="submit" class="btn">Make client</button></div></form></div>';
  document.body.appendChild(el);
  const close = () => el.remove();
  el.querySelector('[data-cancel]').onclick = close; el.addEventListener('click', e => { if (e.target === el) close(); });
  el.querySelector('form').onsubmit = async e => {
   e.preventDefault(); const b = e.target.querySelector('[type=submit]'), v = Object.fromEntries(new FormData(e.target)); b.disabled = true;
   const res = await supabase.from('ag_clients').insert({ company: String(v.company).trim(), contact_name: String(v.contact_name || '').trim() || null, contact_email: String(v.contact_email || '').trim() || null, phone: String(v.phone || '').trim() || null, status: 'active' }).select().single();
   if (res.error || !res.data) { notify(res.error?.message || 'Could not add the client.'); b.disabled = false; return; }
   const newKey = 'ag_clients:' + res.data.id;
   await supabase.from(LINKS).upsert({ record_key: newKey, target_key: prof.key, kind: 'merge', created_by: userId }, { onConflict: 'record_key,target_key,kind', ignoreDuplicates: true });
   // Keep the profile's settings and notes with the new lead record.
   if (prof.settings) await supabase.from(SETTINGS).upsert({ ...prof.settings, profile_key: newKey, updated_at: new Date().toISOString() }, { onConflict: 'profile_key' });
   close(); state.open = newKey; notify(prof.name + ' is now a client. The checklist is ready.'); await reload();
  };
 }));
}

function newProspectDialog({ supabase, notify, reload, h }) {
 const el = document.createElement('div'); el.className = 'dialog';
 el.innerHTML = '<div class="dialog-card" role="dialog" aria-modal="true"><h2>Add a prospect</h2><form>' +
  '<label class="form-field">Business name<input name="business_name" required maxlength="200"></label>' +
  '<label class="form-field">Contact name<input name="contact_name" maxlength="200"></label>' +
  '<label class="form-field">Phone<input name="phone" maxlength="40"></label>' +
  '<label class="form-field">Website or Facebook page<input name="website" maxlength="300"></label>' +
  '<label class="form-field">Town<input name="city" maxlength="120"></label>' +
  '<label class="form-field">Notes<textarea name="notes" maxlength="2000"></textarea></label>' +
  '<div class="dialog-buttons"><button type="button" class="btn alt" data-cancel>Cancel</button><button type="submit" class="btn">Add</button></div></form></div>';
 document.body.appendChild(el);
 const close = () => el.remove();
 el.querySelector('[data-cancel]').onclick = close; el.addEventListener('click', e => { if (e.target === el) close(); });
 el.querySelector('input').focus();
 el.querySelector('form').onsubmit = async e => {
  e.preventDefault(); const b = e.target.querySelector('[type=submit]'), v = Object.fromEntries(new FormData(e.target)); b.disabled = true;
  const clean = k => String(v[k] || '').trim() || null;
  const res = await supabase.from('ag_prospects').insert({ business_name: clean('business_name'), contact_name: clean('contact_name'), phone: clean('phone'), website: clean('website'), city: clean('city'), notes: clean('notes'), status: 'new', source: 'office-crm' }).select().single();
  if (res.error || !res.data) { notify(res.error?.message || 'Could not add the prospect.'); b.disabled = false; return; }
  close(); state.open = 'ag_prospects:' + res.data.id; await reload();
 };
}
