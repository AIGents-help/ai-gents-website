/* AI Front Desk by AI Gents: the chat on a client's website. One line on their site loads it:
     <script src="https://aigents.help/js/site-agent.js" data-agent="SITE KEY" defer></script>
   It draws inside a shadow root, so the site's own styles and this chat never affect each other, and it shows nothing
   at all when the agent is off. Every rule and limit is in supabase/functions/site-agent. The preview page
   (agent-preview.html) uses data-preview instead. */
(function () {
  'use strict';
  var tag = document.currentScript; if (!tag || window.__aiFrontDesk) return;
  window.__aiFrontDesk = true;
  var API = 'https://apcvfezfmegqqjuonrgl.supabase.co/functions/v1/site-agent';
  var preview = tag.getAttribute('data-preview') || '', key = tag.getAttribute('data-agent') || '', STORE = 'ai-front-desk-' + (preview || key).slice(0, 12);
  var info, root, panel, log, input, sendBtn, launcher, busy = false, state = load() || { id: newId(), messages: [], left: 12, form: false, done: false };

  function newId() { var b = new Uint8Array(16); crypto.getRandomValues(b); return Array.prototype.map.call(b, function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }
  function load() { try { var s = JSON.parse(sessionStorage.getItem(STORE)); return s && /^[a-f0-9]{32}$/.test(s.id) ? s : null; } catch (e) { return null; } }
  function save() { try { sessionStorage.setItem(STORE, JSON.stringify(state)); } catch (e) { /* private browsing */ } }
  function post(body) {
    if (preview) body.preview = preview; else body.key = key;
    body.page = location.pathname;
    return fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(function (r) { return r.json(); });
  }
  function el(t, cls, text) { var n = document.createElement(t); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  // Black or white, whichever reads better on the client's color.
  function inkOn(hex) { var c = [1, 3, 5].map(function (i) { var v = parseInt(hex.substr(i, 2), 16) / 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2] > .179 ? '#111' : '#fff'; }

  var CSS = ':host{all:initial}*{box-sizing:border-box}[hidden]{display:none!important}' +
    '.w{position:fixed;right:20px;bottom:20px;z-index:2147483000;font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#1b1d21}' +
    'button,input,textarea{font:inherit;color:inherit}button{cursor:pointer}:focus-visible{outline:3px solid var(--a);outline-offset:2px}' +
    '.go{display:flex;align-items:center;gap:10px;min-height:56px;padding:0 22px 0 18px;border:0;border-radius:999px;background:var(--a);color:var(--i);font-weight:650;box-shadow:0 8px 28px rgba(0,0,0,.32),0 0 0 1px rgba(0,0,0,.08);transition:transform .15s}.go:hover{transform:translateY(-2px)}.go svg{width:24px;height:24px;flex:none}' +
    '.p{position:absolute;right:0;bottom:70px;width:min(390px,calc(100vw - 40px));height:min(620px,calc(100vh - 120px));display:flex;flex-direction:column;background:#fff;border-radius:18px;overflow:hidden;box-shadow:0 24px 70px rgba(0,0,0,.38),0 0 0 1px rgba(0,0,0,.08);animation:up .2s ease-out}@keyframes up{from{opacity:0;transform:translateY(12px)}}' +
    '.h{display:flex;align-items:center;gap:12px;padding:14px 10px 14px 16px;background:#16181c;color:#fff;border-bottom:3px solid var(--a)}.av{flex:none;width:40px;height:40px;border-radius:50%;display:grid;place-items:center;background:var(--a);color:var(--i);font-weight:750;font-size:15px;letter-spacing:.02em}.ht{flex:1;min-width:0}.ht b{display:block;font-size:16px;line-height:1.25;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ht span{font-size:13px;color:#c3c7ce}' +
    '.ib{flex:none;width:44px;height:44px;display:grid;place-items:center;border:0;border-radius:50%;background:none;color:#fff;text-decoration:none}.ib:hover{background:rgba(255,255,255,.14)}.ib svg{width:20px;height:20px}' +
    '.l{flex:1;overflow-y:auto;overscroll-behavior:contain;padding:18px 16px;display:flex;flex-direction:column;gap:10px;background:#f4f5f7}' +
    '.m{max-width:86%;padding:10px 14px;border-radius:16px;overflow-wrap:anywhere}.m p{margin:0 0 6px}.m p:last-child{margin:0}.m .li{padding-left:14px;position:relative}.m .li:before{content:"";position:absolute;left:1px;top:.6em;width:5px;height:5px;border-radius:50%;background:currentColor}.m a{color:inherit;font-weight:600}.m a[href^=tel]{white-space:nowrap}.as{align-self:flex-start;background:#fff;border-bottom-left-radius:5px;box-shadow:0 1px 2px rgba(0,0,0,.09)}.us{align-self:flex-end;background:var(--a);color:var(--i);border-bottom-right-radius:5px}' +
    '.c{display:flex;flex-wrap:wrap;gap:8px}.c button{min-height:44px;padding:8px 15px;border:1.5px solid #c9ccd2;border-radius:999px;background:#fff;text-align:left;font-size:15px}.c button:hover{border-color:#16181c}' +
    '.t{display:flex;gap:5px;padding:16px 14px}.t i{width:7px;height:7px;border-radius:50%;background:#8b9099;animation:d 1.2s infinite}.t i:nth-child(2){animation-delay:.15s}.t i:nth-child(3){animation-delay:.3s}@keyframes d{0%,80%,100%{opacity:.3}40%{opacity:1}}' +
    '.f{background:#fff;border-radius:14px;padding:16px;display:flex;flex-direction:column;gap:12px;border-top:4px solid var(--a);box-shadow:0 1px 3px rgba(0,0,0,.14)}.f b{font-size:17px;line-height:1.3}.f label{display:block;font-size:14px;font-weight:600;color:#3a3e45}.f input{display:block;width:100%;min-height:46px;margin-top:4px;padding:8px 12px;border:1.5px solid #b6bac1;border-radius:9px;background:#fff;font-size:16px;font-weight:400;color:#1b1d21}.f .s{min-height:50px;border:0;border-radius:10px;background:var(--a);color:var(--i);font-weight:700}.f .s:disabled{opacity:.6}.f em{font-style:normal;font-weight:600;font-size:14px;color:#a3271b}.hp{position:absolute!important;left:-9999px}' +
    '.b{display:flex;gap:8px;align-items:flex-end;padding:10px 12px 8px;background:#fff;border-top:1px solid #e3e5e9}.b textarea{flex:1;min-width:0;resize:none;min-height:46px;max-height:120px;padding:10px 14px;border:1.5px solid #b6bac1;border-radius:12px;background:#fff;font-size:16px;line-height:1.45}.b textarea::placeholder{color:#686d76}.b button{flex:none;width:46px;height:46px;display:grid;place-items:center;border:0;border-radius:12px;background:var(--a);color:var(--i)}.b button svg{width:20px;height:20px}.b :disabled{opacity:.5;cursor:default}' +
    '.n{margin:0;padding:0 14px 10px;background:#fff;color:#62676f;font-size:12px;text-align:center}.n a{color:inherit}' +
    '@media(max-width:600px){.w{right:14px;bottom:14px}.p{position:fixed;inset:0;width:auto;height:100vh;height:100dvh;border-radius:0}.w.open .go{display:none}.b{padding-bottom:8px}.n{padding-bottom:max(10px,env(safe-area-inset-bottom))}}' +
    '@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}';
  var CHAT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16v11H11l-5 4v-4H4z"/></svg>',
    X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    TEL = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.6a1 1 0 0 1-.25 1z"/></svg>',
    SEND = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

  // Text only, never HTML. Web addresses and phone numbers become links.
  function addText(parent, text) {
    String(text).split(/\n+/).forEach(function (raw) {
      var t = raw.trim(); if (!t) return;
      var li = /^[-•*]\s+/.test(t), p = el('p', li ? 'li' : ''), re = /(https:\/\/[^\s<>()]+[^\s<>().,!?])|(\(\d{3}\) ?\d{3}-\d{4}|\b\d{3}-\d{3}-\d{4}\b)/g, at = 0, m;
      if (li) t = t.replace(/^[-•*]\s+/, '');
      while ((m = re.exec(t))) {
        p.appendChild(document.createTextNode(t.slice(at, m.index)));
        var a = el('a', '', m[0]); a.href = m[1] ? m[1] : 'tel:+1' + m[0].replace(/\D/g, ''); if (m[1]) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
        p.appendChild(a); at = m.index + m[0].length;
      }
      p.appendChild(document.createTextNode(t.slice(at))); parent.appendChild(p);
    });
  }
  function say(role, text) { var m = el('div', 'm ' + (role === 'user' ? 'us' : 'as')); addText(m, text); log.appendChild(m); return m; }
  function bottom() { log.scrollTop = log.scrollHeight; }
  function lock() { var off = state.left <= 0; input.disabled = sendBtn.disabled = off; input.placeholder = off ? (state.done ? 'Thank you. We will be in touch.' : 'Please leave your details above.') : 'Type your question'; }
  function typing(on) { var t = log.querySelector('.t'); if (t) t.remove(); if (on) { t = el('div', 'm as t'); t.innerHTML = '<i></i><i></i><i></i>'; t.setAttribute('aria-label', 'Typing'); log.appendChild(t); bottom(); } }

  function open() { panel.hidden = false; root.classList.add('open'); launcher.setAttribute('aria-expanded', 'true'); bottom(); if (matchMedia('(min-width:601px)').matches && !input.disabled) input.focus(); }
  function close() { panel.hidden = true; root.classList.remove('open'); launcher.setAttribute('aria-expanded', 'false'); launcher.focus(); }

  function send(text) {
    text = String(text || '').trim().slice(0, 500); if (!text || busy || state.left <= 0) return;
    busy = true; ['.c', '.f'].forEach(function (s) { var n = log.querySelector(s); if (n) n.remove(); });
    say('user', text); input.value = ''; grow(); typing(true);
    post({ action: 'chat', session: state.id, text: text }).then(function (r) {
      typing(false); if (!r.reply) throw new Error(r.error || 'no reply');
      if (!r.retry) state.messages.push({ role: 'user', content: text }, { role: 'assistant', content: r.reply });
      state.left = r.left; state.form = !!r.form && !state.done; save();
      var m = say('assistant', r.reply); if (r.retry) input.value = text;
      if (state.form) form(); lock(); bottom(); if (m.offsetTop < log.scrollTop) log.scrollTop = m.offsetTop - 12;
    }).catch(function () {
      typing(false); say('assistant', 'Sorry, the connection dropped. Try again, or leave your details' + (info.phone ? ' or call ' + info.phone : '') + '.'); input.value = text; if (!state.done) form(); bottom();
    }).then(function () { busy = false; if (!input.disabled && matchMedia('(min-width:601px)').matches && !log.querySelector('.f')) input.focus(); });
  }

  function form() {
    if (state.done || log.querySelector('.f')) return;
    var f = el('form', 'f'); f.noValidate = true;
    f.innerHTML = '<b>Where can we reach you?</b><label>Name<input name="name" autocomplete="name" maxlength="120"></label><label>Phone<input name="phone" type="tel" autocomplete="tel" maxlength="30"></label><label>Email (optional)<input name="email" type="email" autocomplete="email" maxlength="200"></label><label>Town<input name="town" autocomplete="address-level2" maxlength="120"></label><label class="hp" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off"></label><em role="alert" hidden></em><button class="s" type="submit">Send my details</button>';
    f.addEventListener('submit', function (e) {
      e.preventDefault(); var b = f.querySelector('.s'), err = f.querySelector('em'), d = { action: 'lead', session: state.id };
      new FormData(f).forEach(function (v, k) { d[k] = String(v).trim(); });
      b.disabled = true; b.textContent = 'Sending'; err.hidden = true;
      var fail = function (t) { err.textContent = t; err.hidden = false; b.disabled = false; b.textContent = 'Send my details'; bottom(); };
      post(d).then(function (r) { if (!r.ok) return fail(r.error || 'That did not go through. Please try again.'); state.done = true; state.form = false; save(); f.remove(); thanks(); lock(); bottom(); })
        .catch(function () { fail('That did not go through. Please try again' + (info.phone ? ' or call ' + info.phone : '') + '.'); });
    });
    log.appendChild(f);
  }
  function thanks() { say('assistant', 'Thank you. Your details are on their way and we will get back to you.' + (info.phone ? ' Need us sooner? Call ' + info.phone + '.' : '')); }
  function grow() { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight + 3, 120) + 'px'; }

  function build() {
    var host = el('div'); host.setAttribute('data-ai-front-desk', ''); var shadow = host.attachShadow({ mode: 'open' }), style = el('style', '', CSS); shadow.appendChild(style);
    root = el('div', 'w'); root.style.setProperty('--a', info.accent); root.style.setProperty('--i', inkOn(info.accent));
    root.innerHTML = '<section class="p" role="dialog" aria-label="Chat" hidden><header class="h"><div class="av" aria-hidden="true"></div><div class="ht"><b></b><span>AI assistant</span></div><a class="ib" hidden>' + TEL + '</a><button class="ib" type="button" aria-label="Close chat">' + X + '</button></header><div class="l" aria-live="polite"></div>' +
      '<form class="b"><textarea rows="1" maxlength="500" aria-label="Your question"></textarea><button type="submit" aria-label="Send">' + SEND + '</button></form><p class="n">AI can make mistakes. Chats are saved so we can follow up.<br>Powered by <a href="https://aigents.help/ai-front-desk" target="_blank" rel="noopener">AI Gents</a></p></section>' +
      '<button class="go" type="button" aria-expanded="false">' + CHAT + '<span>Ask a question</span></button>';
    shadow.appendChild(root); document.body.appendChild(host);
    panel = root.querySelector('.p'); log = root.querySelector('.l'); input = root.querySelector('textarea'); sendBtn = root.querySelector('.b button'); launcher = root.querySelector('.go');
    root.querySelector('.ht b').textContent = info.name; root.querySelector('.av').textContent = info.name.replace(/[^A-Za-z0-9 ]/g, '').split(/\s+/).filter(Boolean).slice(0, 2).map(function (x) { return x[0].toUpperCase(); }).join('');
    var tel = root.querySelector('a.ib'); if (info.phone) { tel.hidden = false; tel.href = 'tel:' + info.phone.replace(/[^\d+]/g, ''); tel.setAttribute('aria-label', 'Call ' + info.phone); }
    launcher.onclick = function () { panel.hidden ? open() : close(); }; root.querySelector('button.ib').onclick = close;
    root.querySelector('.b').addEventListener('submit', function (e) { e.preventDefault(); send(input.value); });
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(input.value); } }); input.addEventListener('input', grow);
    root.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !panel.hidden) close(); });
    say('assistant', info.greeting);
    if (!state.messages.length && info.suggestions.length) { var c = el('div', 'c'); info.suggestions.forEach(function (s) { var b = el('button', '', s); b.type = 'button'; b.onclick = function () { send(s); }; c.appendChild(b); }); log.appendChild(c); }
    state.messages.forEach(function (m) { say(m.role, m.content); });
    if (state.done) thanks(); else if (state.form) form();
    lock(); tag.dispatchEvent(new CustomEvent('front-desk-ready', { detail: info }));
  }
  function start() { post({ action: 'start' }).then(function (r) { if (!r.name) { tag.dispatchEvent(new CustomEvent('front-desk-off')); return; } info = r; build(); }).catch(function () { tag.dispatchEvent(new CustomEvent('front-desk-off')); }); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
