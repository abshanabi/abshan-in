// Lets the game be installed and played without a connection. Pages are always asked for from the network first, so an update is never hidden by an old copy.
const KEEP = 'horizon-1', base = new URL('./', self.location).pathname;
const inside = (u) => u.origin === location.origin && (u.pathname === base || u.pathname === `${base}index.html` || u.pathname.startsWith(`${base}build/`) || u.pathname.startsWith(`${base}assets/`));
self.addEventListener('install', (e) => e.waitUntil(self.skipWaiting()));
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('horizon-') && k !== KEEP) await caches.delete(k);
  await self.clients.claim(); await tidy();
})()));
/** Drops code files that the current version no longer uses. */
async function tidy() {
  try { const l = await (await fetch(`${base}offline.json`, { cache: 'no-cache' })).json(), now = new Set(l.files.map((f) => base + f)), c = await caches.open(KEEP); for (const r of await c.keys()) { const p = new URL(r.url).pathname; if (p.startsWith(`${base}build/`) && !now.has(p)) await c.delete(r); } } catch { /* no connection: tidy next time */ }
}
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || !inside(u) || e.request.headers.has('range')) return;
  const page = u.pathname === base || u.pathname === `${base}index.html`, fixed = u.pathname.startsWith(`${base}build/`), key = page ? base : u.pathname;
  e.respondWith((async () => {
    const c = await caches.open(KEEP), net = () => fetch(e.request).then((r) => { if (r.ok && r.type === 'basic') e.waitUntil(c.put(key, r.clone()).catch(() => {})); return r; });
    if (page) { try { return await net(); } catch { return (await c.match(key)) ?? Response.error(); } }
    const had = await c.match(key); if (!had) return net(); if (!fixed) e.waitUntil(net().catch(() => {})); return had;
  })());
});
/** Saves every file of the game, a few at a time, and says how far it has got. */
self.addEventListener('message', (e) => {
  if (e.data !== 'save-all') return; const tell = (m) => e.source?.postMessage({ offline: m });
  e.waitUntil((async () => {
    try {
      const l = await (await fetch(`${base}offline.json`, { cache: 'no-cache' })).json(), c = await caches.open(KEEP), todo = l.files.map((f) => base + f); todo.unshift(base); let done = 0; const total = todo.length;
      await Promise.all(Array.from({ length: 6 }, async () => { for (let p; (p = todo.shift());) { if (!(await c.match(p))) { const r = await fetch(p); if (!r.ok) throw new Error(p); await c.put(p, r); } done++; if (done % 5 === 0) tell(done / total); } }));
      tell(1);
    } catch { tell(-1); }
  })());
});
