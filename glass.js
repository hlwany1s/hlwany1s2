/* 7lwany Store — liquid glass (tester).
   Off for everyone. Turn on with ?glass=1, off with ?glass=0 (remembered on this device).
   Chrome / Edge / Android: real refraction — an SVG displacement map bends what's behind each piece of glass at its rim.
   iPhone / Safari / Firefox: same glass without the bending (blur, saturation, rim light, moving highlight). */
(() => {
  const KEY = '7l_glass';
  try {
    const q = new URLSearchParams(location.search).get('glass');
    if (q === '1') localStorage.setItem(KEY, '1');
    if (q === '0') localStorage.removeItem(KEY);
    if (localStorage.getItem(KEY) !== '1') return;
  } catch (_) { return; }

  const ua = navigator.userAgent;
  const REFRACT = /Chrome\/|Chromium\/|Edg\//.test(ua) && !/iPhone|iPad|iPod/.test(ua) && !matchMedia('(prefers-reduced-transparency: reduce)').matches;
  const root = document.documentElement;
  root.classList.add('lg-on');
  if (REFRACT) root.classList.add('lg-refract');

  const TARGETS = ['.nav', '.hlive', '.hf:not(.coin)', '.me-btn', '.support a', '.portal .go', '.tkt .face .val', '.ck .box', '.ck .item', '.ck .x', '.rc-rows', '.rc-no'];

  const css = `
html.lg-on .lg{isolation:isolate;
  background:radial-gradient(120% 90% at var(--lx,30%) var(--ly,0%),rgba(255,255,255,.20),rgba(255,255,255,.04) 45%,rgba(255,255,255,.02) 70%),rgba(255,255,255,.035)!important;
  border-color:transparent!important;
  -webkit-backdrop-filter:blur(10px) saturate(190%) brightness(1.08);backdrop-filter:blur(10px) saturate(190%) brightness(1.08);
  box-shadow:inset 1.5px 1.5px 0 -.5px rgba(255,255,255,.55),inset -1px -1px 0 -.5px rgba(255,255,255,.28),inset 0 0 0 1px rgba(255,255,255,.09),inset 0 -14px 24px -18px rgba(255,255,255,.25),0 12px 34px rgba(0,0,0,.38)!important}
html.lg-refract .lg{-webkit-backdrop-filter:var(--lgf) saturate(185%) brightness(1.07);backdrop-filter:var(--lgf) saturate(185%) brightness(1.07)}
html.lg-on .support a.wa.lg{background:radial-gradient(120% 90% at var(--lx,30%) var(--ly,0%),rgba(255,255,255,.28),transparent 55%),rgba(37,211,102,.42)!important}
html.lg-on .support a.tg.lg{background:radial-gradient(120% 90% at var(--lx,30%) var(--ly,0%),rgba(255,255,255,.28),transparent 55%),rgba(34,158,217,.42)!important}
html.lg-on .portal .go.lg{color:#fff!important}
html.lg-on .tkt .face .val.lg{color:#0B1D17!important;background:radial-gradient(120% 90% at var(--lx,30%) var(--ly,0%),rgba(255,255,255,.75),rgba(255,255,255,.35) 60%)!important}
html.lg-on .hf.lg{padding:9px;border-radius:26%!important;overflow:visible}
html.lg-on .hf.lg img{border-radius:22%}
html.lg-on .ck{-webkit-backdrop-filter:blur(2px);backdrop-filter:blur(2px);background:rgba(3,10,18,.45)}
html.lg-on .ck .box.lg{background:radial-gradient(120% 60% at var(--lx,50%) 0%,rgba(255,255,255,.14),transparent 50%),rgba(10,28,22,.42)!important}
html.lg-on .nav.lg a.on,html.lg-on .nav.lg a:hover{background:rgba(255,255,255,.88)}
.lg-tag{position:fixed;left:50%;top:74px;transform:translateX(-50%);white-space:nowrap;z-index:70;display:flex;align-items:center;gap:8px;padding:8px 8px 8px 14px;border-radius:99px;font:600 12.5px system-ui,-apple-system,sans-serif;color:#fff;direction:rtl}
.lg-tag button{border:0;border-radius:99px;padding:6px 12px;font:inherit;cursor:pointer;background:#fff;color:#06120E}
`;
  const style = document.createElement('style'); style.textContent = css; document.head.appendChild(style);

  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.setAttribute('aria-hidden', 'true');
  svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
  const defs = document.createElementNS(NS, 'defs'); svg.appendChild(defs);
  document.body.appendChild(svg);

  /* Displacement map for a rounded rectangle: inside a rim of width `bez`, every pixel samples
     from further inside along the edge normal, following a convex lens profile — that's the bend. */
  function mapFor(w, h, r) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'), img = g.createImageData(w, h), d = img.data;
    r = Math.min(r, w / 2, h / 2);
    const bez = Math.max(6, Math.min(26, Math.min(w, h) * .32));
    const hw = w / 2, hh = h / 2;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const px = x + .5 - hw, py = y + .5 - hh;
      const ax = Math.abs(px), ay = Math.abs(py);
      const qx = ax - (hw - r), qy = ay - (hh - r);
      let dist, nx, ny;
      if (qx > 0 && qy > 0) { const l = Math.hypot(qx, qy) || 1; dist = r - l; nx = qx / l; ny = qy / l; }
      else if (qx > qy) { dist = hw - ax; nx = 1; ny = 0; }
      else { dist = hh - ay; nx = 0; ny = 1; }
      nx *= Math.sign(px) || 1; ny *= Math.sign(py) || 1;
      let m = 0;
      if (dist < bez && dist > -1) {
        const s = Math.max(0, dist) / bez, u = 1 - s;
        m = Math.min(1, u * u * (1.6 - .6 * u) * 1.15); // strongest at the rim, fades to flat inside
      }
      const i = (y * w + x) * 4;
      d[i] = 128 - nx * m * 127; d[i + 1] = 128 - ny * m * 127; d[i + 2] = 128; d[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return c.toDataURL();
  }

  let seq = 0;
  const seen = new WeakSet();
  const ro = window.ResizeObserver ? new ResizeObserver(es => es.forEach(e => schedule(e.target))) : null;
  const pending = new Set(); let tm = 0;
  function schedule(el) { pending.add(el); clearTimeout(tm); tm = setTimeout(() => { pending.forEach(build); pending.clear(); }, 120); }

  function build(el) {
    if (!REFRACT || !el.isConnected) return;
    const w = Math.round(el.offsetWidth), h = Math.round(el.offsetHeight);
    if (w < 8 || h < 8 || w * h > 900000) return;
    const key = w + 'x' + h;
    if (el._lgKey === key) return;
    el._lgKey = key;
    const r = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
    const id = el._lgId || (el._lgId = 'lg' + (++seq));
    let f = document.getElementById(id);
    if (!f) { f = document.createElementNS(NS, 'filter'); f.id = id; defs.appendChild(f); }
    const scale = Math.max(14, Math.min(46, Math.min(w, h) * .55));
    f.setAttribute('x', '0'); f.setAttribute('y', '0'); f.setAttribute('width', w); f.setAttribute('height', h);
    f.setAttribute('filterUnits', 'userSpaceOnUse'); f.setAttribute('primitiveUnits', 'userSpaceOnUse');
    f.setAttribute('color-interpolation-filters', 'sRGB');
    f.innerHTML =
      `<feGaussianBlur in="SourceGraphic" stdDeviation="1.6" result="b"/>` +
      `<feImage href="${mapFor(w, h, r)}" x="0" y="0" width="${w}" height="${h}" result="m" preserveAspectRatio="none"/>` +
      `<feDisplacementMap in="b" in2="m" scale="${scale}" xChannelSelector="R" yChannelSelector="G" result="d"/>` +
      // a hint of chromatic split on the rim, like real glass
      `<feDisplacementMap in="b" in2="m" scale="${scale * 1.12}" xChannelSelector="R" yChannelSelector="G" result="dr"/>` +
      `<feColorMatrix in="dr" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="rr"/>` +
      `<feColorMatrix in="d" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0" result="gb"/>` +
      `<feBlend in="rr" in2="gb" mode="screen"/>`;
    el.style.setProperty('--lgf', `url(#${id})`);
  }

  function attach(el) {
    if (seen.has(el)) return; seen.add(el);
    el.classList.add('lg');
    if (REFRACT) { build(el); ro && ro.observe(el); }
  }
  const scan = () => TARGETS.forEach(s => document.querySelectorAll(s).forEach(attach));
  scan();
  new MutationObserver(() => { clearTimeout(scan.t); scan.t = setTimeout(scan, 60); })
    .observe(document.body, { childList: true, subtree: true });

  // moving highlight: follows the pointer on desktop, the scroll on phones
  const light = (x, y) => document.querySelectorAll('.lg').forEach(el => {
    const b = el.getBoundingClientRect();
    el.style.setProperty('--lx', Math.max(-20, Math.min(120, (x - b.left) / b.width * 100)).toFixed(1) + '%');
    el.style.setProperty('--ly', Math.max(-30, Math.min(130, (y - b.top) / b.height * 100)).toFixed(1) + '%');
  });
  let raf = 0, px = innerWidth * .3, py = 0;
  const ask = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; light(px, py); }); };
  if (matchMedia('(pointer:fine)').matches) addEventListener('pointermove', e => { px = e.clientX; py = e.clientY; ask(); }, { passive: true });
  else addEventListener('scroll', () => { const t = scrollY / 400; px = innerWidth * (.5 + .45 * Math.sin(t)); py = innerHeight * .15; ask(); }, { passive: true });

  // small tester tag so the owner can flip back and compare
  const tag = document.createElement('div'); tag.className = 'lg-tag lg';
  tag.innerHTML = `<span>${REFRACT ? 'ليكويد جلاس — انكسار كامل' : 'ليكويد جلاس — بدون انكسار (سفاري)'}</span><button type="button">قفّله</button>`;
  tag.querySelector('button').onclick = () => { try { localStorage.removeItem(KEY); } catch (_) {} location.href = location.pathname; };
  document.body.appendChild(tag);
  attach(tag);
})();
