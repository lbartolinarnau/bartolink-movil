/* BARTOLINK · Service worker (generado por scripts/build-www.mjs) */
const VERSION = "bartolink-d1c9545ce8d1";
const FILES = [
 "./",
 "css/app.css",
 "img/icon-180.png",
 "img/icon-192.png",
 "img/icon-32.png",
 "img/icon-512.png",
 "img/logo-full-dark.png",
 "img/logo-full.png",
 "img/logo-mark-dark.png",
 "img/logo-mark.png",
 "img/logo-original.png",
 "img/logo-wordmark-dark.png",
 "img/logo-wordmark.png",
 "index.html",
 "js/app.js",
 "js/config.js",
 "js/core/agronomy.js",
 "js/core/api.js",
 "js/core/auth.js",
 "js/core/mock-server.js",
 "js/core/sigpac.js",
 "js/core/store.js",
 "js/core/utils.js",
 "js/i18n/dict.js",
 "js/i18n/i18n.js",
 "js/modules/assistant.js",
 "js/modules/auth.js",
 "js/modules/calendar.js",
 "js/modules/climate.js",
 "js/modules/dogs.js",
 "js/modules/history.js",
 "js/modules/home.js",
 "js/modules/igp.js",
 "js/modules/map.js",
 "js/modules/notebook.js",
 "js/modules/sales.js",
 "js/modules/team.js",
 "js/theme.js",
 "manifest.webmanifest",
 "vendor/chart.umd.js",
 "vendor/fontawesome/css/all.min.css",
 "vendor/fontawesome/webfonts/fa-brands-400.woff2",
 "vendor/fontawesome/webfonts/fa-regular-400.woff2",
 "vendor/fontawesome/webfonts/fa-solid-900.woff2",
 "vendor/fontawesome/webfonts/fa-v4compatibility.woff2",
 "vendor/fonts/inter-latin-400-normal.woff2",
 "vendor/fonts/inter-latin-500-normal.woff2",
 "vendor/fonts/inter-latin-600-normal.woff2",
 "vendor/fonts/inter-latin-700-normal.woff2",
 "vendor/fonts/inter-latin-800-normal.woff2",
 "vendor/fonts/inter-latin-ext-400-normal.woff2",
 "vendor/fonts/inter-latin-ext-500-normal.woff2",
 "vendor/fonts/inter-latin-ext-600-normal.woff2",
 "vendor/fonts/inter-latin-ext-700-normal.woff2",
 "vendor/fonts/inter-latin-ext-800-normal.woff2",
 "vendor/fonts/montserrat-latin-600-normal.woff2",
 "vendor/fonts/montserrat-latin-700-normal.woff2",
 "vendor/fonts/montserrat-latin-800-normal.woff2",
 "vendor/fonts/montserrat-latin-ext-600-normal.woff2",
 "vendor/fonts/montserrat-latin-ext-700-normal.woff2",
 "vendor/fonts/montserrat-latin-ext-800-normal.woff2",
 "vendor/fonts.css",
 "vendor/html2pdf.bundle.min.js",
 "vendor/leaflet/images/layers-2x.png",
 "vendor/leaflet/images/layers.png",
 "vendor/leaflet/images/marker-icon-2x.png",
 "vendor/leaflet/images/marker-icon.png",
 "vendor/leaflet/images/marker-shadow.png",
 "vendor/leaflet/leaflet-src.esm.js",
 "vendor/leaflet/leaflet-src.js",
 "vendor/leaflet/leaflet.css",
 "vendor/leaflet/leaflet.js",
 "vendor/qrcode.min.js",
 "vendor/tailwind.css"
];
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
