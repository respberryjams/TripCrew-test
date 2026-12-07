/* Tripcrew service worker: terima push dan papar notifikasi walaupun app tertutup */
self.addEventListener('install', function (e) { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });

self.addEventListener('push', function (e) {
  var data = {};
  try { data = e.data ? e.data.json() : {}; } catch (err) { data = { body: e.data ? e.data.text() : '' }; }
  var title = data.title || 'Tripcrew';
  e.waitUntil(self.registration.showNotification(title, {
    body: data.body || '',
    tag: 'tripcrew-chat',
    renotify: true,
    icon: 'logo.jpg',
    badge: 'logo.jpg',
    data: { url: data.url || './' }
  }));
});

self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var target = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) {
      if ('focus' in list[i]) return list[i].focus();
    }
    return self.clients.openWindow(target);
  }));
});
