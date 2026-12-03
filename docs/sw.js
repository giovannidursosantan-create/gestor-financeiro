// Service worker: deixa o app funcionando offline. Não guarda dados financeiros
// (esses ficam criptografados no IndexedDB); só os arquivos do aplicativo.
const VERSION = 'gf-v1.4.0';
const FILES = ['./', './index.html', './css/app.css', './manifest.webmanifest', './vendor/chart.umd.js',
  './js/app.js', './js/core.js', './js/finance.js', './js/invest.js', './js/insights.js', './js/importer.js', './js/ui.js', './js/forms.js', './js/views.js', './js/demo.js', './js/hud.js', './js/simple.js',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png'];

self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
// Rede primeiro (para receber atualizações), cache como reserva quando offline.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((r) => { const copy = r.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('./index.html'))));
});
