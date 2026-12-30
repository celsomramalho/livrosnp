/* offline: serve a cópia guardada na hora e atualiza em segundo plano */
const CACHE = 'np-v5';
const ARQUIVOS = [
  './', 'index.html', 'styles.css', 'app.js', 'manifest.webmanifest',
  'favicon.ico', 'icon.svg', 'icon-192.png', 'icon-512.png', 'icone-NP.png',
  'foto.jpg', 'foto.png',
  'data/textos.json', 'data/indice.json', 'data/invertido.json', 'data/escritura.json'
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => Promise.all(ARQUIVOS.map(u =>
        c.add(u).catch(() => console.warn('[sw] falhou ao guardar', u))
      )))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(nomes => Promise.all(
        nomes.filter(n => n.startsWith('np-') && n !== CACHE).map(n => caches.delete(n))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;

  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const guardada = await cache.match(req, { ignoreSearch: true });

    if (guardada) {
      /* devolve na hora e vai buscar a versão nova atrás */
      e.waitUntil(
        fetch(req).then(res => {
          if (res && res.ok) cache.put(req, res.clone());
        }).catch(() => {})
      );
      return guardada;
    }

    try {
      const res = await fetch(req);
      if (res && res.ok) cache.put(req, res.clone());
      return res;
    } catch (err) {
      if (req.mode === 'navigate') {
        const alt = await cache.match('index.html');
        if (alt) return alt;
      }
      return Response.error();
    }
  })());
});