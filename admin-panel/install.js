// The admin panel installs like an app from Chrome (Android / computer) or "Add to Home Screen" (iPhone).
(function () {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const btn = document.getElementById('btnInstall'), tip = document.getElementById('installTip');
  if (!btn || standalone) return;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let ask = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ask = e; btn.hidden = false; });
  window.addEventListener('appinstalled', () => { btn.hidden = true; tip.hidden = true; });
  if (ios) btn.hidden = false;
  btn.addEventListener('click', async () => {
    if (ask) { ask.prompt(); const r = await ask.userChoice.catch(() => null); if (r && r.outcome === 'accepted') btn.hidden = true; ask = null; return; }
    tip.hidden = false;
    tip.textContent = ios ? 'من Safari: دوس «مشاركة» ⬆️ تحت، وبعدين «إضافة إلى الشاشة الرئيسية».'
      : 'من Chrome: افتح القائمة ⋮ فوق، واختار «تثبيت التطبيق» أو «Install».';
  });
})();
