/* Three-step request form on the template sites (Stamp & Pour and the sites in tools/build_lead_sites.py).
   These are samples: the form shows what the owner would receive and sends nothing anywhere. */
(() => {
  const form = document.getElementById('lead-form');
  const done = document.getElementById('lead-done');
  const steps = [...form.querySelectorAll('fieldset')];
  const dots = [...form.querySelectorAll('.dots li')];
  const back = form.querySelector('.back');
  const msg = form.querySelector('.msg');
  const second = form.dataset.second || 'Size';
  const secondError = form.dataset.secondError || 'Pick a size. A guess is fine.';
  let at = 0;

  const say = (text, bad) => { msg.textContent = text; msg.classList.toggle('err', !!bad); };
  const val = name => String(form.elements[name].value || '').trim();
  const show = (i, focus) => {
    at = i;
    steps.forEach((s, k) => { s.hidden = k !== i; });
    dots.forEach((d, k) => d.classList.toggle('on', k <= i));
    back.hidden = i === 0;
    say('');
    if (focus) steps[i].querySelector('legend').focus({ preventScroll: true });
  };

  form.querySelectorAll('.picks input').forEach(input => {
    // A click or tap moves on. Arrow keys only change the choice; Enter moves on.
    input.addEventListener('click', event => { if (event.detail > 0) setTimeout(() => show(at + 1, true), 180); });
    input.addEventListener('keydown', event => {
      if (event.key !== 'Enter') return;
      event.preventDefault(); input.checked = true; show(at + 1, true);
    });
  });
  back.addEventListener('click', () => show(at - 1, true));
  document.querySelectorAll('[data-job]').forEach(link => link.addEventListener('click', () => {
    const match = [...form.elements.job].find(r => r.value === link.dataset.job);
    if (match) { match.checked = true; show(1); }
  }));

  const confirm = () => {
    const first = val('name').split(/\s+/)[0];
    done.querySelector('h3').textContent = 'That is how it works, ' + first + '.';
    done.querySelector('p').textContent = 'This is a sample, so nothing was sent. On your own website, this request would reach you with these details:';
    const list = done.querySelector('dl');
    list.replaceChildren(...[['Project', val('job')], [second, val('size')], ['Town', val('town')], ['Phone', val('phone')], ['Email', val('email')]].map(([k, v]) => {
      const row = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd');
      dt.textContent = k; dd.textContent = v; row.append(dt, dd); return row;
    }));
    form.hidden = true; done.hidden = false; done.focus();
  };

  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!val('job')) { show(0, true); return say('Pick the kind of work first.', true); }
    if (!val('size')) { show(1, true); return say(secondError, true); }
    if (form.reportValidity()) confirm();
  });
})();
