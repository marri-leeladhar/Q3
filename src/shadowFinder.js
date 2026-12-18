// Part 1: piercing a CLOSED shadow root + same-origin iframe, locating by ROLE + ACCESSIBLE NAME.
//
// Why element.shadowRoot === null: for mode:'closed' the DOM spec makes the `shadowRoot` getter return null.
// The only reference is the return value of attachShadow(), which the component keeps private.
// Workaround: patch Element.prototype.attachShadow BEFORE any app script runs (page.addInitScript) and
// remember every (host -> root) pair in a WeakMap. The finder then asks that registry for closed roots.

function patch() {
  const roots = new WeakMap();
  const original = Element.prototype.attachShadow;
  Element.prototype.attachShadow = function (init) {
    const root = original.call(this, init);   // behave exactly like the real method
    roots.set(this, root);                     // ...but secretly remember the root, open or closed
    return root;
  };
  Object.defineProperty(window, '__closedRootOf', { value: (host) => roots.get(host) || null, enumerable: false });
}

// Raw vanilla JS: walks light DOM -> open/closed shadow roots -> same-origin iframes, any depth.
// mode: 'describe' (return info) | 'click' (el.click() inside the page) | 'iframe' (return the host <iframe>)
function finder(opts) {
  const WANT_ROLE = opts.role;
  const WANT_NAME = opts.name.toLowerCase();
  const MODE = opts.mode;
  const norm = (s) => (s || '').replace(/\s+/g, ' ').trim().toLowerCase();
  const registry = window.__closedRootOf;                       // present only if the init script ran
  const rootOf = (el) => el.shadowRoot || (registry ? registry(el) : null);
  const roleOf = (el) => {
    const explicit = (el.getAttribute('role') || '').split(' ')[0];
    if (explicit) return explicit;
    const t = el.localName;
    if (t === 'button') return 'button';
    if (t === 'input' && /^(button|submit|reset)$/.test(el.type)) return 'button';
    if (t === 'a' && el.hasAttribute('href')) return 'link';
    return '';
  };
  const nameOf = (el) => norm(el.getAttribute('aria-label') || el.textContent);

  const hits = [];
  const stats = { closedRoots: 0, openRoots: 0, iframes: 0, blockedIframes: 0 };
  const visit = (root, hops, iframeEl) => {
    for (const el of root.querySelectorAll('*')) {
      if (roleOf(el) === WANT_ROLE && nameOf(el) === WANT_NAME)        // NO id, NO class, NO data-qa
        hits.push({ el, iframeEl, path: hops.concat(el.localName).join(' >> ') });
      const sr = rootOf(el);
      if (sr) {
        const closed = !el.shadowRoot;
        closed ? stats.closedRoots++ : stats.openRoots++;
        visit(sr, hops.concat(el.localName, '#shadow(' + (closed ? 'closed' : 'open') + ')'), iframeEl);
      }
      if (el.localName === 'iframe') {
        stats.iframes++;
        try {
          if (el.contentDocument) visit(el.contentDocument, hops.concat('iframe', '#document'), el);
          else stats.blockedIframes++;                                  // cross-origin: JS cannot enter
        } catch (e) { stats.blockedIframes++; }
      }
    }
  };
  visit(document, [], null);

  const info = Object.assign({ found: hits.length > 0, matches: hits.length }, stats);
  if (hits.length !== 1) return info;                                   // 0 = missing, >1 = ambiguous
  const hit = hits[0];
  if (MODE === 'iframe') return hit.iframeEl;
  if (MODE === 'click') hit.el.click();
  return Object.assign(info, {
    path: hit.path, role: roleOf(hit.el), name: hit.el.textContent.trim(),
    dataQa: hit.el.getAttribute('data-qa'), clicked: MODE === 'click',
  });
}

const INIT_SCRIPT = '(' + patch.toString() + ')();';
const buildFinderScript = (opts = {}) =>
  '(' + finder.toString() + ')(' + JSON.stringify(Object.assign({ role: 'button', name: 'Authorize Ledger', mode: 'describe' }, opts)) + ')';

module.exports = { INIT_SCRIPT, buildFinderScript };
