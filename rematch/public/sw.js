// Shows reminders and opens the right group when one is tapped. It stores nothing.
addEventListener('install', () => skipWaiting());
addEventListener('activate', (e) => e.waitUntil(clients.claim()));
addEventListener('push', (e) => {
  let d = {};
  try { d = e.data.json(); } catch { /* still show something: browsers require it */ }
  e.waitUntil(registration.showNotification(d.title || 'Your list is waiting', {
    body: d.body || 'Open your group to tick it off.', tag: d.tag, renotify: !!d.tag, icon: '/coach-192.png?v=2', badge: '/badge-96.png', data: { url: d.url || '/' },
  }));
});
addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || '/', location.origin).href;
  e.waitUntil((async () => {
    const open = (await clients.matchAll({ type: 'window', includeUncontrolled: true })).find((c) => c.url.split('#')[0] === url);
    return open ? open.focus() : clients.openWindow(url);
  })());
});
