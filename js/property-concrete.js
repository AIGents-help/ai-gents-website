/* Lead sites: three-step request form, shared by Stamp & Pour and the sites in tools/build_lead_sites.py.
   One request goes to one contractor. Until a contractor is set in tools/build_properties.py,
   every request reaches AI Gents only and the confirmation says a match is still to be made. */
(() => {
  const form = document.getElementById('lead-form');
  const done = document.getElementById('lead-done');
  const steps = [...form.querySelectorAll('fieldset')];
  const dots = [...form.querySelectorAll('.dots li')];
  const back = form.querySelector('.back');
  const msg = form.querySelector('.msg');
  const button = form.querySelector('button[type=submit]');
  const consentText = document.getElementById('consent-text').textContent.trim();
  const { site, person, business } = form.dataset;
  const who = form.dataset.who || 'contractor';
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
    done.querySelector('h3').textContent = 'Thank you, ' + first + '.';
    done.querySelector('p').textContent = person && business
      ? person + ' from ' + business + ' will call you about your project. ' + site + ' shared your details with them and with no other ' + who + '.'
      : 'We have your request and will match you with one local ' + who + '. We will tell you who it is before they call. If we have no one for your town yet, we will tell you that too.';
    const list = done.querySelector('dl');
    list.replaceChildren(...[['Project', val('job')], [second, val('size')], ['Town', val('town')], ['Phone', val('phone')], ['Email', val('email')]].map(([k, v]) => {
      const row = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd');
      dt.textContent = k; dd.textContent = v; row.append(dt, dd); return row;
    }));
    form.hidden = true; done.hidden = false; done.focus();
  };

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!val('job')) { show(0, true); return say('Pick the kind of work first.', true); }
    if (!val('size')) { show(1, true); return say(secondError, true); }
    if (!form.reportValidity()) return;
    button.disabled = true; button.textContent = 'Sending…'; say('');
    const message = [
      '[Lead from] ' + site,
      '[Goes to] ' + (business ? person + ', ' + business : 'No ' + who + ' set yet'),
      '[Name] ' + val('name'),
      '[Phone] ' + val('phone'),
      '[Email] ' + val('email'),
      '[Town] ' + val('town'),
      '[Project] ' + val('job'),
      '[' + second + '] ' + val('size'),
      '[Details] ' + (val('details') || 'none'),
      '',
      '[Customer agreed to] "' + consentText + '"',
      '[Agreed at] ' + new Date().toISOString()
    ].join('\n');
    try {
      // The contact email is AI Gents' own on purpose: this shared form handler writes back to it and adds it
      // to the AI Gents mailing contacts, and a homeowner has not agreed to either. Theirs is in the message.
      const response = await fetch('https://apcvfezfmegqqjuonrgl.supabase.co/functions/v1/submit-inquiry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'apikey': 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFwY3ZmZXpmbWVncXFqdW9ucmdsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODAzNDI5MDksImV4cCI6MjA5NTkxODkwOX0.3p2hvVCTERknQwgh6F3s98St0uNPDVtojH8XVBz2POc' },
        body: JSON.stringify({ first_name: val('name'), last_name: '', email: 'contact@aigents.help', company: site + ', ' + val('town'), role: null, industry: val('job'), message, website: val('website'), source: site + ' lead' })
      });
      if (!response.ok) throw new Error('Submission failed');
      confirm();
    } catch (error) {
      say('That did not send. Please check your connection and try again.', true);
    } finally {
      button.disabled = false; button.textContent = 'Send my request';
    }
  });
})();
