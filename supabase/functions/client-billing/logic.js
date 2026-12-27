// Client payment links: staff make one on a client's record, and send it themselves when they are ready.
// Nothing here ever writes to a client. The client opens the link, sees what they agreed to, and pays on Stripe's page.
// Everything comes in through deps so tests/client-billing.mjs can run it against a pretend Stripe.
//
// aigents.help uses live Stripe, Vercel previews use test Stripe (the same rule and keys as template-checkout).
// Test links never touch the client's billing details or payments.
// Nothing in a request or webhook body is trusted for money: amounts come from the saved link, and what was paid is
// read back from Stripe with our own key.
const LIVE = ['https://aigents.help', 'https://www.aigents.help'];
const PREVIEW = /^https:\/\/ai-gents-website-[a-z0-9-]+-aigentsprojects\.vercel\.app$/;
const TEAM = 'contact@aigents.help', FROM = 'AI Gents <noreply@aigents.help>', PHONE = '(484) 836-5191', OFFICE = 'https://aigents.help/office?view=crm';
const EVENTS = ['checkout.session.completed', 'invoice.paid', 'customer.subscription.updated', 'customer.subscription.deleted'];
const HOUR = 3600e3, SESSION = /^cs_[A-Za-z0-9_]{6,200}$/, TOKEN = /^[a-f0-9]{32,64}$/;

const clip = (v, n) => String(v ?? '').replace(/[\r\n]+/g, ' ').trim().slice(0, n);
const usd = c => '$' + (c % 100 ? (c / 100).toFixed(2) : String(c / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const dayHere = ms => new Date(ms).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
const dayText = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric', year: 'numeric' });
const modeOf = origin => LIVE.includes(origin) ? 'live' : PREVIEW.test(origin) ? 'test' : '';
const isDay = d => /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(Date.parse(d + 'T12:00:00Z')) && new Date(d + 'T12:00:00Z').toISOString().slice(0, 10) === d;

// When the first monthly payment is taken: on the agreed day, or today when that day has come or none was set.
// Stripe needs two days' notice for a later first payment, so a start date closer than that moves out to meet it.
export function firstMonth(link, now) {
  if (!link.monthly_cents) return null;
  if (!link.starts_on || link.starts_on <= dayHere(now)) return { today: true, day: dayHere(now) };
  const at = Math.max(Date.parse(link.starts_on + 'T17:00:00Z'), now + 49 * HOUR);
  return { today: false, day: dayHere(at), at: Math.floor(at / 1000) };
}

export function makeHandler({ env, db, fetchFn = fetch, log = console.error, now = Date.now }) {
  const keyFor = mode => {
    const k = env(mode === 'live' ? 'AG_STRIPE_LIVE_RESTRICTED_KEY' : 'AG_STRIPE_TEST_RESTRICTED_KEY') || '';
    return new RegExp('^(rk|sk)_' + mode + '_').test(k) ? k : '';
  };
  const stripe = async (mode, method, path, params, idempotency) => {
    const body = params ? new URLSearchParams(params).toString() : undefined;
    const r = await fetchFn('https://api.stripe.com/v1/' + path, { method, body, headers: { Authorization: 'Bearer ' + keyFor(mode), ...(body ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}), ...(idempotency ? { 'Idempotency-Key': idempotency } : {}) } });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error('Stripe ' + r.status + ' on ' + path.split('?')[0] + ': ' + (d?.error?.code || d?.error?.type || '') + ' ' + (d?.error?.message || ''));
    return d;
  };
  // Stripe tells us here about sign-ups, each monthly payment, failed cards and cancellations.
  const ensureHook = async mode => {
    const url = env('SUPABASE_URL') + '/functions/v1/client-billing?hook=1';
    const list = await stripe(mode, 'GET', 'webhook_endpoints?limit=100');
    if (!list.data?.some(w => w.url === url && w.status !== 'disabled')) await stripe(mode, 'POST', 'webhook_endpoints', { url, description: 'AI Gents: client payment links', ...Object.fromEntries(EVENTS.map((e, i) => ['enabled_events[' + i + ']', e])) });
  };
  // Alerts go to our own inbox only, never to a client.
  const alertTeam = async (key, subject, lines) => {
    try {
      const r = await fetchFn('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + env('RESEND_API_KEY'), 'Content-Type': 'application/json', 'Idempotency-Key': 'client-billing-' + key }, body: JSON.stringify({ from: FROM, to: [TEAM], subject: clip(subject, 200), text: [...lines, OFFICE].join('\n\n') }) });
      if (!r.ok) throw new Error('Resend ' + r.status);
    } catch (e) { log('alert email', String(e?.message || e)); }
  };
  const tag = link => link.livemode ? '' : '[TEST] ';
  const modeFor = link => link.livemode ? 'live' : 'test';

  // Marks a link done once Stripe says the client finished. Safe to call again.
  const settle = async (link, sessionId) => {
    if (link.completed_at) return link;
    const mode = modeFor(link), s = await stripe(mode, 'GET', 'checkout/sessions/' + encodeURIComponent(sessionId) + '?expand[]=subscription');
    if (s.metadata?.source !== 'client_billing' || s.metadata.link !== link.id || s.livemode !== link.livemode) return null;
    if (s.status !== 'complete' || !['paid', 'no_payment_required'].includes(s.payment_status)) return null;
    const customer = typeof s.customer === 'string' ? s.customer : s.customer?.id || null, sub = s.subscription && typeof s.subscription === 'object' ? s.subscription : null;
    const today = dayHere(now()), email = clip(s.customer_details?.email, 320) || null;
    if (link.livemode) {
      const b = await db.billing(link.profile_key);
      await db.saveBilling(link.profile_key, { pay_method: 'stripe_card', ...(customer ? { stripe_customer_id: customer } : {}), ...(email && !b?.email ? { email } : {}),
        ...(link.setup_cents && !b?.setup_paid_on ? { setup_paid_on: today } : {}), ...(link.monthly_cents ? { autopay: 'active', monthly_starts: b?.monthly_starts || link.starts_on || today } : {}) });
      // A one-time payment has no Stripe invoice, so it is written down here. Everything else comes from invoice.paid.
      if (!link.monthly_cents) await db.pay({ profile_key: link.profile_key, payer: link.bill_to, amount_cents: Number(s.amount_total), paid_on: today, what: 'one_time', method: 'stripe', stripe_ref: s.id + ':once' });
    }
    const done = await db.patch(link.id, { status: 'done', completed_at: new Date(now()).toISOString(), stripe_session_id: s.id, stripe_customer_id: customer, ...(link.monthly_cents ? { stripe_subscription_id: sub?.id || (typeof s.subscription === 'string' ? s.subscription : null), subscription_status: sub?.status || 'active' } : {}) });
    const first = firstMonth(link, now());
    await alertTeam(link.id + '-done', tag(link) + link.bill_to + (link.monthly_cents ? ' set up auto-pay' : ' paid'), [(Number(s.amount_total) ? 'Paid today: ' + usd(Number(s.amount_total)) + '.' : 'Nothing was charged today.') + (first ? ' Monthly: ' + usd(link.monthly_cents) + (first.today ? ', starting today.' : ', starting ' + dayText(first.day) + '.') : '')]);
    return done;
  };

  // The link a Stripe subscription belongs to, also before the sign-up itself has been recorded.
  const linkOfSubscription = async (mode, subId) => {
    const known = await db.bySubscription(subId); if (known) return known.livemode === (mode === 'live') ? known : null;
    const s = await stripe(mode, 'GET', 'subscriptions/' + encodeURIComponent(subId));
    if (s.metadata?.source !== 'client_billing' || !/^[a-f0-9-]{36}$/.test(s.metadata.link || '')) return null;
    const link = await db.byId(s.metadata.link); return link && link.livemode === (mode === 'live') ? link : null;
  };
  const invoicePaid = async (mode, id) => {
    const i = await stripe(mode, 'GET', 'invoices/' + encodeURIComponent(id));
    const raw = i.subscription || i.parent?.subscription_details?.subscription, sub = typeof raw === 'string' ? raw : raw?.id, paid = Number(i.amount_paid) || 0;
    if (!sub || i.status !== 'paid' || !paid) return;
    const link = await linkOfSubscription(mode, sub); if (!link || !link.livemode) return;
    const once = i.billing_reason === 'subscription_create' ? Math.min(link.setup_cents, paid) : 0, monthly = paid - once;
    const base = { profile_key: link.profile_key, payer: link.bill_to, paid_on: dayHere((i.status_transitions?.paid_at || i.created) * 1000), method: 'stripe' };
    if (once) await db.pay({ ...base, amount_cents: once, what: 'one_time', stripe_ref: i.id + ':once' });
    if (monthly > 0) await db.pay({ ...base, amount_cents: monthly, what: 'monthly', for_month: dayHere(i.created * 1000).slice(0, 7) + '-01', stripe_ref: i.id + ':monthly' });
  };
  const followSubscription = async (mode, subId) => {
    const link = await db.bySubscription(subId); if (!link || link.livemode !== (mode === 'live')) return;
    const s = await stripe(mode, 'GET', 'subscriptions/' + encodeURIComponent(subId));
    if (s.status === link.subscription_status) return;
    if (s.status === 'canceled' && link.livemode) await db.saveBilling(link.profile_key, { autopay: 'cancelled' });
    await db.patch(link.id, { subscription_status: s.status });
    if (s.status === 'canceled') await alertTeam(link.id + '-canceled', tag(link) + link.bill_to + ': auto-pay has stopped', ['Their monthly payment of ' + usd(link.monthly_cents) + ' was cancelled in Stripe.']);
    else if (['past_due', 'unpaid'].includes(s.status)) await alertTeam(link.id + '-' + s.status + '-' + dayHere(now()), tag(link) + link.bill_to + ': the card did not go through', ['Stripe could not charge ' + usd(link.monthly_cents) + '. Stripe tries again by itself. You may want to call them.']);
  };
  // Closes a link's open Stripe page. False when the client had already finished paying on it.
  const closeSession = async link => {
    if (!link.stripe_session_id) return true;
    const s = await stripe(modeFor(link), 'GET', 'checkout/sessions/' + encodeURIComponent(link.stripe_session_id));
    if (s.status === 'complete') { await settle(link, s.id); return false; }
    if (s.status === 'open') await stripe(modeFor(link), 'POST', 'checkout/sessions/' + encodeURIComponent(s.id) + '/expire', {});
    return true;
  };
  const publicView = link => { const f = firstMonth(link, now()); return { mode: modeFor(link), status: link.status, bill_to: link.bill_to, setup: link.setup_cents, monthly: link.monthly_cents, today: link.setup_cents + (f?.today ? link.monthly_cents : 0), first_day: f ? (link.completed_at && link.starts_on) || f.day : null }; };

  return async req => {
    const url = new URL(req.url), origin = req.headers.get('origin') || '';
    const answer = (status, value) => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', Vary: 'Origin', ...(modeOf(origin) ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' } : {}) } });
    if (req.method === 'OPTIONS') return answer(200, {});
    if (req.method !== 'POST') return answer(405, { error: 'Method not allowed' });
    const raw = await req.text(); if (raw.length > 400000) return answer(413, { error: 'Too large' });
    let b; try { b = JSON.parse(raw); } catch { return answer(400, { error: 'Invalid JSON' }); }

    if (url.searchParams.has('hook')) {
      const mode = b?.livemode === true ? 'live' : 'test', o = b?.data?.object || {};
      if (!keyFor(mode) || !EVENTS.includes(b?.type)) return answer(200, { ok: true });
      try {
        if (b.type === 'checkout.session.completed') {
          const id = o.metadata?.source === 'client_billing' ? String(o.metadata.link || '') : '';
          const link = /^[a-f0-9-]{36}$/.test(id) && SESSION.test(o.id) ? await db.byId(id) : null;
          if (link && link.livemode === (mode === 'live')) await settle(link, o.id);
        } else if (b.type === 'invoice.paid') { if (/^in_[A-Za-z0-9]{6,200}$/.test(o.id)) await invoicePaid(mode, o.id); }
        else if (/^sub_[A-Za-z0-9]{6,200}$/.test(o.id)) await followSubscription(mode, o.id);
        return answer(200, { ok: true });
      } catch (e) { log('hook', b.type, String(e?.message || e)); return answer(500, { error: 'Try again' }); }  // Stripe retries
    }

    const mode = modeOf(origin); if (!mode) return answer(403, { error: 'Origin not allowed' });
    const live = mode === 'live';
    try {
      // ---------- Staff: make or cancel a link ----------
      if (b.action === 'create' || b.action === 'cancel') {
        const token = req.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1], user = token ? await db.staff(token) : null;
        if (!user) return answer(403, { error: 'Only an owner or admin can do this.' });
        if (!keyFor(mode)) return answer(503, { error: 'no_key' });
        if (b.action === 'cancel') {
          const link = /^[a-f0-9-]{36}$/.test(b.id || '') ? await db.byId(b.id) : null;
          if (!link || link.livemode !== live || link.status !== 'open') return answer(404, { error: 'That link is not open any more.' });
          if (!await closeSession(link)) return answer(409, { error: 'They already finished paying with this link.' });
          await db.patch(link.id, { status: 'cancelled' }); return answer(200, { ok: true });
        }
        const setup = Number(b.setup_cents), monthly = Number(b.monthly_cents), okMoney = c => Number.isSafeInteger(c) && (c === 0 || (c >= 50 && c <= 10000000));
        const key = String(b.profile_key || ''), billTo = clip(b.bill_to, 200), starts = b.starts_on ? String(b.starts_on) : null, email = clip(b.email, 320) || null;
        if (!/^[a-z_]+:.{1,180}$/.test(key) || !billTo || !okMoney(setup) || !okMoney(monthly) || !(setup || monthly) || (starts && !isDay(starts)) || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return answer(400, { error: 'Please check the amounts, the date and the email.' });
        if (starts && Date.parse(starts + 'T17:00:00Z') > now() + 700 * 24 * HOUR) return answer(400, { error: 'The first monthly payment can be at most about two years away.' });
        const old = await db.forProfile(key, live);
        if (monthly && old.some(l => l.status === 'done' && l.monthly_cents && l.subscription_status !== 'canceled')) return answer(409, { error: 'They are already on auto-pay. Cancel that in Stripe first, or they would be charged twice.' });
        // Checks the key really works before a link is handed out, so a client never meets a dead page.
        await ensureHook(mode);
        for (const l of old.filter(l => l.status === 'open')) { if (!await closeSession(l)) return answer(409, { error: 'They already finished paying with the last link.' }); await db.patch(l.id, { status: 'cancelled' }); }
        const link = await db.add({ token: crypto.randomUUID().replace(/-/g, ''), profile_key: key, livemode: live, bill_to: billTo, email, setup_cents: setup, monthly_cents: monthly, starts_on: monthly ? starts : null, created_by: user });
        return answer(200, { url: origin + '/pay?k=' + link.token });
      }
      // ---------- The client, holding the link ----------
      const link = TOKEN.test(b.token || '') ? await db.byToken(b.token) : null;
      if (!link || link.livemode !== live) return answer(404, { error: 'Unknown link' });
      if (b.action === 'view') return answer(200, publicView(link));
      if (b.action === 'confirm') {
        if (!link.stripe_session_id || link.status === 'cancelled') return answer(404, { error: 'Not finished yet' });
        const done = await settle(link, link.stripe_session_id); return done ? answer(200, publicView(done)) : answer(404, { error: 'Not finished yet' });
      }
      if (b.action !== 'start') return answer(400, { error: 'Unknown action' });
      if (link.status !== 'open') return answer(409, publicView(link));
      if (!keyFor(mode)) return answer(503, { error: 'Payment is not on yet' });
      // One Stripe page at a time per link, so nobody can sign up twice.
      if (link.stripe_session_id) {
        const s = await stripe(mode, 'GET', 'checkout/sessions/' + encodeURIComponent(link.stripe_session_id));
        if (s.status === 'complete') return answer(409, publicView(await settle(link, s.id) || link));
        if (s.status === 'open' && s.url && s.metadata?.day === dayHere(now())) return answer(200, { url: s.url });
        if (s.status === 'open') await stripe(mode, 'POST', 'checkout/sessions/' + encodeURIComponent(s.id) + '/expire', {});
      }
      const f = firstMonth(link, now()), item = (i, name, cents, monthly) => ({ ['line_items[' + i + '][quantity]']: '1', ['line_items[' + i + '][price_data][currency]']: 'usd', ['line_items[' + i + '][price_data][unit_amount]']: String(cents), ['line_items[' + i + '][price_data][product_data][name]']: name, ...(monthly ? { ['line_items[' + i + '][price_data][recurring][interval]']: 'month' } : {}) });
      const known = live ? (await db.billing(link.profile_key))?.stripe_customer_id : null, back = origin + '/pay?k=' + link.token;
      const today = link.setup_cents + (f?.today ? link.monthly_cents : 0);
      const session = await stripe(mode, 'POST', 'checkout/sessions', {
        mode: f ? 'subscription' : 'payment', 'payment_method_types[0]': 'card',
        ...(f ? item(0, 'AI Gents monthly services', link.monthly_cents, true) : {}), ...(link.setup_cents ? item(f ? 1 : 0, f ? 'AI Gents one-time setup' : 'AI Gents services', link.setup_cents) : {}),
        ...(known ? { customer: known } : { ...(link.email ? { customer_email: link.email } : {}), ...(f ? {} : { customer_creation: 'always' }) }),
        success_url: back + '&done=1', cancel_url: back,
        'metadata[source]': 'client_billing', 'metadata[link]': link.id, 'metadata[day]': dayHere(now()),
        ...(f ? { 'subscription_data[metadata][source]': 'client_billing', 'subscription_data[metadata][link]': link.id, 'subscription_data[description]': clip('AI Gents services for ' + link.bill_to, 300), ...(f.at ? { 'subscription_data[trial_end]': String(f.at) } : {}),
          'custom_text[submit][message]': (today ? usd(today) + ' today. ' : 'No charge today. ') + usd(link.monthly_cents) + (f.today ? ' again every month' : ' every month starting ' + dayText(f.day)) + ' until you cancel. To cancel, email ' + TEAM + ' or call ' + PHONE + '.' } : {}),
      }, 'client-billing-' + link.id + '-' + (link.stripe_session_id || 'first') + '-' + dayHere(now()));
      await db.patch(link.id, { stripe_session_id: session.id });
      return answer(200, { url: session.url });
    } catch (e) { log('client-billing', b.action, String(e?.message || e)); return answer(502, { error: 'Could not reach Stripe. Nothing was charged.' }); }
  };
}
