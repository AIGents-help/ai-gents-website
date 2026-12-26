/* AI Scan report as a PDF file. Used by the public report (js/ai-check.js) and The Office (js/office-ai-scan.js).
   window.ScanPdf.download(report, reportUrl) saves the file. jsPDF loads only when someone asks for a PDF. */
(function () {
  'use strict';
  var LIB = '/js/vendor/jspdf-4.2.1.umd.min.js', loading = null;
  function lib() {
    if (window.jspdf) return Promise.resolve(window.jspdf.jsPDF);
    if (!loading) loading = new Promise(function (ok, no) {
      var s = document.createElement('script');
      s.src = LIB; s.onload = function () { ok(window.jspdf.jsPDF); };
      s.onerror = function () { loading = null; s.remove(); no(new Error('PDF tool did not load')); };
      document.head.appendChild(s);
    });
    return loading;
  }
  // The PDF's built-in fonts cover Western characters only.
  function t(v) {
    return String(v == null ? '' : v).replace(/[\u2018\u2019\u201a]/g, "'").replace(/[\u201c\u201d\u201e]/g, '"').replace(/[\u2013\u2014\u2212]/g, '-')
      .replace(/\u2026/g, '...').replace(/[\u2605\u2606]/g, ' stars').replace(/[\u00a0\u2000-\u200b\u202f]/g, ' ').normalize('NFC').replace(/[^\n\x20-\x7e\u00a1-\u00ff]/g, '');
  }
  var LISTINGS = { yelp: 'Yelp (Alexa)', bing: 'Bing Places (ChatGPT, Copilot)', apple: 'Apple Maps (Siri)', facebook: 'Facebook (Meta AI)', bbb: 'BBB', angi: 'Angi', nextdoor: 'Nextdoor' };
  var STATUS = { live: { yes: 'Yes, it named you', partial: 'Sometimes', no: 'No, not named', unknown: 'Unclear' }, check: { yes: 'Listed', partial: 'Partly listed', no: 'Not listed', unknown: 'Unconfirmed' }, maps: { yes: 'Yes, top 3', partial: 'Ranked, not top 3', no: 'Not in the top results', unknown: 'Unclear' } };
  var known = function (v) { return v !== null && v !== undefined; };
  function rated(x) { return [known(x.rating) ? Number(x.rating).toFixed(1) + (x.rating_source && x.rating_source !== 'Google' ? ' on ' + x.rating_source : ' stars') : '', known(x.review_count) ? x.review_count + ' reviews' : ''].filter(Boolean).join(', '); }

  function build(JsPDF, r, url) {
    var d = new JsPDF({ unit: 'pt', format: 'letter' }), W = 612, H = 792, M = 48, w = W - 2 * M, y = 0;
    var INK = [28, 28, 28], SOFT = [95, 95, 95], GOLD = [138, 106, 42], GREEN = [19, 115, 51], RED = [179, 38, 30];
    var b = r.business || {}, sec = r.sections || {}, p = r.presence || {}, g = p.google || {}, site = r.website, qs = r.queries || [];
    function room(h) { if (y + h > H - 56) { d.addPage(); y = 54; } }
    function text(s, o) {
      o = o || {}; var size = o.size || 10.5, x = M + (o.indent || 0);
      d.setFont(o.serif ? 'times' : 'helvetica', o.bold ? 'bold' : 'normal'); d.setFontSize(size);
      d.splitTextToSize(t(s), w - (o.indent || 0) - (o.right || 0)).forEach(function (ln) {
        room(size * 1.4); d.setFont(o.serif ? 'times' : 'helvetica', o.bold ? 'bold' : 'normal'); d.setFontSize(size); d.setTextColor.apply(d, o.color || INK);
        y += size * 1.05; d.text(ln, x, y); y += size * 0.35;
      });
      y += o.after == null ? 3 : o.after;
    }
    function head(s) { room(64); y += 14; text(s, { serif: true, size: 16, after: 2 }); d.setDrawColor(200, 169, 110); d.setLineWidth(0.8); d.line(M, y, W - M, y); y += 7; }
    // A label on the left with its result on the right.
    function row(label, value, color, note) {
      d.setFont('helvetica', 'bold'); d.setFontSize(10);
      var v = d.splitTextToSize(t(value), 170), l; d.setFont('helvetica', 'normal'); l = d.splitTextToSize(t(label), w - 190);
      room(Math.max(v.length, l.length) * 14 + 4); var top = y;
      d.setTextColor.apply(d, INK); l.forEach(function (ln, i) { d.text(ln, M, top + 11 + i * 14); });
      d.setFont('helvetica', 'bold'); d.setTextColor.apply(d, color || SOFT); v.forEach(function (ln, i) { d.text(ln, W - M, top + 11 + i * 14, { align: 'right' }); });
      y = top + Math.max(v.length, l.length) * 14 + 2;
      if (note) text(note, { size: 9, color: SOFT, after: 2 });
      y += 3;
    }
    function check(ok, label, note) { row(label, ok === true ? 'Yes' : ok === false ? 'No' : 'Could not confirm', ok === true ? GREEN : ok === false ? RED : SOFT, note); }

    // Cover band
    d.setFont('times', 'normal'); d.setFontSize(24);
    var name = d.splitTextToSize(t(b.name), w - 130), band = 92 + name.length * 27;
    d.setFillColor(12, 12, 12); d.rect(0, 0, W, band, 'F');
    d.setFont('helvetica', 'bold'); d.setFontSize(9); d.setTextColor(200, 169, 110); d.text('AI GENTS  |  AI VISIBILITY REPORT', M, 38);
    d.setFont('times', 'normal'); d.setFontSize(24); d.setTextColor(245, 244, 240); name.forEach(function (ln, i) { d.text(ln, M, 68 + i * 27); });
    d.setFont('helvetica', 'normal'); d.setFontSize(10); d.setTextColor(195, 198, 207);
    d.text(d.splitTextToSize(t([b.category, [b.city, b.state].filter(Boolean).join(', ')].filter(Boolean).join('  |  ')), w - 130)[0] || '', M, band - 20);
    d.setFont('times', 'normal'); d.setFontSize(46); d.setTextColor(241, 207, 140); d.text(t(r.grade), W - M, 70, { align: 'right' });
    d.setFont('helvetica', 'normal'); d.setFontSize(12); d.setTextColor(195, 198, 207); d.text(t(r.score) + '/100', W - M, 90, { align: 'right' });
    y = band + 16;

    text(r.headline, { size: 12, after: 6 });
    [['AI recommendations', sec.recommendations], ['Listings and reviews', sec.listings], ['Website AI readiness', sec.website]].forEach(function (x) { if (x[1]) row(x[0], x[1].score + ' of ' + x[1].max, INK); });
    text('Scanned ' + new Date(r.generated_at || Date.now()).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) + '. AI answers change over time, so this is a snapshot.', { size: 9, color: SOFT });

    if ((r.assistants || []).length) {
      head('Is AI promoting you?');
      r.assistants.forEach(function (a) {
        var st = (STATUS[a.mode === 'live' && a.key === 'maps' ? 'maps' : a.mode] || STATUS.live)[a.status] || '';
        room(50); row(a.name + (a.mode === 'live' ? ' (live answer)' : ' (listing check)'), st, a.status === 'yes' ? GREEN : a.status === 'no' ? RED : SOFT);
        y -= 3; if ((a.picks || []).length) text('Picks instead: ' + a.picks.map(function (x) { return x.name; }).join(', '), { size: 9.5, after: 1 });
        text(a.why || a.detail, { size: 9.5, color: SOFT, after: 7 });
      });
    }
    if (qs.length) {
      head('The ' + qs.length + ' top customer searches');
      text('You were named in ' + qs.filter(function (q) { return known(q.position); }).length + ' of ' + qs.length + '.', { after: 5 });
      qs.forEach(function (q, i) {
        room(46); row((i + 1) + '. "' + q.query + '"', known(q.position) ? 'You: #' + q.position : 'Not named', known(q.position) ? GREEN : RED);
        y -= 3; if ((q.businesses || []).length) text('AI named: ' + q.businesses.map(function (x) { return x.name + (x.you ? ' (you)' : ''); }).join(', '), { size: 9.5, color: SOFT, after: 6 });
      });
    }
    if ((r.competitors || []).length) {
      head('Who AI recommends instead');
      r.competitors.forEach(function (c) { row(c.name, 'Named ' + c.mentions + (c.mentions === 1 ? ' time' : ' times'), INK, rated(c)); });
      if (r.market_note) text(r.market_note, { size: 9.5, color: SOFT });
    }
    if (p.listings) {
      head('Listings and reviews');
      check(!!g.found, 'Google Business Profile', g.found ? rated(g) : '');
      Object.keys(LISTINGS).forEach(function (k) { check(p.listings[k], LISTINGS[k]); });
      check(p.nap_consistent, 'Same name, address and phone everywhere');
      check(!!p.hours_found, 'Hours visible to AI');
      if (p.ai_summary) { y += 6; room(50); text('What AI says about you today', { bold: true }); text(p.ai_summary, { color: SOFT }); }
    }
    head('Can AI read your website?');
    if (site && site.reachable) {
      var blocked = (site.blocked_bots || []).filter(function (x) { return x !== 'Bingbot'; });
      text(site.url, { color: SOFT, after: 4 });
      check(!blocked.length, 'AI crawlers allowed', blocked.length ? 'Blocked: ' + blocked.join(', ') : '');
      check(!!site.local_schema, 'LocalBusiness schema'); check(!!site.readable_without_js, 'Readable without JavaScript');
      check(!!(site.phone_on_page && site.city_on_page), 'Town and phone on the homepage'); check(!!(site.title && site.meta_description), 'Page title and description');
      check(!!site.https, 'Secure (https)'); check(!!site.sitemap, 'Sitemap'); check(!!site.llms_txt, 'llms.txt (optional)');
    } else text(site ? 'We could not load your website.' : 'We did not find a website for this business.');
    if (r.keyword_stuffing && r.keyword_stuffing.checked) { head('Keyword stuffing'); text(r.keyword_stuffing.summary); }
    if ((r.fixes || []).length) {
      head('Top fixes, in order');
      r.fixes.forEach(function (f, i) { room(44); text((i + 1) + '. ' + f.title, { bold: true, after: 1 }); text(f.why, { indent: 14, color: SOFT, after: 6 }); });
    }
    room(96); y += 12; d.setFillColor(247, 244, 237); d.rect(M, y, w, 76, 'F'); var top = y;
    d.setFont('times', 'normal'); d.setFontSize(15); d.setTextColor.apply(d, INK); d.text("Let's go over it together", M + 14, top + 24);
    d.setFont('helvetica', 'normal'); d.setFontSize(10); d.text('We will walk through your results and a plan with you. No obligation.', M + 14, top + 42);
    d.setTextColor.apply(d, GOLD); d.setFont('helvetica', 'bold'); d.textWithLink('Set up a time', M + 14, top + 60, { url: 'https://aigents.help/contact?service=scan' });
    d.text('(484) 836-5191   |   contact@aigents.help', M + 100, top + 60);

    var n = d.getNumberOfPages();
    for (var i = 1; i <= n; i++) {
      d.setPage(i); d.setFont('helvetica', 'normal'); d.setFontSize(8.5); d.setTextColor.apply(d, SOFT);
      if (url) d.textWithLink('View online', M, H - 28, { url: url }); d.text('AI Gents  |  aigents.help  |  (484) 836-5191', W / 2, H - 28, { align: 'center' }); d.text('Page ' + i + ' of ' + n, W - M, H - 28, { align: 'right' });
    }
    d.setProperties({ title: 'AI visibility report: ' + t(b.name), author: 'AI Gents' });
    return d;
  }
  function fileName(r) { return 'AI-Scan-Report-' + (t((r.business || {}).name).replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'business') + '.pdf'; }
  window.ScanPdf = {
    build: function (r, url) { return lib().then(function (J) { return build(J, r, url); }); },
    download: function (r, url) { return this.build(r, url).then(function (d) { d.save(fileName(r)); }); }
  };
})();
