// Office access levels (Team & Access). A full admin sets each person's level:
// Team member (only assigned clients/projects), Manager (whole Office incl. CRM, no Team & Access),
// Full admin (everything incl. Team & Access). The database keeps at least one full admin.
const LEVELS = [['team', 'Team member'], ['manager', 'Manager (whole Office)'], ['admin', 'Full admin'], ['none', 'No access']];
const levelOf = a => ['owner', 'admin'].includes(a.staff_role) ? 'admin' : a.staff_role ? 'manager' : a.team_role && a.team_active ? 'team' : 'none';

export function accessLevelsPanel() {
 return '<section class="card access-levels" style="margin-bottom:18px"><h3>Office access levels</h3>' +
  '<p class="tiny muted">Team members see only the clients and projects assigned below. Managers see the whole Office, including the CRM. Full admins can also change anyone\'s access. At least one full admin always remains. Nobody\'s password changes.</p>' +
  '<div data-access-list><p class="tiny muted">Loading…</p></div>' +
  '<form data-access-add class="access-add"><label class="form-field">Give an existing account access<input type="email" name="email" required placeholder="name@example.com" maxlength="254"></label>' +
  '<label class="form-field">Level<select name="level">' + LEVELS.filter(l => l[0] !== 'none').map(([v, l]) => '<option value="' + v + '">' + l + '</option>').join('') + '</select></label>' +
  '<button type="submit" class="btn small">Give access</button></form>' +
  '<p class="tiny muted">The account must already exist. For someone new, use the invite form below, then raise their level here.</p></section>';
}

export function accessLevelsWire({ root, supabase, escape, notify, userId, onChanged }) {
 const h = escape, box = root.querySelector('[data-access-list]');
 if (!box) return;
 const set = async (email, level) => {
  const { error } = await supabase.rpc('ag_set_office_access', { p_email: email, p_level: level });
  if (error) { notify(error.message); return false; }
  notify('Access updated for ' + email + '.'); return true;
 };
 const load = async () => {
  const { data, error } = await supabase.rpc('ag_office_accounts');
  if (error) { box.innerHTML = '<p class="tiny muted">' + h(error.message) + '</p>'; return; }
  box.innerHTML = (data || []).length ? '<ul class="crm-lines">' + data.map(a => {
   const lvl = levelOf(a);
   return '<li><span><strong>' + h(a.email) + (a.user_id === userId ? ' (you)' : '') + '</strong><small>' + (a.staff_role === 'owner' ? 'Owner · ' : '') + (a.last_sign_in_at ? 'last signed in ' + h(new Date(a.last_sign_in_at).toLocaleDateString()) : 'never signed in') + '</small></span>' +
    '<span class="crm-line-side"><select class="crm-inline-select" data-access-level="' + h(a.email) + '" data-current="' + lvl + '" aria-label="Access level for ' + h(a.email) + '">' + LEVELS.map(([v, l]) => '<option value="' + v + '"' + (v === lvl ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></span></li>';
  }).join('') + '</ul>' : '<p class="tiny muted">No one has Office access yet.</p>';
  box.querySelectorAll('[data-access-level]').forEach(sel => sel.onchange = async () => {
   const email = sel.dataset.accessLevel, label = sel.options[sel.selectedIndex].text;
   const self = sel.closest('li').textContent.includes('(you)');
   if (!confirm('Change ' + email + ' to ' + label + '?' + (self ? ' This is your own account.' : ''))) { sel.value = sel.dataset.current; return; }
   sel.disabled = true;
   if (await set(email, sel.value)) { if (self) location.reload(); else { await load(); onChanged?.(); } } else { sel.disabled = false; sel.value = sel.dataset.current; }
  });
 };
 const form = root.querySelector('[data-access-add]');
 if (form) form.onsubmit = async e => {
  e.preventDefault(); const v = Object.fromEntries(new FormData(form)), b = form.querySelector('[type=submit]'); b.disabled = true;
  if (await set(String(v.email || '').trim(), String(v.level))) { form.reset(); await load(); onChanged?.(); }
  b.disabled = false;
 };
 load();
}
