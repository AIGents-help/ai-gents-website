/* Online Business Mastery: free course giveaway.
   - Site-wide: announcement bar + one-time invite modal (Enterprise pages only).
   - Any [data-obm-form] form posts to the Supabase "subscribe" function, which saves the
     subscriber to the CRM (public.subscribers), emails the course link and syncs to Loops.
   - Course page: soft gate, saved checklist progress, scorecard totals, copy buttons. */
(function () {
  var ENDPOINT = 'https://apcvfezfmegqqjuonrgl.supabase.co/functions/v1/subscribe';
  var COURSE = '/mastery/course';
  var CONSENT = 'Email me the course plus short tips and offers from AI Gents. Unsubscribe anytime.';
  var path = location.pathname.replace(/\.html$/, '');
  var onMastery = path.indexOf('/mastery') === 0;
  var ls = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };
  var hasAccess = function () { return ls.get('obm_access') === '1'; };

  // Remember where the visitor came from (first touch wins for this session).
  var qs = new URLSearchParams(location.search);
  ['utm_source', 'utm_medium', 'utm_campaign'].forEach(function (k) {
    if (qs.get(k)) { try { if (!sessionStorage.getItem(k)) sessionStorage.setItem(k, qs.get(k).slice(0, 120)); } catch (e) {} }
  });
  try { if (!sessionStorage.getItem('obm_ref') && document.referrer && document.referrer.indexOf(location.host) < 0) sessionStorage.setItem('obm_ref', document.referrer.slice(0, 300)); } catch (e) {}
  var ss = function (k) { try { return sessionStorage.getItem(k) || ''; } catch (e) { return ''; } };

  if (qs.get('welcome') === '1') ls.set('obm_access', '1');

  function formHTML(id, opts) {
    opts = opts || {};
    return '<form class="obm-form" data-obm-form novalidate>' +
      (opts.title ? '<h3>' + opts.title + '</h3>' : '') + (opts.sub ? '<p class="sub">' + opts.sub + '</p>' : '') +
      '<div class="row"><label>First name<input type="text" name="first_name" autocomplete="given-name" maxlength="80"></label>' +
      '<label>Email<input type="email" name="email" autocomplete="email" required maxlength="200"></label></div>' +
      (opts.short ? '' : '<div class="row"><label>Business name <small>(optional)</small><input type="text" name="company" autocomplete="organization" maxlength="160"></label>' +
      '<label>Your trade <small>(optional)</small><input type="text" name="trade" placeholder="e.g. plumber, barber" maxlength="80"></label></div>') +
      '<div class="obm-hp" aria-hidden="true"><label>Website<input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>' +
      '<label class="consent"><input type="checkbox" name="consent" required><span>' + CONSENT + '</span></label>' +
      '<button class="button" type="submit">Send me the free course <span aria-hidden="true">→</span></button>' +
      '<p class="status" role="status" aria-live="polite"></p>' +
      '<p class="fine">Free. No credit card. We never sell your email. <a href="/privacy">Privacy</a></p></form>';
  }
  window.obmFormHTML = formHTML;

  function wireForm(form) {
    if (form.dataset.wired) return; form.dataset.wired = '1';
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var status = form.querySelector('.status'), btn = form.querySelector('[type=submit]');
      var f = form.elements;
      status.className = 'status'; status.textContent = '';
      var email = (f.email.value || '').trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { status.className = 'status err'; status.textContent = 'Please enter a valid email address.'; f.email.focus(); return; }
      if (!f.consent.checked) { status.className = 'status err'; status.textContent = 'Please tick the box so we can email you the course.'; return; }
      btn.disabled = true; btn.firstChild.textContent = 'Sending… ';
      fetch(ENDPOINT, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email, first_name: f.first_name.value, company: f.company ? f.company.value : '', trade: f.trade ? f.trade.value : '',
          website: f.website.value, consent_marketing: true, consent_text: CONSENT, lead_magnet: 'online-business-mastery',
          utm_source: ss('utm_source'), utm_medium: ss('utm_medium'), utm_campaign: ss('utm_campaign'), referrer: ss('obm_ref') || document.referrer
        })
      }).then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
        .then(function (res) {
          if (!res.ok || !res.d.success) throw new Error((res.d && res.d.error) || 'Something went wrong.');
          ls.set('obm_access', '1'); ls.set('obm_subscribed', '1');
          if (window.gtag) try { window.gtag('event', 'generate_lead', { method: 'online_business_mastery' }); } catch (e) {}
          status.textContent = 'You’re in! Check your inbox for the link. Opening the course…';
          setTimeout(function () { location.href = COURSE + '?welcome=1'; }, 900);
        })
        .catch(function (e) {
          status.className = 'status err'; status.textContent = e.message + ' You can also email contact@aigents.help.';
          btn.disabled = false; btn.firstChild.textContent = 'Send me the free course ';
        });
    });
  }

  function cover() {
    return '<div class="obm-cover" aria-hidden="true"><span class="ribbon">FREE</span><span class="k">30-day course</span>' +
      '<span class="t">Online Business <em>Mastery</em></span><span class="s">Get found, chosen and called on Google, Siri, Alexa and ChatGPT.</span>' +
      '<span class="rule"></span><span class="b"><img src="/images/logo-white.png" alt="">AI <em>Gents</em></span></div>';
  }
  window.obmCover = cover;

  function init() {
    document.querySelectorAll('[data-obm-cover]').forEach(function (el) { el.outerHTML = cover(); });
    document.querySelectorAll('[data-obm-slot]').forEach(function (el) {
      el.outerHTML = formHTML('slot', { title: el.dataset.title, sub: el.dataset.sub, short: el.hasAttribute('data-short') });
    });
    document.querySelectorAll('form[data-obm-form]').forEach(wireForm);

    var nav = document.querySelector('.nav-links');
    if (nav && !nav.querySelector('.nav-course')) {
      var a = document.createElement('a'); a.className = 'nav-course'; a.href = '/mastery'; a.textContent = 'Course';
      a.setAttribute('aria-label', 'Free course: Online Business Mastery');
      if (onMastery) a.setAttribute('aria-current', 'page');
      nav.insertBefore(a, nav.firstChild);
    }

    if (!onMastery && ls.get('obm_bar_x') !== '1') {
      var bar = document.createElement('div'); bar.className = 'obm-bar'; bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', 'Free course');
      bar.innerHTML = '<strong>Free:</strong> the 30-day Online Business Mastery course for local owners.<a href="/mastery">Get it free →</a><button type="button" aria-label="Hide this message">×</button>';
      bar.querySelector('button').onclick = function () { bar.remove(); ls.set('obm_bar_x', '1'); };
      document.body.insertBefore(bar, document.body.firstChild);
    }

    // One invite per visitor every 14 days, after real interest (scroll or time). Never on the course, contact or account pages.
    var skipModal = onMastery || /^\/(contact|office|privacy|terms)/.test(path) || ls.get('obm_subscribed') === '1' ||
      Date.now() - Number(ls.get('obm_modal_at') || 0) < 14 * 864e5 || !window.HTMLDialogElement;
    if (!skipModal) {
      var shown = false;
      var show = function () {
        if (shown || document.querySelector('dialog[open]')) return; shown = true;
        ls.set('obm_modal_at', String(Date.now()));
        var d = document.createElement('dialog'); d.className = 'obm-modal'; d.setAttribute('aria-labelledby', 'obm-modal-h');
        d.innerHTML = '<div class="in"><div class="art">' + cover() + '</div><div class="copy"><button class="x" type="button" aria-label="Close">×</button>' +
          '<p class="eyebrow" style="margin-bottom:10px">Free for local business owners</p><h2 id="obm-modal-h">Get found, chosen <em>and called.</em></h2>' +
          '<p>Our 30-day Online Business Mastery course: listings on every assistant, reviews, posts, ads and AI tools. Step by step, on your phone.</p>' +
          formHTML('modal', { short: true }) + '<button class="no" type="button">No thanks</button></div></div>';
        document.body.appendChild(d);
        wireForm(d.querySelector('form'));
        d.querySelector('.x').onclick = d.querySelector('.no').onclick = function () { d.close(); };
        d.addEventListener('click', function (e) { if (e.target === d) d.close(); });
        d.showModal();
      };
      var timer = setTimeout(show, 30000);
      var onScroll = function () {
        var h = document.documentElement;
        if ((h.scrollTop + innerHeight) / h.scrollHeight > 0.55) { window.removeEventListener('scroll', onScroll); clearTimeout(timer); setTimeout(show, 400); }
      };
      window.addEventListener('scroll', onScroll, { passive: true });
    }

    if (document.body.hasAttribute('data-obm-course')) course();
  }

  function course() {
    var KEY = 'obm_progress';
    var state = {}; try { state = JSON.parse(ls.get(KEY) || '{}'); } catch (e) {}
    var boxes = document.querySelectorAll('[data-k]');
    var save = function () { ls.set(KEY, JSON.stringify(state)); };
    function refresh() {
      var checks = document.querySelectorAll('ul.checks [data-k]'), done = 0;
      checks.forEach(function (c) { if (c.checked) done++; });
      var pct = checks.length ? Math.round(done / checks.length * 100) : 0;
      var bar = document.querySelector('.course-progress i'); if (bar) bar.style.width = pct + '%';
      var lab = document.querySelector('.course-progress span'); if (lab) lab.textContent = pct + '% complete · ' + done + ' of ' + checks.length + ' steps';
      ['d1', 'd30'].forEach(function (col) {
        var n = document.querySelectorAll('.scorecard input[data-k$="-' + col + '"]:checked').length;
        var t = document.querySelector('[data-total="' + col + '"]'); if (t) t.textContent = n + '/10';
      });
      document.querySelectorAll('.course-module').forEach(function (m) {
        var cs = m.querySelectorAll('ul.checks [data-k]'), all = cs.length && Array.prototype.every.call(cs, function (c) { return c.checked; });
        var link = document.querySelector('.course-nav a[href="#' + m.id + '"]'); if (link) link.classList.toggle('done', !!all);
      });
    }
    boxes.forEach(function (b) {
      b.checked = !!state[b.dataset.k];
      b.addEventListener('change', function () { if (b.checked) state[b.dataset.k] = 1; else delete state[b.dataset.k]; save(); refresh(); });
    });
    refresh();

    document.querySelectorAll('.copybox button').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var text = btn.parentNode.querySelector('p').textContent;
        var done = function () { btn.textContent = 'Copied ✓'; setTimeout(function () { btn.textContent = 'Copy text'; }, 1800); };
        if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, function () {}); else done();
      });
    });
    var pr = document.querySelector('[data-print]'); if (pr) pr.onclick = function () { window.print(); };
    var rs = document.querySelector('[data-reset]'); if (rs) rs.onclick = function () { if (confirm('Clear all your ticks on this device?')) { state = {}; save(); boxes.forEach(function (b) { b.checked = false; }); refresh(); } };

    var links = document.querySelectorAll('.course-nav a');
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (!e.isIntersecting) return;
          links.forEach(function (l) { var on = l.getAttribute('href') === '#' + e.target.id; l.classList.toggle('on', on); if (on && l.scrollIntoView) l.parentNode.scrollTo({ left: l.offsetLeft - l.parentNode.offsetLeft - 20, behavior: 'smooth' }); });
        });
      }, { rootMargin: '-45% 0px -50% 0px' });
      document.querySelectorAll('.course-module').forEach(function (m) { io.observe(m); });
    }

    // Soft gate: the course is free, but we ask for an email once per device.
    if (!hasAccess()) {
      var g = document.createElement('div'); g.className = 'course-gate'; g.setAttribute('role', 'dialog'); g.setAttribute('aria-modal', 'true'); g.setAttribute('aria-label', 'Get free access');
      g.innerHTML = '<div class="box"><p>This course is free. Tell us where to send your copy and the page unlocks right away.</p>' +
        formHTML('gate', { title: 'Unlock Online Business Mastery', sub: 'Free 30-day course for local business owners.' }) + '</div>';
      document.body.appendChild(g); document.body.style.overflow = 'hidden';
      var form = g.querySelector('form'); wireForm(form);
      form.addEventListener('submit', function () {
        var t = setInterval(function () { if (hasAccess()) { clearInterval(t); g.remove(); document.body.style.overflow = ''; } }, 300);
      });
      var first = form.querySelector('input'); if (first) first.focus();
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
