/* Off the Rack order form. Payment happens on Stripe's own page (supabase/functions/template-checkout).
   Where checkout isn't switched on, the same form sends an order request instead and nothing is charged. */
(() => {
  const FN = 'https://apcvfezfmegqqjuonrgl.supabase.co/functions/v1/';
  const KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFwY3ZmZXpmbWVncXFqdW9ucmdsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODAzNDI5MDksImV4cCI6MjA5NTkxODkwOX0.3p2hvVCTERknQwgh6F3s98St0uNPDVtojH8XVBz2POc';
  const form = document.getElementById('order-form');
  const status = form.querySelector('.form-status'), button = form.querySelector('button[type=submit]'), mode = form.querySelector('.otr-mode');
  const NAMES = { off_the_rack: 'Off the Rack', tailored: 'Tailored' };
  let prices = { off_the_rack: { setup: 0, monthly: 9900 }, tailored: { setup: 29900, monthly: 9900 } };
  let checkout = '';                       // '', 'test' or 'live'
  const usd = c => '$' + (c % 100 ? (c / 100).toFixed(2) : String(c / 100));
  const val = n => String(form.elements[n].value || '').trim();
  const say = (text, bad) => { status.textContent = text; status.classList.toggle('err', !!bad); };
  const call = (name, body) => fetch(FN + name, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: KEY }, body: JSON.stringify(body) })
    .then(async r => { const d = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(d.error || 'Failed'), { data: d }); return d; });
  const agreement = () => { const p = prices[val('plan')]; return 'I agree to pay ' + (p.setup ? usd(p.setup + p.monthly) + ' plus sales tax today, then ' : '') + usd(p.monthly) + ' plus sales tax every month until I cancel.'; };

  const paint = () => {
    const p = prices[val('plan')];
    document.getElementById('order-today').textContent = checkout ? 'Today: ' + usd(p.setup + p.monthly) + ' plus sales tax' + (p.setup ? ' (' + usd(p.setup) + ' setup and ' + usd(p.monthly) + ' for the first month)' : ' for the first month') : (p.setup ? usd(p.setup) + ' setup, then ' : '') + usd(p.monthly) + ' a month, plus sales tax';
    document.getElementById('order-later').textContent = checkout ? 'Then ' + usd(p.monthly) + ' plus sales tax every month. It renews by itself on the same card until you cancel.' : 'Nothing is charged now. We write back to you first.';
    document.getElementById('order-refund').hidden = !p.setup;
    document.getElementById('order-cancel').hidden = !checkout;
    document.getElementById('order-agree').textContent = checkout ? agreement() : 'AI Gents may contact me about this order.';
    button.textContent = checkout ? 'Continue to payment' : 'Send my order request';
    document.getElementById('order-how').innerHTML = (checkout ? 'You pay on Stripe\u2019s secure page. AI Gents never sees your card number. ' : '') + 'See our <a href="/terms">terms</a> and <a href="/privacy">privacy policy</a>.';
    mode.hidden = checkout !== 'test';
    mode.textContent = 'Test mode. No real card works here and no money moves.';
  };
  form.querySelectorAll('[name=plan]').forEach(r => r.addEventListener('change', paint));
  document.querySelectorAll('[data-plan]').forEach(a => a.addEventListener('click', () => { form.elements.plan.value = a.dataset.plan; paint(); }));
  paint();
  // The prices on the page come from js/promotions.js. When a promotion starts or ends while the page is open, this form follows.
  const IDS = { off_the_rack: '0ff7e4ac-0000-4000-8000-000000000099', tailored: '0ff7e4ac-0000-4000-8000-000000000299' };
  let pagePrices = false;
  addEventListener('aigents:prices', e => {
    const next = {};
    for (const [plan, id] of Object.entries(IDS)) { const s = e.detail[id], now = s && (s.sale || s); if (!now) return; next[plan] = { setup: now.once || 0, monthly: now.monthly || 0 }; }
    prices = next; pagePrices = true; paint();
  });
  call('template-checkout', { action: 'status' }).then(d => { if (d.prices && !pagePrices) prices = d.prices; checkout = d.ready ? d.mode : ''; paint(); }).catch(() => {});

  form.addEventListener('submit', async event => {
    event.preventDefault(); say('');
    if (!form.reportValidity()) return;
    const was = button.textContent; button.disabled = true; button.textContent = checkout ? 'Opening payment…' : 'Sending…';
    const p = prices[val('plan')], template = form.elements.template.selectedOptions[0].textContent;
    try {
      if (checkout) {
        const d = await call('template-checkout', { action: 'start', plan: val('plan'), template: val('template'), business: val('business'), trade: val('trade'), name: val('name'), phone: val('phone'), email: val('email'), website: val('website'), agreed: agreement(), shown: p });
        location.href = d.url; return;
      }
      const message = ['[Order request] ' + NAMES[val('plan')], '[Template] ' + template, '[Trade] ' + val('trade'), '[Phone] ' + val('phone'), '[Price shown] ' + (p.setup ? usd(p.setup) + ' setup, then ' : '') + usd(p.monthly) + ' a month, plus sales tax'].join('\n');
      await call('submit-inquiry', { first_name: val('name'), last_name: '', email: val('email'), company: val('business'), role: null, industry: val('trade'), message, website: val('website'), source: 'Off the Rack order request' });
      form.reset(); paint(); say('Thank you. We have your request and will write back by email.'); button.disabled = false;
    } catch (error) {
      if (error.data && error.data.prices) { prices = error.data.prices; paint(); say('The price changed since you opened this page. Please check it and try again.', true); }
      else { button.textContent = was; say('That did not go through and nothing was charged. Please try again, or call (484) 836-5191.', true); }
      button.disabled = false;
    }
  });
  // The sample websites link here with their own template already picked.
  const wanted = new URLSearchParams(location.search).get('template');
  if ([...form.elements.template.options].some(o => o.value && o.value === wanted)) form.elements.template.value = wanted;

  // Coming back with the browser's Back button from Stripe.
  addEventListener('pageshow', () => { button.disabled = false; paint(); });

  // Back from Stripe after paying.
  const q = new URLSearchParams(location.search), session = q.get('order'), box = document.getElementById('bought');
  if (session && /^cs_[A-Za-z0-9_]+$/.test(session)) {
    const show = (title, lines) => { box.replaceChildren(...[['h2', title], ...lines.map(l => ['p', l])].map(([t, x]) => { const el = document.createElement(t); el.textContent = x; return el; })); box.hidden = false; box.focus(); };
    show('Checking your payment…', []);
    call('template-checkout', { action: 'confirm', session_id: session }).then(d => {
      show('Thank you. Your order is in.', [
        (d.mode === 'test' ? 'This was a test, so no money moved. ' : '') + NAMES[d.plan] + ' for ' + d.business + '. You paid ' + usd(d.paid) + ' today, and ' + usd(d.monthly) + ' plus any sales tax renews every month until you cancel.',
        'We are emailing ' + (d.mode === 'test' ? 'contact@aigents.help' : d.email) + ' a confirmation. Next, we write to ask for your logo, photos and web address.']);
      history.replaceState(null, '', location.pathname);
    }).catch(() => show('We could not check your payment yet.', ['If you paid, your order is safe. Email contact@aigents.help or call (484) 836-5191 and we will confirm it.']));
  }
})();
