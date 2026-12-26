/* AI Check: free AI visibility grader (aigents.help/ai-check).
   Starts a scan on the ai-check edge function, polls until it is done, renders the grade and a teaser,
   and unlocks the full report with an email. A report link is ?r=<scan id>. */
(function () {
  'use strict';
  var ENDPOINT = 'https://apcvfezfmegqqjuonrgl.supabase.co/functions/v1/ai-check';
  var form = document.getElementById('aic-form');
  if (!form) return;
  var runBox = document.getElementById('aic-run');
  var reportBox = document.getElementById('aic-report');
  var errBox = form.querySelector('.aic-error');
  var hero = document.querySelector('.aic-hero');
  var scanId = null, pollTimer = null, stepTimer = null, startedAt = 0, lastInput = null;

  // On doesaipromoteme.com (the grader's own domain) every link except the grader itself goes to aigents.help.
  if (/(^|\.)doesaipromoteme\.com$/.test(location.hostname)) {
    var toMain = function (root) {
      Array.prototype.forEach.call((root || document).querySelectorAll('a[href]'), function (a) {
        var h = a.getAttribute('href');
        if (/^\/ai-check(\?|#|$)/.test(h)) { a.setAttribute('href', h.replace(/^\/ai-check/, '/')); return; }
        if (/^\/(?!\/)/.test(h)) a.setAttribute('href', 'https://aigents.help' + h);
        else if (/^[a-z-]+\.html/.test(h)) a.setAttribute('href', 'https://aigents.help/' + h);
      });
    };
    toMain();
    new MutationObserver(function () { toMain(document.getElementById('aic-report')); }).observe(document.getElementById('aic-report'), { childList: true });
  }

  var esc = function (v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var ss = function (k) { try { return sessionStorage.getItem(k) || ''; } catch (e) { return ''; } };
  var api = function (body) {
    return fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return { error: 'Something went wrong. Please try again.' }; }); });
  };
  var track = function (name, props) {
    try { if (window.gtag) window.gtag('event', name, props || {}); } catch (e) {}
    try { if (window.va) window.va('event', { name: name, data: props || {} }); } catch (e) {}
  };

  // The homepage scan form passes these along, so nobody types them twice.
  var given = new URLSearchParams(location.search);
  ['business_name', 'city'].forEach(function (k) { if (given.get(k)) form.elements[k].value = given.get(k).slice(0, form.elements[k].maxLength); });
  if (given.get('business_name') && window.innerWidth < 900) window.scrollTo(0, form.getBoundingClientRect().top + window.scrollY - 90);

  // ── start ──
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var f = new FormData(form);
    var input = {
      business_name: String(f.get('business_name') || '').trim(),
      // Business type plus main services, so a niche (e.g. estate planning) is compared with the right competitors.
      category: (function () {
        var kind = String(f.get('category') || '').trim(), svc = String(f.get('services') || '').trim();
        return (svc ? (kind ? kind + ' (' + svc + ')' : svc) : kind).slice(0, 80);
      })(),
      city: String(f.get('city') || '').trim(),
      state: String(f.get('state') || '').trim(),
      website: String(f.get('website') || '').trim(),
      email: String(f.get('email') || '').trim(),
      consent_marketing: f.get('consent') === 'on',
      hp: String(f.get('hp') || '')
    };
    if (!input.business_name || !input.city) return showError('Please add your business name and your town.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(input.email)) return showError('Please add your email so we can send you the report.');
    showError('');
    lastInput = input;
    var btn = form.querySelector('button[type=submit]'); btn.disabled = true;
    api(Object.assign({ action: 'scan', utm_source: ss('utm_source'), utm_medium: ss('utm_medium'), utm_campaign: ss('utm_campaign') }, input))
      .then(function (res) {
        btn.disabled = false;
        if (!res || !res.id) return showError(res && res.error || 'We could not start the check. Please try again.');
        scanId = res.id;
        track('ai_check_start', { category: input.category });
        try { history.replaceState(null, '', location.pathname + '?r=' + scanId); } catch (err) {}
        showRunning(input.business_name);
        poll();
      })
      .catch(function () { btn.disabled = false; showError('We could not reach the AI Check. Check your connection and try again.'); });
  });

  function showError(msg) { errBox.textContent = msg; errBox.hidden = !msg; }

  function showRunning(name) {
    hero.hidden = true; reportBox.hidden = true; runBox.hidden = false;
    document.getElementById('aic-run-name').textContent = name;
    runBox.scrollIntoView({ behavior: 'smooth', block: 'start' });
    startedAt = Date.now();
    var steps = runBox.querySelectorAll('.aic-steps li');
    var at = [0, 8, 35, 70, 105]; // seconds: when each step lights up
    clearInterval(stepTimer);
    stepTimer = setInterval(function () {
      var s = (Date.now() - startedAt) / 1000;
      steps.forEach(function (li, i) {
        var next = at[i + 1] == null ? 1e9 : at[i + 1];
        li.className = s >= next ? 'done' : s >= at[i] ? 'now' : '';
      });
      if (s > 150) document.getElementById('aic-run-note').textContent = 'Still working. AI is doing a lot of searching for this one.';
    }, 500);
  }

  function poll() {
    clearTimeout(pollTimer);
    api({ action: 'status', id: scanId }).then(function (res) {
      if (res.status === 'running' || (!res.status && !res.error)) { pollTimer = setTimeout(poll, 3000); return; }
      clearInterval(stepTimer);
      if (res.status === 'done') {
        track('ai_check_done', { grade: res.report && res.report.grade });
        render(res.report, res.unlocked);
        if (res.unlocked && lastInput && lastInput.email) {
          var n = reportBox.querySelector('.aic-share-note');
          if (n) n.textContent = 'A copy is on its way to ' + lastInput.email + '.';
        }
        return;
      }
      runBox.hidden = true; hero.hidden = false;
      showError(res.error || 'We could not finish this scan. Please try again.');
      try { history.replaceState(null, '', location.pathname); } catch (e) {}
    }).catch(function () { pollTimer = setTimeout(poll, 5000); });
  }

  // ── report ──
  var GRADE_WORDS = { A: 'AI is sending you customers.', B: 'You are in the running.', C: 'AI knows you, but rarely picks you.', D: 'AI mostly sends customers elsewhere.', F: 'AI is not recommending you yet.' };
  var LISTING_NAMES = { yelp: 'Yelp (Alexa)', bing: 'Bing Places (ChatGPT, Copilot)', apple: 'Apple Maps (Siri)', facebook: 'Facebook (Meta AI)', bbb: 'BBB', angi: 'Angi', nextdoor: 'Nextdoor' };

  function bar(label, s) {
    var pct = s && s.max ? Math.round(100 * s.score / s.max) : 0;
    return '<div class="aic-bar"><div class="aic-bar-top"><span>' + esc(label) + '</span><b>' + esc(s ? s.score : 0) + '<small>/' + esc(s ? s.max : 0) + '</small></b></div><div class="aic-bar-track"><i style="width:' + pct + '%"></i></div></div>';
  }

  function srcTag(x) { return x && x.rating_source && x.rating_source !== 'Google' ? ' <small class="aic-src">' + esc(x.rating_source) + '</small>' : ''; }
  function stars(r) { return r == null ? '' : '<span class="aic-stars">' + esc(Number(r).toFixed(1)) + '&#9733;</span>'; }

  function queryCard(q, i) {
    var won = q.position != null;
    var head = '<div class="aic-q-head"><span class="aic-q-num">Q' + (i + 1) + '</span><p class="aic-q-text">&ldquo;' + esc(q.query) + '&rdquo;</p><span class="aic-badge ' + (won ? 'win' : 'miss') + '">' + (won ? 'You: #' + esc(q.position) : 'Not named') + '</span></div>';
    if (q.locked) return '<article class="aic-q locked">' + head + '<div class="aic-q-lock">Unlock to see who AI named</div></article>';
    var list = (q.businesses || []).map(function (b) {
      return '<li class="' + (b.you ? 'you' : '') + '"><span class="n">' + esc(b.name) + (b.you ? ' <em>(you)</em>' : '') + '</span>' +
        (b.rating != null || b.review_count != null ? '<span class="m">' + stars(b.rating) + (b.review_count != null ? ' ' + esc(b.review_count) + ' reviews' : '') + srcTag(b) + '</span>' : '') + '</li>';
    }).join('');
    return '<article class="aic-q">' + head + (list ? '<ol class="aic-q-list">' + list + '</ol>' : '<p class="aic-q-none">AI did not name any specific business for this one.</p>') + '</article>';
  }

  var STATUS = {
    live: { yes: 'Yes, it named you', partial: 'Sometimes', no: 'No, not named', unknown: 'Unclear' },
    check: { yes: 'Listed', partial: 'Partly listed', no: 'Not listed', unknown: 'Unconfirmed' },
    maps: { yes: 'Yes, top 3', partial: 'Ranked, not top 3', no: 'Not in the top results', unknown: 'Unclear' }
  };
  function assistantCard(a) {
    var mode = a.mode === 'live' ? (a.key === 'maps' ? 'Live ranking' : 'Live answer') : 'Listing check';
    var html = '<article class="aic-ai s-' + esc(a.status) + (a.locked ? ' locked' : '') + '"><div class="aic-ai-head"><h4>' + esc(a.name) + '</h4><span class="aic-mode m-' + esc(a.mode) + '">' + mode + '</span></div>' +
      '<p class="aic-ai-status"><i aria-hidden="true"></i>' + esc((STATUS[a.mode === 'live' && a.key === 'maps' ? 'maps' : a.mode] || STATUS.live)[a.status] || '') + '</p><p class="aic-ai-detail">' + esc(a.detail) + '</p>';
    if (a.locked) return html + '<p class="aic-ai-lock">Unlock to see who it picks and why</p></article>';
    if ((a.picks || []).length) {
      html += '<p class="aic-sub">Picks instead</p><ol class="aic-ai-picks">' + a.picks.map(function (p) {
        return '<li><span>' + esc(p.name) + '</span>' + (p.rating != null || p.review_count != null ? '<small>' + stars(p.rating) + (p.review_count != null ? ' ' + esc(p.review_count) : '') + '</small>' : '') + '</li>';
      }).join('') + '</ol>';
    }
    return html + '<p class="aic-sub">Why</p><p class="aic-ai-why">' + esc(a.why) + '</p></article>';
  }

  function check(ok, label, note) {
    var cls = ok === true ? 'ok' : ok === false ? 'no' : 'unk';
    var icon = ok === true ? '&#10003;' : ok === false ? '&#10005;' : '?';
    return '<li class="' + cls + '"><i aria-hidden="true">' + icon + '</i><span>' + label + (note ? '<small>' + note + '</small>' : '') + '</span></li>';
  }

  function render(r, unlocked) {
    if (!r) return;
    hero.hidden = true; runBox.hidden = true; reportBox.hidden = false;
    var b = r.business || {};
    var sec = r.sections || {};
    var html = '';

    html += '<div class="aic-top"><div class="aic-grade g-' + esc(r.grade) + '"><span class="letter">' + esc(r.grade) + '</span><span class="score">' + esc(r.score) + '/100</span></div>' +
      '<div class="aic-top-copy"><p class="eyebrow">AI visibility report</p><h2>' + esc(b.name) + '</h2><p class="aic-meta">' + esc(b.category) + ' &middot; ' + esc([b.city, b.state].filter(Boolean).join(', ')) + '</p>' +
      '<p class="aic-headline">' + esc(r.headline) + '</p><p class="aic-gradeword">' + esc(GRADE_WORDS[r.grade] || '') + '</p></div>' +
      '<div class="aic-bars">' + bar('AI recommendations', sec.recommendations) + bar('Listings & reviews', sec.listings) + bar('Website AI readiness', sec.website) + '</div></div>';

    // Save and share
    var shareUrl = location.origin + location.pathname + '?r=' + encodeURIComponent(scanId || '');
    html += '<div class="aic-share" role="group" aria-label="Save and share this report">' +
      '<button type="button" class="aic-share-btn" data-share="pdf">Download PDF</button>' +
      '<button type="button" class="aic-share-btn" data-share="copy">Copy link</button>' +
      '<button type="button" class="aic-share-btn" data-share="share">Share</button>' +
      '<button type="button" class="aic-share-btn" data-share="email">Email</button>' +
      '<span class="aic-share-note" aria-live="polite"></span></div>';

    // One card per assistant
    if ((r.assistants || []).length) {
      html += '<section class="aic-block"><div class="aic-block-head"><p class="eyebrow">Assistant by assistant</p><h3>Is AI promoting you?</h3><p><b>Live answer</b> means we asked that assistant real customer questions during this scan. <b>Listing check</b> means it has no public way to ask it, so we checked the listing it reads.</p></div>' +
        '<div class="aic-ais">' + r.assistants.map(assistantCard).join('') + '</div></section>';
    }

    // The 6 top customer searches, and where this business ranks on each
    var qs = r.queries || [];
    var ranked = qs.filter(function (q) { return q.position != null; }).length;
    html += '<section class="aic-block"><div class="aic-block-head"><p class="eyebrow">The ' + esc(qs.length) + ' top customer searches</p><h3>How customers look for a ' + esc(b.category) + ' in ' + esc(b.city) + ', and where you rank</h3><p>You were named in <b>' + esc(ranked) + ' of ' + esc(qs.length) + '</b>. Each search was asked live to AI with web search, set to ' + esc(b.city) + '.</p></div>' +
      '<div class="aic-qs">' + qs.map(queryCard).join('') + '</div></section>';

    // Keyword stuffing
    var ks = r.keyword_stuffing;
    if (ks && ks.checked) {
      var ksBody = '';
      if (!ks.locked) {
        var items = '';
        (ks.listing && ks.listing.examples || []).forEach(function (x) { items += check(false, 'Listing: ' + esc(x), ''); });
        (ks.website && ks.website.issues || []).forEach(function (x) { items += check(false, 'Website: ' + esc(x), ''); });
        if (!items) items = check(true, 'No stuffed business names or repeated keywords found', ks.website && ks.website.checked ? '' : 'Website not checked');
        if ((ks.name_variants || []).length > 1) items += check(false, 'Your name appears ' + esc(ks.name_variants.length) + ' ways online', ks.name_variants.map(esc).join(' &middot; '));
        ksBody = '<ul class="aic-checks">' + items + '</ul>';
      }
      html += '<section class="aic-block"><div class="aic-block-head"><p class="eyebrow">Keyword stuffing</p><h3>' + (ks.found ? 'We found keyword stuffing' : 'Keyword stuffing check') + '</h3><p>' + esc(ks.summary) + '</p></div>' + ksBody + '</section>';
    }

    if (!unlocked) {
      var comps = (r.competitors || []).map(function (c) { return esc(c.name); });
      html += '<section class="aic-gate" id="aic-gate"><div class="aic-gate-blur" aria-hidden="true"><div></div><div></div><div></div></div><div class="aic-gate-card">' +
        '<p class="eyebrow">Your full report is ready</p><h3>See who AI picks instead of you' + (r.competitor_count ? ' (' + esc(r.competitor_count) + ' businesses)' : '') + '</h3>' +
        (comps.length ? '<p class="aic-gate-tease">Including ' + comps.slice(0, 2).join(', ') + (r.competitor_count > 2 ? ' and more' : '') + '.</p>' : '') +
        '<ul class="aic-gate-list"><li>Who each assistant picks instead of you, and why</li><li>Every answer AI gave, business by business</li><li>Your Google rating, reviews and missing listings</li><li>Whether AI can read your website</li><li>What AI says about you today</li><li>Your top ' + esc(r.fix_count || 3) + ' fixes, in order</li></ul>' +
        '<form id="aic-unlock" novalidate><div class="aic-row"><label>First name<input name="first_name" maxlength="80" autocomplete="given-name"></label><label>Email<input name="email" type="email" required maxlength="200" autocomplete="email"></label></div>' +
        '<label>Phone <span class="opt">(optional, if you want a call about it)</span><input name="phone" type="tel" maxlength="40" autocomplete="tel"></label>' +
        '<label class="aic-hp" aria-hidden="true">Leave this empty<input name="hp" tabindex="-1" autocomplete="off"></label>' +
        '<label class="aic-consent"><input type="checkbox" name="consent" checked> Email me short tips on getting found by AI. Unsubscribe anytime.</label>' +
        '<button class="button" type="submit">Show my full report <span aria-hidden="true">&rarr;</span></button><p class="aic-error" role="alert" hidden></p>' +
        '<p class="aic-fine">We also email you a copy. No spam, and we never sell your details.</p></form></div></section>';
    } else {
      html += fullSections(r);
    }

    html += '<div class="aic-again"><button type="button" class="text-link" id="aic-again">Check another business</button><span class="aic-fine">Results reflect what AI found on ' + esc(new Date(r.generated_at || Date.now()).toLocaleDateString()) + '. AI answers change over time.</span></div>';
    reportBox.innerHTML = html;
    reportBox.scrollIntoView({ behavior: 'smooth', block: 'start' });

    document.getElementById('aic-again').onclick = function () {
      reportBox.hidden = true; hero.hidden = false; form.reset();
      try { history.replaceState(null, '', location.pathname); } catch (e) {}
      hero.scrollIntoView({ behavior: 'smooth' });
    };
    var uf = document.getElementById('aic-unlock');
    if (uf) uf.addEventListener('submit', unlockSubmit);
    wireShare(r, shareUrl, unlocked);
  }

  function loadPdf() {
    if (window.ScanPdf) return Promise.resolve();
    return new Promise(function (ok, no) { var s = document.createElement('script'); s.src = '/js/scan-pdf.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
  }

  function wireShare(r, url, unlocked) {
    var note = reportBox.querySelector('.aic-share-note');
    var b = r.business || {};
    var title = 'AI visibility report: ' + (b.name || 'my business') + ' scored ' + r.grade + ' (' + r.score + '/100)';
    var say = function (t) { if (note) { note.textContent = t; setTimeout(function () { note.textContent = ''; }, 4000); } };
    // A real PDF file. If the PDF tool can't load, the print window still offers Save as PDF.
    var pdf = function () {
      say('Making your PDF…');
      loadPdf().then(function () { return window.ScanPdf.download(r, 'https://aigents.help/ai-check?r=' + encodeURIComponent(scanId || '')); })
        .then(function () { say('PDF downloaded.'); }, function () { window.print(); });
    };
    // The results email links here with &pdf=1.
    if (unlocked && new URLSearchParams(location.search).get('pdf') === '1') {
      try { history.replaceState(null, '', location.pathname + '?r=' + encodeURIComponent(scanId || '')); } catch (e) {}
      pdf();
    }
    var copy = function () {
      if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(url).then(function () { say('Link copied.'); }, function () { window.prompt('Copy this link:', url); });
      window.prompt('Copy this link:', url);
    };
    Array.prototype.forEach.call(reportBox.querySelectorAll('[data-share]'), function (btn) {
      btn.addEventListener('click', function () {
        var kind = btn.getAttribute('data-share');
        track('ai_check_share', { method: kind, grade: r.grade });
        if (kind === 'pdf') {
          if (!unlocked) { var gate = document.getElementById('aic-gate'); if (gate) gate.scrollIntoView({ behavior: 'smooth' }); say('Unlock the full report first.'); return; }
          pdf(); return;
        }
        if (kind === 'copy') { copy(); return; }
        if (kind === 'email') { location.href = 'mailto:?subject=' + encodeURIComponent(title) + '&body=' + encodeURIComponent(title + '\n\nSee the full report: ' + url); return; }
        if (navigator.share) navigator.share({ title: title, text: title, url: url }).catch(function () {});
        else copy();
      });
    });
  }

  function fullSections(r) {
    var p = r.presence || {};
    var w = r.website;
    var html = '';

    // Competitors
    if ((r.competitors || []).length) {
      html += '<section class="aic-block"><div class="aic-block-head"><p class="eyebrow">Competitors</p><h3>Who AI recommends instead</h3>' + (r.market_note ? '<p>' + esc(r.market_note) + '</p>' : '') + '</div>' +
        '<div class="aic-table-wrap"><table class="aic-table"><thead><tr><th>Business</th><th>Times named</th><th>Best spot</th><th>Rating</th><th>Reviews</th></tr></thead><tbody>' +
        r.competitors.map(function (c) {
          return '<tr><td>' + esc(c.name) + '</td><td>' + esc(c.mentions) + '</td><td>#' + esc(c.best_position) + '</td><td>' + (c.rating != null ? stars(c.rating) + srcTag(c) : '<span class="aic-na">None found</span>') + '</td><td>' + (c.review_count != null ? esc(c.review_count) : '<span class="aic-na">None found</span>') + '</td></tr>';
        }).join('') + '</tbody></table></div></section>';
    }

    // Listings & reviews + What AI says
    var g = p.google || {};
    var listItems = check(g.found ? true : false, 'Google Business Profile', g.found ? [g.rating != null ? Number(g.rating).toFixed(1) + '&#9733;' : '', g.review_count != null ? esc(g.review_count) + ' reviews' : ''].filter(Boolean).join(' &middot; ') : 'Not found by AI');
    Object.keys(LISTING_NAMES).forEach(function (k) {
      var v = p.listings ? p.listings[k] : null;
      listItems += check(v === true ? true : v === false ? false : null, LISTING_NAMES[k], v === true ? '' : v === false ? 'Not found' : 'Could not confirm');
    });
    listItems += check(p.nap_consistent, 'Same name, address and phone everywhere', p.nap_consistent === false ? 'AI found conflicting details' : p.nap_consistent == null ? 'Could not confirm' : '');
    listItems += check(p.hours_found ? true : false, 'Hours visible to AI', '');
    html += '<section class="aic-block aic-two"><div><div class="aic-block-head"><p class="eyebrow">Listings &amp; reviews</p><h3>Where assistants look for you</h3></div><ul class="aic-checks">' + listItems + '</ul></div>' +
      '<div><div class="aic-block-head"><p class="eyebrow">In AI&rsquo;s words</p><h3>What AI says about you today</h3></div><blockquote class="aic-say">' + esc(p.ai_summary || 'AI could not find enough about this business to describe it.') + '</blockquote>' +
      ((p.review_themes || []).length ? '<p class="aic-sub">What customers mention</p><ul class="aic-tags">' + p.review_themes.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' : '') +
      ((p.notable || []).length ? '<p class="aic-sub">Worth knowing</p><ul class="aic-notes">' + p.notable.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' : '') +
      '</div></section>';

    // Website
    var webItems = '';
    if (w && w.reachable) {
      var aiBlocked = (w.blocked_bots || []).filter(function (x) { return x !== 'Bingbot'; });
      webItems += check(aiBlocked.length === 0, 'AI crawlers allowed (ChatGPT, Claude, Perplexity, Gemini)', aiBlocked.length ? 'Blocked: ' + esc(aiBlocked.join(', ')) : '');
      webItems += check(w.local_schema ? true : false, 'LocalBusiness schema', w.local_schema ? '' : w.org_schema ? 'Has basic schema, not LocalBusiness' : 'None found');
      webItems += check(w.readable_without_js, 'Readable without JavaScript', esc(w.words) + ' words of text on the homepage');
      webItems += check(w.phone_on_page && w.city_on_page, 'Town and phone on the homepage', !w.phone_on_page ? 'No phone found' : !w.city_on_page ? 'Town not mentioned' : '');
      webItems += check(Boolean(w.title && w.meta_description), 'Page title and description', !w.title ? 'No title' : !w.meta_description ? 'No meta description' : '');
      webItems += check(w.https, 'Secure (https)', '');
      webItems += check(w.sitemap, 'Sitemap', '');
      webItems += check(w.llms_txt, 'llms.txt (AI guide to your site)', w.llms_txt ? '' : 'Optional, but a quick win');
    }
    html += '<section class="aic-block"><div class="aic-block-head"><p class="eyebrow">Website AI readiness</p><h3>' + (w && w.reachable ? 'Can AI read ' + esc(w.url.replace(/^https?:\/\//, '')) + '?' : 'Your website') + '</h3></div>' +
      (webItems ? '<ul class="aic-checks two-col">' + webItems + '</ul>' : '<p>' + (w ? 'We could not load your website. If AI cannot load it either, it cannot recommend you from it.' : 'We did not find a website for this business. Assistants then rely on whatever other sites say about you.') + '</p>') + '</section>';

    // Fixes
    html += '<section class="aic-block aic-fixes"><div class="aic-block-head"><p class="eyebrow">Your plan</p><h3>Top fixes, in order</h3></div><ol>' +
      (r.fixes || []).map(function (f) {
        return '<li><div><h4>' + esc(f.title) + '</h4><p>' + esc(f.why) + '</p></div><a class="aic-fix-link" href="' + esc(f.url) + '">' + esc(f.service) + ' &rarr;</a></li>';
      }).join('') + '</ol>' +
      '<div class="aic-cta"><div><h3>Want us to fix it for you?</h3><p>Tell us what you saw and we will walk through your report with you. No obligation.</p></div><div class="aic-cta-actions"><a class="button" href="/contact?service=scan&amp;business=' + encodeURIComponent((r.business || {}).name || '') + '&amp;scan=' + encodeURIComponent(scanId || '') + '">Set up a time to go over it <span aria-hidden="true">&#8599;</span></a><a class="text-link" href="tel:+14848365191">Or call (484) 836-5191</a></div></div></section>';
    return html;
  }

  function unlockSubmit(e) {
    e.preventDefault();
    var uf = e.target, f = new FormData(uf), err = uf.querySelector('.aic-error');
    var email = String(f.get('email') || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { err.textContent = 'Please enter a valid email address.'; err.hidden = false; return; }
    var btn = uf.querySelector('button'); btn.disabled = true;
    api({ action: 'unlock', id: scanId, email: email, first_name: String(f.get('first_name') || '').trim(), phone: String(f.get('phone') || '').trim(), consent_marketing: f.get('consent') === 'on', hp: String(f.get('hp') || '') })
      .then(function (res) {
        btn.disabled = false;
        if (!res || !res.report) { err.textContent = (res && res.error) || 'Something went wrong. Please try again.'; err.hidden = false; return; }
        track('ai_check_unlock', { grade: res.report.grade });
        render(res.report, true);
      })
      .catch(function () { btn.disabled = false; err.textContent = 'We could not reach the AI Check. Please try again.'; err.hidden = false; });
  }

  // ── opened from a client's profile in The Office (?office=1): fill in the business, send the report to us ──
  var pre = new URLSearchParams(location.search);
  if (pre.get('office') === '1') {
    [['business', 'business_name'], ['kind', 'category'], ['city', 'city'], ['state', 'state'], ['website', 'website']].forEach(function (x) {
      if (pre.get(x[0])) form.elements[x[1]].value = pre.get(x[0]);
    });
    form.elements.email.value = 'contact@aigents.help';
    form.elements.consent.checked = false;
  }

  // ── open a report link (?r=id) ──
  var rid = new URLSearchParams(location.search).get('r');
  if (rid && /^[0-9a-f-]{36}$/i.test(rid)) {
    scanId = rid;
    api({ action: 'status', id: rid }).then(function (res) {
      if (res.status === 'done') render(res.report, res.unlocked);
      else if (res.status === 'running') { showRunning('your business'); poll(); }
    }).catch(function () {});
  }
})();
