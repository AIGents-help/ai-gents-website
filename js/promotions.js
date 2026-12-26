// Prices and promotions on the public pages. Prices come from the Service menu, sale prices and their timing from
// the Promotions page in The Office, both through one database function. The price typed in the page is only the
// fallback for when that can't be reached.
//   <span data-promo-price="SERVICE_ID.once">$497</span>   a price ("once" or "monthly"); crossed out next to the sale price
//   <span data-promo-note="SERVICE_ID" hidden></span>       "Sale ends Jan 5, 5:00 PM · 7 spots left"
(() => {
  const URL_ = 'https://apcvfezfmegqqjuonrgl.supabase.co/rest/v1/rpc/ag_public_promotions', KEY = 'sb_publishable_zV6w0DBZzfe4oX2OCSYZmg_dp1OvBn0';
  // PREVIEW ONLY: use the practice copy in this browser instead of the database.
  const load = () => location.hostname !== 'aigents.help' ? import('/promo-preview/store.js').then(m => m.publicPrices()) : fetch(URL_, { headers: { apikey: KEY } }).then(r => { if (!r.ok) throw new Error('prices ' + r.status); return r.json(); });
  const usd = c => '$' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 });
  const make = (tag, cls, text) => { const el = document.createElement(tag); if (cls) el.className = cls; if (text) el.textContent = text; return el; };
  const has = v => v !== null && v !== undefined;
  const when = s => new Date(s).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const spots = n => has(n) ? (n === 1 ? '1 spot left' : n + ' spots left') : '';
  const seen = id => { try { return sessionStorage.getItem('promo-closed') === id; } catch { return false; } };
  let timer = 0, ticker = 0, skew = 0, loadedAt = 0;

  const prices = items => {
    document.querySelectorAll('[data-promo-price]').forEach(el => {
      const [id, part] = el.dataset.promoPrice.split('.'), s = items[id]; if (!s || !has(s[part])) return;
      const now = s.sale && has(s.sale[part]) ? s.sale[part] : s[part];
      if (now >= s[part]) { el.textContent = usd(s[part]); return; }
      const was = make('s', 'promo-was'); was.append(make('span', 'sr', 'Regular price '), usd(s[part]));
      const sale = make('span', 'promo-now'); sale.append(make('span', 'sr', 'Sale price '), usd(now));
      el.replaceChildren(was, ' ', sale);
    });
    document.querySelectorAll('[data-promo-note]').forEach(el => {
      const sale = items[el.dataset.promoNote]?.sale;
      const text = sale ? [sale.ends_at ? 'Sale ends ' + when(sale.ends_at) : 'On sale now', spots(sale.spots)].filter(Boolean).join(' · ') : '';
      el.textContent = text; el.hidden = !text;
    });
  };

  const banner = b => {
    clearInterval(ticker); document.querySelector('.promo-bar')?.remove();
    if (!b || seen(b.promotion)) return;
    const bar = make('div', 'promo-bar'); bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', 'Current promotion');
    bar.append(make('strong', '', b.text));
    const more = [b.ends_at && !b.countdown ? 'Ends ' + when(b.ends_at) : '', spots(b.spots)].filter(Boolean).join(' · ');
    if (b.ends_at && b.countdown) {
      const clock = make('span', 'promo-clock'); clock.setAttribute('role', 'timer'); clock.title = 'Ends ' + when(b.ends_at);
      const tick = () => { const s = Math.max(0, Math.floor((new Date(b.ends_at) - Date.now() - skew) / 1000)), d = Math.floor(s / 86400), two = n => String(n).padStart(2, '0');
        clock.textContent = 'Ends in ' + (d ? d + (d === 1 ? ' day ' : ' days ') : '') + two(Math.floor(s / 3600) % 24) + ':' + two(Math.floor(s / 60) % 60) + ':' + two(s % 60); };
      tick(); ticker = setInterval(tick, 1000); bar.append(clock);
    }
    if (more) bar.append(make('span', '', more));
    const close = make('button', 'promo-close', '×'); close.type = 'button'; close.setAttribute('aria-label', 'Hide this promotion');
    close.onclick = () => { try { sessionStorage.setItem('promo-closed', b.promotion); } catch { /* private mode */ } clearInterval(ticker); bar.remove(); };
    bar.append(close); document.body.prepend(bar);
  };

  const refresh = async () => {
    clearTimeout(timer);
    let wait = 5 * 60000;
    try {
      const d = await load(); loadedAt = Date.now(); skew = new Date(d.now) - loadedAt;
      prices(d.items || {}); banner(d.banner);
      dispatchEvent(new CustomEvent('aigents:prices', { detail: d.items || {} }));
      // Look again right when the next promotion starts or ends, and every half hour for the spots left.
      wait = Math.min(30 * 60000, d.next_change ? Math.max(1000, new Date(d.next_change) - new Date(d.now) + 500) : Infinity);
    } catch { /* the prices typed in the page stay */ }
    timer = setTimeout(refresh, wait);
  };
  // A phone that was asleep may have slept through the end of a sale.
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - loadedAt > 60000) refresh(); });
  refresh();
})();
