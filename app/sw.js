/* Service worker: o app abre sem internet. APIs externas passam direto. */
var V = "fia-v12";
var ARQ = ["./", "index.html", "style.css?v=12", "core.js?v=12", "nuvem.js?v=12", "calc2.js?v=12", "modulos.js?v=12", "receita.js?v=12", "geral.js?v=12", "nfe.js?v=12", "app.js?v=12", "icons-ui.js?v=12", "vendor/ux/driver.js", "vendor/ux/driver.css", "vendor/ux/confetti.js", "qr.js", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "icons/favicon.svg", "icons/logo.svg"];
self.addEventListener("install", function (e) { e.waitUntil(caches.open(V).then(function (c) { return c.addAll(ARQ); }).then(function () { return self.skipWaiting(); })); });
self.addEventListener("activate", function (e) { e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k !== V; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); })); });
self.addEventListener("fetch", function (e) {
  var u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  e.respondWith(caches.match(e.request).then(function (r) {
    return r || fetch(e.request).then(function (n) { var c = n.clone(); caches.open(V).then(function (ca) { ca.put(e.request, c); }); return n; }).catch(function () { return caches.match("index.html"); });
  }));
});
self.addEventListener("notificationclick", function (e) { e.notification.close(); e.waitUntil(self.clients.openWindow("./#/")); });
