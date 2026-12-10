// Lets the phone install the panel as an app. Nothing is cached: orders and prices always come live.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});

// "an order needs review" → notification, even when the app is closed
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || '7lwany شحن', {
    body: d.body || '', icon: '/app-icon.png', badge: '/app-icon.png', tag: d.tag || undefined, renotify: !!d.tag,
    dir: 'rtl', lang: 'ar', requireInteraction: true, data: { url: typeof d.url === 'string' && d.url.startsWith('/') ? d.url : '/panel' },
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/panel';
  const path = new URL(url, self.location.origin).pathname;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((ws) => {
    for (const w of ws) if (new URL(w.url).pathname === path && 'focus' in w) return w.focus().then((c) => (c && 'navigate' in c && url !== path ? c.navigate(url) : c));
    return self.clients.openWindow(url);
  }));
});
