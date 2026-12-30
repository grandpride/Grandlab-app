// Car wash page: phone alerts only (no caching). Registered by wash.html for wash.html alone.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('push', (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch (e) { d = {}; }
  event.waitUntil(self.registration.showNotification(d.title || 'Car ready', {
    body: d.body || '', icon: '../icon-192.png', badge: '../icon-192.png',
    tag: d.tag || undefined, renotify: !!d.tag, data: { url: d.url || './wash.html' },
  }));
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || './wash.html';
  event.waitUntil((async () => {
    const open = (await clients.matchAll({ type: 'window', includeUncontrolled: true })).find((c) => c.url.includes('/GLboard/wash.html'));
    return open ? open.focus() : clients.openWindow(url);
  })());
});
