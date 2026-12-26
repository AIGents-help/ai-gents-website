/* Online Business Mastery: free course giveaway.
   - Site-wide: announcement bar + one-time invite modal (Enterprise pages only).
   - Any [data-obm-form] form posts to the Supabase "subscribe" function, which saves the
     subscriber to the CRM (public.subscribers), emails the course link and syncs to Loops.
   - Course page: soft gate, checklist progress (saved on the device, and to the subscriber's CRM record
     via the "course-progress" function when they arrive from their private email link ?t=...),
     scorecard totals, copy buttons, and the completion panel / certificate claim.
   - Certificate page (/mastery/certificate?id=OBM-XXXX-XXXX): public verify + print + LinkedIn. */
(function () {
  var ENDPOINT = 'https://apcvfezfmegqqjuonrgl.supabase.co/functions/v1/subscribe';
  var PROGRESS = 'https://apcvfezfmegqqjuonrgl.supabase.co/functions/v1/course-progress';
  var ACCOUNT = 'https://apcvfezfmegqqjuonrgl.supabase.co/functions/v1/course-account';
  var SB_URL = 'https://apcvfezfmegqqjuonrgl.supabase.co', SB_KEY = 'sb_publishable_zV6w0DBZzfe4oX2OCSYZmg_dp1OvBn0';
  var ACCOUNT_PAGE = '/mastery/account';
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
  // Private progress link from the welcome email: keep the token on this device, then hide it from the address bar.
  if (/^[0-9a-f-]{36}$/i.test(qs.get('t') || '')) {
    ls.set('obm_token', qs.get('t')); ls.set('obm_access', '1'); ls.set('obm_subscribed', '1');
    qs.delete('t'); qs.delete('welcome');
    try { history.replaceState(null, '', location.pathname + (qs.toString() ? '?' + qs : '') + location.hash); } catch (e) {}
  }
  var sbP = null;
  function sb() {
    if (window.agSb) return Promise.resolve(window.agSb);
    if (!sbP) sbP = import('https://esm.sh/@supabase/supabase-js@2.80.0').then(function (m) {
      return window.agSb || (window.agSb = m.createClient(SB_URL, SB_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } }));
    });
    return sbP;
  }
  function session() { return sb().then(function (c) { return c.auth.getSession(); }).then(function (r) { return r.data.session; }).catch(function () { return null; }); }
  // Links a signed-in, email-confirmed account to its course record and stores the progress token on this device.
  function linkAccount(s) {
    return fetch(ACCOUNT, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + s.access_token }, body: JSON.stringify({ action: 'link' }) })
      .then(function (r) { return r.json().then(function (d) { if (!r.ok) throw Object.assign(new Error(d.error || 'Error'), { status: r.status }); return d; }); })
      .then(function (d) { ls.set('obm_token', d.token); ls.set('obm_access', '1'); ls.set('obm_subscribed', '1'); return d; });
  }
  function account_(body) {
    return fetch(ACCOUNT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().then(function (d) { if (!r.ok || !d.success) throw new Error(d.error || 'Something went wrong.'); return d; }); });
  }

  function api(body) {
    return fetch(PROGRESS, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().then(function (d) { if (!r.ok) throw Object.assign(new Error(d.error || 'Error'), { status: r.status }); return d; }); });
  }
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

  function formHTML(id, opts) {
    opts = opts || {};
    return '<form class="obm-form" data-obm-form novalidate>' +
      (opts.title ? '<h3>' + opts.title + '</h3>' : '') + (opts.sub ? '<p class="sub">' + opts.sub + '</p>' : '') +
      '<div class="row"><label>First name<input type="text" name="first_name" autocomplete="given-name" maxlength="80"></label>' +
      '<label>Email<input type="email" name="email" autocomplete="email" required maxlength="200"></label></div>' +
      '<label>Create a password<input type="password" name="password" autocomplete="new-password" required minlength="10" maxlength="72"><span class="hint">At least 10 characters. You&rsquo;ll use it to sign in on any device.</span></label>' +
      '<label>Confirm password<input type="password" name="confirm" autocomplete="new-password" required minlength="10" maxlength="72"></label>' +
      (opts.short ? '' : '<div class="row"><label>Business name <small>(optional)</small><input type="text" name="company" autocomplete="organization" maxlength="160"></label>' +
      '<label>Your trade <small>(optional)</small><input type="text" name="trade" placeholder="e.g. plumber, barber" maxlength="80"></label></div>') +
      '<div class="obm-hp" aria-hidden="true"><label>Website<input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>' +
      '<label class="consent"><input type="checkbox" name="consent" required><span>' + CONSENT + '</span></label>' +
      '<button class="button" type="submit">Create my free account <span aria-hidden="true">→</span></button>' +
      '<p class="status" role="status" aria-live="polite"></p>' +
      '<p class="switch">Already have an account? <a href="' + ACCOUNT_PAGE + '">Sign in</a></p>' +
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
      if ((f.password.value || '').length < 10) { status.className = 'status err'; status.textContent = 'Please choose a password of at least 10 characters.'; f.password.focus(); return; }
      if (f.password.value !== f.confirm.value) { status.className = 'status err'; status.textContent = 'The two passwords don’t match.'; f.confirm.focus(); return; }
      if (!f.consent.checked) { status.className = 'status err'; status.textContent = 'Please tick the box so we can email you the course.'; return; }
      btn.disabled = true; btn.firstChild.textContent = 'Creating your account… ';
      fetch(ACCOUNT, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'signup', password: f.password.value,
          email: email, first_name: f.first_name.value, company: f.company ? f.company.value : '', trade: f.trade ? f.trade.value : '',
          website: f.website.value, consent_marketing: true, consent_text: CONSENT, lead_magnet: 'online-business-mastery',
          utm_source: ss('utm_source'), utm_medium: ss('utm_medium'), utm_campaign: ss('utm_campaign'), referrer: ss('obm_ref') || document.referrer
        })
      }).then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
        .then(function (res) {
          if (!res.ok || !res.d.success) throw new Error((res.d && res.d.error) || 'Something went wrong.');
          ls.set('obm_access', '1'); ls.set('obm_subscribed', '1');
          if (res.d.token) ls.set('obm_token', res.d.token);
          if (window.gtag) try { window.gtag('event', 'generate_lead', { method: 'online_business_mastery' }); } catch (e) {}
          ls.set('obm_pending_email', email);
          status.className = 'status ok'; status.textContent = 'Your account is ready. Check your inbox to confirm your email. Opening the course…';
          setTimeout(function () { location.href = COURSE + '?welcome=1&new=1'; }, 1400);
        })
        .catch(function (e) {
          status.className = 'status err'; status.textContent = e.message + ' You can also email contact@aigents.help.';
          btn.disabled = false; btn.firstChild.textContent = 'Create my free account ';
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
    document.head.appendChild(Object.assign(document.createElement('script'), { src: '/js/password-eye.js' }));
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

    // One invite per visitor every 14 days, after real interest (scroll or time). Never on the course, contact, account or Digital Properties pages.
    var skipModal = onMastery || /^\/(contact|office|privacy|terms|digital-properties|templates)/.test(path) || ls.get('obm_subscribed') === '1' ||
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
    if (document.body.hasAttribute('data-obm-cert')) certificate();
    if (document.body.hasAttribute('data-obm-account')) account();
  }

  function course() {
    var KEY = 'obm_progress';
    var state = {}; try { state = JSON.parse(ls.get(KEY) || '{}'); } catch (e) {}
    var boxes = document.querySelectorAll('[data-k]');
    var token = ls.get('obm_token'), server = null, removed = {}, timer = null;
    var save = function () { ls.set(KEY, JSON.stringify(state)); };
    var syncEl = document.querySelector('[data-sync]');
    function syncLabel(t, cls) { if (syncEl) { syncEl.textContent = t; syncEl.className = 'course-sync ' + (cls || ''); } }
    function push() {
      if (!token) return;
      syncLabel('Saving…');
      api({ action: 'sync', token: token, progress: state, removed: Object.keys(removed) }).then(function (d) {
        removed = {}; server = d; syncLabel('✓ Saved to your account', 'ok'); finish();
        if (d.just_finished) { var f = document.getElementById('finish'); if (f) f.scrollIntoView({ behavior: 'smooth' }); }
      }).catch(function (e) {
        if (e.status === 401) { token = null; ls.set('obm_token', ''); finish(); }
        syncLabel('Saved on this device. We’ll retry when you’re back online.', 'warn');
      });
    }
    var queue = function () { if (!token) return; clearTimeout(timer); timer = setTimeout(push, 1200); };
    function finish() {
      var el = document.getElementById('finish'); if (!el) return;
      var mods = [1, 2, 3, 4, 5, 6, 7].filter(function (m) {
        var cs = document.querySelectorAll('#m' + m + ' ul.checks [data-k]');
        return cs.length && Array.prototype.every.call(cs, function (c) { return c.checked; });
      }).length;
      var h = '<p class="eyebrow">Certificate of completion</p>';
      if (server && server.completed_at) {
        var url = '/mastery/certificate?id=' + encodeURIComponent(server.certificate_id);
        h += '<h2>You finished <em>the course.</em></h2>' +
          (server.certificate_name
            ? '<p>Your certificate is issued to <strong>' + esc(server.certificate_name) + '</strong>. Certificate ID ' + esc(server.certificate_id) + '.</p><p><a class="button" href="' + url + '">View my certificate <span aria-hidden="true">→</span></a> <button type="button" class="linkish" data-rename>Change the name</button></p>'
            : '<p>Add your name the way you want it printed on your certificate.</p>') +
          '<form class="obm-form claim" data-claim' + (server.certificate_name ? ' hidden' : '') + '><div class="row"><label>Name on certificate<input type="text" name="name" maxlength="80" required value="' + esc(server.certificate_name || server.first_name || '') + '"></label></div>' +
          '<button class="button" type="submit">Issue my certificate</button><p class="status" role="status" aria-live="polite"></p></form>';
      } else if (token) {
        h += '<h2>Finish all 7 modules <em>to earn it.</em></h2><p>You’ve completed ' + mods + ' of 7 modules. Tick every step in each module and your certificate unlocks here, with a link you can print or add to LinkedIn.</p>' +
          '<div class="mod-dots">' + [1, 2, 3, 4, 5, 6, 7].map(function (m) { var l = document.querySelector('.course-nav a[href="#m' + m + '"]'); return '<span class="' + (l && l.classList.contains('done') ? 'on' : '') + '">' + m + '</span>'; }).join('') + '</div>';
      } else {
        h += '<h2>Earn your <em>certificate.</em></h2><p>You’ve completed ' + mods + ' of 7 modules on this device. Sign in to save your progress to your account, use it on your phone and computer, and earn your certificate.</p>' +
          (ls.get('obm_pending_email') ? '<p>We sent a confirmation link to <strong>' + esc(ls.get('obm_pending_email')) + '</strong>. Open it, then your progress saves to your account automatically.</p>' : '') +
          '<p><a class="button" href="' + ACCOUNT_PAGE + '">Sign in</a> <a class="linkish" href="' + ACCOUNT_PAGE + '#create">Create a free account</a></p>';
      }
      el.innerHTML = h;
      var claim = el.querySelector('[data-claim]');
      if (claim) claim.onsubmit = function (ev) {
        ev.preventDefault(); var st = claim.querySelector('.status'), b = claim.querySelector('button');
        b.disabled = true; st.className = 'status'; st.textContent = 'Issuing…';
        api({ action: 'claim', token: token, name: claim.elements.name.value }).then(function (d) { server = d; location.href = '/mastery/certificate?id=' + encodeURIComponent(d.certificate_id); })
          .catch(function (e) { st.className = 'status err'; st.textContent = e.message; b.disabled = false; });
      };
      var rn = el.querySelector('[data-rename]'); if (rn) rn.onclick = function () { el.querySelector('[data-claim]').hidden = false; rn.remove(); };
      var rs = el.querySelector('[data-resend]');
      if (rs) rs.onsubmit = function (ev) {
        ev.preventDefault(); var st = rs.querySelector('.status'), em = rs.elements.email.value.trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em)) { st.className = 'status err'; st.textContent = 'Please enter a valid email address.'; return; }
        st.className = 'status'; st.textContent = 'Sending…';
        fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: em, lead_magnet: 'online-business-mastery', consent_marketing: false, website: '' }) })
          .then(function (r) { return r.json(); }).then(function (d) {
            if (d.token) { token = d.token; ls.set('obm_token', token); push(); }
            st.textContent = 'Sent. Check your inbox and open the course from that email.';
          }).catch(function () { st.className = 'status err'; st.textContent = 'Could not send. Email contact@aigents.help.'; });
      };
    }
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
      b.addEventListener('change', function () {
        if (b.checked) { state[b.dataset.k] = 1; delete removed[b.dataset.k]; } else { delete state[b.dataset.k]; removed[b.dataset.k] = 1; }
        save(); refresh(); finish(); queue();
      });
    });
    refresh();
    syncLabel(token ? 'Loading your saved progress…' : 'Your ticks save on this device.', '');
    finish();
    function load() {
      if (!token) return;
      api({ action: 'get', token: token }).then(function (d) {
        server = d; var p = d.progress || {}, extra = false;
        Object.keys(state).forEach(function (k) { if (!p[k]) extra = true; });
        Object.keys(p).forEach(function (k) { state[k] = 1; });
        save(); boxes.forEach(function (b) { b.checked = !!state[b.dataset.k]; }); refresh();
        syncLabel('✓ Saved to your account' + (d.first_name ? ', ' + d.first_name : ''), 'ok'); finish();
        if (extra) push();
      }).catch(function (e) {
        if (e.status === 401) { token = null; ls.set('obm_token', ''); syncLabel('Your ticks save on this device.', ''); finish(); }
        else syncLabel('Saved on this device. Could not reach your account just now.', 'warn');
      });
    }
    load();

    // Account line under the progress bar; a signed-in, confirmed account brings its saved progress to this device.
    var acct = document.querySelector('[data-account]');
    session().then(function (s) {
      if (!acct) acct = { set innerHTML(v) {} };
      if (!s) {
        acct.innerHTML = ls.get('obm_pending_email') && qs.get('new') === '1'
          ? 'Check your inbox to confirm your email. Then <a href="' + ACCOUNT_PAGE + '">sign in</a> on any device.'
          : '<a href="' + ACCOUNT_PAGE + '">Sign in</a> or <a href="' + ACCOUNT_PAGE + '#create">create a free account</a> to save your progress on every device.';
        return;
      }
      acct.innerHTML = 'Signed in as ' + esc(s.user.email) + ' · <button type="button" data-signout>Sign out</button>';
      var so = document.querySelector('[data-signout]');
      if (so) so.onclick = function () { sb().then(function (c) { return c.auth.signOut(); }).then(function () { ls.set('obm_token', ''); location.href = '/mastery'; }); };
      linkAccount(s).then(function (d) {
        ls.set('obm_pending_email', '');
        if (d.token !== token) { token = d.token; load(); }
      }).catch(function (e) {
        if (e.status === 403) acct.innerHTML = 'Signed in as ' + esc(s.user.email) + '. Confirm your email (check your inbox) to save progress to your account.';
      });
    });

    document.querySelectorAll('.copybox button').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var text = btn.parentNode.querySelector('p').textContent;
        var done = function () { btn.textContent = 'Copied ✓'; setTimeout(function () { btn.textContent = 'Copy text'; }, 1800); };
        if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, function () {}); else done();
      });
    });
    var pr = document.querySelector('[data-print]'); if (pr) pr.onclick = function () { window.print(); };
    var rs = document.querySelector('[data-reset]'); if (rs) rs.onclick = function () { if (confirm('Clear all your ticks?')) { Object.keys(state).forEach(function (k) { removed[k] = 1; }); state = {}; save(); boxes.forEach(function (b) { b.checked = false; }); refresh(); finish(); queue(); } };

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

    // Soft gate: the course is free, but we ask visitors to create an account (or sign in) once per device.
    if (!hasAccess()) session().then(function (s) {
      if (s) { ls.set('obm_access', '1'); return; }
      var g = document.createElement('div'); g.className = 'course-gate'; g.setAttribute('role', 'dialog'); g.setAttribute('aria-modal', 'true'); g.setAttribute('aria-label', 'Get free access');
      g.innerHTML = '<div class="box"><p>This course is free. Tell us where to send your copy and the page unlocks right away.</p>' +
        formHTML('gate', { title: 'Unlock Online Business Mastery', sub: 'Free 30-day course for local business owners.' }) + '</div>';
      document.body.appendChild(g); document.body.style.overflow = 'hidden';
      var form = g.querySelector('form'); wireForm(form);
      form.addEventListener('submit', function () {
        var t = setInterval(function () { if (hasAccess()) { clearInterval(t); g.remove(); document.body.style.overflow = ''; } }, 300);
      });
      var first = form.querySelector('input'); if (first) first.focus();
    });
  }

  // Sign in / create account / forgot password page (/mastery/account). Also handles the links in our emails:
  // ?token_hash=…&type=signup (confirm email) and ?token_hash=…&type=recovery (set a new password).
  function account() {
    var box = document.querySelector('[data-acct]'); if (!box) return;
    var next = COURSE;
    var signin = '<form class="obm-form" data-signin novalidate><label>Email<input type="email" name="email" autocomplete="email" required maxlength="200"></label>' +
      '<label>Password<input type="password" name="password" autocomplete="current-password" required maxlength="72"></label>' +
      '<button class="button" type="submit">Sign in <span aria-hidden="true">→</span></button><p class="status" role="status" aria-live="polite"></p>' +
      '<p class="switch"><a href="#forgot" data-tab-link="forgot">Forgot your password?</a></p></form>';
    var forgot = '<form class="obm-form" data-forgot novalidate><p class="sub">Enter your email and we’ll send a link to set a new password.</p><label>Email<input type="email" name="email" autocomplete="email" required maxlength="200"></label>' +
      '<button class="button" type="submit">Email me a link</button><p class="status" role="status" aria-live="polite"></p><p class="switch"><a href="#signin" data-tab-link="signin">Back to sign in</a></p></form>';
    var setpw = '<form class="obm-form" data-setpw novalidate><h3>Set a new password</h3><label>New password<input type="password" name="password" autocomplete="new-password" required minlength="10" maxlength="72"><span class="hint">At least 10 characters.</span></label>' +
      '<label>Confirm password<input type="password" name="confirm" autocomplete="new-password" required minlength="10" maxlength="72"></label><button class="button" type="submit">Save and open the course</button><p class="status" role="status" aria-live="polite"></p></form>';
    box.innerHTML = '<div class="acct-tabs" role="tablist"><button type="button" role="tab" data-tab="signin">Sign in</button><button type="button" role="tab" data-tab="create">Create account</button></div>' +
      '<div class="acct-panel" data-panel="signin">' + signin + '</div><div class="acct-panel" data-panel="create">' + formHTML('acct', { title: 'Create your free account', sub: 'Then the course opens right away.' }) + '</div>' +
      '<div class="acct-panel" data-panel="forgot">' + forgot + '</div><div class="acct-panel" data-panel="setpw">' + setpw + '</div><div class="acct-panel" data-panel="msg"><div class="obm-form"><div class="status" data-msg></div></div></div>';
    var tabs = box.querySelector('.acct-tabs');
    function show(name) {
      box.querySelectorAll('[data-panel]').forEach(function (p) { p.hidden = p.dataset.panel !== name; });
      tabs.hidden = !(name === 'signin' || name === 'create');
      tabs.querySelectorAll('[data-tab]').forEach(function (b) { b.setAttribute('aria-selected', String(b.dataset.tab === name)); });
    }
    function msg(html) { box.querySelector('[data-msg]').innerHTML = html; show('msg'); }
    tabs.querySelectorAll('[data-tab]').forEach(function (b) { b.onclick = function () { show(b.dataset.tab); }; });
    box.querySelectorAll('[data-tab-link]').forEach(function (a) { a.onclick = function (e) { e.preventDefault(); show(a.dataset.tabLink); }; });
    var cf = box.querySelector('[data-panel=create] form'); var sw = cf.querySelector('.switch'); if (sw) sw.remove(); wireForm(cf);
    show(location.hash === '#create' ? 'create' : location.hash === '#forgot' ? 'forgot' : 'signin');
    window.addEventListener('hashchange', function () { var h = location.hash.slice(1); if (h === 'create' || h === 'forgot' || h === 'signin') show(h); });

    function go(s, st) {
      return linkAccount(s).then(function () { ls.set('obm_pending_email', ''); location.href = next; })
        .catch(function (e) {
          var t = e.status === 403 ? 'Please confirm your email first. Check your inbox for the link we sent.' : e.message;
          if (st) { st.className = 'status err'; st.textContent = t; } else msg(esc(t));
        });
    }
    var si = box.querySelector('[data-signin]');
    si.onsubmit = function (ev) {
      ev.preventDefault(); var st = si.querySelector('.status'), b = si.querySelector('[type=submit]');
      var email = si.elements.email.value.trim(), pw = si.elements.password.value;
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || !pw) { st.className = 'status err'; st.textContent = 'Enter your email and password.'; return; }
      b.disabled = true; st.className = 'status'; st.textContent = 'Signing in…';
      sb().then(function (c) { return c.auth.signInWithPassword({ email: email, password: pw }); }).then(function (r) {
        if (r.error) {
          b.disabled = false; st.className = 'status err';
          st.textContent = /confirm/i.test(r.error.message) ? 'Please confirm your email first. Check your inbox for the link we sent.' : 'That email and password don’t match. Try again, or use “Forgot your password?”.';
          return;
        }
        st.textContent = 'Opening your course…'; return go(r.data.session, st).then(function () { b.disabled = false; });
      });
    };
    var fg = box.querySelector('[data-forgot]');
    fg.onsubmit = function (ev) {
      ev.preventDefault(); var st = fg.querySelector('.status'), email = fg.elements.email.value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { st.className = 'status err'; st.textContent = 'Please enter a valid email address.'; return; }
      st.className = 'status'; st.textContent = 'Sending…';
      account_({ action: 'reset', email: email }).then(function () { st.className = 'status ok'; st.textContent = 'If that email has a course account, a link to set a new password is on its way.'; })
        .catch(function (e) { st.className = 'status err'; st.textContent = e.message; });
    };
    var sp = box.querySelector('[data-setpw]');
    sp.onsubmit = function (ev) {
      ev.preventDefault(); var st = sp.querySelector('.status'), a = sp.elements.password.value, c2 = sp.elements.confirm.value;
      if (a.length < 10 || a !== c2) { st.className = 'status err'; st.textContent = 'Passwords must match and be at least 10 characters.'; return; }
      st.className = 'status'; st.textContent = 'Saving…';
      sb().then(function (c) { return c.auth.updateUser({ password: a }).then(function (r) { if (r.error) throw r.error; return c.auth.getSession(); }); })
        .then(function (r) { return go(r.data.session, st); })
        .catch(function (e) { st.className = 'status err'; st.textContent = e.message || 'Could not save. Try again.'; });
    };

    var th = qs.get('token_hash'), type = qs.get('type');
    if (th && (type === 'signup' || type === 'recovery')) {
      try { history.replaceState(null, '', location.pathname); } catch (e) {}
      msg('Checking your link…');
      sb().then(function (c) {
        return c.auth.verifyOtp({ token_hash: th, type: type }).then(function (r) {
          if (r.error || !r.data.session) { msg('This link has expired or was already used. <a href="#signin" data-again>Sign in</a>, or use “Forgot your password?” to get a new link.'); var ag = box.querySelector('[data-again]'); if (ag) ag.onclick = function (e) { e.preventDefault(); show('signin'); }; return; }
          // Sign out any other session on this account, so only the inbox owner stays signed in.
          return c.auth.signOut({ scope: 'others' }).catch(function () {}).then(function () {
            if (type === 'recovery') { show('setpw'); return; }
            msg('Email confirmed. Opening your course…'); return go(r.data.session);
          });
        });
      });
      return;
    }
    session().then(function (s) {
      if (!s) return;
      msg('<p>You’re signed in as <strong>' + esc(s.user.email) + '</strong>.</p><p><a class="button" href="' + next + '">Open the course</a> <button type="button" class="linkish" data-out>Sign out</button></p>');
      box.querySelector('[data-out]').onclick = function () { sb().then(function (c) { return c.auth.signOut(); }).then(function () { ls.set('obm_token', ''); location.reload(); }); };
    });
  }

  function certificate() {
    var box = document.querySelector('[data-cert]'), id = (qs.get('id') || '').toUpperCase();
    if (!box) return;
    if (!/^OBM-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(id)) { box.innerHTML = '<p class="cert-msg">No certificate ID in this link.</p>'; return; }
    api({ action: 'verify', cert: id }).then(function (d) {
      var dt = new Date(d.completed_at), date = dt.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
      var url = 'https://aigents.help/mastery/certificate?id=' + encodeURIComponent(d.certificate_id);
      var li = 'https://www.linkedin.com/profile/add?startTask=CERTIFICATION_NAME&name=' + encodeURIComponent('Online Business Mastery') + '&organizationName=' + encodeURIComponent('AI Gents') +
        '&issueYear=' + dt.getFullYear() + '&issueMonth=' + (dt.getMonth() + 1) + '&certUrl=' + encodeURIComponent(url) + '&certId=' + encodeURIComponent(d.certificate_id);
      document.title = d.name + ' — Online Business Mastery certificate | AI Gents';
      box.innerHTML = '<div class="cert"><div class="cert-in"><img src="/images/logo-dark.png" alt="" class="cert-logo"><p class="cert-k">Certificate of completion</p>' +
        '<p class="cert-pre">This certifies that</p><h1 class="cert-name">' + esc(d.name) + '</h1>' +
        '<p class="cert-pre">has completed all seven modules of</p><h2 class="cert-course">Online Business <em>Mastery</em></h2>' +
        '<p class="cert-desc">Listings on every assistant · Reviews · Website · Posts · Local ads · AI back office · Measurement</p>' +
        '<div class="cert-foot"><div><span class="sig">Tony &amp; Soni</span><small>AI Gents</small></div><div><span>' + esc(date) + '</span><small>Date completed</small></div><div><span>' + esc(d.certificate_id) + '</span><small>Certificate ID</small></div></div></div></div>' +
        '<div class="cert-actions"><button class="button" type="button" data-print>Print or save as PDF</button><a class="button alt" href="' + li + '" target="_blank" rel="noopener">Add to LinkedIn</a>' +
        '<button class="button alt" type="button" data-copy>Copy link</button></div><p class="cert-verify">Verify this certificate any time at ' + esc(url.replace('https://', '')) + '</p>';
      box.querySelector('[data-print]').onclick = function () { window.print(); };
      var cp = box.querySelector('[data-copy]'); cp.onclick = function () { if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { cp.textContent = 'Copied ✓'; }); };
    }).catch(function () { box.innerHTML = '<p class="cert-msg">We couldn’t find certificate ' + esc(id) + '. Check the link, or email contact@aigents.help.</p>'; });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
