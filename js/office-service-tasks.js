// Tasks that follow a client's services. Each service on the menu has a short list of steps
// (ag_service_steps). Ticking a service puts its steps on the client's task list; unticking takes
// its unfinished tasks off (kept, hidden); ticking it again brings the same tasks back. Finished
// tasks always stay under Completed. Tasks Tony or Soni typed in themselves are never changed.
// Monthly steps come round once a month while the service is running (Live or In progress),
// never before the client's monthly fee starts. Staff only.
export const STEPS = 'ag_service_steps', ITEMS = 'ag_client_checklist_items';
const RUNNING = ['live', 'in_progress'];
const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export const thisPeriod = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
export const periodLabel = p => p ? new Date(p + '-15T12:00:00').toLocaleDateString('en-US', { month: 'short', year: 'numeric' }) : '';
export const stepsFor = (rows, itemId) => (rows[STEPS] || []).filter(s => s.billable_item_id === itemId).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
const itemsOf = (rows, clientId) => (rows[ITEMS] || []).filter(i => i.client_id === clientId);
const nextOrder = (rows, clientId) => itemsOf(rows, clientId).reduce((m, i) => Math.max(m, Number(i.sort_order) || 0), 0) + 1;
const ignoreDup = res => (res?.error && res.error.code !== '23505' ? res : { error: null });

// One-time tasks of a service: done when every one is finished.
export function serviceProgress(rows, feature) {
 const mine = (rows[ITEMS] || []).filter(i => i.feature_id === feature.id && !i.hidden_at && !i.period);
 return { total: mine.length, done: mine.filter(i => i.done_at).length };
}

// The month's tasks for one running service, if they are due and not made yet. Returns rows to insert.
function monthlyRows(rows, feature, clientId, info, period, userId, order) {
 if (!RUNNING.includes(feature.status)) return [];
 if (info?.monthly_starts && period < String(info.monthly_starts).slice(0, 7)) return [];
 const linked = itemsOf(rows, clientId).filter(i => i.feature_id === feature.id && i.period);
 if (linked.some(i => i.period === period)) return [];
 // The client's own monthly list carries over; with none yet, use the service's monthly steps.
 const last = linked.map(i => i.period).sort().pop();
 const plan = last ? linked.filter(i => i.period === last).map(i => ({ title: i.title, step_id: i.step_id || null, service: i.service }))
  : stepsFor(rows, feature.billable_item_id).filter(s => s.repeats === 'monthly').map(s => ({ title: s.title, step_id: s.id, service: feature.label }));
 return plan.map((p, k) => ({ client_id: clientId, feature_id: feature.id, step_id: p.step_id, period, title: p.title, service: p.service || feature.label, sort_order: order + k, created_by: userId }));
}

// After a service is ticked (new, or back from Stopped).
export async function tasksOnTick({ supabase, rows, feature, clientId, info, userId }) {
 const out = { added: 0, back: 0, skipped: false };
 if (!clientId || !feature) return out;
 const items = itemsOf(rows, clientId), linked = items.filter(i => i.feature_id === feature.id);
 const hidden = linked.filter(i => i.hidden_at && !i.done_at);
 if (hidden.length) { const r = await supabase.from(ITEMS).update({ hidden_at: null, updated_at: new Date().toISOString() }).in('id', hidden.map(i => i.id)); if (r?.error) throw r.error; out.back = hidden.length; }
 let order = nextOrder(rows, clientId), add = [];
 if (!linked.length) {
  const menu = (rows.ag_billable_items || []).find(s => s.id === feature.billable_item_id);
  const names = [feature.label, menu?.name].filter(Boolean).map(norm);
  // A list they typed in for this service already: leave it as it is and add nothing on top.
  if (items.some(i => !i.feature_id && !i.hidden_at && names.includes(norm(i.service)))) out.skipped = true;
  else add = stepsFor(rows, feature.billable_item_id).filter(s => s.repeats === 'once')
   .map((s, k) => ({ client_id: clientId, feature_id: feature.id, step_id: s.id, period: null, title: s.title, service: feature.label, sort_order: order + k, created_by: userId }));
 }
 order += add.length;
 if (!out.skipped) add = add.concat(monthlyRows(rows, { ...feature, status: feature.status }, clientId, info, thisPeriod(), userId, order));
 for (const r of add) { const res = ignoreDup(await supabase.from(ITEMS).insert(r)); if (res.error) throw res.error; out.added++; }
 return out;
}

// After a service is unticked: its unfinished tasks leave the list (kept, so they come back on a re-tick).
export async function tasksOnUntick({ supabase, rows, feature }) {
 const open = (rows[ITEMS] || []).filter(i => i.feature_id === feature.id && !i.done_at && !i.hidden_at);
 if (!open.length) return 0;
 const r = await supabase.from(ITEMS).update({ hidden_at: new Date().toISOString(), updated_at: new Date().toISOString() }).in('id', open.map(i => i.id));
 if (r?.error) throw r.error;
 return open.length;
}

// When a profile opens: make this month's tasks for its running monthly services, once per page load.
const doneThisLoad = new Set();
export async function monthlyTasks({ supabase, rows, features, clientId, info, userId }) {
 if (!clientId) return 0;
 const period = thisPeriod(); let order = nextOrder(rows, clientId), made = 0;
 for (const f of features) {
  const key = f.id + ':' + period; if (doneThisLoad.has(key) || !RUNNING.includes(f.status)) continue; doneThisLoad.add(key);
  const add = monthlyRows(rows, f, clientId, info, period, userId, order); order += add.length;
  for (const r of add) { const res = ignoreDup(await supabase.from(ITEMS).insert(r)); if (res.error) return made; made++; }
 }
 return made;
}
