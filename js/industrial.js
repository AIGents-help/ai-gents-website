// AI Gents Industrial contact form.
// Posts to the existing Supabase "submit-inquiry" function, which saves the lead
// and emails contact@aigents.help through Resend.
(() => {
  const form = document.getElementById('industrial-form');
  if (!form) return;
  const status = document.getElementById('form-status');
  const button = form.querySelector('button[type=submit]');
  const ENDPOINT = 'https://apcvfezfmegqqjuonrgl.supabase.co/functions/v1/submit-inquiry';
  // Public (anon) key, same one the main site already uses.
  const ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFwY3ZmZXpmbWVncXFqdW9ucmdsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODAzNDI5MDksImV4cCI6MjA5NTkxODkwOX0.3p2hvVCTERknQwgh6F3s98St0uNPDVtojH8XVBz2POc';
  const startedAt = Date.now();
  // Prefill the message when arriving from a product page (?agent=shift-handover).
  const agents = {'shift-handover':'Shift Handover Assistant', 'procedure-qa':'Procedure Q&A', 'incident-reports':'Incident Report Drafting'};
  const agent = agents[new URLSearchParams(location.search).get('agent')];
  if (agent && !form.elements.message.value) form.elements.message.value = 'Interested in: ' + agent + '\n\n';

  const say = (text, kind) => { status.textContent = text; status.className = 'status ' + (kind || ''); };

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    let valid = true;
    form.querySelectorAll('input[required], textarea[required]').forEach(el => {
      const ok = el.checkValidity() && el.value.trim() !== '';
      el.setAttribute('aria-invalid', String(!ok));
      if (!ok) valid = false;
    });
    if (!valid) { say('Please fill in every field with a valid work email.', 'err'); form.querySelector('[aria-invalid=true]').focus(); return; }

    const f = new FormData(form);
    const value = k => String(f.get(k) || '').trim();

    // Honeypot or an instant submit: pretend success, send nothing.
    if (value('website') || Date.now() - startedAt < 2500) { form.reset(); say('Thank you. We’ll be in touch within one business day.', 'ok'); return; }

    button.disabled = true; button.textContent = 'Sending…'; say('');
    try {
      const res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: ANON },
        body: JSON.stringify({
          first_name: value('name'), last_name: '',
          email: value('email'), company: value('company'),
          role: value('role'), industry: 'Process plants',
          message: value('message'),
          source: 'AI Gents Industrial website',
          website: value('website')
        })
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      form.reset();
      form.querySelectorAll('[aria-invalid]').forEach(el => el.removeAttribute('aria-invalid'));
      say('Thank you. We’ll be in touch within one business day.', 'ok');
    } catch (err) {
      say('Sorry, that didn’t send. Please email contact@aigents.help.', 'err');
    } finally {
      button.disabled = false; button.textContent = 'Send';
    }
  });
})();
