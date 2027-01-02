// Runs the Gent's voice function with a pretend voice service and database. No network.   node tests/gent-voice.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const { makeHandler, LIMITS, SERVICES, FIRST_MESSAGE, agentConfig } = await import('data:text/javascript;base64,' + Buffer.from(read('supabase/functions/gent-voice/logic.js')).toString('base64'));
const KEY = 'a'.repeat(32), HOME = 'https://aigents.help', T0 = Date.parse('2027-01-02T15:00:00Z'), CONV = 'conv_12345678';

function world(over = {}) {
  const w = { set: { test_key: KEY, public_on: false, agent_id: null, agent_hash: null, ...over }, calls: [], asked: [], logs: [], booked: [], key: 'sk_x', block: null, fail: {}, conv: { agent_id: 'agent_1', status: 'done', metadata: { start_time_unix_secs: T0 / 1000, call_duration_secs: 41.2 } } };
  const db = {
    settings: async () => ({ ...w.set }), saveAgent: async (i, h) => { w.set.agent_id = i; w.set.agent_hash = h; },
    reserve: async a => { w.booked.push(a); if (w.block) return { blocked: w.block }; const c = { id: crypto.randomUUID(), created_at: new Date(T0).toISOString(), conversation_id: null, seconds: null }; w.calls.push(c); return { id: c.id }; },
    release: async id => { w.calls = w.calls.filter(c => c.id !== id); },
    attach: async (id, conv) => { const c = w.calls.find(x => x.id === id && !x.conversation_id); if (c) c.conversation_id = conv; return c || null; },
    unsettled: async () => w.calls.filter(c => c.conversation_id && c.seconds === null), setSeconds: async (id, s) => { w.calls.find(c => c.id === id).seconds = s; },
  };
  const h = makeHandler({ env: k => k === 'ELEVENLABS_API_KEY' ? w.key : '', db, now: () => T0, log: (...x) => w.logs.push(x.join(' ')), priceNote: async () => 'Price: $497',
    fetchFn: async (u, o) => { const p = o.method + ' ' + new URL(u).pathname; w.asked.push({ p, body: o.body && JSON.parse(o.body), key: o.headers['xi-api-key'] });
      const f = w.fail[p]; if (f) { if (f.once) delete w.fail[p]; return new Response('{"detail":"no"}', { status: f.status }); }
      return Response.json(p.includes('create') ? { agent_id: 'agent_' + w.asked.filter(a => a.p.includes('create')).length } : p.includes('token') ? { token: 'pass' } : p.startsWith('GET') ? w.conv : {}); } });
  w.call = async (body, origin = HOME) => { const r = await h(new Request('https://x/f', { method: 'POST', headers: origin ? { origin } : {}, body: JSON.stringify(body) })); return { code: r.status, ...(await r.json()) }; };
  return w;
}
{ // Facts match the typed Gent, and the voice says it is AI first.
  assert.ok(read('supabase/functions/gent-chat/index.ts').includes(SERVICES), 'the services list must match gent-chat');
  assert.match(FIRST_MESSAGE, /the AI assistant/); const c = agentConfig();
  assert.equal(c.conversation_config.conversation.max_duration_seconds, LIMITS.callSeconds); assert.equal(c.platform_settings.auth.enable_auth, true); assert.equal(c.platform_settings.privacy.record_voice, false);
}
{ // Off for visitors, open with the private key, only from our own pages.
  const w = world(); assert.equal((await w.call({ action: 'status' })).on, false); assert.equal((await w.call({ action: 'start' })).code, 404); assert.equal((await w.call({ action: 'start', key: 'b'.repeat(32) })).code, 404);
  assert.deepEqual([(await w.call({ action: 'status', key: KEY })).on, w.asked.length], [true, 0]);
  for (const o of ['https://evil.com', 'https://aigents.help.evil.com', '']) assert.equal((await w.call({ action: 'start', key: KEY }, o)).code, 403);
  w.key = ''; assert.deepEqual([(await w.call({ action: 'status', key: KEY })).waiting, (await w.call({ action: 'status' })).waiting], [true, undefined]); assert.ok((await w.call({ action: 'start', key: KEY })).error); assert.equal(w.booked.length, 0);
}
{ // First call makes the agent, later calls reuse it, a changed prompt updates it, a deleted one is remade.
  const w = world(); const a = await w.call({ action: 'start', key: KEY }); assert.deepEqual([a.token, a.price_note, a.seconds], ['pass', 'Price: $497', 180]); assert.ok(!JSON.stringify(a).includes('sk_x'));
  await w.call({ action: 'start', key: KEY }); assert.deepEqual(w.asked.map(x => x.p), ['POST /v1/convai/agents/create', 'GET /v1/convai/conversation/token', 'GET /v1/convai/conversation/token']);
  w.set.agent_hash = 'old'; await w.call({ action: 'start', key: KEY }); assert.equal(w.asked.at(-2).p, 'PATCH /v1/convai/agents/agent_1');
  w.fail['GET /v1/convai/conversation/token'] = { status: 404, once: true }; assert.equal((await w.call({ action: 'start', key: KEY })).token, 'pass'); assert.equal(w.set.agent_id, 'agent_2');
  assert.deepEqual([w.booked[0].p_test, w.booked[0].p_ip_daily], [true, LIMITS.testIpDaily]);
}
{ // Real length is recorded from the service; someone else's or an old conversation is not accepted.
  const w = world({ public_on: true }); const s = await w.call({ action: 'start' }); assert.equal(w.booked[0].p_ip_daily, LIMITS.ipDaily);
  await w.call({ action: 'end', call: s.call, conversation: CONV, seconds: 1 }); assert.equal(w.calls[0].seconds, 42);
  for (const bad of [{ agent_id: 'other' }, { metadata: { start_time_unix_secs: T0 / 1000 - 3600, call_duration_secs: 1 } }, { status: 'processing' }]) { const x = world({ public_on: true }); Object.assign(x.conv, bad); const c = await x.call({ action: 'start' }); await x.call({ action: 'end', call: c.call, conversation: CONV }); assert.equal(x.calls[0].seconds, null); }
  w.calls[0].seconds = null; await w.call({ action: 'start' }); assert.equal(w.calls[0].seconds, 42, 'late reports are picked up on the next call');
  assert.equal((await w.call({ action: 'end', call: 'x', conversation: CONV })).code, 400);
}
{ // Caps and failures: no pass, no charge, and only the private test sees the reason.
  for (const b of ['month', 'day', 'visitor']) { const w = world({ public_on: true }); w.block = b; const r = await w.call({ action: 'start' }); assert.deepEqual([r.limited, r.token, w.asked.length], [b, undefined, 0]); assert.match(r.error, /type/); }
  const w = world({ public_on: true }); w.fail['POST /v1/convai/agents/create'] = { status: 401 };
  const v = await w.call({ action: 'start' }); assert.deepEqual([v.detail, w.calls.length], [undefined, 0]); assert.match((await w.call({ action: 'start', key: KEY })).detail, /401/);
}
console.log('gent voice: ok');
