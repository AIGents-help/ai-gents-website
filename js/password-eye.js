// Adds a show / hide (eye) button to every password field, including forms drawn later by other scripts.
(() => {
  const icon = off => '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>' + (off ? '<path d="M4 4l16 16"/>' : '') + '</svg>';
  const style = document.createElement('style');
  style.textContent = '.pw-wrap{position:relative;display:block}.pw-wrap input{padding-right:48px!important}' +
    '.pw-eye{position:absolute;right:2px;bottom:1px;width:44px;height:44px;display:flex;align-items:center;justify-content:center;background:none;border:0;padding:0;color:#a8adb5;cursor:pointer}' +
    '.pw-eye:hover,.pw-eye:focus-visible{color:#c8a96e}.pw-wrap input::-ms-reveal{display:none}';
  document.head.append(style);

  function add(input) {
    if (input.dataset.eye) return;
    input.dataset.eye = '1';
    // Name the field from its own label text, so the button's name isn't read out as part of it.
    const label = input.closest('label'), text = label?.firstChild?.textContent.trim();
    if (text && !input.hasAttribute('aria-label')) input.setAttribute('aria-label', text);
    const wrap = document.createElement('span'), eye = document.createElement('button');
    wrap.className = 'pw-wrap';
    eye.type = 'button';
    eye.className = 'pw-eye';
    const set = shown => {
      input.type = shown ? 'text' : 'password';
      eye.innerHTML = icon(shown);
      eye.setAttribute('aria-label', shown ? 'Hide password' : 'Show password');
      eye.title = shown ? 'Hide password' : 'Show password';
    };
    input.replaceWith(wrap);
    wrap.append(input, eye);
    set(false);
    eye.addEventListener('click', e => { e.preventDefault(); set(input.type === 'password'); });
    // Hidden again on submit, so browsers still offer to save it as a password.
    input.form?.addEventListener('submit', () => set(false), true);
  }
  const scan = () => document.querySelectorAll('input[type=password]:not([data-eye])').forEach(add);
  scan();
  new MutationObserver(scan).observe(document.documentElement, { childList: true, subtree: true });
})();
