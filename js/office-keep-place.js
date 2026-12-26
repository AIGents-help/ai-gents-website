// The Office redraws the whole page after every save. This keeps your place through a redraw: the
// scroll position, which sections you folded or unfolded, and the box you were typing in.
let shown = null;                // the page on screen, so a different page starts fresh
let folds = new Map();           // sections folded or unfolded by hand on this page
let drawn = new WeakMap();       // how each section was drawn, to tell when someone changed it
let touched = null, changed = null;

const attrs = el => [...el.attributes].filter(a => a.name.startsWith('data-') || a.name === 'name');
const visible = el => el.isConnected && el.getClientRects().length > 0 && !(el.checkVisibility && !el.checkVisibility());
// A way to find the same element again once the page is redrawn.
function finder(el, root) {
 const own = attrs(el); if (!own.length) return null;
 const sel = el.tagName.toLowerCase() + own.map(a => '[' + a.name + '="' + CSS.escape(a.value) + '"]').join('');
 const at = [...root.querySelectorAll(sel)].indexOf(el);
 return at < 0 ? null : () => root.querySelectorAll(sel)[at] || null;
}
const foldKeys = root => {
 const seen = {};
 return [...root.querySelectorAll('.main details')].map(d => {
  const base = (d.closest('[data-crm-section]')?.dataset.crmSection || '') + '|' + (d.dataset.task || d.className);
  seen[base] = (seen[base] || 0) + 1;
  return [base + '|' + seen[base], d];
 });
};

export function keepPlaceWatch(root) {
 const touch = e => { if (e.target instanceof Element && root.contains(e.target)) touched = e.target; };
 root.addEventListener('pointerdown', touch, true);
 root.addEventListener('focusin', touch, true);
 root.addEventListener('change', e => { touch(e); changed = e.target; }, true);
 root.addEventListener('input', e => { if (changed === e.target) changed = null; }, true);
}

// Call just before the redraw. The returned function puts everything back, and is safe to call again.
export function keepPlace(root, page, { rememberFolds = false } = {}) {
 const same = shown === page; shown = page;
 if (!same) { folds = new Map(); touched = changed = null; }
 if (same && rememberFolds) foldKeys(root).forEach(([k, d]) => { if (drawn.has(d) && drawn.get(d) !== d.open) folds.set(k, d.open); });

 const y = window.scrollY, spots = [];
 let active = null, heights = [];
 if (same) {
  const add = el => { const find = finder(el, root); if (find) spots.push({ find, top: el.getBoundingClientRect().top }); };
  const inView = el => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < window.innerHeight; };
  // Hold on to what was just clicked; failing that, whatever else is on screen.
  for (let el = touched; el && el !== root; el = el.parentElement) if (visible(el) && inView(el)) add(el);
  for (const el of root.querySelectorAll('.main [data-crm-section], .main button, .main input, .main select')) { if (spots.length > 25) break; if (visible(el) && inView(el)) add(el); }
  heights = [...root.querySelectorAll('[data-brand-lib]')].map(el => el.offsetHeight);
  const a = document.activeElement;
  if (a && a !== document.body && root.contains(a)) {
   const typing = a.matches('textarea, input:not([type=checkbox]):not([type=radio]):not([type=file])') && a.value !== a.defaultValue && changed !== a;
   active = { find: finder(a, root), typed: typing ? a.value : null };
  }
 }
 let first = true;
 return () => {
  if (first) {
   first = false;
   if (rememberFolds) { drawn = new WeakMap(); foldKeys(root).forEach(([k, d]) => { if (folds.has(k)) d.open = folds.get(k); drawn.set(d, d.open); }); }
   // The brand library loads after the page does, so hold its space until it is back.
   root.querySelectorAll('[data-brand-lib]').forEach((el, i) => { if (heights[i]) el.style.minHeight = heights[i] + 'px'; });
   const el = active?.find?.();
   if (el && visible(el)) {
    if (active.typed !== null) {
     // Half-typed text comes back, and still saves when you leave the box.
     el.value = active.typed;
     el.addEventListener('blur', () => { if (el.isConnected && changed !== el && el.value !== el.defaultValue) el.dispatchEvent(new Event('change', { bubbles: true })); }, { once: true });
    }
    el.focus({ preventScroll: true });
   }
  }
  if (!same || y <= 0) return;
  for (const s of spots) {
   const el = s.find(); if (!el || !visible(el)) continue;
   const to = window.scrollY + el.getBoundingClientRect().top - s.top;
   if (Math.abs(to - y) > window.innerHeight) continue; // it moved elsewhere on the page: do not chase it
   if (Math.abs(to - window.scrollY) >= 1) window.scrollTo({ top: to, left: 0, behavior: 'instant' });
   return;
  }
  window.scrollTo({ top: y, left: 0, behavior: 'instant' });
 };
}
