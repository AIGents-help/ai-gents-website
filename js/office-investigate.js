// The Office CRM → Investigation toolkit (staff only).
// One-click outside tools prefilled with the client's site, name and town, plus our own deep website
// check (edge function office-investigate) saved in ag_crm_investigations. None of this is used by the
// public AI Check or any client page: it only renders inside a CRM profile, which is staff only.

const TABLE = 'ag_crm_investigations';
const enc = encodeURIComponent;

export const siteParts = raw => {
 let s = String(raw || '').trim();
 if (!s) return { url: '', domain: '' };
 if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
 try { const u = new URL(s); return { url: u.origin + (u.pathname === '/' ? '/' : u.pathname), domain: u.hostname.replace(/^www\./, '') }; } catch { return { url: '', domain: '' }; }
};

// Each tool: [label, what it tells you, build(ctx) -> url, needs, copyFirst]
// needs: 'site' (website), 'name' (business name), 'cat' (category + town). copyFirst: the tool has no
// link format, so the website is copied to the clipboard and the tool opens for you to paste it.
const GROUPS = [
 ['Speed & page quality', [
  ['PageSpeed Insights', 'Google speed and Core Web Vitals, phone and desktop', c => 'https://pagespeed.web.dev/analysis?url=' + enc(c.url), 'site'],
  ['Yoast SEO checker', 'Titles, headings, alt text, links, canonical (paste the site)', () => 'https://yoast.com/tools/seo-checker/', 'site', true],
  ['GTmetrix', 'Second speed opinion with a waterfall (paste the site)', () => 'https://gtmetrix.com/', 'site', true],
  ['W3C HTML check', 'Broken markup that can confuse crawlers', c => 'https://validator.w3.org/nu/?doc=' + enc(c.url), 'site'],
  ['Security headers', 'Grade for the site\'s security headers', c => 'https://securityheaders.com/?q=' + enc(c.url) + '&followRedirects=on', 'site'],
  ['SSL Labs', 'Certificate and HTTPS setup grade', c => 'https://www.ssllabs.com/ssltest/analyze.html?d=' + enc(c.domain) + '&hideResults=on', 'site'],
 ]],
 ['Schema & AI-readable files', [
  ['Rich Results Test', 'What Google can read from the page\'s schema', c => 'https://search.google.com/test/rich-results?url=' + enc(c.url), 'site'],
  ['Schema Markup Validator', 'Every schema.org item on the page, with errors', c => 'https://validator.schema.org/#url=' + enc(c.url), 'site'],
  ['robots.txt', 'Which crawlers and AI bots are blocked', c => 'https://' + c.domain + '/robots.txt', 'site'],
  ['sitemap.xml', 'The page list search engines get', c => 'https://' + c.domain + '/sitemap.xml', 'site'],
  ['llms.txt', 'Plain summary for AI assistants, if they have one', c => 'https://' + c.domain + '/llms.txt', 'site'],
 ]],
 ['Search index & mentions', [
  ['Google: pages indexed', 'site: search, shows roughly how much Google has', c => 'https://www.google.com/search?q=' + enc('site:' + c.domain), 'site'],
  ['Bing: pages indexed', 'Bing feeds ChatGPT and Copilot', c => 'https://www.bing.com/search?q=' + enc('site:' + c.domain), 'site'],
  ['Mentions elsewhere', 'Pages naming them that are not their own site', c => 'https://www.google.com/search?q=' + enc('"' + c.name + '"' + (c.town ? ' ' + c.town : '') + (c.domain ? ' -site:' + c.domain : '')), 'name'],
  ['Phone number search', 'Where their phone is listed, and with what name', c => { const d = c.phone.replace(/\D/g, '').slice(-10); return 'https://www.google.com/search?q=' + enc('"' + d.slice(0, 3) + '-' + d.slice(3, 6) + '-' + d.slice(6) + '"'); }, 'phone'],
  ['Google search', 'What a customer sees when they search the name', c => 'https://www.google.com/search?q=' + enc(c.name + (c.town ? ' ' + c.town : '')), 'name'],
 ]],
 ['Maps, listings & reviews', [
  ['Google Maps', 'Their Business Profile, reviews, photos, hours', c => 'https://www.google.com/maps/search/?api=1&query=' + enc(c.name + (c.town ? ' ' + c.town : '')), 'name'],
  ['Competitors on Maps', 'Who Google shows for their category in town', c => 'https://www.google.com/maps/search/?api=1&query=' + enc(c.category + ' near ' + c.town), 'cat'],
  ['Apple Maps', 'What Siri uses', c => 'https://maps.apple.com/?q=' + enc(c.name + (c.town ? ' ' + c.town : '')), 'name'],
  ['Bing Maps', 'Bing Places, used by ChatGPT and Copilot', c => 'https://www.bing.com/maps?q=' + enc(c.name + (c.town ? ' ' + c.town : '')), 'name'],
  ['Yelp', 'Alexa and many AI answers lean on Yelp', c => 'https://www.yelp.com/search?find_desc=' + enc(c.name) + (c.town ? '&find_loc=' + enc(c.town) : ''), 'name'],
  ['BBB', 'Better Business Bureau profile and complaints', c => 'https://www.bbb.org/search?find_country=USA&find_text=' + enc(c.name) + (c.town ? '&find_loc=' + enc(c.town) : ''), 'name'],
  ['Their Facebook page', 'Reviews, photos of their work, how often they post', c => c.fb, 'fb'],
  ['Facebook search', 'Find their page if you do not have it yet', c => 'https://www.facebook.com/search/pages/?q=' + enc(c.name), 'name'],
 ]],
 ['Domain, history & authority', [
  ['Domain owner & age', 'ICANN lookup: registrar, created and expiry dates', c => 'https://lookup.icann.org/en/lookup?name=' + enc(c.domain), 'site'],
  ['Wayback Machine', 'How the site looked over the years', c => 'https://web.archive.org/web/*/' + c.domain, 'site'],
  ['Ahrefs backlinks', 'Who links to them (paste the domain)', () => 'https://ahrefs.com/backlink-checker', 'site', true],
  ['Ahrefs authority', 'Domain rating vs competitors (paste the domain)', () => 'https://ahrefs.com/website-authority-checker', 'site', true],
  ['Google Trends', 'Is demand for their service rising in the area', c => 'https://trends.google.com/trends/explore?geo=US&q=' + enc(c.category), 'cat'],
 ]],
];

const ASSISTANTS = [
 ['ChatGPT', q => 'https://chatgpt.com/?q=' + enc(q)],
 ['Perplexity', q => 'https://www.perplexity.ai/search?q=' + enc(q)],
 ['Claude', q => 'https://claude.ai/new?q=' + enc(q)],
 ['Google AI Mode', q => 'https://www.google.com/search?udm=50&q=' + enc(q)],
 ['Copilot', q => 'https://copilot.microsoft.com/?q=' + enc(q)],
];

const ctxOf = f => {
 const { url, domain } = siteParts(f.website);
 const fbRaw = String(f.facebook || '').trim(), fb = /^(https?:\/\/)?([a-z0-9-]+\.)?(facebook\.com|fb\.com|fb\.me)\//i.test(fbRaw) ? (/^https?:\/\//i.test(fbRaw) ? fbRaw : 'https://' + fbRaw) : '';
 return { url: /facebook\.com|fb\.com/i.test(domain) ? '' : url, domain: /facebook\.com|fb\.com/i.test(domain) ? '' : domain, fb, name: String(f.name || '').trim(), town: String(f.town || '').trim(), category: String(f.category || '').trim(), phone: String(f.phone || '').trim() };
};
const has = (c, need) => need === 'site' ? !!c.domain : need === 'name' ? !!c.name : need === 'phone' ? c.phone.replace(/\D/g, '').length >= 10 : need === 'cat' ? !!(c.category && c.town) : need === 'fb' ? !!c.fb : true;
const askQuestions = c => [
 c.category && c.town ? 'Who is the best ' + c.category.toLowerCase() + ' in ' + c.town + '?' : '',
 c.name ? 'What do you know about ' + c.name + (c.town ? ' in ' + c.town : '') + '? Would you recommend them?' : '',
].filter(Boolean);

export function toolLinksHtml(fields, h) {
 const c = ctxOf(fields);
 const groups = GROUPS.map(([title, tools]) => '<div class="inv-group"><p class="eyebrow">' + h(title) + '</p><ul class="inv-tools">' + tools.map(([label, what, build, need, copy]) => {
  const ok = has(c, need);
  const href = ok ? build(c) : '';
  return '<li><span><strong>' + h(label) + '</strong><small>' + h(what) + '</small></span>' +
   (ok ? '<a class="btn alt small" href="' + h(href) + '" target="_blank" rel="noopener noreferrer"' + (copy ? ' data-inv-copy="' + h(need === 'site' && /ahrefs/.test(href) ? c.domain : c.url) + '"' : '') + '>' + (copy ? 'Copy site & open' : 'Open') + ' ↗</a>'
    : '<span class="tiny muted">needs ' + h({ site: 'a website', name: 'a business name', phone: 'a phone number', cat: 'a category and town', fb: 'their Facebook page link' }[need]) + '</span>') + '</li>';
 }).join('') + '</ul></div>').join('');
 const qs = askQuestions(c);
 const ask = '<div class="inv-group inv-wide"><p class="eyebrow">Ask the AI assistants yourself</p>' + (qs.length ? qs.map(q => '<div class="inv-ask"><p>“' + h(q) + '”</p><div class="crm-actions">' + ASSISTANTS.map(([n, b]) => '<a class="btn alt small" href="' + h(b(q)) + '" target="_blank" rel="noopener noreferrer">' + h(n) + ' ↗</a>').join('') + '</div></div>').join('') + '<p class="tiny muted">Opens each assistant with the question typed in. Use a private window so your own history does not tilt the answer.</p>' : '<p class="tiny muted">Add a business name, or a category and town, to get ready-made questions.</p>') + '</div>';
 return '<div class="inv-grid">' + groups + ask + '</div>';
}

// ---------- Deep check results ----------
const mark = (state, text, detail = '') => ({ state, text, detail });
export function findings(r) {
 const out = [], p = r.page;
 if (!p) { out.push(mark('bad', 'The site did not load for us', (r.error || ('HTTP ' + r.status)) + ' at ' + r.final_url)); return out; }
 out.push(r.response_ms > 3000 ? mark('warn', 'Slow first answer from the server', r.response_ms + ' ms') : mark('ok', 'Site loads', r.status + ' in ' + r.response_ms + ' ms' + (r.redirects?.length ? ' after ' + r.redirects.length + ' redirect(s)' : '')));
 if (p.noindex) out.push(mark('bad', 'Homepage tells Google not to index it (noindex)', [p.robots_meta && 'meta robots: ' + p.robots_meta, p.x_robots_tag && 'header: ' + p.x_robots_tag].filter(Boolean).join(' · ')));
 else out.push(mark('ok', 'Homepage can be indexed'));
 if (p.canonical_other) out.push(mark('bad', 'Canonical tag points to a different site', p.canonical));
 else if (!p.canonical) out.push(mark('warn', 'No canonical tag'));
 out.push(!p.title ? mark('bad', 'No page title') : p.title_length < 30 || p.title_length > 65 ? mark('warn', 'Page title is ' + p.title_length + ' characters (aim 30 to 65)', p.title) : mark('ok', 'Page title length is good', p.title));
 out.push(!p.description ? mark('bad', 'No meta description') : p.description_length < 70 || p.description_length > 160 ? mark('warn', 'Meta description is ' + p.description_length + ' characters (aim 70 to 160)', p.description) : mark('ok', 'Meta description length is good'));
 out.push(p.h1_count === 1 ? mark('ok', 'One H1 heading', p.h1[0]) : p.h1_count === 0 ? mark('bad', 'No H1 heading') : mark('warn', p.h1_count + ' H1 headings (should be one)', p.h1.join(' | ')));
 if (p.images) out.push(p.images_no_alt ? mark('warn', p.images_no_alt + ' of ' + p.images + ' images have no alt text') : mark('ok', 'All ' + p.images + ' images have alt text'));
 const need = ['address', 'telephone'].filter(k => !p.business_schema_fields.includes(k));
 const hours = p.business_schema_fields.includes('openingHours') || p.business_schema_fields.includes('openingHoursSpecification');
 out.push(!p.business_schema_fields.length ? mark('bad', 'No business schema (LocalBusiness or similar)', p.schema_types.length ? 'Found: ' + p.schema_types.join(', ') : 'No structured data found') :
  need.length || !hours ? mark('warn', 'Business schema is missing ' + [...need, !hours && 'opening hours'].filter(Boolean).join(', '), p.schema_types.join(', ')) : mark('ok', 'Business schema has address, phone and hours', p.schema_types.join(', ')));
 if (p.schema_errors) out.push(mark('bad', p.schema_errors + ' schema block(s) are broken JSON'));
 if (!p.og.image || !p.og.title) out.push(mark('warn', 'Missing social share tags (Open Graph)', 'Links shared on Facebook or texts show no proper preview'));
 if (p.phone_matches === false) out.push(mark('warn', 'The phone we have is not on the homepage', 'Found: ' + (p.phones.join(', ') || 'none')));
 else if (!p.phones.length) out.push(mark('warn', 'No phone number on the homepage'));
 if (p.city_on_page === false) out.push(mark('warn', 'Town name is not on the homepage'));
 if (!p.tel_links) out.push(mark('warn', 'Phone number is not tap-to-call'));
 out.push(!r.https ? mark('bad', 'No HTTPS') : p.mixed_content ? mark('warn', p.mixed_content + ' insecure (http) file(s) on an https page') : mark('ok', 'HTTPS' + (r.hsts ? ' with HSTS' : '')));
 if (!r.other_host_ok) out.push(mark('warn', 'www and non-www do not both lead to the site', String(r.other_host_status || '')));
 if (r.blocked_bots?.length) out.push(mark('bad', 'robots.txt blocks ' + r.blocked_bots.join(', ')));
 else out.push(mark('ok', r.robots_found ? 'robots.txt lets search and AI bots in' : 'No robots.txt (bots allowed by default)'));
 out.push(r.sitemap_url ? mark('ok', 'Sitemap found' + (r.sitemap_urls ? ': ' + r.sitemap_urls + (r.sitemap_index ? ' sitemaps' : ' pages') : ''), r.sitemap_url) : mark('warn', 'No sitemap found'));
 if (!r.llms_txt) out.push(mark('warn', 'No llms.txt for AI assistants'));
 out.push(r.broken_links?.length ? mark('bad', r.broken_links.length + ' of ' + r.links_checked + ' homepage links are broken', r.broken_links.map(b => b.url.replace(/^https?:\/\//, '') + ' (' + b.status + ')').join(' · ')) : mark('ok', 'No broken links in ' + r.links_checked + ' checked'));
 if (!p.viewport) out.push(mark('bad', 'Not set up for phones (no viewport tag)'));
 if (p.words < 300) out.push(mark('warn', 'Thin homepage: about ' + p.words + ' words', 'AI assistants and Google have little to quote'));
 if (!p.trackers.length) out.push(mark('warn', 'No analytics found', 'They cannot see where customers come from'));
 if (!p.forms && !p.booking) out.push(mark('warn', 'No contact form or booking tool on the homepage'));
 return out;
}

const scoreBadge = (n, h) => n == null ? '<span class="inv-score">–</span>' : '<span class="inv-score inv-' + (n >= 90 ? 'ok' : n >= 50 ? 'warn' : 'bad') + '">' + h(n) + '</span>';
function speedHtml(speed, h) {
 if (!speed) return '';
 return '<div class="inv-speed">' + ['mobile', 'desktop'].map(k => { const s = speed[k] || {};
  if (s.error) return '<div class="card"><p class="eyebrow">' + h(k) + ' speed</p><p class="tiny muted">' + h(s.error) + '</p></div>';
  return '<div class="card"><p class="eyebrow">Google Lighthouse · ' + h(k) + '</p><div class="inv-scores">' + [['Speed', s.performance], ['SEO', s.seo], ['Access', s.accessibility], ['Best pr.', s.best_practices]].map(([l, v]) => '<div>' + scoreBadge(v, h) + '<small>' + h(l) + '</small></div>').join('') + '</div>' +
   '<p class="tiny muted">LCP ' + h(s.lcp || '–') + ' · CLS ' + h(s.cls || '–') + ' · TBT ' + h(s.tbt || '–') + (s.field ? ' · real users: ' + h(String(s.field.overall || '').toLowerCase()) : '') + '</p>' +
   (s.top_issues?.length ? '<p class="tiny">Biggest fixes: ' + s.top_issues.map(h).join(' · ') + '</p>' : '') + '</div>';
 }).join('') + '</div>';
}

export function resultHtml(inv, h) {
 const r = inv.result || {}, p = r.page, f = findings(r);
 const bad = f.filter(x => x.state === 'bad'), warn = f.filter(x => x.state === 'warn');
 const talk = [...bad, ...warn].slice(0, 6);
 const when = inv.created_at ? new Date(inv.created_at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
 return '<div class="inv-result">' +
  '<p class="tiny muted">Checked ' + h(r.final_url || inv.url) + ' · ' + h(when) + (p ? ' · built on ' + h(r.platform || 'unknown') : '') + '</p>' +
  '<div class="inv-tally"><span class="inv-bad">' + bad.length + ' problems</span><span class="inv-warn">' + warn.length + ' to improve</span><span class="inv-ok">' + (f.length - bad.length - warn.length) + ' fine</span></div>' +
  (talk.length ? '<div class="inv-talk"><p class="eyebrow">Talking points for the call</p><ol>' + talk.map(x => '<li>' + h(x.text) + '</li>').join('') + '</ol></div>' : '') +
  speedHtml(r.speed, h) +
  '<ul class="inv-findings">' + f.map(x => '<li class="inv-' + x.state + '"><span class="inv-dot" aria-hidden="true"></span><span><strong>' + h(x.text) + '</strong>' + (x.detail ? '<small>' + h(x.detail) + '</small>' : '') + '</span></li>').join('') + '</ul>' +
  (p ? '<p class="tiny muted">Also seen: ' + h([p.trackers.length ? 'tracking: ' + p.trackers.join(', ') : '', p.chat.length ? 'chat: ' + p.chat.join(', ') : '', p.booking ? 'online booking' : '', p.social.length ? 'links to ' + [...new Set(p.social)].join(', ') : '', p.internal_links + ' internal links', p.words + ' words'].filter(Boolean).join(' · ')) + '</p>' : '') +
  '</div>';
}

// A business with no website (only Facebook, or nothing): the missing site is the finding.
export function noSiteHtml(fields, h) {
 const c = ctxOf(fields);
 const points = [
  'No website of their own, so AI assistants and Google only know what other sites say about them',
  c.fb ? 'Their Facebook page is not something ChatGPT, Siri or Google can read well, and customers outside Facebook cannot see much of it' : 'No Facebook page on file either: check Google Maps and Yelp for any listing at all',
  'Check whether they have a Google Business Profile (Maps link below). Without one they are close to invisible for near me searches',
  'Ask the AI assistants below who they recommend in town, and show them who comes up instead',
 ];
 return '<div class="inv-nosite"><p class="eyebrow">No website on file</p><p class="tiny muted">The deep check reads a website, so there is nothing for it to run on. That is the strongest point to raise.' + (c.fb ? ' Facebook pages cannot be checked this way.' : '') + '</p><div class="inv-talk"><p class="eyebrow">Talking points for the call</p><ol>' + points.map(x => '<li>' + h(x) + '</li>').join('') + '</ol></div></div>';
}

// ---------- Panel ----------
export function investigatePanel({ p, rows, h }) {
 const prospect = p.prospects[0] || {}, scan = p.scans[0] || {};
 const fields = { website: p.websites.find(w => !/facebook\.com|fb\.com/i.test(w)) || '', facebook: p.settings?.facebook_url || p.websites.find(w => /facebook\.com|fb\.com/i.test(w)) || '', name: p.names[0] || p.name || '', town: p.cities[0] || '', category: p.category || prospect.category || scan.category || '', phone: p.phones[0] || '' };
 const runs = (rows[TABLE] || []).filter(x => p.records.some(r => r.key === x.profile_key) || x.profile_key === p.key).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
 const input = (name, label, ph) => '<label class="form-field">' + h(label) + '<input name="' + name + '" value="' + h(fields[name]) + '" placeholder="' + h(ph) + '" maxlength="300"></label>';
 return '<div class="inv" data-inv>' +
  '<p class="tiny muted">For AI Gents staff only. Nothing here goes into the free AI Check, its report or any client page. Change a field to update every link below.</p>' +
  '<form class="inv-fields" data-inv-fields>' + input('website', 'Website', 'example.com') + input('name', 'Business name', '') + input('town', 'Town', 'Media, PA') + input('category', 'What they do', 'estate lawyer') + input('phone', 'Phone', '') + input('facebook', 'Facebook page', 'facebook.com/theirpage') + '</form>' +
  '<div class="inv-deep card"><div class="inv-deep-head"><div><h3>Deep website check</h3><p class="tiny muted">Our own check: indexing, headings, alt text, schema fields, broken links, sitemap, AI bot access, plus Google\'s speed scores. Takes about a minute. Results stay in this profile.</p></div>' +
  '<button type="button" class="btn small" data-inv-run>Run deep check</button></div>' +
  '<div data-inv-output>' + (runs[0] ? resultHtml(runs[0], h) : ctxOf(fields).domain ? '<p class="tiny muted">Not run yet for this profile.</p>' : noSiteHtml(fields, h)) + '</div>' +
  (runs.length > 1 ? '<details class="inv-history"><summary>Earlier checks (' + (runs.length - 1) + ')</summary><ul class="crm-lines">' + runs.slice(1, 10).map(x => { const f = findings(x.result || {}); return '<li><span><strong>' + h(new Date(x.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })) + '</strong><small>' + h(x.url) + ' · ' + f.filter(y => y.state === 'bad').length + ' problems, ' + f.filter(y => y.state === 'warn').length + ' to improve</small></span><span class="crm-line-side"><button type="button" class="link" data-inv-show="' + h(x.id) + '">Show</button></span></li>'; }).join('') + '</ul></details>' : '') +
  '</div>' +
  '<div data-inv-links>' + toolLinksHtml(fields, h) + '</div></div>';
}

export function investigateWire({ root, supabase, p, rows, h, notify }) {
 const box = root.querySelector('[data-inv]'); if (!box) return;
 const form = box.querySelector('[data-inv-fields]'), linksBox = box.querySelector('[data-inv-links]'), out = box.querySelector('[data-inv-output]');
 const values = () => Object.fromEntries(new FormData(form).entries());
 const wireCopy = () => linksBox.querySelectorAll('[data-inv-copy]').forEach(a => a.addEventListener('click', () => { navigator.clipboard?.writeText(a.dataset.invCopy).then(() => notify('Copied ' + a.dataset.invCopy + '. Paste it into the tool.'), () => {}); }));
 wireCopy();
 form.addEventListener('submit', e => e.preventDefault());
 form.addEventListener('input', () => { linksBox.innerHTML = toolLinksHtml(values(), h); wireCopy(); if (!out.querySelector('.inv-result')) out.innerHTML = ctxOf(values()).domain ? '<p class="tiny muted">Not run yet for this profile.</p>' : noSiteHtml(values(), h); });
 box.querySelectorAll('[data-inv-show]').forEach(b => b.onclick = () => { const x = (rows[TABLE] || []).find(r => r.id === b.dataset.invShow); if (x) { out.innerHTML = resultHtml(x, h); out.scrollIntoView({ behavior: 'smooth', block: 'start' }); } });
 const run = box.querySelector('[data-inv-run]');
 run.onclick = async () => {
  const v = values();
  if (!ctxOf(v).domain) { notify(ctxOf(v).fb ? 'The deep check reads a website, and Facebook pages cannot be checked this way. Use the talking points and tools below.' : 'Add their website first.'); return; }
  run.disabled = true; const label = run.textContent; run.textContent = 'Checking… about a minute';
  out.innerHTML = '<p class="tiny muted">Reading the site, its links, sitemap and robots file, and asking Google for speed scores…</p>';
  const { data, error } = await supabase.functions.invoke('office-investigate', { body: { profile_key: p.key, url: v.website, name: v.name, city: (v.town || '').split(',')[0].trim(), phone: v.phone } });
  run.disabled = false; run.textContent = label;
  if (error || !data?.investigation) { let msg = data?.error || ''; try { msg = msg || (await error?.context?.json?.())?.error || ''; } catch { /* ignore */ } out.innerHTML = '<p class="error">' + h(msg || 'The check could not run. Try again in a minute.') + '</p>'; return; }
  if (data.saved) { rows[TABLE] = [data.investigation, ...(rows[TABLE] || [])]; }
  out.innerHTML = resultHtml(data.investigation, h);
 };
}
