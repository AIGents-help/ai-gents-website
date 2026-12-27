/* A client's payment link: /pay?k=... Shows what they agreed to, then opens Stripe's own page.
   Card details never touch this site. Server: supabase/functions/client-billing. */
(() => {
  const FN = 'https://apcvfezfmegqqjuonrgl.supabase.co/functions/v1/client-billing', q = new URLSearchParams(location.search), token = q.get('k') || '', box = document.getElementById('pay');
  const usd = c => '$' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 });
  const day = d => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  const el = (t, text, cls) => { const e = document.createElement(t); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
  const show = (...parts) => box.replaceChildren(...parts.filter(Boolean));
  const call = action => fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, token }) }).then(async r => ({ code: r.status, ...(await r.json().catch(() => ({}))) }));
  const test = v => v.mode === 'test' ? el('p', 'Test mode. No real card works here and no money moves.', 'test') : null;
  const facts = rows => { const dl = el('dl'); rows.filter(Boolean).forEach(([k, v]) => { const d = el('div'); d.append(el('dt', k), el('dd', v)); dl.append(d); }); return dl; };
  const monthly = v => v.monthly ? 'Then ' + usd(v.monthly) + ' is charged to the same card every month until you cancel.' : '';

  const done = v => show(test(v), el('h1', v.monthly ? 'You are all set.' : 'Thank you. It is paid.'), el('p', v.monthly ? usd(v.monthly) + ' a month is set up for ' + v.bill_to + (v.first_day ? ', first charged ' + day(v.first_day) : '') + '. There is nothing else to do.' : usd(v.setup) + ' for ' + v.bill_to + '.'), v.monthly ? el('p', 'To cancel or change your card, call or email us.') : null);
  const offer = v => {
    const later = v.monthly && v.today === v.setup;
    const b = el('button', v.today ? 'Continue to payment' : 'Add my card', 'button'), note = el('p', '', 'small'); b.type = 'button'; note.setAttribute('role', 'status');
    b.onclick = async () => {
      const was = b.textContent; b.disabled = true; b.textContent = 'Opening Stripe…';
      const r = await call('start').catch(() => ({}));
      if (r.url) { location.href = r.url; return; }
      if (r.status) { paint(r); return; }
      b.disabled = false; b.textContent = was; note.textContent = 'That did not go through and nothing was charged. Please try again, or call us.';
    };
    show(test(v), el('h1', 'Your AI Gents payment'), el('p', 'For ' + v.bill_to),
      facts([['Due today', usd(v.today)], v.setup && v.monthly && !later ? ['Of which one-time setup', usd(v.setup)] : null, v.monthly ? ['Every month', usd(v.monthly)] : null, v.monthly ? [later ? 'First monthly payment' : 'Monthly payments start', later ? day(v.first_day) : 'Today'] : null]),
      b, note, el('p', [later && !v.today ? 'Nothing is charged today. You enter your card once and ' + usd(v.monthly) + ' is charged on ' + day(v.first_day) + ', then every month until you cancel.' : monthly(v), 'You pay on Stripe\u2019s secure page. AI Gents never sees your card number.'].filter(Boolean).join(' '), 'small'));
  };
  const paint = v => v.status === 'open' ? offer(v) : v.status === 'done' ? done(v) : show(el('h1', 'This link is not in use.'), el('p', 'Nothing was charged. Please ask us for a new one.'));

  (async () => {
    try {
      let v = null;
      if (q.has('done')) for (let i = 0; i < 4 && !v; i++) { const r = await call('confirm'); if (r.code === 200) v = r; else await new Promise(s => setTimeout(s, 1500)); }
      v = v || await call('view');
      paint(v.code === 200 ? v : { status: 'unknown' });
    } catch { show(el('h1', 'This page could not load.'), el('p', 'Nothing was charged. Please refresh, or call us.')); }
  })();
})();
