// Brand library: everything needed to make something that looks and sounds like this client.
// Logos, icons, mascots, colors, fonts, voice, taglines, photos and usage rules, plus a list of
// what is still missing. Staff only. Files live in ag_brand_items and are fetched only when a
// profile's library is opened. Nothing here is shown to clients.
const TABLE = 'ag_brand_items', SUMMARY = 'ag_brand_summary', MAX = 10485760;
export const BRAND_COLUMNS = 'id,profile_key,kind,name,variant,value,details,source,state,sort_order,file_name,content_type,size_bytes,file_url,created_at,updated_at';

// [id, plural title, singular, what an empty one means]
export const KINDS = [
 ['logo', 'Logos', 'Logo', 'No logo on file.'],
 ['icon', 'Icons & favicons', 'Icon or favicon', 'No icon or favicon on file.'],
 ['mascot', 'Mascots & characters', 'Mascot or character', 'No mascot on file. Not every brand has one.'],
 ['color', 'Colors', 'Color', 'No colors on file.'],
 ['font', 'Fonts', 'Font', 'No fonts on file.'],
 ['tagline', 'Taglines', 'Tagline', 'No tagline on file.'],
 ['voice', 'Style & voice', 'Style or voice note', 'No style or voice notes on file.'],
 ['rule', 'Usage rules', 'Usage rule', 'No usage rules on file.'],
 ['photo', 'Photos & imagery', 'Photo or image', 'No photos on file.'],
 ['gap', 'Still needed', 'Thing still needed', '']
];
const KIND = Object.fromEntries(KINDS.map(k => [k[0], { id: k[0], title: k[1], one: k[2], empty: k[3] }]));
const FILE_KINDS = ['logo', 'icon', 'mascot', 'photo'], TEXT_KINDS = ['tagline', 'voice', 'rule'];
// A mascot is optional, so its absence never counts as a gap.
export const CORE = ['logo', 'icon', 'color', 'font', 'tagline', 'voice', 'rule', 'photo'];
const STATES = [['approved', 'Approved'], ['check', 'Needs checking'], ['retired', 'Retired (keep, but do not use)']];
const VALUE_LABEL = { color: 'Color code', font: 'Font name', tagline: 'Exact words', voice: 'The note', rule: 'The rule', gap: 'What is needed, and from whom' };

export function brandStats(summaryRows, keys) {
 const have = {}; let check = 0;
 for (const r of summaryRows || []) if (keys.includes(r.profile_key)) { have[r.kind] = (have[r.kind] || 0) + r.items; if (r.kind !== 'gap') check += r.to_check || 0; }
 const missing = CORE.filter(k => !have[k]);
 return { have, missing, check, onFile: CORE.length - missing.length, total: Object.entries(have).reduce((t, [k, n]) => t + (k === 'gap' ? 0 : n), 0), gaps: have.gap || 0 };
}
export const brandCount = s => !s.total ? 'nothing on file yet' : s.onFile + ' of ' + CORE.length + ' on file' + (s.check ? ' · ' + s.check + ' to check' : '');

// ---------- Small helpers ----------
export const hexOf = raw => {
 const t = String(raw || '').trim().replace(/^#/, '');
 if (/^[0-9a-f]{6}$/i.test(t)) return '#' + t.toUpperCase();
 if (/^[0-9a-f]{3}$/i.test(t)) return '#' + [...t].map(c => c + c).join('').toUpperCase();
 return '';
};
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const lum = hex => { const [r, g, b] = rgb(hex).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
const inkOn = hex => lum(hex) > .36 ? '#111111' : '#FFFFFF';
const size = n => n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
const EXT = { 'image/svg+xml': 'svg', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/x-icon': 'ico', 'image/gif': 'gif', 'application/pdf': 'pdf', 'font/woff2': 'woff2', 'video/mp4': 'mp4' };
const TYPE = { ...Object.fromEntries(Object.entries(EXT).map(([a, b]) => [b, a])), jpeg: 'image/jpeg', ttf: 'font/ttf', otf: 'font/otf', woff: 'font/woff' };
const typeOf = (name, type) => type || TYPE[String(name).split('.').pop().toLowerCase()] || 'application/octet-stream';
const isImage = t => /^image\//.test(t || '');
const slug = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'item';
const httpsUrl = raw => { try { const u = new URL(String(raw || '').trim()); return u.protocol === 'https:' ? u.href : ''; } catch { return ''; } };
const toHex = bytes => { const p = new Array(bytes.length); for (let i = 0; i < bytes.length; i++) p[i] = (bytes[i] < 16 ? '0' : '') + bytes[i].toString(16); return '\\x' + p.join(''); };
const fromHex = raw => { const x = String(raw || '').replace(/^\\x/, ''), b = new Uint8Array(x.length / 2); for (let i = 0; i < b.length; i++) b[i] = parseInt(x.substr(i * 2, 2), 16); return b; };
const fromB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const order = (a, b) => (a.sort_order || 0) - (b.sort_order || 0) || String(a.created_at).localeCompare(String(b.created_at)) || a.name.localeCompare(b.name);

const files = new Map(); // id|updated_at -> { bytes, url }
const fileKey = i => i.id + '|' + i.updated_at;
async function loadFile(supabase, i) {
 const k = fileKey(i); if (files.has(k)) return files.get(k);
 const { data, error } = await supabase.from(TABLE).select('content').eq('id', i.id).single();
 if (error || !data?.content) throw new Error(error?.message || 'the file is empty');
 const bytes = fromHex(data.content), f = { bytes, url: URL.createObjectURL(new Blob([bytes], { type: typeOf(i.file_name, i.content_type) })) };
 files.set(k, f); return f;
}
function saveAs(name, blobOrUrl) {
 const url = typeof blobOrUrl === 'string' ? blobOrUrl : URL.createObjectURL(blobOrUrl);
 const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
 if (typeof blobOrUrl !== 'string') setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// ---------- The brief: the whole brand as text, to paste wherever something is being made ----------
export function brandBrief(name, items) {
 const live = items.filter(i => i.state !== 'retired').sort(order), of = k => live.filter(i => i.kind === k);
 const flag = i => i.state === 'check' ? ' [NEEDS CHECKING]' : '';
 const out = ['# ' + name + ': brand brief', 'Use only what is listed here. Do not invent a color, font, logo or claim. Anything marked NEEDS CHECKING is not confirmed.'];
 const add = (title, rows) => { if (rows.length) out.push('', '## ' + title, ...rows); };
 add('Colors', of('color').map(i => '- ' + i.value + ' ' + i.name + (i.variant ? ' (' + i.variant + ')' : '') + flag(i) + (i.details ? ': ' + i.details : '')));
 add('Fonts', of('font').map(i => '- ' + (i.value || i.name) + (i.variant ? ' (' + i.variant + ')' : '') + flag(i) + (i.details ? ': ' + i.details : '')));
 add('Taglines', of('tagline').map(i => '- "' + (i.value || i.name) + '"' + (i.variant ? ' (' + i.variant + ')' : '') + flag(i)));
 add('Style and voice', of('voice').map(i => '- ' + i.name + flag(i) + ': ' + (i.value || i.details || '')));
 add('Usage rules', of('rule').map(i => '- ' + i.name + flag(i) + ': ' + (i.value || i.details || '')));
 for (const k of FILE_KINDS) add(KIND[k].title, of(k).map(i => '- ' + i.name + (i.variant ? ' (' + i.variant + ')' : '') + flag(i) + (i.file_name ? ', file ' + i.file_name : i.file_url ? ', ' + i.file_url : '') + (i.details ? ': ' + i.details : '')));
 add('Still needed', of('gap').map(i => '- ' + (i.value || i.name)));
 const empty = CORE.filter(k => !of(k).length); if (empty.length) add('Not on file', empty.map(k => '- ' + KIND[k].title));
 return out.join('\n') + '\n';
}
export const brandCss = items => ':root{\n' + items.filter(i => i.kind === 'color' && i.state !== 'retired' && hexOf(i.value)).sort(order).map(i => '  --' + slug(i.name) + ': ' + i.value + ';').join('\n') + '\n}\n';

// ---------- A plain .zip (stored, no compression) ----------
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
export function zip(entries, when = new Date()) {
 const enc = new TextEncoder(), parts = [], dir = []; let at = 0;
 const time = when.getHours() << 11 | when.getMinutes() << 5 | when.getSeconds() >> 1, date = (when.getFullYear() - 1980) << 9 | (when.getMonth() + 1) << 5 | when.getDate();
 for (const [name, body] of entries) {
  const n = enc.encode(name), b = typeof body === 'string' ? enc.encode(body) : body, crc = crc32(b);
  const head = (sig, extra) => { const v = new DataView(new ArrayBuffer(extra ? 46 : 30)); let o = 0; const u16 = x => { v.setUint16(o, x, true); o += 2; }, u32 = x => { v.setUint32(o, x, true); o += 4; };
   u32(sig); if (extra) u16(20); u16(20); u16(0x800); u16(0); u16(time); u16(date); u32(crc); u32(b.length); u32(b.length); u16(n.length); u16(0); if (extra) { u16(0); u16(0); u16(0); u32(0); u32(at); } return new Uint8Array(v.buffer); };
  dir.push(head(0x02014b50, true), n); const local = head(0x04034b50, false); parts.push(local, n, b); at += local.length + n.length + b.length;
 }
 const dirSize = dir.reduce((t, x) => t + x.length, 0), end = new DataView(new ArrayBuffer(22));
 end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true); end.setUint32(12, dirSize, true); end.setUint32(16, at, true);
 return new Blob([...parts, ...dir, new Uint8Array(end.buffer)], { type: 'application/zip' });
}

// ---------- Rendering ----------
export function brandPlaceholder() { return '<div class="brand-lib" data-brand-lib><p class="tiny muted">Loading the brand library…</p></div>'; }

const btn = (label, attr, id, h, cls = '') => '<button type="button" class="link' + cls + '" ' + attr + '="' + h(id) + '">' + label + '</button>';
const badge = i => i.state === 'check' ? '<span class="brand-flag">Needs checking</span>' : '';
const foot = (i, h) => i.source ? '<small class="brand-source">From: ' + h(i.source) + '</small>' : '<small class="brand-source brand-nosource">No source noted</small>';

function fileCard(i, h) {
 const t = typeOf(i.file_name, i.content_type), stored = !!i.size_bytes, url = httpsUrl(i.file_url), ext = url ? new URL(url).pathname.split('.').pop().toLowerCase() : '', other = /^(gz|tgz|zip|pdf|mp4|mov|psd|ai|eps|woff2?|ttf|otf)$/.test(ext);
 const pic = stored ? (isImage(t) ? '<img data-brand-img="' + h(i.id) + '" alt="' + h(i.name) + '">' : '<span class="brand-ext">' + h((EXT[t] || String(i.file_name || 'file').split('.').pop()).toUpperCase()) + '</span>')
  : url && other ? '<span class="brand-ext">' + h(ext.toUpperCase()) + '</span>' : url ? '<img src="' + h(url) + '" alt="' + h(i.name) + '" loading="lazy" referrerpolicy="no-referrer" data-brand-remote>' : '<span class="brand-ext brand-nofile">No file yet</span>';
 return '<li class="brand-card' + (i.state === 'check' ? ' is-check' : '') + '"><div class="brand-pic" data-brand-pic>' + pic + '</div><div class="brand-body"><strong>' + h(i.name) + '</strong>' + badge(i) +
  '<small>' + h([i.variant, stored ? (EXT[t] || t).toUpperCase() + ' · ' + size(i.size_bytes) : url ? (other ? 'Stored elsewhere' : 'Shown from its web address') + ', no copy saved here yet' : 'Described only'].filter(Boolean).join(' · ')) + '</small>' +
  (i.details ? '<p>' + h(i.details) + '</p>' : '') + foot(i, h) +
  '<div class="brand-acts">' + (stored ? btn('Download', 'data-brand-download', i.id, h) : url ? '<a class="link" href="' + h(url) + '" target="_blank" rel="noopener noreferrer">Open ↗</a>' : '') +
  btn('Edit', 'data-brand-edit', i.id, h) + btn(stored ? 'Replace file' : 'Upload file', 'data-brand-replace', i.id, h) + '</div></div></li>';
}
function colorCard(i, h) {
 const hex = hexOf(i.value); if (!hex) return '';
 return '<li class="brand-color' + (i.state === 'check' ? ' is-check' : '') + '"><button type="button" class="brand-swatch" style="background:' + hex + ';color:' + inkOn(hex) + '" data-brand-copy="' + hex + '" title="Copy ' + hex + '"><b>' + hex + '</b><span>Copy</span></button><div class="brand-body"><strong>' + h(i.name) + '</strong>' + badge(i) +
  '<small>' + h([i.variant, 'rgb ' + rgb(hex).join(', ')].filter(Boolean).join(' · ')) + '</small>' + (i.details ? '<p>' + h(i.details) + '</p>' : '') + foot(i, h) +
  '<div class="brand-acts">' + btn('Copy RGB', 'data-brand-copy', 'rgb(' + rgb(hex).join(', ') + ')', h) + btn('Edit', 'data-brand-edit', i.id, h) + '</div></div></li>';
}
function fontCard(i, h) {
 const fam = String(i.value || i.name).replace(/["'\\;{}<>]/g, '');
 return '<li class="brand-text' + (i.state === 'check' ? ' is-check' : '') + '"><div class="brand-sample" style="font-family:\'' + h(fam) + '\',sans-serif" data-brand-font="' + h(fam) + '">' + h(fam) + ' <span>Aa Bb Cc 0123 &amp; $</span></div><strong>' + h(i.name) + '</strong>' + badge(i) + '<small>' + h(i.variant || '') + '</small>' + (i.details ? '<p>' + h(i.details) + '</p>' : '') + foot(i, h) +
  '<div class="brand-acts">' + btn('Copy name', 'data-brand-copy', fam, h) + (i.size_bytes ? btn('Download font', 'data-brand-download', i.id, h) : '') + btn('Edit', 'data-brand-edit', i.id, h) + btn(i.size_bytes ? 'Replace file' : 'Add font file', 'data-brand-replace', i.id, h) + '</div></li>';
}
function textCard(i, h) {
 const words = i.value || i.details || i.name, quote = i.kind === 'tagline';
 return '<li class="brand-text' + (i.state === 'check' ? ' is-check' : '') + '">' + (quote ? '<div class="brand-quote">“' + h(words) + '”</div>' + badge(i) + '<small>' + h(i.variant || '') + '</small>' : '<strong>' + h(i.name) + '</strong>' + badge(i) + '<p class="brand-words">' + h(words) + '</p>') +
  (i.details && i.details !== words ? '<p>' + h(i.details) + '</p>' : '') + foot(i, h) + '<div class="brand-acts">' + btn('Copy', 'data-brand-copy', words, h) + btn('Edit', 'data-brand-edit', i.id, h) + '</div></li>';
}
export function brandHtml(items, h) {
 const live = items.filter(i => i.state !== 'retired').sort(order), old = items.filter(i => i.state === 'retired').sort(order), of = k => live.filter(i => i.kind === k);
 const chips = KINDS.filter(k => k[0] !== 'gap').map(([id, title]) => { const n = of(id).length; return '<button type="button" class="brand-chip' + (n ? '' : CORE.includes(id) ? ' missing' : ' none') + '" data-brand-jump="' + id + '">' + h(title) + ' <b>' + (n || (CORE.includes(id) ? 'missing' : 'none')) + '</b></button>'; }).join('');
 const gaps = of('gap'), needs = gaps.length ? '<details class="brand-needs"' + (gaps.length < 5 ? ' open' : '') + '><summary>Still needed or to settle <span class="crm-count">' + gaps.length + '</span></summary><ul>' + gaps.map(i => '<li><span>' + (i.variant ? '<b>' + h(i.variant) + ':</b> ' : '') + h(i.value || i.name) + '</span><span class="brand-acts">' + btn('Edit', 'data-brand-edit', i.id, h) + btn('Settled', 'data-brand-settle', i.id, h) + '</span></li>').join('') + '</ul></details>' : '';
 const card = i => FILE_KINDS.includes(i.kind) ? fileCard(i, h) : i.kind === 'color' ? colorCard(i, h) : i.kind === 'font' ? fontCard(i, h) : textCard(i, h);
 const group = ([id, title, one, empty]) => { const list = of(id); return '<section class="brand-group" data-brand-group="' + id + '"><header><h3>' + h(title) + '</h3><button type="button" class="link" data-brand-add="' + id + '">+ Add</button></header>' +
  (list.length ? '<ul class="' + (id === 'color' ? 'brand-colors' : FILE_KINDS.includes(id) ? 'brand-cards' : 'brand-texts') + '">' + list.map(card).join('') + '</ul>' : '<p class="brand-empty' + (CORE.includes(id) ? '' : ' none') + '">' + h(empty) + '</p>') + '</section>'; };
 return '<div class="crm-actions brand-tools">' + (live.length ? '<button type="button" class="btn small" data-brand-brief>Copy brand brief</button><button type="button" class="btn alt small" data-brand-zip>Download everything</button>' : '') +
  '<button type="button" class="btn alt small" data-brand-add="">+ Add to library</button><button type="button" class="btn alt small" data-brand-import>Load a brand pack</button><input type="file" accept=".json,application/json" data-brand-import-file hidden>' + '</div>' +
  '<p class="tiny muted">Staff only. The brand brief is the whole brand as text: paste it in when making something for them.</p><div class="brand-chips">' + chips + '</div>' + needs +
  KINDS.filter(k => k[0] !== 'gap').map(group).join('') +
  (old.length ? '<details class="brand-old"><summary>Retired, do not use <span class="crm-count">' + old.length + '</span></summary><ul class="crm-lines">' + old.map(i => '<li><span><strong>' + h(i.name) + '</strong><small>' + h([KIND[i.kind].one, i.variant, i.value && !TEXT_KINDS.includes(i.kind) ? i.value : ''].filter(Boolean).join(' · ')) + '</small></span><span class="crm-line-side">' + (i.size_bytes ? btn('Download', 'data-brand-download', i.id, h) : '') + btn('Edit', 'data-brand-edit', i.id, h) + '</span></li>').join('') + '</ul></details>' : '');
}

// ---------- Wiring ----------
export function brandWire({ root, supabase, prof, h, notify, userId }) {
 const box = root.querySelector('[data-brand-lib]'); if (!box) return;
 const keys = prof.records.map(r => r.key), host = box.closest('details');
 let items = [];
 const byId = id => items.find(i => i.id === id);
 const fail = (what, e) => { notify(what + ': ' + (e?.message || e)); return false; };
 const copy = async (text, said) => { try { await navigator.clipboard.writeText(text); notify(said); } catch { window.prompt('Copy this:', text); } };

 const paint = () => {
  box.innerHTML = brandHtml(items, h); box.style.minHeight = '';
  const label = host?.querySelector(':scope > summary .crm-count');
  if (label) label.textContent = brandCount(brandStats(items.filter(i => i.state !== 'retired').map(i => ({ profile_key: i.profile_key, kind: i.kind, items: 1, to_check: i.state === 'check' ? 1 : 0 })), keys));
  wire(); pictures(); fonts();
 };
 const load = async () => {
  const { data, error } = await supabase.from(TABLE).select(BRAND_COLUMNS).in('profile_key', keys).order('sort_order').limit(1000);
  if (!box.isConnected) return;
  if (error) { box.style.minHeight = ''; box.innerHTML = '<p class="error">Could not load the brand library: ' + h(error.message) + '</p>'; return; }
  items = data || []; paint();
 };
 // Pictures come in four at a time; each stays cached until it changes.
 const pictures = async () => {
  box.querySelectorAll('[data-brand-remote]').forEach(img => { img.onerror = () => { const s = document.createElement('span'); s.className = 'brand-ext brand-nofile'; s.textContent = 'Picture did not load'; img.replaceWith(s); }; });
  const queue = [...box.querySelectorAll('[data-brand-img]')];
  const next = async () => { for (let img; (img = queue.shift());) { const i = byId(img.dataset.brandImg); if (!i || !img.isConnected) continue; try { img.src = (await loadFile(supabase, i)).url; } catch { img.replaceWith(Object.assign(document.createElement('span'), { className: 'brand-ext brand-nofile', textContent: 'Could not load' })); } } };
  await Promise.all([next(), next(), next(), next()]);
 };
 // Show each font in its own letters when Google Fonts has it; otherwise the sample stays plain.
 const fonts = () => box.querySelectorAll('[data-brand-font]').forEach(el => {
  const fam = el.dataset.brandFont, id = 'brand-font-' + slug(fam); if (document.getElementById(id)) return;
  document.head.appendChild(Object.assign(document.createElement('link'), { id, rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=' + encodeURIComponent(fam).replace(/%20/g, '+') + '&display=swap' }));
 });
 const readFile = async file => {
  if (file.size > MAX) throw new Error('that file is over 10 MB. Please use a smaller copy');
  if (!file.size) throw new Error('that file is empty');
  return { file_name: file.name.slice(0, 255), content_type: typeOf(file.name, file.type).slice(0, 150), size_bytes: file.size, content: toHex(new Uint8Array(await file.arrayBuffer())) };
 };

 function editor(kind, i = null) {
  const el = document.createElement('div'); el.className = 'dialog';
  const v = i || { kind: kind || 'logo', state: 'approved' };
  const field = (name, label, val, o = {}) => '<label class="form-field" data-f="' + name + '">' + h(label) + (o.area ? '<textarea name="' + name + '" rows="' + (o.rows || 3) + '" maxlength="' + o.max + '">' + h(val || '') + '</textarea>' : '<input name="' + name + '" maxlength="' + (o.max || 200) + '" value="' + h(val || '') + '" placeholder="' + h(o.ph || '') + '"' + (o.required ? ' required' : '') + '>') + '</label>';
  el.innerHTML = '<div class="dialog-card" role="dialog" aria-modal="true"><h2>' + (i ? 'Edit ' + h(i.name) : 'Add to the brand library') + '</h2><form>' +
   '<label class="form-field">What is it<select name="kind">' + KINDS.map(k => '<option value="' + k[0] + '"' + (k[0] === v.kind ? ' selected' : '') + '>' + h(k[2]) + '</option>').join('') + '</select></label>' +
   (i ? '' : '<label class="form-field" data-f="files">File (up to 10 MB each, you can pick several)<input type="file" name="files" multiple></label>') +
   field('name', 'Name', v.name, { ph: 'e.g. Main logo, white on dark' }) + field('variant', 'Use or version', v.variant, { ph: 'e.g. Primary, Headings, For dark backgrounds' }) +
   '<div data-f="color" class="brand-pickrow"><input type="color" value="' + (hexOf(v.value) || '#C8A96E') + '" aria-label="Pick a color"></div>' + field('value', VALUE_LABEL[v.kind] || 'Text', v.value, { area: true, max: 6000, rows: 3 }) +
   field('details', 'Notes', v.details, { area: true, max: 3000, rows: 2 }) + field('source', 'Where it came from', v.source, { max: 600, ph: 'e.g. Client sent it by email, Dec 23' }) + field('file_url', 'Web address of the file (optional)', v.file_url, { max: 1000, ph: 'https://' }) +
   '<label class="form-field">Status<select name="state">' + STATES.map(([a, b]) => '<option value="' + a + '"' + (a === v.state ? ' selected' : '') + '>' + b + '</option>').join('') + '</select></label>' +
   '<p class="error" data-msg hidden></p><div class="dialog-buttons">' + (i ? '<button type="button" class="btn alt danger" data-del>Delete</button>' : '') + '<button type="button" class="btn alt" data-cancel>Cancel</button><button type="submit" class="btn">Save</button></div></form></div>';
  document.body.appendChild(el);
  const form = el.querySelector('form'), at = n => form.elements[n], show = (n, on) => { const x = el.querySelector('[data-f="' + n + '"]'); if (x) x.hidden = !on; }, msg = t => { const m = el.querySelector('[data-msg]'); m.textContent = t; m.hidden = !t; };
  const close = () => { el.remove(); document.removeEventListener('keydown', esc); }, esc = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', esc); el.querySelector('[data-cancel]').onclick = close;
  const fit = () => { const k = at('kind').value, f = FILE_KINDS.includes(k); show('files', f || k === 'font'); show('file_url', f); show('color', k === 'color'); show('value', !f); show('name', k !== 'gap'); show('variant', !['voice', 'rule'].includes(k)); const lab = el.querySelector('[data-f="value"]'); lab.firstChild.textContent = VALUE_LABEL[k] || 'Text'; at('value').rows = ['voice', 'rule', 'gap'].includes(k) ? 5 : 1; };
  at('kind').onchange = fit; fit();
  const pick = el.querySelector('[type=color]'); pick.oninput = () => { at('value').value = pick.value.toUpperCase(); }; at('value').oninput = () => { const x = hexOf(at('value').value); if (x) pick.value = x; };
  (i ? at('name') : at('kind')).focus();
  el.querySelector('[data-del]')?.addEventListener('click', async e => {
   if (!confirm('Delete "' + i.name + '" for good? To keep it but stop using it, set the status to Retired instead.')) return;
   e.target.disabled = true; const r = await supabase.from(TABLE).delete().eq('id', i.id).select('id');
   if (r.error || !r.data?.length) { msg(r.error?.message || 'Nothing was deleted.'); e.target.disabled = false; return; }
   close(); notify('Deleted ' + i.name + '.'); await load();
  });
  form.onsubmit = async e => {
   e.preventDefault(); msg('');
   const t = n => String(at(n)?.value || '').trim() || null, k = t('kind'), f = FILE_KINDS.includes(k), picked = i || !(f || k === 'font') ? [] : [...at('files').files];
   const row = { kind: k, name: t('name'), variant: ['voice', 'rule'].includes(k) ? null : t('variant'), value: f ? null : t('value'), details: t('details'), source: t('source'), state: t('state'), file_url: f ? t('file_url') : null, updated_by: userId, updated_at: new Date().toISOString() };
   if (k === 'color') { row.value = hexOf(row.value); if (!row.value) return msg('Enter the exact color code, like #E8731F.'); }
   else if (!f && !row.value) return msg('Fill in "' + (VALUE_LABEL[k] || 'Text') + '".');
   if (row.file_url && !(row.file_url = httpsUrl(row.file_url))) return msg('The web address has to start with https://');
   if (!i && f && !picked.length && !row.file_url) return msg('Choose a file, or give its web address.');
   if (!row.name) row.name = (k === 'gap' || k === 'tagline' || k === 'font' ? row.value : k === 'color' ? row.value : picked[0]?.name.replace(/\.[^.]+$/, '') || KIND[k].one).slice(0, 200);
   const b = form.querySelector('[type=submit]'); b.disabled = true; b.textContent = 'Saving…';
   try {
    if (i) { const r = await supabase.from(TABLE).update(row).eq('id', i.id).select('id'); if (r.error || !r.data?.length) throw new Error(r.error?.message || 'nothing was changed'); }
    else {
     let n = Math.max(0, ...items.filter(x => x.kind === k).map(x => x.sort_order || 0));
     const base = { ...row, profile_key: prof.key, created_by: userId };
     for (const file of picked.length ? picked : [null]) {
      const extra = file ? await readFile(file) : {}, name = picked.length > 1 ? (t('name') ? t('name') + ' (' + file.name.replace(/\.[^.]+$/, '') + ')' : file.name.replace(/\.[^.]+$/, '')).slice(0, 200) : row.name;
      const r = await supabase.from(TABLE).insert({ ...base, name, sort_order: n += 10, ...extra }).select('id'); if (r.error) throw r.error;
     }
    }
    close(); notify(i ? 'Saved ' + row.name + '.' : (picked.length > 1 ? picked.length + ' files' : row.name) + ' added to the brand library.'); await load();
   } catch (x) { msg('Could not save: ' + x.message); b.disabled = false; b.textContent = 'Save'; if (picked.length > 1) await load(); }
  };
 }
 // Replacing a file keeps the earlier one: the new file becomes the item, the old one is retired.
 function replace(i) {
  const pick = Object.assign(document.createElement('input'), { type: 'file' });
  pick.onchange = async () => {
   const file = pick.files[0]; if (!file) return; notify('Uploading ' + file.name + '…');
   try {
    const extra = await readFile(file), now = new Date().toISOString(), src = 'Uploaded in the Office ' + new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    if (!i.size_bytes) { const r = await supabase.from(TABLE).update({ ...extra, updated_at: now, updated_by: userId }).eq('id', i.id).select('id'); if (r.error || !r.data?.length) throw new Error(r.error?.message || 'nothing was changed'); }
    else {
     const { id, created_at, updated_at, ...same } = i;
     const r = await supabase.from(TABLE).insert({ ...same, ...extra, file_url: null, source: src, created_by: userId, updated_by: userId }).select('id'); if (r.error) throw r.error;
     const o = await supabase.from(TABLE).update({ state: 'retired', updated_at: now, updated_by: userId }).eq('id', i.id).select('id'); if (o.error || !o.data?.length) throw new Error('the new file is in, but the old one could not be retired: ' + (o.error?.message || 'nothing was changed'));
    }
    notify('Saved the new file for ' + i.name + (i.size_bytes ? '. The earlier one is under Retired.' : '.'));
   } catch (x) { fail('Could not replace the file', x); }
   await load();
  };
  pick.click();
 }
 async function everything(b) {
  b.disabled = true; b.textContent = 'Gathering files…';
  const live = items.filter(i => i.state !== 'retired'), out = [['brand-brief.md', brandBrief(prof.name, items)]], used = new Set(), skipped = [];
  if (live.some(i => i.kind === 'color')) out.push(['colors.css', brandCss(items)]);
  for (const i of live.filter(x => FILE_KINDS.includes(x.kind) || x.size_bytes).sort(order)) {
   if (!i.size_bytes) { skipped.push(i.name + ': ' + (i.file_url || 'no file yet')); continue; }
   try { const f = await loadFile(supabase, i), ext = String(i.file_name || '').split('.').pop().toLowerCase(); let base = i.kind + 's/' + slug(i.name) + (i.variant ? '--' + slug(i.variant) : ''), n = base, c = 2; while (used.has(n + '.' + ext)) n = base + '-' + c++; used.add(n + '.' + ext); out.push([n + '.' + ext, f.bytes]); } catch (x) { skipped.push(i.name + ': ' + x.message); }
  }
  if (skipped.length) out.push(['files-not-included.txt', 'These have no copy saved in the library:\n' + skipped.map(s => '- ' + s).join('\n') + '\n']);
  saveAs(slug(prof.name) + '-brand-library.zip', zip(out)); b.disabled = false; b.textContent = 'Download everything';
  notify('Downloaded ' + (out.length - (skipped.length ? 1 : 0)) + ' files.' + (skipped.length ? ' ' + skipped.length + ' had no saved copy and are listed inside.' : ''));
 }
 // A brand pack is one file holding items for one or more profiles. Loading it only adds items and
 // fills in missing files. It never changes or removes what is already here.
 async function importPack(file) {
  let pack; try { pack = JSON.parse(await file.text()); } catch { return notify('That file is not a brand pack.'); }
  if (pack?.format !== 'aigents-brand-pack' || !Array.isArray(pack.profiles)) return notify('That file is not a brand pack.');
  const all = pack.profiles.reduce((t, p) => t + p.items.length, 0);
  if (!confirm('Load ' + all + ' item' + (all === 1 ? '' : 's') + ' for ' + pack.profiles.map(p => p.name || p.profile_key).join(', ') + '?\n\nThis only adds items and fills in missing files. Nothing already here is changed.')) return;
  let added = 0, filled = 0, had = 0; const bad = [];
  const { data: exist, error } = await supabase.from(TABLE).select('id,profile_key,kind,name,variant,size_bytes').in('profile_key', pack.profiles.map(p => p.profile_key)).limit(5000);
  if (error) return fail('Could not read the library', error);
  const id = x => [x.profile_key, x.kind, x.name, x.variant || ''].join('\n'), seen = new Map(exist.map(x => [id(x), x]));
  for (const p of pack.profiles) for (const raw of p.items) {
   const x = Object.fromEntries(['kind', 'name', 'variant', 'value', 'details', 'source', 'state', 'sort_order', 'file_url', 'file_name', 'content_type'].map(k => [k, raw[k] ?? null])); x.profile_key = p.profile_key; x.state ||= 'approved'; x.sort_order ||= 0;
   try {
    if (!KIND[x.kind]) throw new Error('unknown kind');
    if (raw.data) { const b = fromB64(raw.data); if (b.length > MAX) throw new Error('over 10 MB'); x.size_bytes = b.length; x.content = toHex(b); }
    const old = seen.get(id(x));
    if (!old) { const r = await supabase.from(TABLE).insert({ ...x, created_by: userId, updated_by: userId }).select('id').single(); if (r.error) throw r.error; seen.set(id(x), { ...x, id: r.data.id }); added++; }
    else if (!old.size_bytes && x.content) { const r = await supabase.from(TABLE).update({ content: x.content, size_bytes: x.size_bytes, content_type: x.content_type, file_name: x.file_name, updated_at: new Date().toISOString(), updated_by: userId }).eq('id', old.id).select('id'); if (r.error || !r.data?.length) throw new Error(r.error?.message || 'nothing was changed'); old.size_bytes = x.size_bytes; filled++; }
    else had++;
    notify('Loading brand pack: ' + (added + filled + had + bad.length) + ' of ' + all);
   } catch (e) { bad.push((x.name || 'item') + ': ' + e.message); }
  }
  notify('Brand pack loaded: ' + added + ' added, ' + filled + ' files saved, ' + had + ' already here' + (bad.length ? ', ' + bad.length + ' failed (' + bad.slice(0, 3).join('; ') + ')' : '') + '.'); await load();
 }

 function wire() {
  const on = (sel, fn) => box.querySelectorAll(sel).forEach(b => { b.onclick = () => fn(b); });
  on('[data-brand-copy]', b => copy(b.dataset.brandCopy, 'Copied ' + (b.dataset.brandCopy.length > 60 ? 'the text' : b.dataset.brandCopy) + '.'));
  on('[data-brand-jump]', b => box.querySelector('[data-brand-group="' + b.dataset.brandJump + '"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  on('[data-brand-add]', b => editor(b.dataset.brandAdd)); on('[data-brand-edit]', b => editor(null, byId(b.dataset.brandEdit))); on('[data-brand-replace]', b => replace(byId(b.dataset.brandReplace)));
  on('[data-brand-pic]', b => b.classList.toggle('light'));
  on('[data-brand-brief]', () => copy(brandBrief(prof.name, items), 'Copied the full brand brief for ' + prof.name + '.')); on('[data-brand-zip]', everything);
  on('[data-brand-download]', async b => { const i = byId(b.dataset.brandDownload); b.disabled = true; try { saveAs(i.file_name || slug(i.name), (await loadFile(supabase, i)).url); } catch (x) { fail('Could not download', x); } b.disabled = false; });
  on('[data-brand-settle]', async b => { const i = byId(b.dataset.brandSettle); b.disabled = true; const r = await supabase.from(TABLE).update({ state: 'retired', updated_at: new Date().toISOString(), updated_by: userId }).eq('id', i.id).select('id'); if (r.error || !r.data?.length) { b.disabled = false; return fail('Could not save', r.error || 'nothing was changed'); } notify('Marked as settled.'); await load(); });
  const inp = box.querySelector('[data-brand-import-file]'); on('[data-brand-import]', () => inp.click()); inp.onchange = async () => { const f = inp.files[0]; inp.value = ''; if (f) await importPack(f); };
 }
 // Fetch only once someone looks at the section.
 let started = false; const start = () => { if (!started && (!host || host.open)) { started = true; load(); } };
 host?.addEventListener('toggle', start); start();
}
