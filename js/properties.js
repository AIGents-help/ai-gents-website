/* Digital Properties request form and "ask about it" links. */
(() => {
  const form = document.getElementById('property-form');
  if (!form) return;
  const status = form.querySelector('.form-status');
  const button = form.querySelector('button[type=submit]');

  document.querySelectorAll('[data-pick]').forEach(link => link.addEventListener('click', () => {
    form.elements.property.value = link.dataset.pick;
    setTimeout(() => form.elements.name.focus({ preventScroll: true }), 600);
  }));

  const say = (text, bad) => { status.textContent = text; status.classList.toggle('err', !!bad); };
  const val = name => String(form.elements[name].value || '').trim();

  form.addEventListener('submit', async event => {
    event.preventDefault();
    say('');
    if (!form.reportValidity()) return;
    button.disabled = true; button.textContent = 'Sending…';
    const message = [
      '[Digital property] ' + val('property'),
      '[Area they work in] ' + val('area'),
      '[Phone] ' + (val('phone') || 'not given'),
      '[Note] ' + (val('note') || 'none')
    ].join('\n');
    try {
      const response = await fetch('https://apcvfezfmegqqjuonrgl.supabase.co/functions/v1/submit-inquiry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'apikey': 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFwY3ZmZXpmbWVncXFqdW9ucmdsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODAzNDI5MDksImV4cCI6MjA5NTkxODkwOX0.3p2hvVCTERknQwgh6F3s98St0uNPDVtojH8XVBz2POc' },
        body: JSON.stringify({ first_name: val('name'), last_name: '', email: val('email'), company: val('company'), role: null, industry: null, message, website: val('website'), source: 'AI Gents Digital Properties' })
      });
      if (!response.ok) throw new Error('Submission failed');
      form.reset();
      say('Thank you. We have your request and will answer by email.');
    } catch (error) {
      say('That did not send. Please email contact@aigents.help and we will pick it up there.', true);
    } finally {
      button.disabled = false; button.textContent = 'Send my request';
    }
  });
})();
