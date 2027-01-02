/* Live voice for the Gent. Loaded by js/gent.js only when voice is on.
   The Supabase function `gent-voice` holds the voice service key, hands out one short-lived pass per call and enforces the minute caps. */
(function () {
  'use strict';
  var SDK = '/js/vendor/elevenlabs-client-1.45.0.js';
  var opts, view, els = {}, state = 'ready', session = null, attempt = 0, callId = '', lines = [], timer = 0, frame = 0, endsAt = 0, muted = false, sdk = null;

  function loadSdk() {
    if (!sdk) {
      sdk = new Promise(function (ok, no) {
        if (window.ElevenLabsClient) return ok(window.ElevenLabsClient);
        var s = document.createElement('script'); s.src = SDK;
        s.onload = function () { ok(window.ElevenLabsClient); };
        s.onerror = function () { sdk = null; s.remove(); no(new Error('sdk')); };
        document.body.appendChild(s);
      });
    }
    return sdk;
  }

  function init(o) {
    opts = o;
    view = document.createElement('div');
    view.className = 'gent-voice'; view.hidden = true;
    view.innerHTML =
      '<p class="gv-test" hidden>Private test. Visitors cannot see this yet.</p>' +
      '<div class="gv-orb" aria-hidden="true"><i></i><i></i><img src="/images/logo-white.png" alt="" width="96" height="96"></div>' +
      '<p class="gv-status" role="status"></p><p class="gv-note"></p><p class="gv-caption" aria-live="off"></p>' +
      '<div class="gv-actions"><button class="gv-start" type="button">Start talking</button>' +
      '<button class="gv-mute" type="button" aria-pressed="false">Mute</button><button class="gv-end" type="button">End call</button></div>' +
      '<button class="gv-back" type="button">Type instead</button>';
    opts.panel.appendChild(view);
    ['test', 'orb', 'status', 'note', 'caption', 'start', 'mute', 'end', 'back'].forEach(function (k) { els[k] = view.querySelector('.gv-' + k); });
    els.test.hidden = !opts.test;
    els.start.addEventListener('click', start);
    els.end.addEventListener('click', function () { finish(); });
    els.back.addEventListener('click', leave);
    els.mute.addEventListener('click', function () {
      muted = !muted; if (session) session.setMicMuted(muted);
      els.mute.textContent = muted ? 'Unmute' : 'Mute'; els.mute.setAttribute('aria-pressed', String(muted)); mode();
    });
    window.addEventListener('pagehide', function () { if (session) { report(session.getId(), true); session.endSession(); } });
  }

  function set(next, status, note) {
    state = next; view.dataset.state = next;
    els.status.textContent = status; els.note.textContent = note || '';
    var live = next === 'live';
    els.start.hidden = next !== 'ready' && next !== 'problem';
    els.start.textContent = next === 'problem' ? 'Try again' : 'Start talking';
    els.mute.hidden = !live; els.end.hidden = !live && next !== 'connecting';
    els.end.textContent = live ? 'End call' : 'Cancel';
    els.back.hidden = live || next === 'connecting';
    if (!live) els.caption.textContent = '';
  }

  function show() {
    if (!view.hidden) return;
    view.hidden = false; opts.panel.classList.add('is-voice');
    if (opts.waiting) {
      set('off', 'Almost ready', 'The voice service is not connected yet. Once its key is added, open this link again.');
      return;
    }
    set('ready', 'Talk with the Gent', 'He is an AI assistant, not a person. Your microphone is on only during the call. We keep a written transcript, not a recording. Calls last up to ' + Math.round(opts.seconds / 60) + ' minutes.');
    loadSdk().catch(function () {});
    focus(els.start);
  }

  function focus(b) { if (window.matchMedia('(min-width:700px)').matches) b.focus({ preventScroll: true }); }
  function hide() { view.hidden = true; opts.panel.classList.remove('is-voice'); }
  function leave() { if (!view || view.hidden) return; if (state === 'live' || state === 'connecting') finish(); else hide(); }

  function problem(text, detail) {
    stopClock(); session = null;
    set('problem', 'That did not work', text + (detail ? ' (' + detail + ')' : ''));
  }

  function start() {
    var mine = ++attempt;
    var stale = function () { return mine !== attempt; };
    lines = []; callId = ''; muted = false; els.mute.textContent = 'Mute'; els.mute.setAttribute('aria-pressed', 'false');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return problem('This browser cannot use the microphone. Open aigents.help in Safari or Chrome, or type to the Gent instead.');
    set('connecting', 'Connecting…', 'If your phone asks, allow the microphone.');
    // Ask for the microphone first: a refusal should not use up any call time.
    var mic;
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      mic = stream;
      if (stale()) throw new Error('stale');
      return Promise.all([loadSdk(), opts.call({ action: 'start' })]);
    }).then(function (got) {
      var pass = got[1];
      if (!pass.token) { var e = new Error('refused'); e.say = pass.error; e.detail = pass.detail; throw e; }
      callId = pass.call;
      if (stale()) throw new Error('stale');
      return got[0].Conversation.startSession({
        conversationToken: pass.token, connectionType: 'webrtc', dynamicVariables: { price_note: pass.price_note || '' },
        onMessage: function (m) { if (!stale()) heard(m); },
        onModeChange: function (m) { if (!stale()) mode(m.mode); },
        onDisconnect: function () { if (!stale() && state === 'live') finish(); },
        onError: function (e) { console.error('Gent voice:', e); }
      }).then(function (s) {
        if (stale()) { report(s.getId()); s.endSession(); return; }
        session = s;
        endsAt = Date.now() + pass.seconds * 1000;
        set('live', 'Listening', ''); mode(); clock(); timer = setInterval(clock, 500); pulse();
        focus(els.end);
      });
    }).catch(function (e) {
      if (stale()) return;
      console.error('Gent voice:', e);
      if (e.say) return problem(e.say, e.detail);
      if (e.name === 'NotAllowedError' || e.name === 'SecurityError') return problem('The microphone is blocked. Allow it for aigents.help in your browser settings, then try again.');
      if (e.name === 'NotFoundError') return problem('No microphone was found on this device.');
      problem('The call could not connect. Check your signal and try again, or type to the Gent instead.', opts.test ? e.message : '');
    }).then(function () { if (mic) mic.getTracks().forEach(function (t) { t.stop(); }); });
  }

  function heard(m) {
    var text = String(m.message || '').trim(); if (!text) return;
    var role = m.role === 'user' || m.source === 'user' ? 'user' : 'assistant', last = lines[lines.length - 1];
    if (last && last.role === role) last.content += ' ' + text; else lines.push({ role: role, content: text });
    els.caption.textContent = (role === 'user' ? 'You: ' : '') + text;
    els.caption.scrollTop = els.caption.scrollHeight;
  }

  var speaking = false;
  function mode(m) {
    if (m) speaking = m === 'speaking';
    if (state !== 'live') return;
    view.dataset.mode = speaking ? 'speaking' : 'listening';
    els.status.textContent = speaking ? 'The Gent is speaking' : muted ? 'You are muted' : 'Listening';
  }

  function clock() {
    var left = Math.max(0, Math.round((endsAt - Date.now()) / 1000));
    els.note.textContent = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0') + ' left';
    if (left === 0 && Date.now() > endsAt + 8000) finish(); // the service ends the call itself; this is the backstop
  }
  function stopClock() { clearInterval(timer); cancelAnimationFrame(frame); els.orb.style.removeProperty('--level'); }

  // The ring follows whoever is talking.
  function pulse() {
    if (!session || state !== 'live') return;
    var v = 0; try { v = speaking ? session.getOutputVolume() : muted ? 0 : session.getInputVolume(); } catch (e) {}
    els.orb.style.setProperty('--level', Math.min(1, v * 2.2).toFixed(3));
    frame = requestAnimationFrame(pulse);
  }

  function report(conversation, leaving) { if (callId && conversation) opts.call({ action: 'end', call: callId, conversation: conversation }, leaving).catch(function () {}); }

  function finish() {
    var s = session, said = lines;
    attempt++; session = null; lines = []; speaking = false;
    stopClock(); hide(); set('ready', '', '');
    if (s) { var id = s.getId(); Promise.resolve(s.endSession()).catch(function () {}).then(function () { report(id); }); }
    opts.finished(said);
  }

  window.GentVoice = { init: init, show: show, leave: leave };
})();
