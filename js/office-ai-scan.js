// AI Scan (doesaipromoteme.com, aigents.help/ai-check) inside The Office. Staff only.
// Scans live in public.ai_visibility_scans. There is no separate scans page: a scan shows on the
// business's CRM profile as a pill, a report section and two required tasks (before and after the work).
// See OFFICE-AI-CHECK.md.
const REPORT = 'https://aigents.help/ai-check?r=';
const TABLE = 'ai_visibility_scans';
const day = d => d ? new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
const byDate = (a, b) => String(a.created_at).localeCompare(String(b.created_at));
const COLORS = { A: '#5fcf86', B: '#9bd18a', C: '#c8a96e', D: '#e0a070', F: '#e07a6a' };
export const finishedScans = scans => (scans || []).filter(s => s.status === 'done').sort(byDate);
export const gradeText = s => 'Grade ' + (s.grade || '?') + ' (' + (s.score ?? '?') + '/100)';
export const reportUrl = s => REPORT + s.id;

// ---------- Required before and after tasks ----------
// Nobody ticks these: only a finished scan completes them, so they are honest proof of the work.
// Before = the first scan on file. After = a later scan, taken once every other task is done.
const isScanStep = i => i.service === 'Free AI Check';
export function scanTasks(info, items) {
 if (!info) return [];
 const scans = finishedScans(info.scans), work = items.filter(i => !i.period && !isScanStep(i));
 const doneDates = work.map(i => i.done_at).filter(Boolean).sort();
 const first = scans[0] || null, workOpen = work.some(i => !i.done_at), workDone = work.length > 0 && !workOpen;
 const t = s => new Date(s).getTime(), last = doneDates[doneDates.length - 1];
 const latest = scans.length > 1 ? scans[scans.length - 1] : null;
 const after = workDone && latest && t(latest.created_at) > t(last) ? latest : null;
 const late = first && doneDates[0] && t(first.created_at) > t(doneDates[0]);
 return [
  { key: 'before', title: 'AI Scan before the work', scan: first, order: -1,
   note: late ? 'Taken after some of the work was already done (' + day(doneDates[0]) + ')' : '',
   what: 'Run the free AI Scan for this business before any work starts. It records where they stood with AI, and it is our proof of the starting point. The task completes by itself when the scan finishes.' },
  { key: 'after', title: 'AI Scan after the work', scan: after, order: 1e9,
   note: after ? '' : workOpen ? 'Run it once every other task is done' : !first ? 'The first scan comes before this one' : !work.length ? 'Run it once the work is done' : 'The work is done, so this scan is due',
   what: 'Run the AI Scan again once every other task on this list is done. Put next to the first scan, it shows the client what changed. The task completes by itself when the scan finishes. If more work is added later, a new scan is needed after it.' }
 ];
}
// The scan service's own "Run the AI Check" step is the same job as the required first scan.
export const coveredByScan = (info, i) => !!info && isScanStep(i) && i.title === 'Run the AI Check';

// Opens the public scan page filled in for this client, with the report going to our own inbox.
export function runScanUrl(info) {
 const q = new URLSearchParams({ office: '1' }), place = String(info.city || '').split(',').map(x => x.trim());
 for (const [k, v] of [['business', info.name], ['kind', info.category], ['city', place[0]], ['state', /^[A-Za-z]{2}$/.test(place[1] || '') ? place[1].toUpperCase() : ''], ['website', info.website]]) if (v) q.set(k, v);
 return '/ai-check?' + q;
}
export function scanTaskRow(task, info, h) {
 const s = task.scan, meta = ['Required', s ? 'Done ' + day(s.created_at) + ' · ' + gradeText(s) : '', task.note].filter(Boolean).join(' · ');
 return '<li class="checklist-item' + (s ? ' is-done' : '') + '"><div class="task-row">' +
  '<label class="task-tick-wrap" title="Completes by itself when the scan finishes"><input type="checkbox" class="task-tick" disabled' + (s ? ' checked' : '') + ' aria-label="' + h(task.title) + (s ? ', done' : ', to do') + '"></label>' +
  '<details class="task-more" data-task="scan-' + h(task.key) + '"><summary><strong>' + h(task.title) + '</strong><small>' + h(meta) + '</small></summary><div class="task-body">' +
  '<p class="task-what">' + h(task.what) + '</p><div class="task-actions">' +
  (s ? '<a class="btn alt small" href="' + h(reportUrl(s)) + '" target="_blank" rel="noopener">Open the report ↗</a>' : '<a class="btn small" href="' + h(runScanUrl(info)) + '" target="_blank" rel="noopener">Run the AI Scan ↗</a><button type="button" class="btn alt small" data-scan-refresh>I ran it, check again</button>') +
  '</div></div></details></div></li>';
}
// The same two tasks as lines on the printed sign-off sheet.
export const scanPrintItems = tasks => tasks.map(t => ({ title: t.title, service: 'AI Scan', sort_order: t.order, done_at: t.scan?.created_at || null, notes: [t.scan ? gradeText(t.scan) : '', t.scan ? t.note : ''].filter(Boolean).join(' · ') || null }));

// ---------- Report section on the profile ----------
const cache = new Map();
export function scanSection(p, section, h, canRun) {
 const all = [...p.scans].sort(byDate).reverse(), done = finishedScans(p.scans);
 if (!all.length && !canRun) return '';
 const first = done[0], last = done[done.length - 1];
 const change = done.length > 1 ? '<p><strong>First scan</strong> ' + h(gradeText(first)) + ', ' + h(day(first.created_at)) + ' → <strong>latest</strong> ' + h(gradeText(last)) + ', ' + h(day(last.created_at)) + '</p>' : '';
 const body = all.length ? change + all.map(s => s.status !== 'done' ?
  '<p class="tiny muted">' + h(day(s.created_at)) + ': ' + (s.status === 'running' ? 'scan still running' : 'the scan did not finish, so there is no report') + '</p>' :
  '<details class="scan-report" data-scan-report="' + h(s.id) + '"' + (s === last ? ' open' : '') + '><summary><strong>' + h(gradeText(s)) + '</strong> <span class="muted">' + h([day(s.created_at), s.business_name, s.resend_count ? 'emailed again ' + s.resend_count + '×' : ''].filter(Boolean).join(' · ')) + '</span></summary>' +
  '<div data-scan-body><p class="tiny muted">Loading the report…</p></div>' +
  '<div class="crm-actions"><a class="btn small" href="' + h(reportUrl(s)) + '" target="_blank" rel="noopener">Open full report ↗</a><button type="button" class="btn alt small" data-scan-pdf="' + h(s.id) + '">Download PDF</button><button type="button" class="btn alt small" data-scan-share="' + h(s.id) + '">Share</button><button type="button" class="btn alt small" data-crm-aic-copy="' + h(s.id) + '">Copy link</button><button type="button" class="btn alt small" data-crm-aic-resend="' + h(s.id) + '" data-email="' + h(s.email || '') + '">Email report</button></div></details>').join('') :
  '<p class="tiny muted">No AI Scan yet. Run the first one from Tasks, before any work starts.</p>';
 return section('aiscan', 'AI Scan report', last ? gradeText(last) : 'not done yet', body, { open: !!last }, h);
}
export function reportSummary(r, h) {
 if (!r) return '<p class="tiny muted">This report could not be loaded. Use Open full report.</p>';
 const sec = r.sections || {}, box = (name, s) => '<div><span>' + h(name) + '</span><strong>' + h(s ? s.score : 0) + '<small style="display:inline"> / ' + h(s ? s.max : 0) + '</small></strong></div>';
 const qs = r.queries || [], named = qs.filter(q => q.position !== null && q.position !== undefined).length;
 const rivals = (r.competitors || []).slice(0, 5).map(c => c.name), fixes = r.fixes || [];
 return (r.headline ? '<p>' + h(r.headline) + '</p>' : '') +
  '<div class="crm-figures">' + box('AI recommendations', sec.recommendations) + box('Listings & reviews', sec.listings) + box('Website readiness', sec.website) + '</div>' +
  (qs.length ? '<p>Named in <strong>' + h(named) + ' of ' + h(qs.length) + '</strong> customer searches.' + (rivals.length ? ' AI picked instead: ' + h(rivals.join(', ')) + '.' : '') + '</p>' : '') +
  (fixes.length ? '<p class="eyebrow">Top fixes</p><ol class="scan-fixes">' + fixes.map(f => '<li><strong>' + h(f.title) + '</strong><small>' + h(f.why) + '</small></li>').join('') + '</ol>' : '');
}
const loadPdf = () => window.ScanPdf ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = '/js/scan-pdf.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
export function scanWire({ root, supabase, escape, notify = () => {} }) {
 const report = async id => {
  if (!cache.has(id)) {
   const { data, error } = await supabase.from(TABLE).select('report').eq('id', id).maybeSingle();
   if (!error && data?.report) cache.set(id, data.report);
  }
  return cache.get(id);
 };
 const load = async d => {
  const id = d.dataset.scanReport, body = d.querySelector('[data-scan-body]');
  if (!d.open || !body || d.dataset.loaded) return;
  d.dataset.loaded = '1';
  const r = await report(id);
  if (!r) delete d.dataset.loaded;
  body.innerHTML = reportSummary(r, escape);
 };
 root.querySelectorAll('[data-scan-pdf]').forEach(b => b.onclick = async () => {
  b.disabled = true;
  try {
   const r = await report(b.dataset.scanPdf); if (!r) throw new Error('no report');
   await loadPdf(); await window.ScanPdf.download(r, REPORT + b.dataset.scanPdf); notify('PDF downloaded.');
  } catch { notify('Could not make the PDF. Use Open full report and try there.'); }
  b.disabled = false;
 });
 root.querySelectorAll('[data-scan-share]').forEach(b => b.onclick = async () => {
  const url = REPORT + b.dataset.scanShare;
  if (navigator.share) { try { await navigator.share({ title: 'AI visibility report', url }); return; } catch (e) { if (e?.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); notify('Report link copied. Paste it anywhere to share it.'); } catch { window.prompt('Copy this link', url); }
 });
 root.querySelectorAll('[data-scan-report]').forEach(d => { d.addEventListener('toggle', () => load(d)); load(d); });
}

// ---------- Overview card ----------
export function aiScanOverviewCard({ rows, escape }) {
 const h = escape, all = rows[TABLE] || [], week = all.filter(s => new Date(s.created_at) > new Date(Date.now() - 7 * 864e5));
 const pill = s => s.grade ? '<span class="pill" style="background:' + (COLORS[s.grade] || '#888') + ';color:#0c0c0c">' + h(s.grade) + ' · ' + h(s.score) + '/100</span>' : '<span class="pill" style="opacity:.6">' + h(s.status || '') + '</span>';
 return '<section class="card" style="margin-top:20px"><div class="section-head"><div><h2>AI Scans</h2><p>' + week.length + ' this week from doesaipromoteme.com. Each one is on that business’s CRM profile.</p></div></div>' +
  (week.length ? week.slice().sort(byDate).reverse().slice(0, 5).map(s => '<div class="item"><div><strong>' + h(s.business_name) + '</strong><small>' + h([s.city, s.email].filter(Boolean).join(' · ')) + '</small></div><div class="action-area">' + pill(s) + '<button type="button" class="btn alt small" data-view="crm" data-scan-profile="' + h(s.id) + '">Profile</button></div></div>').join('') : '<div class="empty">No scans this week. Share doesaipromoteme.com.</div>') + '</section>';
}
// Runs before the menu's own data-view click, so the CRM opens on this business.
export function aiScanOverviewWire({ root, openProfile }) {
 root.querySelectorAll('[data-scan-profile]').forEach(b => b.addEventListener('click', () => openProfile(TABLE + ':' + b.dataset.scanProfile), true));
}
