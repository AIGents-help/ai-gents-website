/* Let the Enterprise | Industrial thumb glide before navigating (css/side-switch.css). */
(function () {
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.querySelectorAll('.side-switch a').forEach(function (a) {
    a.addEventListener('click', function (e) {
      if (reduce || a.hasAttribute('aria-current') || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
      e.preventDefault();
      a.parentNode.classList.add(a.dataset.side === 'industrial' ? 'go-industrial' : 'go-enterprise');
      setTimeout(function () { location.href = a.href; }, 380);
    });
  });
})();
window.addEventListener('pageshow', function () {
  document.querySelectorAll('.side-switch').forEach(function (s) { s.classList.remove('go-industrial', 'go-enterprise'); });
});
