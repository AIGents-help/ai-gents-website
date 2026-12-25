/* Cookie and browser-storage notice for public pages (not The Office).
   Informational only: the site loads no advertising or analytics trackers, so there is nothing to opt in to.
   If a tracker is ever added, this needs to become an accept / decline choice that loads it only after consent.
   Details live in the privacy policy, section "Cookies and browser storage" (/privacy#cookies). */
(function () {
  var KEY = 'ag_cookie_notice';
  try { if (localStorage.getItem(KEY) === 'ok') return; } catch (e) { return; }

  var css = '.ag-cookie{position:fixed;left:20px;bottom:20px;z-index:70;max-width:430px;background:#11141a;color:#f5f4f0;' +
    'border:1px solid #c8a96e;box-shadow:0 10px 30px rgba(0,0,0,.45);padding:18px 20px;font:400 .9rem/1.55 "DM Sans",system-ui,sans-serif}' +
    '.ag-cookie p{margin:0 0 12px;color:#c3c6cf}.ag-cookie a{color:#c8a96e;text-decoration:underline;text-underline-offset:3px}' +
    '.ag-cookie-row{display:flex;align-items:center;justify-content:space-between;gap:16px}' +
    '.ag-cookie button{background:#c8a96e;color:#0c0c0c;border:1px solid #c8a96e;padding:9px 22px;font:600 .9rem "DM Sans",system-ui,sans-serif;cursor:pointer}' +
    '.ag-cookie button:hover{background:#e0c38e}.ag-cookie button:focus-visible,.ag-cookie a:focus-visible{outline:3px solid #c8a96e;outline-offset:3px}' +
    '@media(max-width:760px){.ag-cookie{left:12px;right:12px;bottom:12px;max-width:none}}';

  function show() {
    var style = document.createElement('style');
    style.textContent = css;
    document.head.appendChild(style);

    var box = document.createElement('div');
    box.className = 'ag-cookie';
    box.setAttribute('role', 'region');
    box.setAttribute('aria-label', 'Cookie notice');
    box.innerHTML = '<p>This site uses no advertising or tracking cookies. It saves a few small items in your browser so ' +
      'features work, such as keeping you signed in and remembering your free course.</p>' +
      '<div class="ag-cookie-row"><a href="/privacy#cookies">How we use cookies and storage</a>' +
      '<button type="button">OK</button></div>';
    box.querySelector('button').addEventListener('click', function () {
      try { localStorage.setItem(KEY, 'ok'); } catch (e) {}
      box.remove();
    });
    document.body.appendChild(box);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', show);
  else show();
})();
