/* Motion layer for the Gentleman theme (css/motion.css).
   Scroll reveals, word-by-word headlines, hero parallax, and the pinned Field to Flow story.
   Respects prefers-reduced-motion and leaves content visible if anything fails. */
(function () {
  var root = document.documentElement;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!('IntersectionObserver' in window)) return;
  root.classList.add('m-ready');

  // 1. Split headlines into words that rise in, one after another.
  function split(el) {
    var i = 0;
    (function walk(node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (n) {
        if (n.nodeType === 3) {
          var parts = n.textContent.split(/(\s+)/);
          var frag = document.createDocumentFragment();
          parts.forEach(function (p) {
            if (!p) return;
            if (/^\s+$/.test(p)) { frag.appendChild(document.createTextNode(p)); return; }
            var w = document.createElement('span'); w.className = 'm-word';
            var s = document.createElement('span'); s.textContent = p; s.style.setProperty('--w', i++);
            w.appendChild(s); frag.appendChild(w);
          });
          n.parentNode.replaceChild(frag, n);
        } else if (n.nodeType === 1 && n.tagName !== 'BR') { walk(n); }
      });
    })(el);
    el.classList.add('m-split');
    if (!el.hasAttribute('aria-label')) el.setAttribute('aria-label', el.textContent.replace(/\s+/g, ' ').trim());
  }
  document.querySelectorAll('main h1, main section > .wrap > h2, main section > .wrap > header > h2, main .m-story h2, main .hero-h, main .point-of-view h2, main .industrial-banner h2').forEach(split);

  // 2. Tag the things that should reveal on scroll (no markup changes needed).
  document.querySelectorAll('main .eyebrow').forEach(function (e) { e.classList.add('m-rule'); });
  var revealSel = [
    'main .problem-hero .eyebrow', 'main .problem-hero .lede', 'main .gent-hero-cta', 'main .picker', 'main .picker-more',
    'main .section > .wrap > .eyebrow', 'main .section > .wrap > .section-lede', 'main .section-lede',
    'main .platform-preview', 'main .hero-copy > *:not(.hero-h)', 'main .industrial-banner-inner > *',
    'main .platform-principles span', 'main .ownership-note', 'main .after-cards', 'main .point-layout > div',
    'main .m-story-visual', 'main .faq details', 'main .page-head > .wrap > *:not(h1)', 'main .page-head.wrap > *:not(h1)',
    'main header.hero .wrap > *:not(h1)', 'main section > .wrap > *:not(h2):not(.cards):not(.portfolio-grid):not(.grid3):not(.m-story-sticky)'
  ].join(',');
  document.querySelectorAll(revealSel).forEach(function (e) { e.setAttribute('data-reveal', ''); });
  // Card grids stagger left to right.
  document.querySelectorAll('main .cards, main .portfolio-grid, main .grid3').forEach(function (g) {
    Array.prototype.forEach.call(g.children, function (c, k) { c.setAttribute('data-reveal', ''); c.style.setProperty('--d', (k * 0.12) + 's'); });
  });
  document.querySelectorAll('main .platform-principles span').forEach(function (s, k) { s.style.setProperty('--d', (k * 0.1) + 's'); });

  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); } });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0 });
  document.querySelectorAll('[data-reveal], .m-split, .eyebrow.m-rule').forEach(function (e) {
    if (reduce) { e.classList.add('is-in'); } else { io.observe(e); }
  });
  // Above-the-fold headline plays right away.
  var h1 = document.querySelector('main h1.m-split');
  if (h1) requestAnimationFrame(function () { h1.classList.add('is-in'); });

  // 3. Measure SVG traces so they draw exactly once.
  document.querySelectorAll('.m-traces path, .m-traces circle:not(.node)').forEach(function (p) {
    try { p.style.setProperty('--len', Math.ceil(p.getTotalLength()) + 1); } catch (e) {}
  });
  document.querySelectorAll('.m-rings .arc').forEach(function (c) {
    c.style.setProperty('--c', (2 * Math.PI * parseFloat(c.getAttribute('r'))).toFixed(1));
  });

  if (reduce) return;

  // Hero video: load only when motion is allowed, and show it once it can play.
  document.querySelectorAll('.hero-video[data-src]').forEach(function (v) {
    v.addEventListener('canplay', function () { v.parentNode.classList.add('video-on'); v.play().catch(function () {}); }, { once: true });
    v.src = v.getAttribute('data-src');
  });

  // 4. Gentle hero parallax and the pinned story, driven by one rAF scroll loop.
  var story = document.querySelector('[data-story]');
  var steps = story ? story.querySelectorAll('.m-step') : [];
  var chips = story ? story.querySelectorAll('.m-chip') : [];
  var arc = story ? story.querySelector('.m-rings .arc') : null;
  var roomy = window.matchMedia('(min-width: 901px) and (min-height: 620px)');
  function setPinned() { if (story) story.classList.toggle('m-pinned', roomy.matches); }
  setPinned();
  (roomy.addEventListener ? roomy.addEventListener('change', setPinned) : roomy.addListener(setPinned));

  var ticking = false, last = -1;
  function frame() {
    ticking = false;
    var y = window.scrollY || window.pageYOffset;
    if (y < 1200) root.style.setProperty('--sy', y.toFixed(0));
    if (!story) return;
    var r = story.querySelector('.m-story-track').getBoundingClientRect();
    var span = r.height - window.innerHeight;
    var p = story.classList.contains('m-pinned') && span > 0 ? Math.min(1, Math.max(0, -r.top / span)) : (r.top < window.innerHeight * 0.6 ? 1 : 0);
    if (arc) arc.style.setProperty('--p', p.toFixed(3));
    var idx = story.classList.contains('m-pinned') ? Math.min(steps.length - 1, Math.floor(p * steps.length * 0.999)) : -1;
    if (idx !== last) {
      last = idx;
      steps.forEach(function (s, k) { s.classList.toggle('is-active', k === idx); });
      chips.forEach(function (c, k) { c.classList.toggle('is-active', k <= idx); });
    }
  }
  function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  frame();
})();
