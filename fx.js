/* Premium motion layer for the store front. Nothing on the page moves or changes place: this only paints
   behind the hero and adds light to what is already there.
   Hero backdrops:  aurora (curtains of light over a lake) · liquid (flowing silk of light, WebGL) · globe (a planet of
   dots rising behind the title, orders flying out of Egypt).
   Everywhere: a soft light that follows the mouse, package cards that tilt with a glare, a light burst when an order is sent.
   Pick with ?fx=aurora|liquid|globe|off (a picker shows on the preview). Reduced motion: still frames, no extras. */
(() => {
  'use strict';
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const FINE = matchMedia('(hover:hover) and (pointer:fine)').matches;
  const SMALL = matchMedia('(max-width: 640px)').matches;
  const MODES = ['off', 'aurora', 'liquid', 'globe'];
  const DEFAULT = 'off';           // what visitors get until the owner picks one
  const hero = document.getElementById('hero');
  if (!hero) return;

  const qs = new URLSearchParams(location.search);
  let picker = false, mode = DEFAULT;
  try {
    if (qs.has('fx')) { localStorage.setItem('7l_fxpick', '1'); if (MODES.includes(qs.get('fx'))) localStorage.setItem('7l_fx', qs.get('fx')); }
    picker = localStorage.getItem('7l_fxpick') === '1';
    if (picker && MODES.includes(localStorage.getItem('7l_fx'))) mode = localStorage.getItem('7l_fx');
  } catch (e) { if (MODES.includes(qs.get('fx'))) { mode = qs.get('fx'); picker = true; } }

  const hash = n => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
  const noise = x => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return hash(i) * (1 - u) + hash(i + 1) * u; };
  const noise2 = (x, y) => noise(x + noise(y * 1.7) * 3.1) * 0.6 + noise(y * 1.3 + noise(x * 0.9) * 2.3) * 0.4;
  const mix = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k));
  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  const BRAND = [[18, 184, 134], [61, 223, 174], [40, 200, 190], [120, 110, 255], [233, 185, 73]];

  /* ---------- the hero canvas ---------- */
  let cv = null, scene = null, raf = 0, last = 0, visible = true, mx = 0.5, my = 0.5;
  const box = () => { const r = hero.getBoundingClientRect(); return { w: innerWidth, h: Math.round(r.height + 64) }; };
  function mount(kind) {
    cv = document.createElement(kind === 'liquid' ? 'canvas' : 'canvas');
    cv.className = 'fxsky'; cv.setAttribute('aria-hidden', 'true');
    hero.prepend(cv); hero.classList.add('fx-on');
  }
  function unmount() {
    cancelAnimationFrame(raf); raf = 0;
    if (scene && scene.dispose) scene.dispose();
    scene = null; if (cv) cv.remove(); cv = null; hero.classList.remove('fx-on');
  }
  function loop(now) {
    raf = 0;
    if (!scene || !visible || document.hidden) return;
    const dt = Math.min(64, now - (last || now)); last = now;
    scene.frame(now, dt);
    raf = requestAnimationFrame(loop);
  }
  const kick = () => { if (!raf && scene && visible && !document.hidden && !RM) { last = 0; raf = requestAnimationFrame(loop); } };
  new IntersectionObserver(es => { visible = es[0].isIntersecting; kick(); }).observe(hero);
  document.addEventListener('visibilitychange', kick);
  addEventListener('resize', () => { if (scene) { scene.size(); if (RM) scene.frame(0, 16); } });
  hero.addEventListener('pointermove', e => { const r = hero.getBoundingClientRect(); mx = (e.clientX - r.left) / r.width; my = (e.clientY - r.top) / r.height; }, { passive: true });

  function size2d(c, scale) {
    const { w, h } = box(), d = Math.min(devicePixelRatio || 1, SMALL ? 1 : 1.5) * (scale || 1);
    c.width = Math.round(w * d); c.height = Math.round(h * d); c.style.width = w + 'px'; c.style.height = h + 'px';
    return { w, h, d };
  }

  /* --- A: aurora over a lake --- */
  function Aurora() {
    const ctx = cv.getContext('2d'); let W, H, D, stars = [], rays = [], ridge = [], t0 = performance.now(), mxs = 0.5;
    function size() {
      ({ w: W, h: H, d: D } = size2d(cv)); ctx.setTransform(D, 0, 0, D, 0, 0);
      stars = Array.from({ length: SMALL ? 70 : 140 }, (_, i) => ({ x: hash(i + 1) * W, y: hash(i + 9) * H * 0.6, r: 0.4 + hash(i + 3), p: hash(i + 5) * 6.3 }));
      const R = SMALL ? 56 : 110;
      rays = Array.from({ length: R }, (_, i) => { const k = i / (R - 1), b = Math.floor(k * 4), f = k * 4 - b;
        return { k, c: mix(BRAND[b], BRAND[Math.min(b + 1, 4)], f), s: hash(i + 11) * 100, w: 0.6 + hash(i + 7) * 1.6 }; });
      const hz = H * 0.8; ridge = [];
      for (let x = -12; x <= W + 12; x += 12) ridge.push([x, hz - H * 0.09 * (0.3 + 0.7 * Math.pow(noise(x / 110 + 7), 1.5))]);
    }
    function frame(now) {
      const t = now - t0, hz = H * 0.8; mxs += (mx - mxs) * 0.04;
      ctx.clearRect(0, 0, W, H);
      const g = ctx.createLinearGradient(0, 0, 0, hz); g.addColorStop(0, '#020807'); g.addColorStop(1, '#0a2420');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, hz);
      for (const s of stars) { ctx.fillStyle = `rgba(230,255,245,${0.25 + 0.6 * Math.abs(Math.sin(t * 0.0012 + s.p))})`; ctx.fillRect(s.x, s.y, s.r, s.r); }
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const top = H * 0.02, base = H * 0.62, bend = (mxs - 0.5) * W * 0.16;
      for (const r of rays) {
        const n1 = noise(r.k * 6 + t * 0.00018 + r.s), n2 = noise(r.k * 13 - t * 0.0003 + r.s * 2), pull = Math.exp(-Math.pow((r.k - mxs) * 3, 2));
        const x = r.k * W + Math.sin(t * 0.0004 + r.k * 9) * W * 0.03 + bend * pull;
        const y0 = base - (base - top) * (0.35 + 0.65 * n1) - n2 * H * 0.05, y1 = base + n2 * H * 0.05, a = 0.06 + 0.15 * n2;
        const gg = ctx.createLinearGradient(0, y0, 0, y1);
        gg.addColorStop(0, rgba(r.c, 0)); gg.addColorStop(0.6, rgba(r.c, a * 0.5)); gg.addColorStop(0.93, rgba(r.c, a)); gg.addColorStop(1, rgba(r.c, 0));
        ctx.fillStyle = gg; const w = (W / rays.length) * r.w * 2.2; ctx.fillRect(x - w / 2, y0, w, y1 - y0);
      }
      ctx.restore();
      ctx.fillStyle = '#0b1f1b'; ctx.beginPath(); ctx.moveTo(ridge[0][0], hz); ridge.forEach(p => ctx.lineTo(p[0], p[1])); ctx.lineTo(W + 12, hz); ctx.fill();
      ctx.save(); ctx.globalAlpha = 0.35; ctx.translate(0, hz * 2); ctx.scale(1, -1);
      const depth = H - hz; ctx.drawImage(cv, 0, Math.round((hz - depth) * D), cv.width, Math.round(depth * D), 0, hz - depth, W, depth); ctx.restore();
      const wg = ctx.createLinearGradient(0, hz, 0, H); wg.addColorStop(0, 'rgba(4,16,14,.4)'); wg.addColorStop(1, 'rgba(6,18,14,1)');
      ctx.fillStyle = wg; ctx.fillRect(0, hz, W, H - hz);
    }
    size(); return { frame, size };
  }

  /* --- B: liquid light (WebGL, domain-warped noise) --- */
  function Liquid() {
    const gl = cv.getContext('webgl', { antialias: false, alpha: false, premultipliedAlpha: false });
    if (!gl) return Aurora();
    const vs = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
    const fs = `precision mediump float;uniform vec2 R;uniform float T;uniform vec2 M;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p),u=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),u.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),u.x),u.y);}
float fb(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*n(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return v;}
void main(){vec2 uv=gl_FragCoord.xy/R;vec2 p=uv*vec2(R.x/R.y,1.)*1.5;float t=T*.045;vec2 m=(M-.5)*.7;
vec2 q=vec2(fb(p+t+m),fb(p+vec2(5.2,1.3)-t));
vec2 r=vec2(fb(p+3.*q+vec2(1.7,9.2)+t*1.3),fb(p+3.*q+vec2(8.3,2.8)-t));
float f=fb(p+2.6*r);
vec3 base=vec3(.024,.07,.055);
vec3 c=mix(base,vec3(.07,.72,.52),smoothstep(.3,.85,f));
c=mix(c,vec3(.32,.95,.76),smoothstep(.5,1.,length(q))*.75);
c=mix(c,vec3(.91,.72,.29),smoothstep(.72,1.,r.x)*.38);
c=mix(c,vec3(.47,.43,1.),smoothstep(.72,1.,r.y)*.2);
float v=smoothstep(1.15,.15,length((uv-vec2(.5,.55))*vec2(1.,1.3)));
c=mix(base,c,.45+.55*v);c=mix(base,c,smoothstep(.0,.38,uv.y));
gl_FragColor=vec4(c,1.);}`;
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
    const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return Aurora();
    gl.useProgram(pr);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const uR = gl.getUniformLocation(pr, 'R'), uT = gl.getUniformLocation(pr, 'T'), uM = gl.getUniformLocation(pr, 'M');
    const t0 = performance.now(); let mxs = 0.5, mys = 0.5, skip = 0;
    function size() { size2d(cv, SMALL ? 0.45 : 0.6); gl.viewport(0, 0, cv.width, cv.height); }
    function frame(now) {
      if (SMALL && (skip = (skip + 1) % 2)) return;      // phones: 30 frames a second is plenty
      mxs += (mx - mxs) * 0.03; mys += (my - mys) * 0.03;
      gl.uniform2f(uR, cv.width, cv.height); gl.uniform1f(uT, (now - t0) / 1000 + 20); gl.uniform2f(uM, mxs, 1 - mys);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    size(); return { frame, size, dispose() { const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); } };
  }

  /* --- C: a planet of dots rising behind the title, orders flying out of Egypt --- */
  function Globe() {
    const ctx = cv.getContext('2d'); let W, H, D, R, cx, cy, pts = [], arcs = [], nextArc = 0, rot = -0.54, rots = rot, tt = 0;
    const EG = [26.8, 30.8];
    const CITIES = [[24.7, 46.7], [25.2, 55.3], [41.0, 29.0], [51.5, -0.1], [40.7, -74.0], [29.4, 48.0], [33.9, 35.5], [48.9, 2.35], [25.3, 51.5], [21.5, 39.2]];
    const toV = (lat, lon) => { const a = lat * Math.PI / 180, b = lon * Math.PI / 180; return [Math.cos(a) * Math.sin(b), Math.sin(a), Math.cos(a) * Math.cos(b)]; };
    function size() {
      ({ w: W, h: H, d: D } = size2d(cv)); ctx.setTransform(D, 0, 0, D, 0, 0);
      R = Math.max(W * (SMALL ? 0.62 : 0.4), H * 0.62); cx = W / 2; cy = H + R * 0.15;
      if (!pts.length) {
        const N = SMALL ? 2200 : 3800, ga = Math.PI * (3 - Math.sqrt(5));
        for (let i = 0; i < N; i++) {
          const y = 1 - (i / (N - 1)) * 2, r = Math.sqrt(1 - y * y), th = ga * i;
          const v = [Math.cos(th) * r, y, Math.sin(th) * r];
          const lat = Math.asin(v[1]) * 180 / Math.PI, lon = Math.atan2(v[0], v[2]) * 180 / Math.PI;
          v.land = noise2(lon / 38 + 10, lat / 30 + 4) > 0.46 || (Math.abs(lat - EG[0]) < 9 && Math.abs(lon - EG[1]) < 9); pts.push(v);
        }
      }
    }
    const rotP = (v, ry, rx) => {
      let [x, y, z] = v; const c = Math.cos(ry), s = Math.sin(ry); [x, z] = [x * c + z * s, -x * s + z * c];
      const c2 = Math.cos(rx), s2 = Math.sin(rx); [y, z] = [y * c2 - z * s2, y * s2 + z * c2]; return [x, y, z];
    };
    const slerp = (a, b, t) => { const d = Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])) || 1e-6, s = Math.sin(d);
      const k1 = Math.sin((1 - t) * d) / s, k2 = Math.sin(t * d) / s; return [a[0] * k1 + b[0] * k2, a[1] * k1 + b[1] * k2, a[2] * k1 + b[2] * k2]; };
    function frame(now, dt) {
      tt += dt; rot = -0.54 + Math.sin(tt * 0.00011) * 0.55; rots += ((rot + (mx - 0.5) * 0.6) - rots) * 0.05;
      const rx = 0.42 + (my - 0.5) * 0.1;
      ctx.clearRect(0, 0, W, H);
      const atm = ctx.createRadialGradient(cx, cy, R * 0.92, cx, cy, R * 1.22);
      atm.addColorStop(0, 'rgba(61,223,174,.22)'); atm.addColorStop(1, 'rgba(61,223,174,0)');
      ctx.fillStyle = atm; ctx.beginPath(); ctx.arc(cx, cy, R * 1.22, 0, 6.283); ctx.fill();
      const body = ctx.createRadialGradient(cx - R * 0.3, cy - R * 0.5, R * 0.1, cx, cy, R);
      body.addColorStop(0, '#0f3a30'); body.addColorStop(1, '#04100d');
      ctx.fillStyle = body; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 6.283); ctx.fill();
      for (const v of pts) {
        const [x, y, z] = rotP(v, rots, rx); if (z < -0.05) continue;
        const sx = cx + x * R, sy = cy - y * R; if (sy > H + 4 || sy < -4) continue;
        if (v.land) { ctx.fillStyle = `rgba(167,243,208,${0.3 + 0.7 * z})`; const s = 1.2 + 1.6 * z; ctx.fillRect(sx, sy, s, s); }
        else { ctx.fillStyle = `rgba(120,200,175,${0.05 + 0.12 * z})`; ctx.fillRect(sx, sy, 1, 1); }
      }
      const eg = rotP(toV(...EG), rots, rx);
      if (eg[2] > 0) {
        const ex = cx + eg[0] * R, ey = cy - eg[1] * R, pulse = (now % 1800) / 1800;
        ctx.strokeStyle = `rgba(233,185,73,${0.8 * (1 - pulse)})`; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(ex, ey, 4 + pulse * 18, 0, 6.283); ctx.stroke();
        ctx.fillStyle = '#E9B949'; ctx.beginPath(); ctx.arc(ex, ey, 3.2, 0, 6.283); ctx.fill();
      }
      if (now > nextArc) { arcs.push({ to: toV(...CITIES[Math.floor(Math.random() * CITIES.length)]), t: 0 }); nextArc = now + 1100 + Math.random() * 900; }
      const a0 = toV(...EG);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      arcs = arcs.filter(a => (a.t += dt / 2600) < 1.35);
      for (const a of arcs) {
        const head = Math.min(1, a.t), tail = Math.max(0, a.t - 0.35), fade = a.t > 1 ? 1 - (a.t - 1) / 0.35 : 1;
        ctx.beginPath(); let started = false, hx = 0, hy = 0;
        for (let k = tail; k <= head + 1e-6; k += 0.02) {
          const v = slerp(a0, a.to, k), lift = 1 + Math.sin(Math.PI * k) * 0.18, p = rotP([v[0] * lift, v[1] * lift, v[2] * lift], rots, rx);
          const sx = cx + p[0] * R, sy = cy - p[1] * R; hx = sx; hy = sy;
          if (!started) { ctx.moveTo(sx, sy); started = true; } else ctx.lineTo(sx, sy);
        }
        ctx.strokeStyle = `rgba(61,223,174,${0.55 * fade})`; ctx.lineWidth = 1.4; ctx.stroke();
        if (a.t < 1) { ctx.fillStyle = 'rgba(220,255,240,.95)'; ctx.beginPath(); ctx.arc(hx, hy, 2.4, 0, 6.283); ctx.fill(); }
      }
      ctx.restore();
    }
    size(); return { frame, size };
  }

  function setMode(m) {
    mode = MODES.includes(m) ? m : DEFAULT;
    try { if (picker) localStorage.setItem('7l_fx', mode); } catch (e) {}
    unmount();
    document.documentElement.classList.toggle('fx', mode !== 'off');
    if (mode !== 'off') {
      mount(mode);
      scene = mode === 'aurora' ? Aurora() : mode === 'liquid' ? Liquid() : Globe();
      scene.frame(performance.now(), 16);
      if (window.gsap && !RM) gsap.fromTo(cv, { opacity: 0 }, { opacity: 1, duration: 1.4, ease: 'none' });
      kick();
    }
    if (pick) pick.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.m === mode)));
  }

  /* ---------- light that follows the mouse ---------- */
  if (FINE && !RM) {
    const spot = document.createElement('div'); spot.className = 'fx-spot'; spot.setAttribute('aria-hidden', 'true'); document.body.append(spot);
    let x = -500, y = -500, sx = x, sy = y, run = false;
    const step = () => { sx += (x - sx) * 0.12; sy += (y - sy) * 0.12; spot.style.transform = `translate(${sx - 300}px,${sy - 300}px)`;
      if (Math.abs(x - sx) + Math.abs(y - sy) > 0.5) requestAnimationFrame(step); else run = false; };
    addEventListener('pointermove', e => { x = e.clientX; y = e.clientY; if (!run) { run = true; requestAnimationFrame(step); } }, { passive: true });
  }

  /* ---------- package cards: tilt and glare under the hand; a light sweep when they arrive on phones ---------- */
  if (!RM) {
    if (FINE) {
      let cur = null;
      document.addEventListener('pointermove', e => {
        if (!document.documentElement.classList.contains('fx')) return;
        const t = e.target.closest && e.target.closest('.tkt');
        if (cur && cur !== t) { cur.style.removeProperty('--rx'); cur.style.removeProperty('--ry'); cur.classList.remove('fx-hot'); }
        cur = t; if (!t) return;
        const r = t.getBoundingClientRect(), nx = (e.clientX - r.left) / r.width, ny = (e.clientY - r.top) / r.height;
        t.style.setProperty('--ry', ((nx - 0.5) * 14).toFixed(2) + 'deg'); t.style.setProperty('--rx', (-(ny - 0.5) * 12).toFixed(2) + 'deg');
        t.style.setProperty('--gx', (nx * 100).toFixed(1) + '%'); t.style.setProperty('--gy', (ny * 100).toFixed(1) + '%'); t.classList.add('fx-hot');
      }, { passive: true });
    } else {
      const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('fx-in'); io.unobserve(e.target); } }), { threshold: 0.5 });
      new MutationObserver(() => document.querySelectorAll('.tkt:not(.fx-seen)').forEach(t => { t.classList.add('fx-seen'); io.observe(t); }))
        .observe(document.body, { childList: true, subtree: true });
    }
  }

  /* ---------- order sent: a ring of light and sparks from the check mark ---------- */
  function burst(el) {
    if (RM || !document.documentElement.classList.contains('fx')) return;
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    const c = document.createElement('canvas'); c.className = 'fx-burst'; c.setAttribute('aria-hidden', 'true');
    const d = Math.min(devicePixelRatio || 1, 2); c.width = innerWidth * d; c.height = innerHeight * d; document.body.append(c);
    const g = c.getContext('2d'); g.scale(d, d);
    const sparks = Array.from({ length: SMALL ? 50 : 90 }, (_, i) => { const a = Math.random() * 6.283, v = 2 + Math.random() * 7;
      return { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1.5, c: BRAND[i % 5], r: 1 + Math.random() * 2.2 }; });
    const t0 = performance.now();
    const tick = now => {
      const k = (now - t0) / 1100; g.clearRect(0, 0, innerWidth, innerHeight);
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 2; i++) { const kk = Math.max(0, k - i * 0.12); g.strokeStyle = `rgba(61,223,174,${Math.max(0, 0.75 - kk)})`; g.lineWidth = 3 - i;
        g.beginPath(); g.arc(x, y, 20 + kk * 220, 0, 6.283); g.stroke(); }
      const glow = g.createRadialGradient(x, y, 0, x, y, 140); glow.addColorStop(0, `rgba(61,223,174,${Math.max(0, 0.45 - k * 0.5)})`); glow.addColorStop(1, 'rgba(61,223,174,0)');
      g.fillStyle = glow; g.fillRect(x - 140, y - 140, 280, 280);
      for (const s of sparks) { s.x += s.vx; s.y += s.vy; s.vy += 0.12; s.vx *= 0.985; g.fillStyle = rgba(s.c, Math.max(0, 1 - k)); g.beginPath(); g.arc(s.x, s.y, s.r, 0, 6.283); g.fill(); }
      if (k < 1) requestAnimationFrame(tick); else c.remove();
    };
    requestAnimationFrame(tick);
  }
  const ck = document.getElementById('ckBox');
  if (ck) new MutationObserver(() => { const b = document.getElementById('doneBig'); if (b && !b.dataset.fx) { b.dataset.fx = '1'; setTimeout(() => burst(b), 120); } })
    .observe(ck, { childList: true, subtree: true });

  /* ---------- the picker (preview only) ---------- */
  let pick = null;
  if (picker) {
    pick = document.createElement('div'); pick.className = 'fx-pick'; pick.setAttribute('role', 'group'); pick.setAttribute('aria-label', 'شكل الحركة');
    pick.innerHTML = '<span>شكل الحركة</span>' + [['off', 'الحالي'], ['aurora', 'شفق'], ['liquid', 'نور سائل'], ['globe', 'كوكب']]
      .map(([m, l]) => `<button type="button" data-m="${m}">${l}</button>`).join('');
    pick.addEventListener('click', e => { const b = e.target.closest('button'); if (b) setMode(b.dataset.m); });
    document.body.append(pick);
  }
  setMode(mode);
})();
