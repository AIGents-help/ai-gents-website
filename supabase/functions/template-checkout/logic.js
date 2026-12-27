// Off the Rack and Tailored: Stripe Checkout, the confirmation emails and the Office record.
// Everything comes in through deps so tests/ can run the whole purchase against a pretend Stripe.
//
// Which Stripe mode is used depends only on where the page is: aigents.help is live, a Vercel preview is test.
// Each mode needs one restricted key; without it the page falls back to an order request and nothing can be charged.
// Nothing in a request or webhook body is trusted for money: the paid session and the subscription are always read
// back from Stripe with our own key.
const LIVE = ['https://aigents.help', 'https://www.aigents.help'];
const PREVIEW = /^https:\/\/ai-gents-website-[a-z0-9-]+-aigentsprojects\.vercel\.app$/;
const TEAM = 'contact@aigents.help', FROM = 'AI Gents <noreply@aigents.help>', PHONE = '(484) 836-5191', OFFICE = 'https://aigents.help/office?view=offtherack';
const ITEMS = { off_the_rack: '0ff7e4ac-0000-4000-8000-000000000099', tailored: '0ff7e4ac-0000-4000-8000-000000000299' };
// Sales tax is added on top by Stripe Tax. Both versions are taxed as business software used online (the Command Center).
const TAX_CODE = 'txcd_10103001';
const NAMES = { off_the_rack: 'Off the Rack', tailored: 'Tailored' };
const TEMPLATES = { auto: 'Auto repair', home: 'Home services', salon: 'Hair salon', lawn: 'Landscaping',
  'stamp-and-pour': 'Concrete (Stamp & Pour)', 'tap-and-flame': 'Plumbing and heating (Tap & Flame)', 'mow-and-mulch': 'Lawn care and landscaping (Mow & Mulch)', 'brake-and-tread': 'Auto repair (Brake & Tread)', 'comb-and-gloss': 'Hair salon (Comb & Gloss)' };
const EVENTS = ['checkout.session.completed', 'checkout.session.async_payment_succeeded', 'customer.subscription.updated', 'customer.subscription.deleted', 'invoice.payment_failed'];

const clip = (v, n) => String(v ?? '').replace(/[\r\n]+/g, ' ').trim().slice(0, n);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const usd = c => '$' + (c % 100 ? (c / 100).toFixed(2) : String(c / 100));
const day = ms => new Date(ms).toLocaleDateString('en-US', { timeZone: 'America/New_York', month: 'long', day: 'numeric', year: 'numeric' });
const modeOf = origin => LIVE.includes(origin) ? 'live' : PREVIEW.test(origin) ? 'test' : '';

export function makeHandler({ env, db, fetchFn = fetch, log = console.error }) {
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

  // The Service menu is the one place prices are set. An entry that is switched off can't be bought.
  const menuPrices = async () => {
    const [rows, sales] = await Promise.all([db.menu(Object.values(ITEMS)), db.sales()]), out = {};
    for (const [plan, id] of Object.entries(ITEMS)) {
      const s = rows.find(x => x.id === id);
      if (!s || s.active === false || !(Number(s.monthly_cents) > 0)) return null;
      // A running promotion (ag_public_promotions) sets both amounts. The monthly price they sign up at is the one that renews.
      const sale = sales?.[id]?.sale;
      out[plan] = sale ? { setup: Number(sale.once) || 0, monthly: Number(sale.monthly) || 0, promotion: String(sale.promotion) } : { setup: Number(s.price_cents) || 0, monthly: Number(s.monthly_cents) };
      if (!(out[plan].monthly > 0)) return null; // nothing to renew: take it as an order request instead
    }
    return out;
  };
  // One Stripe product per version and one price per amount, found again by lookup key.
  const priceId = async (mode, plan, kind, cents) => {
    const lookup = 'aigents_' + plan + '_' + kind + '_' + cents;
    const found = await stripe(mode, 'GET', 'prices?active=true&limit=1&lookup_keys[]=' + lookup);
    if (found.data?.[0]) return found.data[0].id;
    const productId = 'aigents_' + plan;
    try { await stripe(mode, 'GET', 'products/' + productId); }
    catch { await stripe(mode, 'POST', 'products', { id: productId, name: NAMES[plan], tax_code: TAX_CODE, description: 'Ready-made website and Command Center from AI Gents' + (plan === 'tailored' ? ', changed to fit your business' : '') }); }
    return (await stripe(mode, 'POST', 'prices', { product: productId, currency: 'usd', unit_amount: String(cents), tax_behavior: 'exclusive', lookup_key: lookup, nickname: kind === 'setup' ? 'One-time setup' : 'Monthly', ...(kind === 'monthly' ? { 'recurring[interval]': 'month' } : {}) }, lookup)).id;
  };
  // Stripe tells us about sales and cancellations here, also when the buyer closes the page early.
  const hooked = {};
  const ensureHook = async mode => {
    if (hooked[mode]) return;
    const url = env('SUPABASE_URL') + '/functions/v1/template-checkout?hook=1';
    const list = await stripe(mode, 'GET', 'webhook_endpoints?limit=100');
    if (!list.data?.some(w => w.url === url && w.status !== 'disabled')) await stripe(mode, 'POST', 'webhook_endpoints', { url, description: 'AI Gents: Off the Rack sales', ...Object.fromEntries(EVENTS.map((e, i) => ['enabled_events[' + i + ']', e])) });
    hooked[mode] = true;
  };

  const mail = async (id, to, subject, lines) => {
    const r = await fetchFn('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + env('RESEND_API_KEY'), 'Content-Type': 'application/json', 'Idempotency-Key': 'template-' + id },
      body: JSON.stringify({ from: FROM, to: [to], reply_to: TEAM, subject: clip(subject, 200), text: lines.join('\n\n'), html: '<div style="font:16px/1.6 Arial,sans-serif;color:#1a1a1a;max-width:560px">' + lines.map(l => '<p style="margin:0 0 14px">' + esc(l).replace(/\n/g, '<br>').replace(/https:\/\/aigents\.help\S*/g, u => '<a href="' + u + '" style="color:#7a5c1e">' + u + '</a>') + '</p>').join('') + '</div>' }) });
    if (!r.ok) throw new Error('Resend ' + r.status);
  };
  const sendSaleMail = async o => {
    const plan = NAMES[o.plan], tax = o.paid_cents - o.setup_cents - o.monthly_cents, tpl = TEMPLATES[o.template_key] || o.template_key, test = !o.livemode, tag = test ? '[TEST] ' : '';
    await mail(o.id + '-team', TEAM, tag + 'New sale: ' + plan + ', ' + o.business, [
      (test ? 'This is a test order. No money moved and nothing was added to the CRM.\n' : '') + o.business + ' bought ' + plan + '.',
      'Template: ' + tpl + '\nTrade: ' + (o.trade || 'not given') + '\nContact: ' + [o.contact_name, o.email, o.phone].filter(Boolean).join(', ') + '\nPaid today: ' + usd(o.paid_cents) + (tax > 0 ? ', of which ' + usd(tax) + ' is sales tax' : ', no sales tax charged') + '\nThen: ' + usd(o.monthly_cents) + ' a month plus sales tax, charged by Stripe',
      'Nothing is built automatically. What is yours to do:\n1. Ask them for their logo, photos and web address.\n2. Put their details on the template' + (o.plan === 'tailored' ? ' and make the changes they want' : '') + '.\n3. Set up their Command Center and sign-in.\n4. Get their yes and put it online.',
      (test ? 'Sales are listed here: ' : 'They are in the CRM with these steps on their task list: ') + OFFICE]);
    await mail(o.id + '-buyer', test ? TEAM : o.email, tag + 'Your ' + plan + ' order with AI Gents', [
      'Hi ' + (clip(o.contact_name, 60).split(' ')[0] || 'there') + ',',
      'Thank you. We have your order for ' + o.business + '.',
      'What you get: the ' + tpl[0].toLowerCase() + tpl.slice(1) + ' website and its Command Center, with your name, logo, phone number and photos' + (o.plan === 'tailored' ? ', and your colors, wording and pages' : '') + '.',
      'What you paid: ' + usd(o.paid_cents) + ' today (' + [o.setup_cents ? usd(o.setup_cents) + ' setup' : '', usd(o.monthly_cents) + ' for the first month', tax > 0 ? usd(tax) + ' sales tax' : ''].filter(Boolean).join(', ') + '). After that, ' + usd(o.monthly_cents) + ' plus any sales tax is charged to the same card every month until you cancel.',
      'What happens next: we write to ask for your logo, photos and web address. Then we send you your website and Command Center to look at, and nothing goes online until you say yes.',
      ...(o.setup_cents ? ['The setup fee is refundable until we start work.'] : []),
      'To cancel, reply to this email or call ' + PHONE + '. You pay nothing more after the month you already paid for.',
      'AI Gents\n' + PHONE + '\nhttps://aigents.help']);
  };

  // Records a paid session once. Safe to call again: the order is unique per session and each email has its own key.
  const settle = async (mode, id) => {
    const s = await stripe(mode, 'GET', 'checkout/sessions/' + encodeURIComponent(id) + '?expand[]=subscription');
    const m = s.metadata || {};
    if (m.source !== 'off_the_rack' || !ITEMS[m.plan] || !TEMPLATES[m.template] || s.livemode !== (mode === 'live')) return null;
    if (s.status !== 'complete' || s.payment_status !== 'paid') return null;
    const sub = s.subscription && typeof s.subscription === 'object' ? s.subscription : null;
    const out = await db.record({ session_id: s.id, livemode: s.livemode, plan: m.plan, template_key: m.template, business: m.business, trade: m.trade, contact_name: m.name, phone: m.phone,
      email: s.customer_details?.email || s.customer_email || m.email, setup_cents: Number(m.setup_cents) || 0, monthly_cents: Number(m.monthly_cents), paid_cents: Number(s.amount_total) || 0,
      customer: typeof s.customer === 'string' ? s.customer : s.customer?.id, subscription: sub?.id || (typeof s.subscription === 'string' ? s.subscription : ''), subscription_status: sub?.status || 'active', agreed_text: m.agreed, promotion: m.promotion || '' });
    if (!out.order.mailed_at) {
      try { await sendSaleMail(out.order); await db.patch(out.order.id, { mailed_at: new Date().toISOString() }); }
      catch (e) { log('sale email', String(e?.message || e)); }
    }
    return out.order;
  };
  const followSubscription = async (mode, subId) => {
    const o = await db.bySubscription(subId); if (!o || o.livemode !== (mode === 'live')) return;
    const s = await stripe(mode, 'GET', 'subscriptions/' + encodeURIComponent(subId));
    const end = s.status === 'canceled' ? s.ended_at : s.cancel_at || (s.cancel_at_period_end ? s.current_period_end || s.items?.data?.[0]?.current_period_end : null);
    const ends_at = end ? new Date(end * 1000).toISOString() : null;
    if (s.status === o.subscription_status && (ends_at || '') === (o.ends_at ? new Date(o.ends_at).toISOString() : '')) return;
    await db.patch(o.id, { subscription_status: s.status, ends_at });
    const tag = o.livemode ? '' : '[TEST] ', who = o.business + ' (' + NAMES[o.plan] + ')';
    const [subject, text] = s.status === 'canceled' ? [who + ' has ended', 'Their monthly payment has stopped' + (ends_at ? ' as of ' + day(ends_at) : '') + '. Take their website and Command Center offline, and mark the service Stopped on their profile.']
      : ends_at ? [who + ' is cancelling', 'Their last paid day is ' + day(ends_at) + '. Their website and Command Center stay on until then.']
      : ['past_due', 'unpaid'].includes(s.status) ? [who + ': the card did not go through', 'Stripe could not charge their card. Stripe tries again by itself. You may want to call them.']
      : ['active', 'trialing'].includes(s.status) ? [who + ' is paying again', 'Their monthly payment is running.'] : [];
    if (subject) await mail(o.id + '-' + s.status + '-' + (end || 0), TEAM, tag + subject, [text, 'Contact: ' + [o.contact_name, o.email, o.phone].filter(Boolean).join(', '), OFFICE]).catch(e => log('status email', String(e?.message || e)));
  };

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
        if (b.type.startsWith('checkout.session.')) { if (/^cs_[A-Za-z0-9_]{6,200}$/.test(o.id)) await settle(mode, o.id); }
        else { const sub = o.object === 'subscription' ? o.id : o.subscription || o.parent?.subscription_details?.subscription; if (/^sub_[A-Za-z0-9]{6,200}$/.test(sub)) await followSubscription(mode, sub); }
        return answer(200, { ok: true });
      } catch (e) { log('hook', b.type, String(e?.message || e)); return answer(500, { error: 'Try again' }); }  // Stripe retries
    }

    const mode = modeOf(origin); if (!mode) return answer(403, { error: 'Origin not allowed' });
    try {
      if (b.action === 'confirm') {
        const id = String(b.session_id || ''); if (!/^cs_[A-Za-z0-9_]{6,200}$/.test(id) || !keyFor(mode)) return answer(400, { error: 'Unknown order' });
        const o = await settle(mode, id); if (!o) return answer(404, { error: 'Not paid yet' });
        return answer(200, { mode, plan: o.plan, business: o.business, email: o.email, paid: o.paid_cents, monthly: o.monthly_cents });
      }
      const prices = await menuPrices();
      if (b.action === 'status') return answer(200, { mode, ready: !!(prices && keyFor(mode)), ...(prices ? { prices } : {}) });
      if (b.action !== 'start') return answer(400, { error: 'Unknown action' });
      if (!prices || !keyFor(mode)) return answer(503, { error: 'Checkout is not on yet' });
      if (String(b.website || '').trim()) return answer(400, { error: 'Could not start' });
      const plan = ITEMS[b.plan] ? b.plan : '', template = TEMPLATES[b.template] ? b.template : '', p = prices[plan];
      const m = { source: 'off_the_rack', plan, template, business: clip(b.business, 200), trade: clip(b.trade, 160), name: clip(b.name, 120), phone: clip(b.phone, 30), email: clip(b.email, 200).toLowerCase(), agreed: clip(b.agreed, 480), setup_cents: String(p?.setup ?? 0), monthly_cents: String(p?.monthly ?? 0), ...(p?.promotion ? { promotion: p.promotion } : {}) };
      if (!plan || !template || !m.business || !m.name || !m.phone || !m.agreed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m.email)) return answer(400, { error: 'Missing details' });
      if (Number(b.shown?.setup) !== p.setup || Number(b.shown?.monthly) !== p.monthly) return answer(409, { error: 'Price changed', prices });
      const monthly = await priceId(mode, plan, 'monthly', p.monthly), setup = p.setup ? await priceId(mode, plan, 'setup', p.setup) : null;
      await ensureHook(mode).catch(e => log('webhook setup', String(e?.message || e)));
      const session = await stripe(mode, 'POST', 'checkout/sessions', { mode: 'subscription', 'line_items[0][price]': monthly, 'line_items[0][quantity]': '1', ...(setup ? { 'line_items[1][price]': setup, 'line_items[1][quantity]': '1' } : {}),
        customer_email: m.email, 'automatic_tax[enabled]': 'true', billing_address_collection: 'required', success_url: origin + '/templates?order={CHECKOUT_SESSION_ID}', cancel_url: origin + '/templates#order',
        'custom_text[submit][message]': 'Renews at ' + usd(p.monthly) + ' plus sales tax every month until you cancel. To cancel, email ' + TEAM + ' or call ' + PHONE + '.',
        'subscription_data[description]': NAMES[plan] + ' for ' + m.business, ...Object.fromEntries(Object.entries(m).map(([k, v]) => ['metadata[' + k + ']', v])), 'subscription_data[metadata][source]': m.source });
      return answer(200, { url: session.url });
    } catch (e) { log('template-checkout', b.action, String(e?.message || e)); return answer(502, { error: 'Could not reach checkout' }); }
  };
}
