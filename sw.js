/* Weekly Menu · sw.js
   Fa aprire l'app anche senza rete. Prima prova la rete (con un limite di tempo), così arriva sempre
   l'ultima versione; se la rete non risponde, usa la copia salvata. Le chiamate a GitHub non passano da qui.
   A ogni pubblicazione cambia VERSIONE, così le copie vecchie vengono buttate. */
const VERSIONE = 'weekly-menu-2026-12-06a';
/* i file del lettore dell'etichetta (cartella ocr) sono grandi e cambiano solo con la versione di Tesseract:
   stanno in una cache a parte, che resta tra una pubblicazione e l'altra */
const OCR = 'weekly-menu-ocr-7.0.0';
const FILE = ['./', 'index.html', 'app.js', 'archivio.js', 'piano.js', 'icone.js', 'manifest.json', 'icon.png'];

self.addEventListener('install', (ev) => {
  ev.waitUntil(caches.open(VERSIONE)
    .then((c) => c.addAll(FILE.map((u) => new Request(u, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

/* butto solo le copie vecchie di questa app: le altre pagine dello stesso sito (cicchub.github.io) hanno le loro */
self.addEventListener('activate', (ev) => {
  ev.waitUntil(caches.keys()
    .then((chiavi) => Promise.all(chiavi.filter((k) => k.startsWith('weekly-menu-') && k !== VERSIONE && k !== OCR).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

/* salvare una copia può non riuscire (memoria piena): la risposta della rete resta buona e arriva lo stesso */
const metti = (ev, cache, chiave, rete) => ev.waitUntil(cache.put(chiave, rete.clone()).catch(() => {}));
function conLimite(promessa, ms) {
  return new Promise((ok, ko) => {
    const t = setTimeout(() => ko(new Error('la rete non risponde')), ms);
    promessa.then((r) => { clearTimeout(t); ok(r); }, (e) => { clearTimeout(t); ko(e); });
  });
}

self.addEventListener('fetch', (ev) => {
  const req = ev.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.includes('/finto-github/')) return; /* GitHub e le prove: non li tocco */
  const pagina = req.mode === 'navigate';
  /* lettore dell'etichetta: prima la copia salvata, altrimenti la rete senza limite di tempo (sono alcuni MB) */
  if (url.pathname.includes('/ocr/')) {
    ev.respondWith((async () => {
      const cache = await caches.open(OCR);
      const copia = await cache.match(req, { ignoreSearch: true });
      if (copia) return copia;
      const rete = await fetch(req);
      if (rete.ok && rete.type === 'basic') metti(ev, cache, req, rete);
      return rete;
    })());
    return;
  }
  ev.respondWith((async () => {
    const cache = await caches.open(VERSIONE);
    try {
      const rete = await conLimite(fetch(pagina ? new Request(url.href, { cache: 'no-cache', credentials: 'same-origin' }) : new Request(req, { cache: 'no-cache' })), 4000);
      if (rete.ok && rete.type === 'basic') metti(ev, cache, pagina ? 'index.html' : req, rete);
      return rete;
    } catch (e) {
      /* per la pagina prima la copia più recente (index.html), poi quella dell'installazione */
      const copia = pagina ? ((await cache.match('index.html')) || (await cache.match(req, { ignoreSearch: true }))) : await cache.match(req, { ignoreSearch: true });
      return copia || Response.error();
    }
  })());
});
