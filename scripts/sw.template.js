/* BARTOLINK · Service worker (generado por scripts/build-www.mjs) */
const VERSION = "bartolink-__VERSION__";
const FILES = __FILES__;
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION && k.startsWith("bartolink-")).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const req = e.request; if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    // App: primero la caché (funciona sin cobertura en la finca)
    e.respondWith(caches.match(req, { ignoreSearch: true }).then((r) => r || fetch(req)));
  } else if (/tile\.openstreetmap\.org|arcgisonline\.com/.test(url.hostname)) {
    // Teselas del mapa: se guardan las ya vistas para poder consultarlas sin conexión
    e.respondWith(caches.open("bartolink-tiles").then(async (c) => {
      const hit = await c.match(req);
      const net = fetch(req).then((r) => { if (r.ok || r.type === "opaque") c.put(req, r.clone()); return r; }).catch(() => hit);
      return hit || net;
    }));
  }
  // El resto (tiempo, SIGPAC) va siempre por red
});
