/* Shared motion for the store pages: smooth wheel scrolling, sections that rise in as they are reached,
   numbers that count up. Built on GSAP + ScrollTrigger + Lenis; does nothing when they are missing or
   when the visitor asked for reduced motion. */
(() => {
  'use strict';
  const G = window.gsap, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ok = !!G && !calm;
  if (ok && window.ScrollTrigger) G.registerPlugin(ScrollTrigger);
  // Lenis smooths the mouse wheel only; phones keep their own native scrolling.
  if (ok && window.Lenis && matchMedia('(pointer: fine)').matches) {
    const lenis = new Lenis({ duration: 1.05 });
    if (window.ScrollTrigger) lenis.on('scroll', ScrollTrigger.update);
    G.ticker.add(t => lenis.raf(t * 1000)); G.ticker.lagSmoothing(0);
  }
  const seen = new WeakSet();
  window.motion = {
    // Each matched element rises in once: at load if it is on screen, otherwise when scrolled to.
    reveal(sel) {
      const els = [...document.querySelectorAll(sel)].filter(e => !e.hidden && !seen.has(e)); els.forEach(e => seen.add(e));
      if (!ok || !els.length) return;
      G.set(els, { opacity: 0, y: 22 });
      if (!window.ScrollTrigger) { G.to(els, { opacity: 1, y: 0, duration: .6, stagger: .07, ease: 'power3.out' }); return; }
      ScrollTrigger.batch(els, { start: 'top 92%', once: true, onEnter: b => G.to(b, { opacity: 1, y: 0, duration: .65, stagger: .08, ease: 'power3.out', clearProps: 'transform' }) });
      // the wallet card's light moves across it as the page scrolls
      const w = document.getElementById('wallet');
      if (w && !w.dataset.sheen) { w.dataset.sheen = '1'; G.fromTo(w, { '--sheen': '-30%' }, { '--sheen': '110%', ease: 'none', scrollTrigger: { trigger: w, start: 'top bottom', end: 'bottom top', scrub: .6 } }); }
    },
    // Counts a number up to its value. fmt turns the number into the text shown.
    count(el, to, fmt) {
      const from = Number(el.dataset.val || 0); el.dataset.val = to;
      if (!ok || from === to) { el.textContent = fmt(to); return; }
      const o = { v: from }; G.to(o, { v: to, duration: .9, ease: 'power2.out', onUpdate: () => { el.textContent = fmt(Math.round(o.v)); }, onComplete: () => { el.textContent = fmt(to); } });
    }
  };
})();
