// Office CRM: the accounts and links we use to do the work, on every profile (clients and our own sites).
// Links and who signs in only. Passwords, keys and codes never go in here: the database refuses the
// common ones, and "Where the login is kept" points to the password manager instead. Staff only.
export const ACCOUNTS = 'ag_crm_accounts';
// Name and the page we land on. Picking one fills in the link; any other name can be typed.
export const SERVICES = [
 ['Google Workspace', 'https://admin.google.com'], ['Google Business Profile', 'https://business.google.com'], ['Google Search Console', 'https://search.google.com/search-console'], ['Google Analytics', 'https://analytics.google.com'], ['Google Drive', 'https://drive.google.com'], ['Gmail', 'https://mail.google.com'],
 ['Microsoft 365', 'https://admin.microsoft.com'], ['Outlook', 'https://outlook.office.com'], ['Vercel', 'https://vercel.com/dashboard'], ['Supabase', 'https://supabase.com/dashboard'], ['GitHub', 'https://github.com'], ['Namecheap', 'https://ap.www.namecheap.com'], ['GoDaddy', 'https://dcc.godaddy.com'], ['Wix', 'https://manage.wix.com'],
 ['Stripe', 'https://dashboard.stripe.com'], ['Twilio', 'https://console.twilio.com'], ['Printful', 'https://www.printful.com/dashboard'], ['Printify', 'https://printify.com/app'], ['Resend', 'https://resend.com/domains'], ['AWeber', 'https://www.aweber.com/login.htm'], ['Mailchimp', 'https://login.mailchimp.com'], ['Kit', 'https://app.kit.com'], ['Loops', 'https://app.loops.so'], ['Buffer', 'https://publish.buffer.com'],
 ['Facebook', 'https://www.facebook.com'], ['Instagram', 'https://www.instagram.com'], ['TikTok', 'https://www.tiktok.com'], ['YouTube', 'https://studio.youtube.com'], ['LinkedIn', 'https://www.linkedin.com'], ['Pinterest', 'https://www.pinterest.com'], ['Yelp', 'https://biz.yelp.com'], ['Apple Business Connect', 'https://businessconnect.apple.com'], ['Bing Places', 'https://www.bingplaces.com'],
 ['Smartlead', 'https://app.smartlead.ai'], ['Notion', 'https://www.notion.so'], ['ElevenLabs', 'https://elevenlabs.io/app'], ['HeyGen', 'https://app.heygen.com'], ['Anthropic', 'https://platform.claude.com'], ['OpenAI', 'https://platform.openai.com'], ['1Password', 'https://my.1password.com']
];
const DEFAULT_URL = new Map(SERVICES.map(([n, u]) => [n.toLowerCase(), u]));

const mine = (p, rows) => { const keys = p.records.map(r => r.key); return (rows[ACCOUNTS] || []).filter(a => keys.includes(a.profile_key)).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0) || a.service.localeCompare(b.service)); };
const okUrl = (u, re = /^https:\/\/[^\s"'<>]+$/i) => re.test(String(u || '')) ? String(u) : '';
const keptUrl = u => okUrl(u, /^(https|onepassword):\/\/[^\s"'<>]+$/i);

// Same shapes the database refuses, checked here first so the message is a clear one.
export function looksSecret(v) {
 const s = String(v || '');
 return /(sk|rk|pk)_(live|test)_[A-Za-z0-9]|whsec_[A-Za-z0-9]|sb_secret_|\bre_[A-Za-z0-9]{8,}_?[A-Za-z0-9]{8,}|eyJ[A-Za-z0-9_-]{15,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_|sk-[A-Za-z0-9_-]{16,}|AKIA[0-9A-Z]{12,}|\bSK[0-9a-f]{32}\b|xox[abps]-/.test(s) ||
  /\b(password|passcode|pwd|pass|recovery code|backup code|api key|secret key|secret|token)\s*[:=]\s*\S/i.test(s) || /([0-9][ -]?){13,}/.test(s);
}
const secretUrl = u => /[?&#](access_token|token|code|key|api_key|apikey|password|secret)=/i.test(String(u || '')) || /^[a-z]+:\/\/[^/]*@/i.test(String(u || ''));

export function accountsSection(p, rows, h, section) {
 if (rows.__missing?.includes(ACCOUNTS)) return '';
 const list = mine(p, rows), gaps = list.filter(a => a.needs).length;
 const row = a => {
  const url = okUrl(a.url), kept = keptUrl(a.login_kept_url);
  const facts = [a.login && 'Signs in as ' + h(a.login), a.owner && 'Owner: ' + h(a.owner), a.access && 'Access: ' + h(a.access)].filter(Boolean).join(' · ');
  return '<li><span>' + (url ? '<a class="acct-link" href="' + h(url) + '" target="_blank" rel="noopener noreferrer"><strong>' + h(a.service) + ' ↗</strong></a>' : '<strong>' + h(a.service) + '</strong>') +
   (facts ? '<small>' + facts + '</small>' : '') + (a.notes ? '<small>' + h(a.notes) + '</small>' : '') + (a.needs ? '<small class="acct-needs">Missing: ' + h(a.needs) + '</small>' : '') + '</span>' +
   '<span class="crm-line-side">' + (kept ? '<a class="link" href="' + h(kept) + '" target="_blank" rel="noopener noreferrer">Open login ↗</a>' : '') + '<button type="button" class="link" data-acct-edit="' + h(a.id) + '">Edit</button></span></li>';
 };
 return section('accounts', 'Accounts & links', list.length ? list.length + (gaps ? ' · ' + gaps + ' missing something' : '') : 'none yet',
  (list.length ? '<ul class="crm-lines acct-lines">' + list.map(row).join('') + '</ul>' : '<p class="tiny muted">No accounts yet. Add the places we do the work for them, like Google Business Profile, Stripe or their email list.</p>') +
  '<div class="crm-actions"><button type="button" class="btn small" data-acct-add>+ Add an account</button></div>' +
  '<p class="tiny muted">Please don\u2019t type passwords here. Keep them in a password manager and paste the link to the saved login.</p>', { open: list.length > 0 }, h);
}

export function accountsWire({ root, supabase, prof, rows, h, notify, reload, formDialog, run, userId }) {
 const list = mine(prof, rows);
 const lead = prof.clients.find(c => c.status === 'active') || prof.clients[0], anchor = lead ? 'ag_clients:' + lead.id : prof.key;
 const dialog = a => {
  const isNew = !a; a = a || {};
  formDialog({ title: isNew ? 'Add an account for ' + prof.name : a.service, submit: isNew ? 'Add' : 'Save', h,
   note: 'Please don\u2019t type passwords, keys or codes here. Paste the link to the login saved in your password manager instead.',
   fields: [['service', 'Service', { required: true, max: 120, value: a.service }], ['url', 'Link to where we do the work', { max: 500, value: a.url }], ['login', 'Login email or user name', { value: a.login }],
    ['owner', 'Who owns the account', { value: a.owner }], ['access', 'Who has access', { max: 300, value: a.access }], ['login_kept_url', 'Where the login is kept (link, like 1Password)', { max: 500, value: a.login_kept_url }],
    ['needs', 'What is missing (clear it when it is sorted)', { max: 300, value: a.needs }], ['notes', 'Note (optional)', { type: 'textarea', max: 600, value: a.notes }]],
   onSubmit: async v => {
    if (!v.service) return false;
    const fix = u => u && !/^[a-z]+:\/\//i.test(u) ? 'https://' + u : u ? u.replace(/^http:\/\//i, 'https://') : null;
    const url = fix(v.url), kept = fix(v.login_kept_url);
    if (url && !okUrl(url)) { notify('Please enter the link as a web address, like business.google.com.'); return false; }
    if (kept && !keptUrl(kept)) { notify('Where the login is kept should be a link, like the one 1Password gives you under Copy link.'); return false; }
    if ([v.service, v.login, v.owner, v.access, v.needs, v.notes].some(looksSecret) || secretUrl(url) || secretUrl(kept)) { notify('That looks like a password, key or account number. Please keep it in your password manager and paste the link to it instead.'); return false; }
    const row = { service: v.service, url, login: v.login, owner: v.owner, access: v.access, login_kept_url: kept, needs: v.needs, notes: v.notes, updated_at: new Date().toISOString() };
    const ok = isNew ? await run('Could not add', () => supabase.from(ACCOUNTS).insert({ ...row, profile_key: anchor, created_by: userId, sort_order: Math.max(0, ...list.map(x => x.sort_order || 0)) + 1 })) : await run('Could not save', () => supabase.from(ACCOUNTS).update(row).eq('id', a.id));
    if (!ok) return false; notify(isNew ? v.service + ' added.' : 'Saved.'); await reload(); return true;
   } });
  const card = [...document.querySelectorAll('.dialog')].pop();
  const service = card?.querySelector('[name=service]'), link = card?.querySelector('[name=url]');
  if (service && link) {
   service.setAttribute('list', 'acct-services');
   service.insertAdjacentHTML('afterend', '<datalist id="acct-services">' + SERVICES.map(([n]) => '<option value="' + h(n) + '">').join('') + '</datalist>');
   // Fill the usual link for a known service, without replacing one that was typed.
   let filled = '';
   service.oninput = () => { const u = DEFAULT_URL.get(service.value.trim().toLowerCase()); if (u && (!link.value || link.value === filled)) { link.value = u; filled = u; } };
  }
  if (!isNew) {
   const rm = document.createElement('button'); rm.type = 'button'; rm.className = 'btn alt danger'; rm.textContent = 'Remove';
   rm.onclick = async () => { if (!confirm('Remove ' + a.service + ' from ' + prof.name + '\u2019s list? The account itself is not touched.')) return; if (await run('Could not remove', () => supabase.from(ACCOUNTS).delete().eq('id', a.id))) { card.remove(); notify('Removed.'); await reload(); } };
   card?.querySelector('.dialog-buttons')?.prepend(rm);
  }
 };
 root.querySelector('[data-acct-add]')?.addEventListener('click', () => dialog(null));
 root.querySelectorAll('[data-acct-edit]').forEach(b => b.onclick = () => { const a = list.find(x => x.id === b.dataset.acctEdit); if (a) dialog(a); });
}
