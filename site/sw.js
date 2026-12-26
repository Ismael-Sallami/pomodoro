// Primero la red y, si no hay, la copia guardada: siempre se ve la última versión y funciona sin conexión.
const CACHE = "pomodoro";
const BASE = ["./", "style.css", "app.js", "core.js", "sounds.js", "manifest.webmanifest", "icon.svg", "icon-192.png"];
self.addEventListener("install", e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(BASE))); });
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || !e.request.url.startsWith("http")) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(CACHE).then(k => k.put(e.request, c))); }
    return r;
  }).catch(async x => { const r = await caches.match(e.request, { ignoreSearch: true }); if (r) return r; throw x; }));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window" }).then(l => (l[0] ? l[0].focus() : self.clients.openWindow("./"))));
});
