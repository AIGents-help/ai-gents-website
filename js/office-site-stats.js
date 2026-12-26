// Office CRM: a website's numbers, the same panel for clients and for our own sites.
// Each number is a dated count with its source (ag_site_stats). A number we cannot read is listed
// under "Not connected yet" with the reason, so a gap never looks like a zero. Staff only.
export const STATS = 'ag_site_stats';
const METRICS = [
 ['visitors', 'Visitors'], ['requests', 'Requests & leads'], ['signups', 'Sign-ups'], ['sales', 'Sales'], ['emails', 'Emails sent'], ['search', 'Google search clicks']
];
const day = s => s ? new Date(String(s).slice(0, 10) + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
const num = n => Number(n).toLocaleString('en-US');

export function siteStatsSection(p, rows, h, section) {
 if (rows.__missing?.includes(STATS)) return '';
 const keys = p.records.map(r => r.key), byMetric = new Map();
 for (const s of (rows[STATS] || []).filter(x => keys.includes(x.profile_key))) { const old = byMetric.get(s.metric); if (!old || String(s.as_of) > String(old.as_of)) byMetric.set(s.metric, s); }
 const live = METRICS.map(([k, name]) => ({ name, s: byMetric.get(k) })).filter(x => x.s && x.s.last_30 !== null && x.s.last_30 !== undefined);
 const gaps = METRICS.map(([k, name]) => ({ name, s: byMetric.get(k) })).filter(x => !live.some(l => l.name === x.name));
 const tile = ({ name, s }) => '<div><span>' + h(name) + '</span><strong>' + h(num(s.last_30)) + '</strong><small>last 30 days' + (s.all_time !== null && s.all_time !== undefined ? ' · ' + h(num(s.all_time)) + ' in all' : '') + '</small>' + (s.note ? '<small>' + h(s.note) + '</small>' : '') + '<small>' + h(s.source) + ', ' + h(day(s.as_of)) + '</small></div>';
 // The website check and the AI Check already in The Office.
 const check = (p.runs || [])[0], scan = [...(p.scans || [])].filter(x => x.grade).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0];
 const checks = '<ul class="crm-lines">' +
  '<li><span><strong>Website check</strong><small>' + (check ? 'Last run ' + h(day(check.created_at)) : 'Not run yet') + '</small></span><span class="crm-line-side"><button type="button" class="link" data-stats-check>' + (check ? 'Open it' : 'Run it') + ' →</button></span></li>' +
  (scan ? '<li><span><strong>AI Check</strong><small>Grade ' + h(scan.grade) + (scan.score != null ? ', score ' + h(scan.score) : '') + ' · ' + h(day(scan.created_at)) + '</small></span></li>' : '') + '</ul>';
 return section('stats', 'Website numbers', live.length ? live.length + ' of ' + METRICS.length + ' connected' : 'nothing connected yet',
  (live.length ? '<div class="crm-figures stats-figures">' + live.map(tile).join('') + '</div>' : '') +
  (gaps.length ? '<h4 class="bill-h">Not connected yet</h4><ul class="stats-gaps">' + gaps.map(({ name, s }) => '<li><strong>' + h(name) + ':</strong> ' + h(s?.missing || 'no source connected yet') + '</li>').join('') + '</ul>' : '') + checks, { open: true }, h);
}

export function siteStatsWire({ root }) {
 root.querySelector('[data-stats-check]')?.addEventListener('click', () => {
  const box = root.querySelector('[data-crm-section="investigate"]'); if (!box) return;
  const more = box.closest('.crm-more'); if (more) more.open = true;
  box.open = true; box.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
 });
}
