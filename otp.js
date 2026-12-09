/* 7lwany Store — glassy OTP boxes.
   Turns every <input autocomplete="one-time-code"> into glass tiles that fill digit by digit.
   The real input stays on top (invisible), so paste, SMS/mail autofill and the page's own code keep working.
   States: typing → full → verifying (tiles orbit a ring) → ok (green) / fail (red, shake, back to the row).
   Pages can drive it: otpFx.busy(el, on), otpFx.ok(el), otpFx.fail(el).
   Inputs with data-otp="auto" submit themselves when full, so they start orbiting on the last digit. */
(() => {
  if (window.otpFx) return;
  const RM = matchMedia('(prefers-reduced-motion: reduce)');
  const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');

  const css = `
.otpx{position:relative;display:block;width:100%;direction:ltr;margin:4px 0 2px;-webkit-tap-highlight-color:transparent;transition:height .55s cubic-bezier(.2,.8,.2,1)}
.otpx[hidden],.otpx:has(> input[hidden]){display:none}
.otpx > input{position:absolute!important;inset:0;width:100%!important;height:100%!important;margin:0!important;padding:0!important;border:0!important;outline:0!important;background:transparent!important;color:transparent!important;caret-color:transparent!important;font-size:16px!important;letter-spacing:0!important;box-shadow:none!important;z-index:3;cursor:text;opacity:.01}
.otpx > input::selection{background:transparent}
.otpx-ring{position:absolute;left:50%;top:50%;border-radius:50%;border:1.5px dashed rgba(233,185,73,.38);transform:scale(.4);opacity:0;pointer-events:none;transition:opacity .45s,transform .6s cubic-bezier(.2,.8,.2,1),border-color .4s}
.otpx-mid{position:absolute;left:50%;top:50%;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:14px;display:grid;place-items:center;color:#E9B949;border:1px solid rgba(233,185,73,.45);background:rgba(233,185,73,.07);opacity:0;transform:scale(.5);pointer-events:none;transition:opacity .35s,transform .45s cubic-bezier(.3,1.6,.5,1),color .3s,border-color .3s,background .3s}
.otpx-mid svg{width:22px;height:22px}
.otpx-mid .ck{display:none}
.otpx-t{position:absolute;left:50%;top:50%;border-radius:28%;display:grid;place-items:center;will-change:transform;pointer-events:none;
  background:linear-gradient(150deg,rgba(255,255,255,.13),rgba(255,255,255,.025) 55%,rgba(0,0,0,.18));
  -webkit-backdrop-filter:blur(10px) saturate(140%);backdrop-filter:blur(10px) saturate(140%);
  box-shadow:inset 0 1px 0 rgba(255,255,255,.2),inset 0 -10px 18px rgba(0,0,0,.25),0 10px 24px rgba(0,0,0,.4);
  transition:box-shadow .3s}
.otpx-t::before{content:"";position:absolute;inset:0;border-radius:inherit;padding:1.5px;pointer-events:none;
  background:linear-gradient(225deg,rgba(255,255,255,.28),rgba(233,185,73,.25) 45%,#E9B949 72%,#FF7A45);
  -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude;opacity:.55;transition:opacity .3s,filter .3s}
.otpx-t::after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;background:linear-gradient(115deg,transparent 30%,rgba(255,255,255,.22) 48%,transparent 62%);background-size:260% 100%;background-position:130% 0;opacity:0}
.otpx-t b{font:800 clamp(20px,6.2vw,28px)/1 system-ui,-apple-system,"Segoe UI",sans-serif;color:#fff;font-variant-numeric:tabular-nums;text-shadow:0 2px 10px rgba(0,0,0,.45);display:block}
.otpx-t.has::before{opacity:1}
.otpx-t.pop b{animation:otpxIn .42s cubic-bezier(.25,1.5,.5,1)}
.otpx-t.pop{animation:otpxPop .42s cubic-bezier(.25,1.5,.5,1)}
.otpx-t.pop::after{animation:otpxSheen .7s ease-out}
.otpx-t.cur::before{opacity:1;filter:drop-shadow(0 0 6px rgba(233,185,73,.9))}
.otpx-t.cur i{position:absolute;width:2px;height:42%;border-radius:2px;background:#E9B949;animation:otpxBlink 1s steps(1) infinite}
.otpx-t i{display:none}
.otpx-t.cur i{display:block}
.otpx.full .otpx-t::before{opacity:1;filter:drop-shadow(0 0 5px rgba(233,185,73,.55))}
.otpx.spin .otpx-ring{opacity:1;transform:scale(1)}
.otpx.spin .otpx-ring{animation:otpxDash 9s linear infinite}
.otpx.spin .otpx-mid,.otpx.ok .otpx-mid{opacity:1;transform:scale(1)}
.otpx.spin .otpx-mid{animation:otpxBreath 1.6s ease-in-out infinite}
.otpx.ok .otpx-t::before{background:linear-gradient(225deg,rgba(255,255,255,.3),#3DDFAE 60%,#12B886);opacity:1;filter:drop-shadow(0 0 8px rgba(61,223,174,.8))}
.otpx.ok .otpx-ring{opacity:1;border-color:rgba(61,223,174,.6);transform:scale(1.15)}
.otpx.ok .otpx-mid{color:#3DDFAE;border-color:rgba(61,223,174,.6);background:rgba(61,223,174,.1)}
.otpx.ok .otpx-mid .lk{display:none}.otpx.ok .otpx-mid .ck{display:block}
.otpx.bad .otpx-t::before{background:linear-gradient(225deg,rgba(255,255,255,.25),#FF8A8A 60%,#FF4D4D);opacity:1;filter:drop-shadow(0 0 6px rgba(255,90,90,.7))}
.otpx.bad .otpx-t b{color:#FFB3B3}
.otpx.bad{animation:otpxShake .5s cubic-bezier(.36,.07,.19,.97)}
@keyframes otpxIn{0%{transform:translateY(60%) scale(.4);filter:blur(4px);opacity:0}100%{transform:none;filter:none;opacity:1}}
@keyframes otpxPop{0%{scale:.82}55%{scale:1.1}100%{scale:1}}
@keyframes otpxSheen{0%{opacity:1;background-position:130% 0}100%{opacity:0;background-position:-30% 0}}
@keyframes otpxBlink{50%{opacity:0}}
@keyframes otpxDash{to{rotate:-360deg}}
@keyframes otpxBreath{50%{box-shadow:0 0 22px rgba(233,185,73,.45)}}
@keyframes otpxShake{10%,90%{translate:-2px 0}20%,80%{translate:4px 0}30%,50%,70%{translate:-7px 0}40%,60%{translate:7px 0}}
@media (prefers-reduced-motion:reduce){.otpx-t.pop,.otpx-t.pop b,.otpx-t.pop::after,.otpx.bad,.otpx.spin .otpx-ring,.otpx.spin .otpx-mid{animation:none}}
`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  const ICON = '<svg class="lk" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="15" r="4"/><path d="M10.85 12.15 19 4M18 5l2 2M15 8l2 2"/></svg>' +
    '<svg class="ck" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7"/></svg>';

  const lenOf = el => { const m = +el.getAttribute('maxlength'); return m >= 4 && m <= 8 ? m : 6; };

  function attach(el) {
    if (!el || el._otp) return el && el._otp;
    const N = lenOf(el);
    const box = document.createElement('div'); box.className = 'otpx';
    const ring = document.createElement('div'); ring.className = 'otpx-ring';
    const mid = document.createElement('div'); mid.className = 'otpx-mid'; mid.innerHTML = ICON;
    el.parentNode.insertBefore(box, el);
    box.append(ring, mid);
    const tiles = [];
    for (let i = 0; i < N; i++) {
      const t = document.createElement('div'); t.className = 'otpx-t'; t.innerHTML = '<b></b><i></i>';
      box.appendChild(t);
      tiles.push({ el: t, b: t.firstChild, x: 0, y: 0, r: 0, tx: 0, ty: 0, tr: 0, vx: 0, vy: 0, vr: 0, ch: '' });
    }
    box.appendChild(el);
    el.setAttribute('maxlength', N);
    if (!el.hasAttribute('inputmode')) el.setAttribute('inputmode', 'numeric');

    let W = 0, w = 48, mode = 'row', ang = 0, raf = 0, last = 0, guard = 0;
    const read = () => (desc.get.call(el) || '').replace(/\D/g, '').slice(0, N);

    const layout = () => {
      W = box.clientWidth || el.parentNode.clientWidth || 320;
      const gap = Math.max(6, Math.min(12, W * .025));
      w = Math.max(36, Math.min(58, (W - gap * (N - 1)) / N));
      const R = w * 1.45;
      const ringPx = 2 * R + w * .2;
      ring.style.width = ring.style.height = ringPx + 'px'; ring.style.margin = (-ringPx / 2) + 'px 0 0 ' + (-ringPx / 2) + 'px';
      box.style.height = (mode === 'row' ? w * 1.12 : 2 * R + w * 1.7) + 'px';
      tiles.forEach((t, i) => {
        t.el.style.width = t.el.style.height = w + 'px';
        t.el.style.marginLeft = t.el.style.marginTop = (-w / 2) + 'px';
        t.gap = gap; t.R = R;
      });
    };
    const targets = now => {
      tiles.forEach((t, i) => {
        if (mode === 'row') { t.tx = (i - (N - 1) / 2) * (w + t.gap); t.ty = 0; t.tr = 0; }
        else {
          const a = ang + (i / N) * Math.PI * 2 - Math.PI / 2;
          t.tx = Math.cos(a) * t.R; t.ty = Math.sin(a) * t.R; t.tr = -38 + Math.sin(now / 700 + i) * 6;
        }
      });
    };
    const settled = () => mode === 'row' && tiles.every(t => Math.abs(t.tx - t.x) < .3 && Math.abs(t.ty - t.y) < .3 && Math.abs(t.tr - t.r) < .3 && Math.abs(t.vx) + Math.abs(t.vy) < .3);
    const frame = now => {
      const dt = Math.min(.05, (now - (last || now)) / 1000) || .016; last = now;
      if (mode === 'spin') ang += dt * .9;
      targets(now);
      const k = 170, c = 22;
      tiles.forEach((t, i) => {
        const lag = mode === 'row' ? 1 : 1 - i * .04;
        t.vx += ((t.tx - t.x) * k * lag - t.vx * c) * dt; t.x += t.vx * dt;
        t.vy += ((t.ty - t.y) * k * lag - t.vy * c) * dt; t.y += t.vy * dt;
        t.vr += ((t.tr - t.r) * k - t.vr * c) * dt; t.r += t.vr * dt;
        t.el.style.transform = `translate(${t.x.toFixed(2)}px,${t.y.toFixed(2)}px) rotate(${t.r.toFixed(2)}deg)`;
      });
      if (settled()) { raf = 0; last = 0; return; }
      raf = requestAnimationFrame(frame);
    };
    const kick = () => {
      if (RM.matches) { targets(0); tiles.forEach(t => { t.x = t.tx; t.y = t.ty; t.r = mode === 'row' ? 0 : -38; t.el.style.transform = `translate(${t.x}px,${t.y}px) rotate(${t.r}deg)`; }); return; }
      if (!raf) raf = requestAnimationFrame(frame);
    };
    const setMode = m => {
      if (mode === m) return; mode = m; layout(); kick();
      box.classList.toggle('spin', m === 'spin');
      clearTimeout(guard);
      if (m === 'spin') guard = setTimeout(() => api.busy(false), 25000);
    };

    const paint = () => {
      const v = read(), focused = document.activeElement === el;
      tiles.forEach((t, i) => {
        const ch = v[i] || '';
        if (ch !== t.ch) {
          t.b.textContent = ch; t.el.classList.toggle('has', !!ch);
          if (ch && !RM.matches) { t.el.classList.remove('pop'); void t.el.offsetWidth; t.el.classList.add('pop'); }
          t.ch = ch;
        }
        t.el.classList.toggle('cur', focused && mode === 'row' && i === Math.min(v.length, N - 1) && v.length < N);
      });
      const full = v.length === N;
      box.classList.toggle('full', full);
      if (!full && mode !== 'row') setMode('row');
      if (!full) box.classList.remove('ok');
      return v;
    };

    const api = {
      busy(on) { if (on) { box.classList.remove('bad', 'ok'); if (read().length === N) setMode('spin'); } else setMode('row'); paint(); },
      ok() { box.classList.remove('bad'); box.classList.add('ok'); setMode('spin'); clearTimeout(guard); },
      fail() { setMode('row'); box.classList.remove('ok', 'bad'); void box.offsetWidth; box.classList.add('bad'); paint(); }
    };
    el._otp = api;

    Object.defineProperty(el, 'value', {
      configurable: true,
      get() { return desc.get.call(this); },
      set(v) { desc.set.call(this, v); box.classList.remove('bad'); queueMicrotask(paint); }
    });
    el.addEventListener('input', () => {
      box.classList.remove('bad');
      const v = paint();
      if (v.length === N && el.dataset.otp === 'auto') api.busy(true);
    });
    ['focus', 'blur', 'keyup', 'click'].forEach(e => el.addEventListener(e, paint));
    box.addEventListener('animationend', e => { if (e.animationName === 'otpxShake') box.classList.remove('bad'); });
    if (window.ResizeObserver) new ResizeObserver(() => { const pw = W; layout(); if (W !== pw) { kick(); } }).observe(box);
    layout(); targets(0); tiles.forEach(t => { t.x = t.tx; t.y = t.ty; t.el.style.transform = `translate(${t.x}px,0)`; });
    paint();
    return api;
  }

  const scan = root => (root.querySelectorAll ? root.querySelectorAll('input[autocomplete="one-time-code"]') : []).forEach(attach);
  const call = (el, fn, arg) => { const a = attach(typeof el === 'string' ? document.getElementById(el) : el); if (a) a[fn](arg); };
  window.otpFx = {
    attach,
    busy: (el, on = true) => call(el, 'busy', on),
    ok: el => call(el, 'ok'),
    fail: el => call(el, 'fail')
  };
  const start = () => {
    scan(document);
    new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 1) { if (n.matches && n.matches('input[autocomplete="one-time-code"]')) attach(n); else scan(n); } })))
      .observe(document.body, { childList: true, subtree: true });
  };
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
