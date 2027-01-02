/* The Gent: AI concierge chat for aigents.help.
   Talks to the Supabase edge function `gent-chat`, which enforces every usage limit.
   Open it from any element with [data-gent-open]. */
(function () {
  'use strict';
  var ENDPOINT = 'https://apcvfezfmegqqjuonrgl.supabase.co/functions/v1/gent-chat';
  var ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFwY3ZmZXpmbWVncXFqdW9ucmdsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODAzNDI5MDksImV4cCI6MjA5NTkxODkwOX0.3p2hvVCTERknQwgh6F3s98St0uNPDVtojH8XVBz2POc';
  var STORE = 'aigents-gent-v1';
  var MAX_CHARS = 500;
  var CHIPS = [
    'I need more customers',
    "I'm buried in calls, texts and DMs",
    "I'm doing paperwork at night",
    'My website is outdated',
    'I have an idea I want to start',
    'Not sure, just talk to me'
  ];
  var GREETING = 'Good day. How may I serve you?\nTap whatever sounds most like your week, or tell me in your own words.';

  var state = load() || { id: newId(), messages: [], service: 'Not clear yet', summary: '', formShown: false, done: false, closed: false };
  var busy = false;
  var root, log, input, sendBtn, panel, launcher, bubble, talkBtn;

  // Live voice (js/gent-voice.js, loaded only when voice is on). A private test link, /?voice=KEY, opens it early.
  var VOICE = ENDPOINT.replace('gent-chat', 'gent-voice');
  var VOICE_KEY = 'aigents-gent-voice';
  var voiceKey = (new URLSearchParams(location.search).get('voice') || '').toLowerCase();
  var voiceLink = /^[a-f0-9]{32}$/.test(voiceKey);
  var voiceAsked = false;
  if (voiceLink) {
    try { sessionStorage.setItem(VOICE_KEY, voiceKey); } catch (e) {}
    history.replaceState(null, '', location.pathname + location.hash);
  } else { try { voiceKey = sessionStorage.getItem(VOICE_KEY) || ''; } catch (e) { voiceKey = ''; } }

  function newId() { return (Date.now().toString(36) + Math.random().toString(36).slice(2, 10)); }
  function load() { try { return JSON.parse(sessionStorage.getItem(STORE)); } catch (e) { return null; } }
  function save() { try { sessionStorage.setItem(STORE, JSON.stringify(state)); } catch (e) {} }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function build() {
    root = el('div', 'gent');
    root.innerHTML =
      '<button class="gent-launcher" type="button" aria-expanded="false" aria-controls="gent-panel">' +
        '<img src="/images/logo-white.png" alt="" width="34" height="34"><span>Ask the Gent</span></button>' +
      '<div class="gent-bubble" hidden><button class="gent-bubble-x" type="button" aria-label="Dismiss">×</button>' +
        '<button class="gent-bubble-open" type="button">How may I serve you?</button></div>' +
      '<section class="gent-panel" id="gent-panel" role="dialog" aria-label="Chat with the Gent" hidden>' +
        '<header class="gent-head"><img src="/images/logo-white.png" alt="" width="38" height="38">' +
          '<div><p class="gent-name">The Gent</p><p class="gent-sub">AI concierge · AI Gents</p></div>' +
          '<button class="gent-talk" type="button" hidden><svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path fill="currentColor" d="M12 15a3.5 3.5 0 0 0 3.5-3.5v-6a3.5 3.5 0 0 0-7 0v6A3.5 3.5 0 0 0 12 15Zm6.5-3.5a1 1 0 0 0-2 0 4.5 4.5 0 0 1-9 0 1 1 0 0 0-2 0 6.5 6.5 0 0 0 5.5 6.42V20.5a1 1 0 0 0 2 0v-2.58a6.5 6.5 0 0 0 5.5-6.42Z"/></svg>Talk</button>' +
          '<button class="gent-tony" type="button">Talk to Tony</button>' +
          '<button class="gent-close" type="button" aria-label="Close chat">×</button></header>' +
        '<div class="gent-log" aria-live="polite"></div>' +
        '<form class="gent-input" autocomplete="off">' +
          '<label class="gent-sr" for="gent-text">Your message</label>' +
          '<textarea id="gent-text" rows="1" maxlength="' + MAX_CHARS + '" placeholder="Tell me in your own words…"></textarea>' +
          '<button type="submit" aria-label="Send">Send</button></form>' +
        '<p class="gent-fine">AI assistant. No prices or promises here; Tony follows up personally. <a href="/privacy">Privacy</a></p>' +
      '</section>';
    document.body.appendChild(root);
    launcher = root.querySelector('.gent-launcher');
    bubble = root.querySelector('.gent-bubble');
    panel = root.querySelector('.gent-panel');
    log = root.querySelector('.gent-log');
    input = root.querySelector('#gent-text');
    sendBtn = root.querySelector('.gent-input button');

    talkBtn = root.querySelector('.gent-talk');

    launcher.addEventListener('click', function () { panel.hidden ? open() : close(); });
    root.querySelector('.gent-close').addEventListener('click', close);
    root.querySelector('.gent-bubble-open').addEventListener('click', open);
    root.querySelector('.gent-bubble-x').addEventListener('click', function () { bubble.hidden = true; state.closed = true; save(); });
    root.querySelector('.gent-tony').addEventListener('click', function () { showForm(true); });
    root.querySelector('.gent-input').addEventListener('submit', function (e) { e.preventDefault(); send(input.value); });
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(input.value); } });
    input.addEventListener('input', grow);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !panel.hidden) close(); });
    document.addEventListener('click', function (e) {
      var t = e.target.closest && e.target.closest('[data-gent-open]');
      if (t) { e.preventDefault(); open(); if (t.dataset.gentSay) send(t.dataset.gentSay); }
    });

    render();
    if (voiceLink) open();
    if (!state.closed && !state.messages.length) setTimeout(function () { if (panel.hidden) bubble.hidden = false; }, 3500);
  }

  function grow() { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 120) + 'px'; }

  function open() {
    panel.hidden = false; bubble.hidden = true; launcher.setAttribute('aria-expanded', 'true');
    root.classList.add('is-open');
    state.closed = true; save();
    scroll();
    checkVoice();
    if (window.matchMedia('(min-width:700px)').matches && !input.disabled) input.focus();
  }
  function close() {
    if (window.GentVoice) window.GentVoice.leave();
    panel.hidden = true; launcher.setAttribute('aria-expanded', 'false'); root.classList.remove('is-open'); launcher.focus();
  }

  function addText(parent, text) {
    String(text).split(/\n+/).forEach(function (line) {
      line = line.trim(); if (!line) return;
      var bullet = /^[-•*]\s+/.test(line);
      parent.appendChild(el('p', bullet ? 'gent-li' : null, bullet ? line.replace(/^[-•*]\s+/, '') : line));
    });
  }

  function bubbleMsg(role, text) {
    var m = el('div', 'gent-msg gent-' + role);
    addText(m, text);
    log.appendChild(m);
    return m;
  }

  function render() {
    log.innerHTML = '';
    bubbleMsg('assistant', GREETING);
    if (!state.messages.length) {
      var chips = el('div', 'gent-chips');
      CHIPS.forEach(function (c) {
        var b = el('button', 'gent-chip', c); b.type = 'button';
        b.addEventListener('click', function () { send(c); });
        chips.appendChild(b);
      });
      log.appendChild(chips);
    }
    state.messages.forEach(function (m) { bubbleMsg(m.role, m.content); });
    if (state.done) thanks();
    else if (state.formShown) showForm(false);
    lockInput(state.done || state.locked);
    scroll();
  }

  function lockInput(on) {
    input.disabled = !!on; sendBtn.disabled = !!on;
    input.placeholder = on ? (state.done ? 'Thank you. Tony will be in touch.' : 'Leave your details above and Tony will follow up.') : 'Tell me in your own words…';
  }

  function scroll() { log.scrollTop = log.scrollHeight; }

  function typing(on) {
    var t = log.querySelector('.gent-typing');
    if (on && !t) { t = el('div', 'gent-msg gent-assistant gent-typing'); t.innerHTML = '<span></span><span></span><span></span>'; t.setAttribute('aria-label', 'The Gent is typing'); log.appendChild(t); scroll(); }
    if (!on && t) t.remove();
  }

  function post(payload, url, keepalive) {
    return fetch(url || ENDPOINT, {
      method: 'POST', keepalive: !!keepalive,
      headers: { 'Content-Type': 'application/json', apikey: ANON, Authorization: 'Bearer ' + ANON },
      body: JSON.stringify(payload)
    }).then(function (r) { return r.json(); });
  }

  // Asks once whether voice is on, then shows Talk. The typed chat never waits for this.
  function checkVoice() {
    if (voiceAsked) return;
    voiceAsked = true;
    post({ action: 'status', key: voiceKey }, VOICE).then(function (res) {
      if (!res.on && !res.waiting) return;
      var s = document.createElement('script');
      s.src = '/js/gent-voice.js';
      s.onload = function () {
        window.GentVoice.init({
          panel: panel, seconds: res.seconds, test: res.test, waiting: res.waiting,
          call: function (payload, keepalive) { payload.key = voiceKey; return post(payload, VOICE, keepalive); },
          finished: afterCall
        });
        talkBtn.hidden = false;
        talkBtn.addEventListener('click', window.GentVoice.show);
        if (voiceLink) window.GentVoice.show();
      };
      document.body.appendChild(s);
    }).catch(function () {});
  }

  // The spoken conversation joins the typed one, so Tony gets it with the visitor's details.
  function afterCall(lines) {
    if (lines.length) {
      var chips = log.querySelector('.gent-chips'); if (chips) chips.remove();
      var form = log.querySelector('.gent-form'); if (form) form.remove();
      lines.forEach(function (m) {
        state.messages.push({ role: m.role, content: m.content, voice: true });
        bubbleMsg(m.role, m.content);
        if (m.role === 'assistant') SPOKEN.forEach(function (x) { if (x[0].test(m.content)) state.service = x[1]; });
      });
      save();
      if (!state.done && lines.some(function (m) { return m.role === 'user'; })) showForm(false);
    }
    scroll();
  }
  var SPOKEN = [
    [/review kick-?\s?start/i, 'Google Review Kick-Start'], [/review management/i, 'Monthly Review Management'], [/front desk/i, 'AI Front Desk'],
    [/follow-?\s?up assistant/i, 'Quote & Follow-up Assistant'], [/marketing funnel|customer flow/i, 'Marketing Funnels & Customer Flows'],
    [/website, booking/i, 'Website, Booking & Payments'], [/command center/i, 'Proprietary Command Center'], [/decision dashboard/i, 'Data & Decision Dashboard']
  ];

  // A call has many short turns. The typed chat only needs the last few, or it would hit its own turn limit.
  function forChat() {
    var spoken = state.messages.filter(function (m) { return m.voice; }).slice(-4);
    return state.messages.filter(function (m) { return !m.voice || spoken.indexOf(m) > -1; })
      .map(function (m) { return { role: m.role, content: m.content }; });
  }

  function send(text) {
    text = String(text || '').trim().slice(0, MAX_CHARS);
    if (!text || busy || state.done) return;
    busy = true;
    var chips = log.querySelector('.gent-chips'); if (chips) chips.remove();
    var form = log.querySelector('.gent-form'); if (form) form.remove();
    state.messages.push({ role: 'user', content: text }); save();
    bubbleMsg('user', text);
    input.value = ''; grow();
    typing(true);
    post({ action: 'chat', session_id: state.id, messages: forChat() })
      .then(function (res) {
        typing(false);
        var reply = null;
        if (res.reply) {
          state.messages.push({ role: 'assistant', content: res.reply });
          reply = bubbleMsg('assistant', res.reply);
        }
        if (res.service && res.service !== 'Not clear yet') state.service = res.service;
        if (res.summary) state.summary = res.summary;
        if (res.turns_left === 0) state.locked = true;
        save();
        if (res.show_form) showForm(false);
        lockInput(state.locked);
        scroll();
        // Keep the start of the Gent's answer in view, even when the form follows it.
        if (reply && reply.offsetTop < log.scrollTop) log.scrollTop = reply.offsetTop - 12;
      })
      .catch(function () {
        typing(false);
        bubbleMsg('assistant', 'My apologies, the connection dropped. Leave your details and Tony will reach out personally.');
        showForm(false);
      })
      .then(function () { busy = false; if (!input.disabled && !panel.hidden) input.focus(); });
  }

  function showForm(fromButton) {
    if (state.done) return;
    var existing = log.querySelector('.gent-form');
    if (existing) { existing.querySelector('input').focus(); scroll(); return; }
    state.formShown = true; save();
    var f = el('form', 'gent-form');
    f.innerHTML =
      '<p class="gent-form-title">' + (fromButton ? 'Tony will reach out personally.' : 'Where should Tony reach you?') + '</p>' +
      '<label>Name<input name="name" autocomplete="name" required maxlength="120"></label>' +
      '<label>Business name<input name="business" autocomplete="organization" maxlength="200"></label>' +
      '<div class="gent-row"><label>Phone<input name="phone" type="tel" autocomplete="tel" maxlength="40"></label>' +
      '<label>Email<input name="email" type="email" autocomplete="email" maxlength="200"></label></div>' +
      '<label>Best time to reach you<select name="best_time"><option value="">Any time</option><option>Weekday mornings</option><option>Weekday afternoons</option><option>Weekday evenings</option><option>Weekends</option></select></label>' +
      '<label class="gent-hp" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off"></label>' +
      '<button class="button" type="submit">Send to Tony</button>' +
      '<p class="gent-form-status" role="status"></p>';
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var d = new FormData(f), status = f.querySelector('.gent-form-status'), btn = f.querySelector('button');
      if (!String(d.get('name')).trim()) { status.textContent = 'Please add your name.'; return; }
      if (!String(d.get('phone')).trim() && !String(d.get('email')).trim()) { status.textContent = 'Please add a phone number or email.'; return; }
      btn.disabled = true; btn.textContent = 'Sending…'; status.textContent = '';
      post({
        action: 'lead', session_id: state.id, messages: state.messages, service: state.service, summary: state.summary,
        name: d.get('name'), business: d.get('business'), phone: d.get('phone'), email: d.get('email'),
        best_time: d.get('best_time'), website: d.get('website')
      }).then(function (res) {
        if (res.success) { state.done = true; save(); f.remove(); thanks(); lockInput(true); scroll(); }
        else { status.textContent = res.error || 'Something went wrong. Please email contact@aigents.help.'; }
      }).catch(function () {
        status.textContent = 'We could not send that. Please email contact@aigents.help or call 484-836-5191.';
      }).then(function () { if (!state.done) { btn.disabled = false; btn.textContent = 'Send to Tony'; } });
    });
    log.appendChild(f);
    scroll();
    if (fromButton) f.querySelector('input').focus();
  }

  function thanks() {
    bubbleMsg('assistant', 'Thank you. Tony has your notes and will reach out personally with a plan. Until then, the site has more on every service.');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build); else build();
})();
