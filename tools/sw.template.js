/* 离线外壳：网站本身存在设备里，断网也能打开。书和记录不经过这里。由 tools/release.mjs 生成，不要直接改。 */
const V = '__VERSION__', FILES = __FILES__;
self.addEventListener('install', e => e.waitUntil(caches.open('study-' + V).then(c => Promise.all(FILES.map(async f => { const r = await fetch(f, { cache: 'reload' }); if (!r.ok) throw new Error(f); await c.put(f, r); })))));
self.addEventListener('message', e => { if (e.data === 'go') self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('study-') && k !== 'study-' + V) await caches.delete(k); await self.clients.claim(); })()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), base = new URL(self.registration.scope);
  if (e.request.method !== 'GET' || u.origin !== base.origin || !u.pathname.startsWith(base.pathname)) return;
  const f = e.request.mode === 'navigate' ? 'index.html' : decodeURIComponent(u.pathname.slice(base.pathname.length));
  if (!FILES.includes(f)) return;
  e.respondWith(caches.open('study-' + V).then(c => c.match(f)).then(r => r || fetch(e.request)));
});
