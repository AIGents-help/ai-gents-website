// AI Front Desk on a client's record: the chat agent on that client's website. Set what it knows, see the private
// preview, copy the line of code for their site, switch it on or off, and read its leads and conversations.
// The chat itself is js/site-agent.js and supabase/functions/site-agent. See OFFICE-SITE-AGENTS.md. Staff only.
export const AGENTS = 'ag_site_agents';
const CHATS = 'ag_site_agent_chats', SITE = 'https://aigents.help';
const MINE = (p, rows) => (rows[AGENTS] || []).find(a => p.records.some(r => r.key === a.profile_key));
const when = s => new Date(s).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const usd = n => '$' + Number(n).toFixed(2);
const codeFor = a => '<script src="' + SITE + '/js/site-agent.js" data-agent="' + a.site_key + '" defer></' + 'script>';
const hostOf = v => String(v || '').trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/^www\./, '').split(/[/?#:\s]/)[0];
const isHost = v => /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(v);
const loaded = new Map(); // what was last read for each agent, so a redraw does not blink

const FIELDS = [
 ['business_name', 'Business name in the chat', { max: 120, required: true }],
 ['site_hosts', 'Website address', { max: 600, hint: 'The chat only runs here. Separate more than one with commas.', get: a => a.site_hosts.join(', ') }],
 ['alert_email', 'Email new leads to', { type: 'email', max: 320, hint: 'The client. AI Gents always gets a copy.' }],
 ['phone', 'Phone visitors can call', { max: 40 }],
 ['services', 'Services', { area: 5, max: 3000, hint: 'One per line.' }],
 ['never_say', 'What it must not talk about', { area: 5, max: 3000, hint: 'It offers to pass these to the owner. It also never gives prices, dates or promises, unless they are in the answers below.' }],
 ['towns', 'Towns they cover', { area: 3, max: 2000 }],
 ['hours', 'Hours', { area: 3, max: 1000 }],
 ['answers', 'Questions and approved answers', { area: 8, max: 8000, wide: true, hint: 'The 10 to 20 questions customers ask most, with the answer the client approved.' }],
 ['greeting', 'First message', { max: 300, wide: true }],
 ['suggestions', 'Buttons under the first message', { area: 3, max: 400, hint: 'Up to 4, one per line.', get: a => a.suggestions.join('\n') }],
];

export function siteAgentSection(p, rows, h, section) {
 if (rows.__missing?.includes(AGENTS) || !p.clients.length || ['internal', 'brand'].includes(p.status)) return '';
 const a = MINE(p, rows);
 if (!a) return section('frontdesk', 'AI Front Desk', 'not set up', '<p class="muted">A chat on their website that answers visitors from facts you enter, and emails each lead to the client. It starts switched off, so setting it up changes nothing on their site.</p><div class="crm-actions"><button type="button" class="btn small" data-agent-new>Set up the chat</button></div>', {}, h);
 const need = [!a.site_hosts.length && 'website address', !a.services && 'services', !a.towns && 'towns', !a.hours && 'hours'].filter(Boolean);
 const input = ([name, label, o]) => { const v = o.get ? o.get(a) : a[name] || ''; return '<label class="form-field' + (o.wide ? ' crm-wide' : '') + '">' + h(label) + (o.area ? '<textarea name="' + name + '" rows="' + o.area + '" maxlength="' + o.max + '">' + h(v) + '</textarea>' : '<input name="' + name + '" type="' + (o.type || 'text') + '" maxlength="' + o.max + '"' + (o.required ? ' required' : '') + ' value="' + h(v) + '">') + (o.hint ? '<small>' + h(o.hint) + '</small>' : '') + '</label>'; };
 const body = '<div class="fdesk" data-agent="' + h(a.id) + '">' +
  '<div class="fdesk-top"><label class="fdesk-switch"><input type="checkbox" role="switch" data-agent-on' + (a.enabled ? ' checked' : '') + '><span><strong>' + (a.enabled ? 'The chat is on' : 'The chat is off') + '</strong><small>' + (a.enabled ? 'It shows on ' + h(a.site_hosts.join(', ')) + ' once the line of code below is there.' : 'Nothing shows on their site, even if the code is there.') + '</small></span></label>' +
  '<div class="crm-actions"><a class="btn small" href="/agent-preview?k=' + h(a.preview_key) + '" target="_blank" rel="noopener">See preview</a><button type="button" class="btn alt small" data-agent-link>Copy preview link</button></div></div>' +
  (need.length ? '<p class="notice">Still missing: ' + h(need.join(', ')) + '. Visitors who ask are told the owner will answer.</p>' : '') +
  (a.alert_email ? '' : '<p class="notice">No client email yet, so leads come only to contact@aigents.help.</p>') +
  '<div data-agent-live>' + (loaded.get(a.id) || '<p class="tiny muted">Loading conversations…</p>') + '</div>' +
  '<details class="fdesk-fold"' + (need.length ? ' open' : '') + '><summary>What it knows</summary><form class="crm-plan" data-agent-form>' + FIELDS.map(input).join('') +
  '<div class="fdesk-pair"><label class="form-field">Chat color<input type="color" name="accent" value="' + h(a.accent) + '"></label><label class="form-field">Monthly AI limit in dollars<input name="cap" inputmode="decimal" maxlength="6" required value="' + h((a.monthly_cap_cents / 100).toString()) + '"><small>At the limit it stops answering and only takes contact details.</small></label></div>' +
  '<div class="crm-wide"><button type="submit" class="btn small">Save</button> <span class="tiny muted">' + (a.enabled ? 'Changes reach their site right away.' : 'Check the changes in the preview.') + '</span></div></form></details>' +
  '<details class="fdesk-fold"><summary>Code for their website</summary><p class="tiny muted">Paste this once, just before &lt;/body&gt;, on every page that should have the chat.</p><pre class="fdesk-code">' + h(codeFor(a)) + '</pre><div class="crm-actions"><button type="button" class="btn alt small" data-agent-code>Copy code</button></div></details></div>';
 return section('frontdesk', 'AI Front Desk', a.enabled ? 'on' : 'off', body, { open: true }, h);
}

const call = v => String(v).replace(/[^\d+]/g, '');
function liveHtml(a, u, chats, h) {
 const leads = chats.filter(c => c.lead_at), talk = chats.filter(c => c.messages.length);
 const test = c => c.is_test ? ' <span class="bill-status">Test</span>' : '';
 const figure = (k, v, s) => '<div><span>' + k + '</span><strong>' + h(v) + '</strong><small>' + h(s) + '</small></div>';
 return '<div class="crm-figures">' + figure('Conversations', u.month_chats, 'this month') + figure('Leads', u.month_leads, 'this month') + figure('AI cost', usd(u.month_usd), 'of the ' + usd(a.monthly_cap_cents / 100) + ' monthly limit, tests included') + '</div>' +
  '<h4 class="bill-h">Leads</h4>' + (leads.length ? '<ul class="crm-lines">' + leads.map(c => '<li><span><strong>' + h(c.lead_name) + '</strong>' + test(c) + '<small>' + [c.lead_need, c.lead_town].filter(Boolean).map(h).join(' · ') + '</small><small>' + h(when(c.lead_at)) + (c.lead_emailed ? '' : ' · <strong class="bill-neg">The email did not send, so call them</strong>') + '</small></span><span class="crm-line-side">' + (c.lead_phone ? '<a href="tel:' + h(call(c.lead_phone)) + '">' + h(c.lead_phone) + '</a>' : '') + (c.lead_email ? '<br><a href="mailto:' + h(c.lead_email) + '">' + h(c.lead_email) + '</a>' : '') + '</span></li>').join('') + '</ul>' : '<p class="tiny muted">None yet.</p>') +
  '<h4 class="bill-h">Conversations</h4>' + (talk.length ? talk.map(c => '<details class="fdesk-chat" data-task="chat-' + h(c.id) + '"><summary><span><strong>' + h(c.lead_name || c.lead_need || c.messages[0].content.slice(0, 80)) + '</strong>' + test(c) + '<small>' + h(when(c.updated_at)) + ' · ' + c.messages.filter(m => m.role === 'user').length + ' from the visitor</small></span></summary><div class="fdesk-log">' + c.messages.map(m => '<p class="' + (m.role === 'user' ? 'is-visitor' : '') + '"><small>' + (m.role === 'user' ? 'Visitor' : 'Assistant') + '</small>' + h(m.content).replace(/\n/g, '<br>') + '</p>').join('') + '</div></details>').join('') : '<p class="tiny muted">None yet. Try it in the preview.</p>');
}

export function siteAgentWire({ root, supabase, prof, rows, h, notify, reload, userId }) {
 const start = root.querySelector('[data-agent-new]');
 if (start) start.onclick = async () => {
  start.disabled = true; const c = prof.clients.find(x => x.status === 'active') || prof.clients[0], host = hostOf(prof.websites[0]);
  const { error } = await supabase.from(AGENTS).insert({ profile_key: 'ag_clients:' + c.id, business_name: prof.name.slice(0, 120), site_hosts: isHost(host) ? [host] : [], phone: prof.phones[0]?.slice(0, 40) || null, alert_email: prof.emails.find(e => !e.endsWith('@aigents.help')) || null, greeting: 'Hi! Ask me about our services, or tell me what you need.', suggestions: ['What do you do?', 'Do you work in my town?', 'How do I get an estimate?'], updated_by: userId }).select('id').single();
  if (error) { notify('Could not set it up: ' + error.message); start.disabled = false; return; }
  notify('Ready to fill in. The chat is off until you switch it on.'); await reload();
 };
 const box = root.querySelector('.fdesk'), a = box && MINE(prof, rows); if (!a) return;
 const save = async v => { const { data, error } = await supabase.from(AGENTS).update({ ...v, updated_by: userId, updated_at: new Date().toISOString() }).eq('id', a.id).select('id'); return error ? error.message : data?.length ? '' : 'nothing was saved. Reload the page and try again.'; };
 const copy = async (text, done) => { try { await navigator.clipboard.writeText(text); notify(done); } catch { window.prompt('Copy this', text); } };
 const live = box.querySelector('[data-agent-live]');
 Promise.all([supabase.rpc('ag_site_agent_usage', { p_agent: a.id }).single(), supabase.from(CHATS).select('*').eq('agent_id', a.id).order('updated_at', { ascending: false }).limit(50)]).then(([u, c]) => {
  if (!live.isConnected) return;
  if (u.error || c.error) { live.innerHTML = '<p class="error">Could not load the conversations. Reload the page to try again.</p>'; return; }
  const html = liveHtml(a, u.data, c.data, h); if (html !== loaded.get(a.id) || !live.querySelector('.crm-figures')) live.innerHTML = html; loaded.set(a.id, html);
 });
 const on = box.querySelector('[data-agent-on]');
 on.onchange = async () => {
  const want = on.checked, back = m => { on.checked = !want; notify(m); };
  if (want && (!a.site_hosts.length || !a.services)) return back('Add the website address and services under What it knows first.');
  if (want && !confirm('Turn the chat on for ' + a.site_hosts.join(', ') + '? Visitors see it as soon as the line of code is on their site.')) { on.checked = false; return; }
  on.disabled = true; const bad = await save({ enabled: want }); on.disabled = false;
  if (bad) return back('Could not change it: ' + bad);
  notify(want ? 'The chat is on.' : 'The chat is off. It is gone from their site the next time a page loads.'); await reload();
 };
 box.querySelector('[data-agent-link]').onclick = () => copy(location.origin + '/agent-preview?k=' + a.preview_key, 'Preview link copied. Anyone with it can try the chat.');
 box.querySelector('[data-agent-code]').onclick = () => copy(codeFor(a), 'Code copied.');
 const form = box.querySelector('[data-agent-form]');
 form.onsubmit = async e => {
  e.preventDefault(); const v = Object.fromEntries([...new FormData(form)].map(([k, x]) => [k, String(x).trim() || null]));
  const hosts = [...new Set(String(v.site_hosts || '').split(',').map(hostOf).filter(Boolean))], cap = Number(v.cap), { cap: _, ...row } = v;
  const wrong = hosts.find(x => !isHost(x)); if (wrong) return notify('"' + wrong + '" is not a website address. Use one like example.com.');
  if (!(cap >= 1 && cap <= 100)) return notify('The monthly limit has to be between $1 and $100.');
  if (a.enabled && (!hosts.length || !v.services)) return notify('Keep a website address and services while the chat is on, or switch it off first.');
  const b = form.querySelector('[type=submit]'); b.disabled = true;
  const bad = await save({ ...row, site_hosts: hosts.slice(0, 10), suggestions: String(v.suggestions || '').split('\n').map(x => x.trim().slice(0, 80)).filter(Boolean).slice(0, 4), accent: v.accent.toLowerCase(), monthly_cap_cents: Math.round(cap * 100) });
  if (bad) { notify('Could not save: ' + bad); b.disabled = false; return; }
  notify('Saved.'); await reload();
 };
}
