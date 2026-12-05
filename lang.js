/* Arabic / English switch for the store pages.
   The pages are written in Arabic. In English mode every piece of interface text is swapped for its written
   English wording from /lang-en.json (a hand-written list, not machine translation); text that is not in the
   list — a customer's own name, a ticket message — is left exactly as it is. */
(() => {
  'use strict';
  const KEY = '7l_lang';
  let lang = 'ar'; try { lang = localStorage.getItem(KEY) === 'en' ? 'en' : 'ar'; } catch (e) {}

  // the switch itself: in the page header when there is one, otherwise a small fixed button
  const mount = () => {
    if (document.getElementById('langBtn')) return;
    const b = document.createElement('button'); b.id = 'langBtn'; b.type = 'button'; b.setAttribute('data-keep', '');
    b.textContent = lang === 'en' ? 'عربي' : 'English'; b.setAttribute('aria-label', lang === 'en' ? 'اعرض الموقع بالعربي' : 'Show the site in English');
    b.style.cssText = 'flex:none;min-height:38px;padding:0 13px;border-radius:999px;border:1px solid rgba(214,236,224,.28);background:rgba(6,18,14,.6);color:#F4F7F5;font:600 13.5px/1 system-ui,sans-serif;cursor:pointer';
    b.onclick = () => { try { localStorage.setItem(KEY, lang === 'en' ? 'ar' : 'en'); } catch (e) {} location.reload(); };
    const bar = document.querySelector('header .wrap') || document.querySelector('.top .wrap') || document.querySelector('header');
    if (bar) { b.style.marginInlineStart = '8px'; bar.append(b); }
    else { b.style.cssText += ';position:fixed;z-index:50;top:calc(10px + env(safe-area-inset-top));inset-inline-end:12px'; document.body.append(b); }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
  if (lang !== 'en') return;

  document.documentElement.lang = 'en'; document.documentElement.dir = 'ltr';
  const AR = /[ء-ٰٟ-ۓ]/, ARG = /[ء-ٰٟ-ۓ]/g, EDGE = /^[\s ·•—\-:،.؟!()\[\]+,\/|✓→←«»"]+|[\s ·•—\-:،.؟!()\[\]+,\/|✓→←«»"]+$/g;
  const digits = s => s.replace(/[٠-٩]/g, c => c.charCodeAt(0) - 0x660).replace(/،/g, ',').replace(/؟/g, '?');
  let dict = null, rx = null;

  const turn = text => {
    if (!AR.test(text)) return text;
    const flat = text.replace(/\s+/g, ' '), core = flat.replace(EDGE, '');
    if (dict[core] != null) return digits(flat.replace(core, dict[core]));
    // a sentence put together from several pieces: swap every known piece, and keep the result only if
    // little Arabic is left — otherwise it is somebody's own words and stays untouched
    const before = (flat.match(ARG) || []).length, out = flat.replace(rx, m => dict[m]), after = (out.match(ARG) || []).length;
    return after <= before * 0.25 ? digits(out) : text;
  };
  const ATTRS = ['placeholder', 'aria-label', 'title', 'alt'];
  const walk = root => {
    if (root.nodeType === 3) { const t = turn(root.nodeValue); if (t !== root.nodeValue) root.nodeValue = t; return; }
    if (root.nodeType !== 1 || /^(SCRIPT|STYLE|TEXTAREA|NOSCRIPT)$/.test(root.tagName) || root.hasAttribute('data-keep')) return;
    for (const a of ATTRS) { const v = root.getAttribute(a); if (v && AR.test(v)) { const t = turn(v); if (t !== v) root.setAttribute(a, t); } }
    for (let n = root.firstChild; n; n = n.nextSibling) walk(n);
  };
  const start = () => {
    document.title = turn(document.title); walk(document.body);
    new MutationObserver(list => {
      for (const m of list) {
        if (m.type === 'characterData') walk(m.target);
        else if (m.type === 'attributes') { const v = m.target.getAttribute(m.attributeName); if (v && AR.test(v)) { const t = turn(v); if (t !== v) m.target.setAttribute(m.attributeName, t); } }
        else for (const n of m.addedNodes) walk(n);
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  };
  fetch('/lang-en.json').then(r => r.json()).then(d => {
    dict = d;
    const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    rx = new RegExp('(?<![\\u0621-\\u065F\\u0670-\\u06D3])(?:' + Object.keys(d).sort((a, b) => b.length - a.length).map(esc).join('|') + ')(?![\\u0621-\\u065F\\u0670-\\u06D3])', 'g');
    if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
  }).catch(() => {});
})();
