/* Service worker: guarda o app para abrir sem internet e envia a fila em segundo plano. */
var CACHE = 'checklist-shell-v10';
var ARQUIVOS = ['./', 'index.html', 'styles.css', 'app.js', 'core.js', 'score.js', 'config.js', 'admin.js', 'diretor.js', 'fotos.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'gci-simbolo.png', 'logo-gci.png', 'logo-gci-original.png', 'logos/logo-completa-para-fundo-azul.png', 'logos/logo-completa-para-fundo-claro.png', 'logos/simbolo-para-fundo-azul.png', 'logos/simbolo-para-fundo-claro.png'];
importScripts('config.js', 'core.js');

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(ARQUIVOS); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(function (hit) {
    var rede = fetch(req).then(function (r) { if (r && r.ok) { var cp = r.clone(); caches.open(CACHE).then(function (c) { c.put(req, cp); }); } return r; }).catch(function () { return hit; });
    return hit || rede;
  }));
});
self.addEventListener('sync', function (e) {
  if (e.tag === 'enviar-fila') e.waitUntil(Core.processQueue());
});
