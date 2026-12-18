// The Office CRM: one profile per person or business, built from the existing tables
// (clients, prospects, inquiries, AI Checks, subscribers) plus everything linked to them
// (projects, proposals, tasks, invoices, checklist). Records change only through the edit and
// (owner-only) delete actions in a profile; merging and splitting never change
// records. People's decisions live in ag_crm_profile_settings and ag_crm_links. Staff only.
import { checklistPanel, checklistWire } from '/js/office-client-checklist.js';
import { clientAccessPage, clientAccessWire } from '/js/office-client-access.js';
import { avatarHtml, snapshotUrl, siteUrl, uploadAvatar, pickImage } from '/js/office-avatars.js';

const SETTINGS = 'ag_crm_profile_settings', LINKS = 'ag_crm_links';

// Record sources, in order of which record "leads" a profile.
const SOURCES = [
 { table: 'ag_clients', label: 'Client account', tab: 'clients', fields: r => ({ name: r.company, email: r.contact_email, person: r.contact_name, phone: r.phone, website: r.website }) },
 { table: 'ag_prospects', label: 'Prospect list', tab: 'prospects', fields: r => ({ name: r.business_name, person: r.contact_name, phone: r.phone, website: r.website, city: r.city }) },
 { table: 'inquiries', label: 'Website inquiry', tab: null, fields: r => ({ name: r.company, email: r.email, person: [r.first_name, r.last_name].filter(Boolean).join(' ') }) },
 { table: 'ai_visibility_scans', label: 'AI Check', tab: 'aichecks', fields: r => ({ name: r.business_name, email: r.email, person: r.first_name, phone: r.phone, website: r.website, city: [r.city, r.state].filter(Boolean).join(', ') }) },
 { table: 'subscribers', label: 'Subscriber', tab: 'subscribers', fields: r => ({ name: r.company, email: r.email, person: [r.first_name, r.last_name].filter(Boolean).join(' '), city: r.town }) }
];
const SOURCE = Object.fromEntries(SOURCES.map((s, i) => [s.table, { ...s, rank: i }]));

const STATUS = { active: 'Active', prospect: 'Prospect', past: 'Past client', internal: 'Internal / test' };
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
 let auto = 'prospect';
 if (internal) auto = 'internal';
 else if (clients.some(c => !c.status || c.status === 'active' || c.status === 'paused') || openProjects.length || paidScan || subs.some(s => s.status === 'customer') || prospects.some(x => x.status === 'won')) auto = 'active';
 else if (clients.some(c => c.status === 'archived')) auto = 'past';
 const status = settings?.status_override || auto;
 const course = subs.filter(s => /mastery|course/i.test(s.lead_magnet || '') || s.course_started_at || Number(s.progress_pct) > 0);
 const listSubs = subs.filter(s => !course.includes(s));
 const doneItems = checklist.filter(i => i.done_at).length;
 const openTasks = tasks.filter(t => t.status !== 'done');
 const pills = [];
 if (clients.length) pills.push(['Client', 'client']);
 if (projects.length) pills.push([projects.length > 1 ? projects.length + ' projects' : 'Project', 'project']);
 if (proposals.length) pills.push([proposals.length > 1 ? proposals.length + ' proposals' : 'Proposal', 'proposal']);
 if (openTasks.length) pills.push([openTasks.length + ' open task' + (openTasks.length > 1 ? 's' : ''), 'task']);
 if (checklist.length) pills.push(['Checklist ' + doneItems + '/' + checklist.length, 'checklist']);
 if (invoices.length) pills.push([invoices.length > 1 ? invoices.length + ' invoices' : 'Invoice', 'invoice']);
 if (scans.length) pills.push([paidScan ? 'AI Check · paid' : scans.length > 1 ? scans.length + ' AI Checks' : 'AI Check', 'aicheck']);
 if (course.length) pills.push(['Course', 'course']);
 if (listSubs.length) pills.push(['Email list', 'subscriber']);
 if (inquiries.length) pills.push(['Inquiry', 'inquiry']);
 if (prospects.length) pills.push(['Prospect list', 'prospect']);
 const last = latest([...members.map(m => m.row), ...projects, ...proposals, ...tasks, ...invoices, ...checklist, settings].filter(Boolean));
 return {
  key: lead.key, records: members, lead, name, names, status, autoStatus: auto, settings, pills, last,
  people: uniq(members.map(m => m.person)), emails: uniq(members.map(m => m.email)), phones: uniq(members.map(m => m.phone)),
  websites: uniq(members.map(m => m.website)), cities: uniq(members.map(m => m.city)),
  clients, projects, openProjects, proposals, tasks, invoices, checklist, scans, subs, course, inquiries, prospects
 };
}

// ---------- Rendering ----------
const state = { filter: 'everyone', pill: '', owner: '', q: '', open: null, showMatches: false };
export function crmSetOpen(recordKey) { state.open = recordKey || null; }

const statusBadge = (s, h) => '<span class="crm-status crm-status-' + h(s) + '">' + h(STATUS[s] || s) + '</span>';
const pillHtml = (p, h) => '<span class="crm-pill crm-pill-' + h(p[1]) + '">' + h(p[0]) + '</span>';
const due = (s) => { if (!s) return ''; const d = new Date(s + 'T12:00:00'); const today = new Date(); today.setHours(0, 0, 0, 0); return (d < today ? 'Overdue · ' : '') + day(d); };

function filtered(profiles) {
 const q = state.q.trim().toLowerCase();
 return profiles.filter(p => {
  if (state.filter === 'everyone' ? p.status === 'internal' : p.status !== state.filter) return false;
  if (state.pill && !p.pills.some(x => x[1] === state.pill)) return false;
  if (state.owner && (p.settings?.owner || '') !== state.owner) return false;
  if (!q) return true;
  return [p.name, ...p.names, ...p.people, ...p.emails, ...p.phones, ...p.websites, ...p.cities, p.settings?.next_step, p.settings?.notes].some(v => String(v || '').toLowerCase().includes(q));
 });
}

function rowHtml(p, h) {
 const sub = uniq([p.people[0], p.emails.find(e => !e.endsWith('@aigents.help')), p.cities[0]]).join(' · ');
 const next = p.settings?.next_step ? '<span class="crm-next"><strong>Next:</strong> ' + h(p.settings.next_step) + (p.settings.next_step_due ? ' <em>' + h(due(p.settings.next_step_due)) + '</em>' : '') + '</span>' : '';
 return '<li><button type="button" class="crm-row" data-crm-open="' + h(p.key) + '">' + avatarHtml({ name: p.name, image: p.clients.find(c => c.logo_url)?.logo_url, website: p.websites[0], size: 40, h }) +
  '<span class="crm-row-main"><strong>' + h(p.name) + '</strong><small>' + h(sub || 'No contact details yet') + '</small>' + next + '</span>' +
  '<span class="crm-row-side">' + statusBadge(p.status, h) + '<span class="crm-pills">' + p.pills.map(x => pillHtml(x, h)).join('') + '</span>' +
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
 const count = s => model.profiles.filter(p => s === 'everyone' ? p.status !== 'internal' : p.status === s).length;
 const tabs = [['everyone', 'Everyone'], ['active', 'Active'], ['prospect', 'Prospects'], ['past', 'Past clients'], ['internal', 'Internal / test']];
 const pillKinds = [['', 'Any activity'], ['client', 'Client account'], ['project', 'Project'], ['proposal', 'Proposal'], ['task', 'Open tasks'], ['checklist', 'Checklist'], ['invoice', 'Invoice'], ['aicheck', 'AI Check'], ['course', 'Course'], ['subscriber', 'Email list'], ['inquiry', 'Inquiry'], ['prospect', 'Prospect list']];
 const owners = uniq(model.profiles.map(p => p.settings?.owner));
 return '<div class="crm">' +
  '<div class="section-head"><div><h2>CRM</h2><p>Every client and prospect in one list. Open a profile to see everything about them.</p></div>' +
  '<div class="crm-actions"><button type="button" class="btn alt small" data-crm-toggle-matches>' + (state.showMatches ? 'Hide' : 'Review') + ' possible duplicates (' + model.suggestions.length + ')</button><button type="button" class="btn alt small" data-crm-new-client>+ Add client</button><button type="button" class="btn small" data-crm-new>+ Add prospect</button></div></div>' +
  (state.showMatches ? '<section class="card crm-match-card"><h3>Possible duplicates</h3><p class="tiny muted">These look like the same business but I wasn\'t sure, so they stay apart until you decide. Nothing is deleted either way.</p>' + matchesPanel(model, h) + '</section>' : '') +
  '<div class="crm-tabs" role="tablist">' + tabs.map(([id, label]) => '<button type="button" role="tab" aria-selected="' + (state.filter === id) + '" class="' + (state.filter === id ? 'active' : '') + '" data-crm-filter="' + id + '">' + h(label) + ' <span>' + count(id) + '</span></button>').join('') + '</div>' +
  '<div class="crm-toolbar"><input type="search" placeholder="Search name, email, phone, notes…" value="' + h(state.q) + '" data-crm-search aria-label="Search the CRM">' +
  '<select data-crm-pill aria-label="Filter by activity">' + pillKinds.map(([v, l]) => '<option value="' + v + '"' + (state.pill === v ? ' selected' : '') + '>' + h(l) + '</option>').join('') + '</select>' +
  (owners.length ? '<select data-crm-owner aria-label="Filter by owner"><option value="">Any owner</option>' + owners.map(o => '<option' + (state.owner === o ? ' selected' : '') + '>' + h(o) + '</option>').join('') + '</select>' : '') + '</div>' +
  '<section class="card crm-list-card" data-crm-list>' + listBody(model, h) + '</section></div>';
}

function section(id, title, count, body, { open = false, tab = null, tabLabel = '' } = {}, h) {
 return '<details class="crm-section" data-crm-section="' + h(id) + '"' + (open ? ' open' : '') + '><summary><span>' + h(title) + '</span>' + (count !== null ? '<span class="crm-count">' + h(count) + '</span>' : '') + '</summary><div class="crm-section-body">' + body +
  (tab ? '<p class="crm-tab-link"><button type="button" class="link" data-view="' + h(tab) + '">Open the full ' + h(tabLabel) + ' tools →</button></p>' : '') + '</div></details>';
}
const line = (main, sub, side = '') => '<li><span><strong>' + main + '</strong>' + (sub ? '<small>' + sub + '</small>' : '') + '</span>' + (side ? '<span class="crm-line-side">' + side + '</span>' : '') + '</li>';

function profilePage(p, model, rows, h, ctx = {}) {
 const s = p.settings || {};
 const contact = '<dl class="crm-facts">' +
  [['Business', p.names.join(' / ')], ['People', p.people.join(', ')], ['Email', p.emails.join(', ')], ['Phone', p.phones.join(', ')], ['Website', p.websites.join(', ')], ['Area', p.cities.join(' / ')]]
   .filter(x => x[1]).map(([k, v]) => '<div><dt>' + h(k) + '</dt><dd>' + (k === 'Website' ? p.websites.map(w => '<a href="' + h(/^https?:\/\//i.test(w) ? w : 'https://' + w) + '" target="_blank" rel="noopener noreferrer">' + h(w) + '</a>').join(', ') : h(v)) + '</dd></div>').join('') + '</dl>';
 const owners = uniq([...(rows.ag_team_members || []).filter(m => m.active).map(m => m.email), ...model.profiles.map(x => x.settings?.owner)]);
 const plan = '<form class="crm-plan" data-crm-plan>' +
  '<label class="form-field">Status<select name="status_override"><option value="">Automatic (' + h(STATUS[p.autoStatus]) + ')</option>' + Object.entries(STATUS).map(([v, l]) => '<option value="' + v + '"' + (s.status_override === v ? ' selected' : '') + '>' + h(l) + '</option>').join('') + '</select></label>' +
  '<label class="form-field">Owner (who handles them)<input name="owner" maxlength="200" list="crm-owners" value="' + h(s.owner || '') + '" placeholder="e.g. Tony or Soni"><datalist id="crm-owners">' + owners.map(o => '<option value="' + h(o) + '">').join('') + '</datalist></label>' +
  '<label class="form-field crm-wide">Next step<input name="next_step" maxlength="500" value="' + h(s.next_step || '') + '" placeholder="e.g. Call Thursday about the review kit"></label>' +
  '<label class="form-field">Due<input type="date" name="next_step_due" value="' + h(s.next_step_due || '') + '"></label>' +
  '<label class="form-field crm-wide">Notes<textarea name="notes" maxlength="5000" rows="3">' + h(s.notes || '') + '</textarea></label>' +
  '<div class="crm-wide"><button type="submit" class="btn small">Save</button>' + (s.updated_at ? ' <span class="tiny muted">Last saved ' + h(day(s.updated_at)) + '</span>' : '') + '</div></form>';

 const out = [];
 const edits = [...p.clients.map(c => '<button type="button" class="btn alt small" data-crm-edit-client="' + h(c.id) + '">Edit client details' + (p.clients.length > 1 ? ' (' + h(c.company) + ')' : '') + '</button>'),
  ...p.prospects.map(x => '<button type="button" class="btn alt small" data-crm-edit-prospect="' + h(x.id) + '">Edit prospect details' + (p.prospects.length > 1 ? ' (' + h(x.business_name) + ')' : '') + '</button>'),
  ...p.subs.map(x => '<button type="button" class="btn alt small" data-crm-edit-sub="' + h(x.id) + '">Edit subscriber' + (p.subs.length > 1 ? ' (' + h(x.email) + ')' : '') + '</button>'),
  ...p.inquiries.map(x => '<button type="button" class="btn alt small" data-crm-edit-inquiry="' + h(x.id) + '">Edit inquiry' + (p.inquiries.length > 1 ? ' (' + h(x.email || '') + ')' : '') + '</button>')].join('');
 out.push(section('contact', 'Contact & next step', null, contact + (edits ? '<div class="crm-actions crm-edit-row">' + edits + '</div>' : '') + plan, { open: true }, h));

 if (p.clients.length) {
  out.push(section('checklist', 'Checklist & sign-off', p.checklist.length ? p.checklist.filter(i => i.done_at).length + '/' + p.checklist.length + ' done' : 'empty',
   p.clients.map(c => (p.clients.length > 1 ? '<p class="eyebrow">' + h(c.company) + '</p>' : '') + checklistPanel({ rows, clientId: c.id, escape: h })).join(''), { open: p.status === 'active' }, h));
 } else {
  out.push(section('checklist', 'Checklist & sign-off', 'needs a client account', '<p class="tiny muted">The checklist and printable sign-off attach to a client account. Make this profile a client to start one.</p><button type="button" class="btn small" data-crm-make-client>Make them a client</button>', {}, h));
 }
 if (p.clients.length) {
  const ids = p.clients.map(c => c.id), by = k => (rows[k] || []).filter(r => ids.includes(r.client_id));
  const scoped = { ...rows, ag_clients: p.clients, ag_projects: p.projects, ag_client_invitations: by('ag_client_invitations'), ag_client_member_access: by('ag_client_member_access'), ag_client_users: by('ag_client_users'), ag_client_approvers: by('ag_client_approvers'), ag_team_client_assignments: by('ag_team_client_assignments'), ag_client_checklist_items: [] };
  const people = scoped.ag_client_users.length;
  out.push(section('access', 'Client portal & team', people ? people + ' client login' + (people > 1 ? 's' : '') : 'no logins yet', '<div class="crm-access">' + clientAccessPage({ rows: scoped, escape: h, pretty: ctx.pretty || (x => x), owner: !!ctx.owner, userId: ctx.userId }) + '</div>', {}, h));
  out.push(section('projects', 'Projects', p.projects.length, (p.projects.length ? '<ul class="crm-lines">' + p.projects.map(x =>
   '<li><span><strong>' + h(x.title) + '</strong><small>' + h(String(x.status || 'planning').replaceAll('_', ' ')) + ' · ' + h(String(x.progress ?? 0)) + '% · target ' + h(day(x.target_date) || 'not set') + '</small></span><span class="crm-line-side"><button type="button" class="link" data-project="' + h(x.id) + '">Open project →</button></span></li>').join('') + '</ul>' : '<p class="tiny muted">No projects yet.</p>') +
   '<div class="crm-actions"><button type="button" class="btn small" data-crm-new-project>+ New project</button></div><p class="tiny muted">Open a project for its milestones, pricing, proposal, files and invoices.</p>', { open: p.openProjects.length > 0 || !p.projects.length }, h));
 }
 if (p.proposals.length) out.push(section('proposals', 'Proposals', p.proposals.length, '<ul class="crm-lines">' + p.proposals.map(x =>
  line(h(x.title || 'Proposal'), h(String(x.status || 'draft').replaceAll('_', ' ')) + (x.published_at ? ' · sent ' + h(day(x.published_at)) : ' · created ' + h(day(x.created_at))), h(cash(x.amount_cents, x.currency)))).join('') + '</ul><p class="tiny muted">Proposals are written and sent from inside the project.</p>', {}, h));
 if (p.projects.length) out.push(section('tasks', 'Tasks', p.tasks.filter(t => t.status !== 'done').length + ' open', (p.tasks.length ? '<ul class="crm-lines">' + p.tasks.map(t =>
  line(h(t.title), h(p.projects.find(x => x.id === t.project_id)?.title || '') + (t.due_date ? ' · due ' + h(day(t.due_date + 'T12:00:00')) : ''), select('data-crm-task-status', t.id, TASK_STATUSES, t.status || 'todo', 'Task status', h))).join('') + '</ul>' : '<p class="tiny muted">No tasks yet.</p>') +
  '<div class="crm-actions"><button type="button" class="btn small" data-crm-new-task>+ New task</button></div>', {}, h));
 { const ids = p.clients.map(c => c.id), plans = (rows.ag_billing_plans || []).filter(x => ids.includes(x.client_id));
  if (plans.length || p.invoices.length) out.push(section('invoices', 'Billing', (plans.length ? plans.length + ' plan' + (plans.length > 1 ? 's' : '') : 'no plan') + ' · ' + p.invoices.length + ' invoice' + (p.invoices.length === 1 ? '' : 's'), '<ul class="crm-lines">' +
   plans.map(x => line(h('Plan · ' + x.name), h(String(x.kind).replace('_', '-') + ' · ' + x.status + (x.next_bill_date ? ' · next bill ' + day(x.next_bill_date + 'T12:00:00') : '')), h(cash(x.amount_cents, x.currency)))).join('') +
   p.invoices.map(i => line(h(i.invoice_number || i.description || 'Invoice'), h(i.status || '') + (i.due_date ? ' · due ' + h(day(i.due_date + 'T12:00:00')) : '') + (i.paid_at ? ' · paid ' + h(day(i.paid_at + 'T12:00:00')) : ''), h(cash(i.amount_cents, i.currency)))).join('') + '</ul>', { tab: 'invoices', tabLabel: 'Billing' }, h));
  else if (p.clients.length) out.push(section('invoices', 'Billing', 'no plan yet', '<p class="tiny muted">No billing plan or invoices yet.</p>', { tab: 'invoices', tabLabel: 'Billing' }, h)); }
 if (p.scans.length) out.push(section('aichecks', 'AI Checks', p.scans.length, '<ul class="crm-lines">' + p.scans.map(x =>
  line(h(x.business_name || 'AI Check') + (x.grade ? ' · grade ' + h(x.grade) : ''), h(day(x.created_at)) + (x.score != null ? ' · score ' + h(x.score) : '') + ' · ' + h(x.status || '') + (x.unlocked_at ? ' · report unlocked' : '') + (x.contacted_at ? ' · contacted ' + h(day(x.contacted_at)) : ''), (x.paid_at ? 'Paid ' + h(cash(x.paid_amount_cents)) + ' ' : '') + (x.status === 'done' ? '<button type="button" class="link" data-crm-aic-copy="' + h(x.id) + '">Copy link</button><button type="button" class="link" data-crm-aic-resend="' + h(x.id) + '" data-email="' + h(x.email || '') + '">Email report</button>' : ''))).join('') + '</ul>', {}, h));
 if (p.course.length) out.push(section('course', 'Online course', p.course.map(c => (c.progress_pct || 0) + '%').join(', '), '<ul class="crm-lines">' + p.course.map(c =>
  line(h([c.first_name, c.last_name].filter(Boolean).join(' ') || c.email), h(c.lead_magnet || 'Course') + ' · ' + h(c.progress_pct || 0) + '% done' + ((c.modules_completed || []).length ? ' · ' + h(c.modules_completed.length) + ' modules' : '') + (c.completed_at ? ' · finished ' + h(day(c.completed_at)) : '') + (c.last_active_at ? ' · last active ' + h(day(c.last_active_at)) : '') + ' · ' + h(c.email || ''), (c.certificate_id ? 'Certificate ' : '') + select('data-crm-sub-status', c.id, SUB_STATUSES, c.status, 'Email list status', h))).join('') + '</ul>', {}, h));
 const listSubs = p.subs.filter(x => !p.course.includes(x));
 if (listSubs.length) out.push(section('subscriber', 'Email list', listSubs.length, '<ul class="crm-lines">' + listSubs.map(c =>
  line(h(c.email), h(c.status || '') + ' · ' + h(c.lead_magnet || c.source || 'signup') + ' · joined ' + h(day(c.created_at)) + (c.consent_marketing ? ' · agreed to marketing' : ''), select('data-crm-sub-status', c.id, SUB_STATUSES, c.status, 'Email list status', h))).join('') + '</ul>', {}, h));
 if (p.inquiries.length) out.push(section('inquiries', 'Website inquiries', p.inquiries.length, '<ul class="crm-lines">' + p.inquiries.map(x =>
  line(h([x.first_name, x.last_name].filter(Boolean).join(' ') || x.email) + ' · ' + h(day(x.created_at)), h(String(x.message || '').slice(0, 400)) + (x.source ? ' · from ' + h(x.source) : ''))).join('') + '</ul>', {}, h));
 if (p.prospects.length) out.push(section('research', 'Prospect research', p.prospects.length, '<ul class="crm-lines">' + p.prospects.map(x =>
  line(h(x.business_name) + (x.category ? ' · ' + h(x.category) : ''), [x.signal && 'Why: ' + h(x.signal), x.pitch && 'Pitch: ' + h(x.pitch), x.notes && 'Notes: ' + h(x.notes)].filter(Boolean).join('<br>'), select('data-crm-prospect-status', x.id, PROSPECT_STATUSES, x.status || 'new', 'Prospect status', h))).join('') + '</ul>', {}, h));

 const recs = '<ul class="crm-lines">' + p.records.map(r => line(h(r.src.label) + ' · ' + h(r.name || r.person || r.email || 'record'), h([r.email, r.person, 'added ' + day(r.row.created_at)].filter(Boolean).join(' · ')),
  (p.records.length > 1 && r !== p.lead ? '<button type="button" class="link" data-crm-detach="' + h(r.key) + '">Not them, split off</button>' : '') + (ctx.owner ? '<button type="button" class="link" data-crm-delete-record="' + h(r.key) + '">Delete</button>' : ''))).join('') + '</ul>' +
  (ctx.owner ? '<div class="crm-actions" style="margin-top:10px"><button type="button" class="btn alt small" data-crm-delete-profile>Delete this whole profile</button></div>' : '');
 const sugg = p.suggestions.length ? '<p class="eyebrow" style="margin-top:14px">Might also be them</p><ul class="crm-matches">' + p.suggestions.map(sg => { const other = sg.a === p ? sg.b : sg.a, i = model.suggestions.indexOf(sg);
  return '<li><span><strong>' + h(other.name) + '</strong><small>' + h(sg.reasons.join(', ')) + ' · ' + h(other.pills.map(x => x[0]).join(', ') || other.records[0].src.label) + '</small></span><span class="crm-actions"><button type="button" class="btn small" data-crm-merge="' + i + '">Same, merge</button><button type="button" class="btn alt small" data-crm-separate="' + i + '">Different</button></span></li>'; }).join('') + '</ul>' : '';
 const attach = '<div class="crm-attach"><label class="form-field">Link another record to this profile<input type="search" data-crm-attach-search placeholder="Type a name or email"></label><ul class="crm-matches" data-crm-attach-results></ul></div>';
 out.push(section('records', 'Linked records & matching', p.records.length + (p.suggestions.length ? ' · ' + p.suggestions.length + ' to review' : ''), '<p class="tiny muted">Everything above comes from these records. Merging or splitting only changes how they are grouped here. Delete removes the record for good.</p>' + recs + sugg + attach, { open: p.suggestions.length > 0 }, h));

 return '<div class="crm crm-profile" data-crm-profile="' + h(p.key) + '">' +
  '<button type="button" class="link crm-back" data-crm-back>← All profiles</button>' +
  '<div class="crm-profile-head card"><div><div class="crm-id">' + avatarHtml({ name: p.name, image: p.clients.find(c => c.logo_url)?.logo_url, website: p.websites[0], size: 64, h }) + '<h2>' + h(p.name) + '</h2></div>' +
  (p.clients.length ? '<div class="crm-actions" style="margin:4px 0 10px"><button type="button" class="btn alt small" data-crm-logo="' + h(p.clients[0].id) + '">' + (p.clients[0].logo_url ? 'Change logo' : 'Upload logo') + '</button>' + (p.clients[0].logo_url ? '<button type="button" class="btn alt small" data-crm-logo-clear="' + h(p.clients[0].id) + '">Use website icon</button>' : '') + '</div>' : '') +
  (p.websites[0] ? '<a class="crm-snapshot" href="' + h(siteUrl(p.websites[0])) + '" target="_blank" rel="noopener noreferrer" title="Open their current website"><img src="' + h(snapshotUrl(p.websites[0])) + '" alt="Snapshot of ' + h(p.websites[0]) + '" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentNode.remove()"></a>' : '') + '<p>' + h(uniq([p.people[0], p.emails.find(e => !e.endsWith('@aigents.help')), p.phones[0], p.cities[0]]).join(' · ') || 'No contact details yet') + '</p>' +
  '<div class="crm-pills">' + statusBadge(p.status, h) + p.pills.map(x => pillHtml(x, h)).join('') + '</div></div>' +
  '<div class="crm-head-side">' + (s.next_step ? '<p><strong>Next:</strong> ' + h(s.next_step) + (s.next_step_due ? '<br><em>' + h(due(s.next_step_due)) + '</em>' : '') + '</p>' : '<p class="tiny muted">No next step set.</p>') + (s.owner ? '<p class="tiny muted">Owner: ' + h(s.owner) + '</p>' : '') +
  '<div class="crm-actions"><button type="button" class="btn alt small" data-crm-expand="1">Open all</button><button type="button" class="btn alt small" data-crm-expand="0">Close all</button><button type="button" class="btn alt small" data-crm-copylink>Copy link</button></div></div></div>' +
  out.join('') + '</div>';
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

 root.querySelectorAll('[data-crm-open]').forEach(b => b.onclick = () => go(b.dataset.crmOpen));
 root.querySelector('[data-crm-back]')?.addEventListener('click', () => go(null));
 root.querySelectorAll('[data-crm-filter]').forEach(b => b.onclick = () => { state.filter = b.dataset.crmFilter; rerender(); });
 const list = root.querySelector('[data-crm-list]');
 const refreshList = () => { if (!list) return; list.innerHTML = listBody(model, h); list.querySelectorAll('[data-crm-open]').forEach(b => b.onclick = () => go(b.dataset.crmOpen)); };
 const search = root.querySelector('[data-crm-search]'); if (search) search.oninput = () => { state.q = search.value; refreshList(); };
 const pill = root.querySelector('[data-crm-pill]'); if (pill) pill.onchange = () => { state.pill = pill.value; refreshList(); };
 const ownerSel = root.querySelector('[data-crm-owner]'); if (ownerSel) ownerSel.onchange = () => { state.owner = ownerSel.value; refreshList(); };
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

 const prof = state.open && model.profileOf.get(state.open);
 if (!prof) {
  root.querySelector('[data-crm-new]')?.addEventListener('click', () => newProspectDialog({ supabase, notify, reload, h }));
  root.querySelector('[data-crm-new-client]')?.addEventListener('click', () => formDialog({ title: 'Add a client', note: 'This adds a client account in The Office. It does not invite anyone or send anything.', submit: 'Add client', h,
   fields: [['company', 'Business name', { required: true }], ['contact_name', 'Contact name'], ['contact_email', 'Contact email', { type: 'email' }], ['phone', 'Phone', { max: 40 }], ['website', 'Current website', { max: 300 }], ['status', 'Status', { options: CLIENT_STATUSES, value: 'active' }]],
   onSubmit: async v => { const res = await supabase.from('ag_clients').insert(v).select().single(); if (res.error || !res.data) { notify(res.error?.message || 'Could not add the client.'); return false; } state.open = 'ag_clients:' + res.data.id; await reload(); return true; } }));
  return;
 }
 // The client portal panel is the Clients screen scoped to this profile; its header and its
 // copy of the checklist are dropped here because the profile already shows both.
 root.querySelectorAll('.crm-access').forEach(box => { box.querySelector(':scope > .section-head')?.remove(); box.querySelectorAll('.office-client-checklist').forEach(x => x.remove()); });
 if (prof.clients.length) clientAccessWire({ root, supabase, rows, userId, escape, reload, notify, owner, focusClientId: null });
 // Checklist panels inside the profile use the checklist module's own wiring.
 checklistWire({ root, supabase, rows, escape, notify, userId });

 const save = async (table, id, patch, label) => { const res = await supabase.from(table).update(patch).eq('id', id); if (res.error) { notify(label + ': ' + res.error.message); return false; } return true; };
 root.querySelectorAll('[data-crm-edit-client]').forEach(b => b.onclick = () => {
  const c = prof.clients.find(x => x.id === b.dataset.crmEditClient); if (!c) return;
  formDialog({ title: 'Edit client details', h, fields: [['company', 'Business name', { required: true, value: c.company }], ['contact_name', 'Contact name', { value: c.contact_name }], ['contact_email', 'Contact email', { type: 'email', value: c.contact_email }], ['phone', 'Phone', { max: 40, value: c.phone }], ['website', 'Current website', { max: 300, value: c.website }], ['status', 'Status', { options: CLIENT_STATUSES, value: c.status || 'active' }]],
   onSubmit: async v => { if (!(await save('ag_clients', c.id, v, 'Could not save'))) return false; notify('Client details saved.'); await reload(); return true; } });
 });
 root.querySelectorAll('[data-crm-edit-prospect]').forEach(b => b.onclick = () => {
  const x = prof.prospects.find(r => r.id === b.dataset.crmEditProspect); if (!x) return;
  formDialog({ title: 'Edit prospect details', h, fields: [['business_name', 'Business name', { required: true, value: x.business_name }], ['contact_name', 'Contact name', { value: x.contact_name }], ['contact_role', 'Contact role', { value: x.contact_role }], ['phone', 'Phone', { max: 40, value: x.phone }], ['website', 'Website', { max: 300, value: x.website }], ['city', 'Town', { max: 120, value: x.city }], ['category', 'Category', { max: 120, value: x.category }], ['status', 'Status', { options: PROSPECT_STATUSES, value: x.status || 'new' }], ['notes', 'Notes', { type: 'textarea', value: x.notes }]],
   onSubmit: async v => { if (!v.business_name) return false; if (!(await save('ag_prospects', x.id, { ...v, status: v.status || 'new', updated_at: new Date().toISOString() }, 'Could not save'))) return false; notify('Prospect details saved.'); await reload(); return true; } });
 });
 root.querySelectorAll('[data-crm-logo]').forEach(b => b.onclick = async () => {
  const file = await pickImage(); if (!file) return; b.disabled = true;
  try { const url = await uploadAvatar(supabase, 'clients', b.dataset.crmLogo, file); if (await save('ag_clients', b.dataset.crmLogo, { logo_url: url }, 'Could not save the logo')) { notify('Logo saved.'); await reload(); } }
  catch (e) { notify('Upload failed: ' + (e.message || e)); }
  b.disabled = false;
 });
 root.querySelectorAll('[data-crm-logo-clear]').forEach(b => b.onclick = async () => { if (await save('ag_clients', b.dataset.crmLogoClear, { logo_url: null }, 'Could not update')) { notify('Now using their website icon.'); await reload(); } });
 root.querySelectorAll('[data-crm-edit-sub]').forEach(b => b.onclick = () => {
  const x = prof.subs.find(r => r.id === b.dataset.crmEditSub); if (!x) return;
  formDialog({ title: 'Edit subscriber', h, fields: [['first_name', 'First name', { value: x.first_name }], ['last_name', 'Last name', { value: x.last_name }], ['company', 'Business', { value: x.company }], ['email', 'Email', { type: 'email', required: true, max: 320, value: x.email }], ['town', 'Town', { max: 120, value: x.town }], ['trade', 'Trade', { value: x.trade }], ['notes', 'Notes', { type: 'textarea', value: x.notes }]],
   onSubmit: async v => { if (!(await save('subscribers', x.id, { ...v, updated_at: new Date().toISOString() }, 'Could not save'))) return false; notify('Subscriber saved.'); await reload(); return true; } });
 });
 root.querySelectorAll('[data-crm-edit-inquiry]').forEach(b => b.onclick = () => {
  const x = prof.inquiries.find(r => r.id === b.dataset.crmEditInquiry); if (!x) return;
  formDialog({ title: 'Edit inquiry', h, fields: [['first_name', 'First name', { value: x.first_name }], ['last_name', 'Last name', { value: x.last_name }], ['company', 'Business', { value: x.company }], ['email', 'Email', { type: 'email', max: 320, value: x.email }], ['role', 'Role', { value: x.role }], ['internal_notes', 'Internal notes', { type: 'textarea', value: x.internal_notes }]],
   onSubmit: async v => { if (!(await save('inquiries', x.id, v, 'Could not save'))) return false; notify('Inquiry saved.'); await reload(); return true; } });
 });

 // Delete (owner only). A client account takes its projects, billing plans and manual
 // invoices with it; Stripe-linked invoices block the delete so billing history is never lost.
 const DELETABLE = { ag_clients: 'client account', ag_prospects: 'prospect', inquiries: 'website inquiry', ai_visibility_scans: 'AI Check', subscribers: 'subscriber' };
 const deleteRecords = async recs => {
  for (const r of recs) {
   if (r.table === 'ag_clients') {
    const inv = (rows.ag_invoices || []).filter(i => i.client_id === r.row.id);
    if (inv.some(i => i.external_stripe_invoice_id)) { notify(r.name + ' has Stripe-linked invoices, so it cannot be deleted. Set the client to Archived instead.'); return false; }
    if (inv.length && !(await run('Could not delete invoices', () => supabase.from('ag_invoices').delete().in('id', inv.map(i => i.id))))) return false;
    if (!(await run('Could not delete projects', () => supabase.from('ag_projects').delete().eq('client_id', r.row.id)))) return false;
   }
   if (!(await run('Could not delete', () => supabase.from(r.table).delete().eq('id', r.row.id)))) return false;
   await supabase.from(SETTINGS).delete().eq('profile_key', r.key);
   const links = (rows[LINKS] || []).filter(l => l.record_key === r.key || l.target_key === r.key).map(l => l.id);
   if (links.length) await supabase.from(LINKS).delete().in('id', links);
  }
  return true;
 };
 const impact = recs => { const ids = recs.filter(r => r.table === 'ag_clients').map(r => r.row.id); if (!ids.length) return '';
  const n = k => (rows[k] || []).filter(x => ids.includes(x.client_id)).length, pr = n('ag_projects'), inv = n('ag_invoices'), pl = n('ag_billing_plans');
  return (pr || inv || pl) ? '\n\nThis also deletes ' + [pr && pr + ' project(s) with their files, reviews and tasks', pl && pl + ' billing plan(s)', inv && inv + ' invoice(s)'].filter(Boolean).join(', ') + '.' : ''; };
 root.querySelectorAll('[data-crm-delete-record]').forEach(b => b.onclick = async () => {
  if (!owner) return; const rec = prof.records.find(r => r.key === b.dataset.crmDeleteRecord); if (!rec || !DELETABLE[rec.table]) return;
  if (!confirm('Delete the ' + DELETABLE[rec.table] + ' "' + (rec.name || rec.email || '') + '" for good?' + impact([rec]) + '\n\nThis cannot be undone.')) return;
  b.disabled = true;
  if (await deleteRecords([rec])) { if (rec.key === state.open) state.open = prof.records.find(r => r.key !== rec.key)?.key || null; notify('Deleted.'); await reload(); } else { b.disabled = false; await reload(); }
 });
 root.querySelector('[data-crm-delete-profile]')?.addEventListener('click', async e => {
  if (!owner) return; const recs = prof.records.filter(r => DELETABLE[r.table]);
  const typed = prompt('Delete "' + prof.name + '" and all ' + recs.length + ' linked record(s) for good?' + impact(recs) + '\n\nType DELETE to confirm.');
  if (typed !== 'DELETE') return;
  e.currentTarget.disabled = true;
  if (await deleteRecords(recs)) { notify(prof.name + ' deleted.'); go(null); } 
  await reload();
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
 root.querySelectorAll('[data-crm-aic-copy]').forEach(b => b.onclick = async () => { const url = REPORT + b.dataset.crmAicCopy; try { await navigator.clipboard.writeText(url); notify('Report link copied.'); } catch { window.prompt('Copy this link', url); } });
 root.querySelectorAll('[data-crm-aic-resend]').forEach(b => b.onclick = async () => {
  const email = window.prompt('Email the AI Check report to:', b.dataset.email || ''); if (email === null) return;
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
  const payload = { profile_key: prof.key, status_override: v.status_override || null, owner: String(v.owner || '').trim() || null, next_step: String(v.next_step || '').trim() || null, next_step_due: v.next_step_due || null, notes: String(v.notes || '').trim() || null, updated_by: userId, updated_at: new Date().toISOString() };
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

 root.querySelector('[data-crm-make-client]')?.addEventListener('click', () => {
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
   const res = await supabase.from('ag_clients').insert({ company: String(v.company).trim(), contact_name: String(v.contact_name || '').trim() || null, contact_email: String(v.contact_email || '').trim() || null, phone: String(v.phone || '').trim() || null, website: prof.websites[0] || null, status: 'active' }).select().single();
   if (res.error || !res.data) { notify(res.error?.message || 'Could not add the client.'); b.disabled = false; return; }
   const newKey = 'ag_clients:' + res.data.id;
   await supabase.from(LINKS).upsert({ record_key: newKey, target_key: prof.key, kind: 'merge', created_by: userId }, { onConflict: 'record_key,target_key,kind', ignoreDuplicates: true });
   // Keep the profile's next step and notes with the new lead record.
   if (prof.settings) await supabase.from(SETTINGS).upsert({ ...prof.settings, profile_key: newKey, updated_at: new Date().toISOString() }, { onConflict: 'profile_key' });
   close(); state.open = newKey; notify(prof.name + ' is now a client. The checklist is ready.'); await reload();
  };
 });
}

function newProspectDialog({ supabase, notify, reload, h }) {
 const el = document.createElement('div'); el.className = 'dialog';
 el.innerHTML = '<div class="dialog-card" role="dialog" aria-modal="true"><h2>Add a prospect</h2><form>' +
  '<label class="form-field">Business name<input name="business_name" required maxlength="200"></label>' +
  '<label class="form-field">Contact name<input name="contact_name" maxlength="200"></label>' +
  '<label class="form-field">Phone<input name="phone" maxlength="40"></label>' +
  '<label class="form-field">Website<input name="website" maxlength="300"></label>' +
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
