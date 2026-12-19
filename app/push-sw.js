// v20261219.2 silent notifications (no sound / vibration)
/* VRT app notifications v1 — push only. No fetch handler and no page caching:
   the platform pages load exactly as before. Scope is this app/ folder only. */
'use strict';
const STORE = 'vrt-push-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
async function cfg() {
  try { const r = await (await caches.open(STORE)).match('cfg'); return r ? await r.json() : null; } catch (_) { return null; }
}
async function saveCfg(c) { try { await (await caches.open(STORE)).put('cfg', new Response(JSON.stringify(c))); } catch (_) {} }
async function onPush() {
  const c = await cfg();
  let items = [];
  if (c && c.gas && c.id) {
    try {
      const u = c.gas + '?action=push_inbox&id=' + encodeURIComponent(c.id) + '&secret=' + encodeURIComponent(c.secret) + '&since=' + (c.since || 0);
      const j = await (await fetch(u, { cache: 'no-store' })).json();
      if (j && j.ok) items = j.items || [];
    } catch (_) {}
  }
  if (!items.length) {
    return self.registration.showNotification((c && c.name) || 'VRT', { body: '有新的通知，點開查看', icon: 'icons/icon-192.png', badge: 'icons/favicon-64.png', tag: 'vrt-push', silent: true, data: { url: (c && c.home) || '../' } });
  }
  if (c) { c.since = Math.max(c.since || 0, ...items.map(x => x.t || 0)); await saveCfg(c); }
  await Promise.all(items.reverse().map(x => self.registration.showNotification(x.title || 'VRT', {
    body: x.body || '', icon: 'icons/icon-192.png', badge: 'icons/favicon-64.png', tag: 'vrt-' + x.id, silent: true, data: { url: x.url || (c && c.home) || '../' }
  })));
}
self.addEventListener('push', e => e.waitUntil(onPush()));
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '../';
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of all) { if (w.url.split('#')[0] === url.split('#')[0] && 'focus' in w) return w.focus(); }
    return self.clients.openWindow(url);
  })());
});
