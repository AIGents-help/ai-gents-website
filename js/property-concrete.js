/* Sample concrete site: the quote form shows how it feels to use and sends nothing. */
(() => {
  const form = document.getElementById('sample-quote');
  const steps = [...form.querySelectorAll('fieldset')];
  const dots = [...form.querySelectorAll('.dots li')];
  const back = form.querySelector('.back');
  const msg = form.querySelector('.msg');
  let at = 0;
  const show = i => {
    at = i;
    steps.forEach((s, k) => { s.hidden = k !== i; });
    dots.forEach((d, k) => d.classList.toggle('on', k <= i));
    back.hidden = i === 0;
    msg.textContent = '';
  };
  form.querySelectorAll('.picks input').forEach(input => {
    // A click or tap moves on; arrow keys only change the choice, Enter moves on.
    input.addEventListener('click', event => { if (event.detail > 0) setTimeout(() => show(at + 1), 180); });
    input.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); input.checked = true; show(at + 1); steps[at].querySelector('input').focus(); } });
  });
  back.addEventListener('click', () => show(at - 1));
  document.querySelectorAll('[data-job]').forEach(link => link.addEventListener('click', () => {
    const match = [...form.elements.job].find(r => r.value === link.dataset.job);
    if (match) { match.checked = true; show(1); }
  }));
  form.addEventListener('submit', event => {
    event.preventDefault();
    msg.textContent = 'This is a sample, so nothing was sent. On the real site, this request goes straight to the contractor.';
  });
})();
