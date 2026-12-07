// "Add to home screen": makes the panel installable and shows the right hint per phone.
(function () {
  const add = (tag, attrs) => { const el = document.createElement(tag); Object.assign(el, attrs); document.head.appendChild(el); };
  add('link', { rel: 'manifest', href: '/manifest.webmanifest' });
  add('link', { rel: 'apple-touch-icon', href: '/app-icon.png' });
  add('link', { rel: 'icon', href: '/icon.png', type: 'image/png' });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});

  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  if (standalone) return;
  let hidden = false; try { hidden = localStorage.getItem('pwa_hint_off') === '1'; } catch {}
  if (hidden) return;

  const bar = document.createElement('div');
  bar.style.cssText = 'position:fixed;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom));z-index:99;display:none;align-items:center;gap:10px;padding:12px 14px;border-radius:16px;background:#0C221E;border:1px solid rgba(63,224,197,.4);box-shadow:0 10px 30px rgba(0,0,0,.5);color:#ECF8F4;font:700 14px/1.5 Readex Pro,system-ui,sans-serif;direction:rtl';
  bar.innerHTML = '<img src="/logo.webp" alt="" style="width:40px;height:40px;border-radius:50%;flex:0 0 auto"><div id="pwa-t" style="flex:1"></div><button id="pwa-x" aria-label="إغلاق" style="background:none;border:0;color:#8BAEA6;font-size:20px;padding:4px 6px">✕</button>';
  document.body.appendChild(bar);
  bar.querySelector('#pwa-x').onclick = () => { bar.style.display = 'none'; try { localStorage.setItem('pwa_hint_off', '1'); } catch {} };
  const show = (html) => { bar.querySelector('#pwa-t').innerHTML = html; bar.style.display = 'flex'; };

  // Android / Chrome: real install button
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    show('حط اللوحة على شاشة موبايلك زي الأبلكيشن <button id="pwa-go" style="margin-top:6px;display:block;width:100%;padding:9px;border:0;border-radius:10px;background:#3FE0C5;color:#04201b;font:900 14px Readex Pro,system-ui">📲 ثبّت التطبيق</button>');
    bar.querySelector('#pwa-go').onclick = async () => { e.prompt(); const r = await e.userChoice.catch(() => null); if (r && r.outcome === 'accepted') bar.style.display = 'none'; };
  });
  window.addEventListener('appinstalled', () => { bar.style.display = 'none'; });

  // iPhone / iPad: Safari has no install button → tell them where it is
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (ios) show('حطها على الشاشة الرئيسية زي الأبلكيشن: دوس <b>مشاركة</b> <span style="font-size:17px">⬆️</span> تحت، وبعدين <b>«إضافة إلى الشاشة الرئيسية»</b>');
})();

// ---- proof photos in the orders list: small picture on each finished order, tap = full screen ----
(function () {
  if (typeof drawOrders !== 'function') return;
  const css = document.createElement('style');
  css.textContent = `.th{width:40px;height:40px;border-radius:10px;object-fit:cover;border:1px solid rgba(63,224,197,.34);flex:0 0 auto;cursor:zoom-in;background:#0b1c19;transition:transform .15s}
  .th:active{transform:scale(.92)}
  #lb{position:fixed;inset:0;z-index:200;background:rgba(2,8,7,.88);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:20px;animation:lbf .2s ease both}
  #lb img{max-width:100%;max-height:78vh;border-radius:14px;box-shadow:0 20px 60px rgba(0,0,0,.6);animation:pop .3s cubic-bezier(.2,1.4,.4,1) both}
  #lb .bar{display:flex;gap:8px} @keyframes lbf{from{opacity:0}to{opacity:1}}`;
  document.head.appendChild(css);
  const safe = (u) => /^https:\/\/[a-z0-9-]+\.supabase\.co\//i.test(u || '');
  window.viewImg = function (url, title) {
    if (!safe(url)) return;
    const d = document.createElement('div'); d.id = 'lb';
    const t = document.createElement('div'); t.className = 'muted'; t.style.fontWeight = '800'; t.textContent = 'صورة الإثبات ' + (title || '');
    const img = document.createElement('img'); img.src = url; img.alt = '';
    const bar = document.createElement('div'); bar.className = 'bar';
    bar.innerHTML = `<button class="alt" data-open>${ICON.open}افتحها في تاب</button><button class="alt" data-close>✕ قفل</button>`;
    d.append(t, img, bar);
    const close = () => { d.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    d.addEventListener('click', (e) => { if (e.target.closest('[data-open]')) { openLink(url); return; } close(); });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(d);
  };
  const orig = drawOrders;
  window.drawOrders = function () {
    orig();
    document.querySelectorAll('#olist .ord').forEach((row) => {
      const m = (row.getAttribute('onclick') || '').match(/toggleOrder\('([0-9a-f-]{36})'/);
      const o = m && recent.find((x) => x.id === m[1]);
      if (!o || !safe(o.result_image)) return;
      const th = document.createElement('img');
      th.className = 'th'; th.src = o.result_image; th.loading = 'lazy'; th.alt = '';
      th.addEventListener('click', (e) => { e.stopPropagation(); viewImg(o.result_image, '#' + o.no); });
      const firstBtn = row.querySelector(':scope > button');
      row.insertBefore(th, firstBtn);
      const big = row.querySelector('a[target="_blank"] > img');   // picture inside the opened details
      if (big) { const a = big.parentElement; a.removeAttribute('href'); big.style.cursor = 'zoom-in';
        a.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); viewImg(o.result_image, '#' + o.no); }); }
    });
  };
  if (document.getElementById('olist')) window.drawOrders();
})();

// ---- payment tries in the opened order (ok / failed + why) ----
(function () {
  if (typeof drawOrders !== 'function') return;
  const cache = {};                               // id → { at, html }
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const render = (d) => {
    const list = Array.isArray(d?.pay_log) ? d.pay_log : [];
    if (!list.length) return '';
    const rows = list.map((x) => {
      const t = x.at ? new Date(x.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '';
      const ok = x.ok ? '<b style="color:#22c55e">✓</b>' : '<b style="color:#ff6b6b">✗</b>';
      return `<div style="display:flex;gap:8px;align-items:baseline;padding:5px 0;border-top:1px solid rgba(63,224,197,.12)">${ok}
        <span>دفعة ${esc(x.part)} — محاولة ${esc(x.try)} · <span dir="ltr">${Number(x.coins || 0).toLocaleString('en')}</span> عملة ${x.amount ? '· <span dir="ltr">' + esc(x.amount) + '</span>' : ''}
        ${x.note ? '<br><span class="muted">' + esc(x.note) + '</span>' : ''}${x.error ? '<br><span class="muted" dir="ltr" style="font-size:12px">' + esc(x.error) + '</span>' : ''}</span>
        <span class="muted" style="margin-inline-start:auto;font-size:12px" dir="ltr">${t}</span></div>`;
    }).join('');
    return `<div class="paylog" style="margin-top:10px;padding:10px 12px;border-radius:12px;background:rgba(0,0,0,.25);border:1px solid rgba(63,224,197,.2);font-size:13.5px;text-align:right">
      <div class="muted" style="font-weight:800;margin-bottom:4px">سجل الدفع</div>${rows}</div>`;
  };
  const prev = window.drawOrders;
  window.drawOrders = function () {
    prev();
    if (typeof openId === 'undefined' || !openId || typeof PASS === 'undefined' || !PASS) return;
    const id = openId;
    const row = [...document.querySelectorAll('#olist .ord')].find((r) => (r.getAttribute('onclick') || '').includes(id));
    if (!row) return;
    const c = cache[id];
    if (c && c.html) row.insertAdjacentHTML('beforeend', c.html);
    if (c && Date.now() - c.at < 8000) return;
    cache[id] = { at: Date.now(), html: c?.html || '' };
    sb.rpc('adm_tt_pay_log', { p_order: id }).then(({ data }) => {
      const html = render(data);
      const changed = html !== (c?.html || '');
      cache[id] = { at: Date.now(), html };
      if (changed && openId === id) window.drawOrders();
    }, () => {});
  };
})();

// ---- push notifications: "an order needs review" reaches the phone even when the app is closed ----
(function () {
  const VAPID = 'BEZFNy3v1BLs18thAsnJXbCPKSF5MuEd9LdCsjkFa9wA-Q9538yvEyfqZaShkvnKYzib0ltVmOAg8Yl7x-bHhu4';
  const top = document.querySelector('.top');
  if (!top || !('serviceWorker' in navigator)) return;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const b64 = (s) => { const p = '='.repeat((4 - (s.length % 4)) % 4); const r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(r, (ch) => ch.charCodeAt(0)); };

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.style.cssText = 'margin-inline-start:auto;margin-inline-end:8px;display:none;align-items:center;gap:6px;padding:8px 12px;border-radius:999px;font:800 13px Readex Pro,system-ui,sans-serif;cursor:pointer;border:1px solid rgba(245,197,66,.5);background:rgba(245,197,66,.1);color:#f5c542;white-space:nowrap';
  const logo = top.querySelector('.logo');
  if (logo && logo.nextSibling) top.insertBefore(btn, logo.nextSibling); else top.appendChild(btn);
  const msg = (t) => { btn.textContent = t; };
  const set = (on) => {
    btn.dataset.on = on ? '1' : '';
    btn.style.borderColor = on ? 'rgba(34,197,94,.5)' : 'rgba(245,197,66,.5)';
    btn.style.background = on ? 'rgba(34,197,94,.1)' : 'rgba(245,197,66,.1)';
    btn.style.color = on ? '#22c55e' : '#f5c542';
    msg(on ? '🔔 الإشعارات شغالة' : '🔕 فعّل الإشعارات');
    btn.style.display = 'inline-flex';
  };
  const pass = () => (typeof PASS !== 'undefined' && PASS) ? PASS : '';

  async function save(sub) {
    if (!pass() || typeof sb === 'undefined') return false;
    const { data } = await sb.rpc('adm_tt_push_sub', { p_sub: sub.toJSON() });
    return !!(data && data.ok);
  }
  async function refresh() {
    if (!pass()) { btn.style.display = 'none'; return; }
    if (!('PushManager' in window) || !('Notification' in window)) {
      if (ios && !standalone) { set(false); btn.dataset.ios = '1'; }   // iPhone: works only from the installed app
      else btn.style.display = 'none';
      return;
    }
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    const on = !!sub && Notification.permission === 'granted';
    set(on);
    if (on) save(sub).catch(() => {});            // keep it registered on the server
  }
  btn.addEventListener('click', async () => {
    if (btn.dataset.ios) { msg('📲 ثبّت التطبيق الأول (مشاركة ← إضافة للشاشة الرئيسية) وافتحه من الأيقونة'); return; }
    try {
      const reg = await navigator.serviceWorker.ready;
      if (btn.dataset.on) {                       // already on → send a test
        msg('⏳ ببعت إشعار تجربة…');
        await sb.rpc('adm_tt_push_test');
        setTimeout(() => set(true), 2500);
        return;
      }
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') { msg('🚫 الإشعارات مقفولة من الإعدادات'); return; }
      msg('⏳ بفعّل…');
      let sub = await reg.pushManager.getSubscription();
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(VAPID) });
      if (!(await save(sub))) { msg('⚠️ ماتفعّلتش — جرّب تاني'); return; }
      set(true);
      await sb.rpc('adm_tt_push_test');
    } catch (e) { msg('⚠️ ماتفعّلتش — جرّب تاني'); }
  });
  TT.ready.then(refresh);
})();

// ---- "📜 اللوج": the worker's terminal, live on the phone ----
(function () {
  const top = document.querySelector('.top');
  if (!top || typeof sb === 'undefined') return;
  const btn = document.createElement('button');
  btn.type = 'button'; btn.textContent = 'اللوج';
  btn.style.cssText = 'display:none;align-items:center;gap:6px;padding:8px 12px;border-radius:999px;font:500 12.5px Readex Pro,system-ui,sans-serif;cursor:pointer;border:1px solid rgba(63,224,197,.30);background:#10302A;color:#ECF8F4;white-space:nowrap;margin-inline-end:8px';
  const logo = top.querySelector('.logo');
  if (logo && logo.nextSibling) top.insertBefore(btn, logo.nextSibling); else top.appendChild(btn);
  TT.ready.then(() => { btn.style.display = 'inline-flex'; });

  const css = document.createElement('style');
  css.textContent = `#wlog{position:fixed;inset:0;z-index:300;background:#030a09;display:flex;flex-direction:column;direction:ltr}
  #wlog .hd{display:flex;align-items:center;gap:8px;padding:10px 12px;padding-top:calc(10px + env(safe-area-inset-top));border-bottom:1px solid rgba(255,255,255,.12);direction:rtl;font:800 15px Readex Pro,system-ui}
  #wlog .hd b{flex:1;color:#fff} #wlog .hd span{color:#8BAEA6;font-size:12px;font-weight:700}
  #wlog .hd button{padding:7px 12px;border-radius:10px;border:0;font:800 13px Readex Pro,system-ui;background:#fff;color:#06110f}
  #wlog pre{flex:1;margin:0;overflow:auto;padding:10px 12px calc(16px + env(safe-area-inset-bottom));font:12px/1.55 ui-monospace,Menlo,monospace;color:#cfe;white-space:pre-wrap;word-break:break-word}
  #wlog .ok{color:#4ade80} #wlog .bad{color:#ff7b7b} #wlog .warn{color:#fcd34d} #wlog .dim{color:#6b8a84}`;
  document.head.appendChild(css);

  let box = null, pre = null, last = 0, timer = null, stick = true;
  const esc = (t) => String(t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  const cls = (l) => /❌|⛔|FAILED|error|failed|ما نفعش/i.test(l) ? 'bad' : /⚠️|🔁|retry/i.test(l) ? 'warn' : /✅|DONE|✓/.test(l) ? 'ok' : '';
  async function pull() {
    if (!box) return;
    const { data, error } = await sb.rpc('adm_tt_logs', { p_after: last }).catch(() => ({ data: null }));
    if (Array.isArray(data) && data.length) {
      const html = data.map((r) => {
        const t = new Date(r.at).toLocaleTimeString('en-GB');
        const line = String(r.line).replace(/^\[\d{4}-\d\d-\d\dT[\d:.]+Z\] /, '');
        return `<div class="${cls(line)}"><span class="dim">${t}</span> ${esc(line)}</div>`;
      }).join('');
      pre.insertAdjacentHTML('beforeend', html);
      last = data[data.length - 1].id;
      while (pre.childElementCount > 1500) pre.firstElementChild.remove();
      if (stick) pre.scrollTop = pre.scrollHeight;
      box.querySelector('.hd span').textContent = 'آخر تحديث ' + new Date().toLocaleTimeString('en-GB');
    } else if (error && /not_staff/.test(error.message)) {
      pre.innerHTML = '<div class="bad">خرجت من اللوحة — ادخل تاني</div>';
    }
  }
  function open() {
    box = document.createElement('div'); box.id = 'wlog';
    box.innerHTML = '<div class="hd"><b>📜 لوج الووركر</b><span>بيحمّل…</span><button data-x>✕ قفل</button></div><pre></pre>';
    pre = box.querySelector('pre'); last = 0; stick = true;
    pre.addEventListener('scroll', () => { stick = pre.scrollHeight - pre.scrollTop - pre.clientHeight < 40; });
    box.querySelector('[data-x]').onclick = close;
    document.body.appendChild(box);
    pull(); timer = setInterval(pull, 3000);
  }
  function close() { clearInterval(timer); box?.remove(); box = null; }
  btn.addEventListener('click', open);
})();
