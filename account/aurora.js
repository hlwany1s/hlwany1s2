/* Sign-in backdrop: an aurora over mountains and still water, in the store's greens.
   The card forms out of the light when the page opens; a wrong code shakes the sky,
   a successful sign-in floods it with light before the account opens.
   window.aurora = { start(card), stop(), storm(), flood(done) } */
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const small = matchMedia('(max-width: 640px)').matches;
  const DPR = Math.min(window.devicePixelRatio || 1, small ? 1 : 1.5);
  const COLORS = [[18, 184, 134], [61, 223, 174], [40, 200, 190], [120, 110, 255], [233, 185, 73]];

  let cv, ctx, W = 0, H = 0, raf = 0, on = false, t0 = 0, last = 0;
  let stars = [], rays = [], ridges = [], parts = [], shots = [], card = null;
  let mx = 0.5, mxs = 0.5, glow = 1, glowTo = 1, storm = 0, flash = 0;

  // small deterministic noise
  const hash = n => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
  const noise = x => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return hash(i) * (1 - u) + hash(i + 1) * u; };
  const mix = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k));
  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

  function build() {
    W = innerWidth; H = innerHeight;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const n = small ? 110 : 190;
    stars = Array.from({ length: n }, (_, i) => ({ x: hash(i + 1) * W, y: hash(i + 99) * H * 0.62, r: 0.4 + hash(i + 7) * 1.1, p: hash(i + 3) * 6.28 }));
    const R = small ? 64 : 120;
    rays = Array.from({ length: R }, (_, i) => {
      const k = i / (R - 1);
      const band = Math.floor(k * (COLORS.length - 1)), f = k * (COLORS.length - 1) - band;
      return { k, c: mix(COLORS[band], COLORS[Math.min(band + 1, COLORS.length - 1)], f), s: hash(i + 11) * 100, w: 0.6 + hash(i + 5) * 1.6 };
    });
    const hz = H * 0.66;
    ridges = [0, 1].map(layer => {
      const pts = [], step = small ? 14 : 10, amp = layer ? H * 0.16 : H * 0.11, off = layer ? 40 : 7;
      for (let x = -step; x <= W + step; x += step) {
        const y = hz - amp * (0.35 + 0.65 * Math.pow(noise(x / (layer ? 140 : 90) + off), 1.6)) - (layer ? 0 : H * 0.02);
        pts.push([x, y]);
      }
      return { pts, layer };
    });
  }

  function drawSky(t) {
    const hz = H * 0.66;
    const g = ctx.createLinearGradient(0, 0, 0, hz);
    g.addColorStop(0, '#020807'); g.addColorStop(0.55, '#04110e'); g.addColorStop(1, '#0a2420');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, hz);
    for (const s of stars) {
      const a = 0.35 + 0.65 * Math.abs(Math.sin(t * 0.0012 + s.p));
      ctx.fillStyle = `rgba(230,255,245,${a * 0.8})`;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.283); ctx.fill();
    }
  }

  function drawAurora(t) {
    const top = H * 0.06, base = H * 0.52;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const bend = (mxs - 0.5) * W * 0.18;
    const sh = storm > 0 ? (Math.random() - 0.5) * 30 * storm : 0;
    for (const r of rays) {
      const n1 = noise(r.k * 6 + t * 0.00018 + r.s), n2 = noise(r.k * 13 - t * 0.00031 + r.s * 2);
      const pull = Math.exp(-Math.pow((r.k - mxs) * 3.2, 2));
      const x = r.k * W + Math.sin(t * 0.0004 + r.k * 9) * W * 0.03 + bend * pull + sh;
      const h = (base - top) * (0.35 + 0.65 * n1) * (0.85 + 0.3 * glow);
      const y0 = base - h - n2 * H * 0.05, y1 = base + n2 * H * 0.04;
      const a = (0.07 + 0.16 * n2) * glow * (1 - 0.5 * storm);
      const c = storm > 0.2 ? mix(r.c, [255, 90, 120], storm * 0.6) : r.c;
      const g = ctx.createLinearGradient(0, y0, 0, y1);
      g.addColorStop(0, rgba(c, 0)); g.addColorStop(0.55, rgba(c, a * 0.55)); g.addColorStop(0.92, rgba(c, a)); g.addColorStop(1, rgba(c, 0));
      ctx.fillStyle = g;
      const w = (W / rays.length) * r.w * 2.2;
      ctx.fillRect(x - w / 2, y0, w, y1 - y0);
    }
    // a soft glow band where the curtains meet the sky
    const hb = ctx.createLinearGradient(0, base - H * 0.12, 0, base + H * 0.06);
    hb.addColorStop(0, 'rgba(61,223,174,0)'); hb.addColorStop(0.7, `rgba(61,223,174,${0.08 * glow})`); hb.addColorStop(1, 'rgba(61,223,174,0)');
    ctx.fillStyle = hb; ctx.fillRect(0, base - H * 0.12, W, H * 0.18);
    ctx.restore();
  }

  function drawRidges() {
    for (const rd of ridges) {
      const top = Math.min(...rd.pts.map(p => p[1]));
      const g = ctx.createLinearGradient(0, top, 0, H * 0.66);
      if (rd.layer) { g.addColorStop(0, '#1b3a36'); g.addColorStop(1, '#081613'); }
      else { g.addColorStop(0, '#2a4d47'); g.addColorStop(1, '#0b1c18'); }
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(rd.pts[0][0], H * 0.66);
      for (const p of rd.pts) ctx.lineTo(p[0], p[1]);
      ctx.lineTo(rd.pts[rd.pts.length - 1][0], H * 0.66); ctx.closePath(); ctx.fill();
      // rim light from the aurora on the front ridge
      if (!rd.layer) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = `rgba(61,223,174,${0.18 * glow})`; ctx.lineWidth = 1.2;
        ctx.beginPath(); rd.pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke();
        ctx.restore();
      }
    }
  }

  function drawWater(t) {
    const hz = H * 0.66, depth = H - hz;
    ctx.save();
    ctx.globalAlpha = 0.42;
    ctx.translate(0, hz * 2); ctx.scale(1, -1);
    ctx.drawImage(cv, 0, Math.round((hz - depth) * DPR), cv.width, Math.round(depth * DPR), 0, hz - depth, W, depth);
    ctx.restore();
    const g = ctx.createLinearGradient(0, hz, 0, H);
    g.addColorStop(0, 'rgba(4,16,14,.35)'); g.addColorStop(1, 'rgba(2,8,7,.92)');
    ctx.fillStyle = g; ctx.fillRect(0, hz, W, depth);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 26; i++) {
      const y = hz + Math.pow(i / 26, 1.7) * depth, x = (hash(i * 3) * W + t * 0.02 * (i % 2 ? 1 : -1)) % W;
      ctx.fillStyle = `rgba(150,240,210,${0.05 * glow})`; ctx.fillRect(x, y, 30 + hash(i) * 120, 1);
    }
    ctx.restore();
  }

  function drawParts(dt) {
    if (!parts.length) return;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    let alive = 0;
    for (const p of parts) {
      p.t = Math.min(1, p.t + dt / p.d);
      const e = 1 - Math.pow(1 - p.t, 3);
      const x = p.x0 + (p.x1 - p.x0) * e + Math.sin(p.t * 6 + p.s) * 14 * (1 - e), y = p.y0 + (p.y1 - p.y0) * e;
      const a = p.t < 1 ? 0.9 : 0;
      if (p.t < 1) alive++;
      ctx.fillStyle = rgba(p.c, a);
      ctx.beginPath(); ctx.arc(x, y, p.r, 0, 6.283); ctx.fill();
    }
    ctx.restore();
    if (!alive) { parts = []; if (card) card.classList.add('formed'); }
  }

  function drawShots(dt) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    shots = shots.filter(s => (s.t += dt) < s.d);
    for (const s of shots) {
      const k = s.t / s.d, x = s.x + s.vx * k, y = s.y + s.vy * k;
      const g = ctx.createLinearGradient(x, y, x - s.vx * 0.18, y - s.vy * 0.18);
      g.addColorStop(0, `rgba(235,255,248,${1 - k})`); g.addColorStop(1, 'rgba(235,255,248,0)');
      ctx.strokeStyle = g; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - s.vx * 0.18, y - s.vy * 0.18); ctx.stroke();
    }
    ctx.restore();
  }

  function frame(now) {
    if (!on) return;
    const dt = Math.min(64, now - (last || now)); last = now;
    const t = now - t0;
    mxs += (mx - mxs) * 0.04;
    glow += (glowTo - glow) * 0.06;
    storm = Math.max(0, storm - dt / 700);
    drawSky(t); drawAurora(t); drawRidges(); drawWater(t); drawShots(dt); drawParts(dt);
    if (flash > 0) { ctx.fillStyle = `rgba(190,255,230,${flash})`; ctx.fillRect(0, 0, W, H); flash = Math.max(0, flash - dt / 900); }
    raf = requestAnimationFrame(frame);
  }

  function formCard() {
    if (!card) return;
    if (reduce) { card.classList.add('formed'); return; }
    card.classList.remove('formed');
    requestAnimationFrame(() => {
      const r = card.getBoundingClientRect();
      const n = small ? 90 : 170;
      parts = Array.from({ length: n }, (_, i) => {
        const edge = i % 4, f = Math.random();
        const x1 = edge === 0 ? r.left + f * r.width : edge === 1 ? r.right : edge === 2 ? r.left + f * r.width : r.left;
        const y1 = edge === 0 ? r.top : edge === 1 ? r.top + f * r.height : edge === 2 ? r.bottom : r.top + f * r.height;
        return { x0: Math.random() * W, y0: H * (0.1 + Math.random() * 0.4), x1, y1, t: 0, d: 700 + Math.random() * 700,
                 r: 0.8 + Math.random() * 1.6, s: Math.random() * 6, c: COLORS[i % 3] };
      });
    });
  }

  function onMove(e) { const p = e.touches ? e.touches[0] : e; if (p) mx = p.clientX / Math.max(1, W); }
  function onTap(e) {
    if (e.target.closest('.card, a, button, input, header')) return;
    if (e.clientY > H * 0.6) return;
    shots.push({ x: e.clientX, y: e.clientY, vx: -W * (0.25 + Math.random() * 0.2), vy: H * (0.12 + Math.random() * 0.1), t: 0, d: 900 });
  }
  function onVis() { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else if (on && !raf) { last = 0; raf = requestAnimationFrame(frame); } }

  function start(el) {
    card = el || card;
    if (!cv) {
      cv = document.createElement('canvas'); cv.className = 'aurora-sky'; cv.setAttribute('aria-hidden', 'true');
      document.body.prepend(cv); ctx = cv.getContext('2d');
      addEventListener('resize', () => { if (on) build(); });
      addEventListener('pointermove', onMove, { passive: true });
      addEventListener('touchmove', onMove, { passive: true });
      addEventListener('click', onTap);
      document.addEventListener('visibilitychange', onVis);
    }
    if (on) return;
    on = true; document.body.classList.add('aurora-on'); build();
    t0 = performance.now(); last = 0; glow = 0.4; glowTo = 1;
    if (reduce) { on = true; drawSky(0); drawAurora(0); drawRidges(); drawWater(0); on = false; card && card.classList.add('formed'); return; }
    // first frame right away, and never leave the card hidden if frames are held back (background tab, slow device)
    drawSky(0); drawAurora(0); drawRidges(); drawWater(0);
    raf = requestAnimationFrame(frame);
    formCard();
    setTimeout(() => { if (card && !card.classList.contains('formed')) { parts = []; card.classList.add('formed'); } }, 2200);
  }
  function stop() {
    on = false; cancelAnimationFrame(raf); raf = 0;
    document.body.classList.remove('aurora-on');
    if (cv) cv.remove(); cv = null;
  }
  function stormNow() {
    if (!card) return;
    storm = 1;
    card.classList.remove('storm'); void card.offsetWidth; card.classList.add('storm');
  }
  function flood(done) {
    if (reduce || !on) { done && done(); return; }
    glowTo = 3.2; flash = 0.0;
    setTimeout(() => { flash = 0.55; }, 380);
    if (card) card.classList.add('flood');
    setTimeout(() => { glowTo = 1; done && done(); }, 900);
  }

  window.aurora = { start, stop, storm: stormNow, flood };
})();
