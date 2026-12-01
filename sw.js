// Service Worker = Offline-Helfer: speichert die App-Dateien auf dem Handy,
// damit die App auch ohne Internet startet.
// Deine Daten (Einträge, Lebensmittel …) liegen woanders (localStorage) und werden hier NIE angefasst.
//
// Prinzip „erst Internet, sonst Zwischenspeicher“:
// - Mit Internet wird immer die neueste Version geladen (und gleich gespeichert).
// - Ohne Internet kommt die zuletzt gespeicherte Version.

// Name des Zwischenspeichers. Nur erhöhen, wenn alte gespeicherte Dateien weg sollen.
const SPEICHER = 'tracker-v1';

// Alle Dateien, die die App zum Starten braucht.
// Neue Datei im Projekt (z. B. js/neu.js)? → Hier eintragen! (Ein Test prüft das.)
const DATEIEN = [
  './',
  'index.html',
  'style.css',
  'manifest.json',
  'js/app.js',
  'js/logic.js',
  'js/storage.js',
  'js/seed.js',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
];

// Beim ersten Öffnen: alle Dateien speichern
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SPEICHER)
      .then((speicher) => speicher.addAll(DATEIEN.map((d) => new Request(d, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

// Alte Zwischenspeicher (andere Versionsnummer) aufräumen
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((namen) => Promise.all(
        namen.filter((n) => n.startsWith('tracker-') && n !== SPEICHER).map((n) => caches.delete(n)),
      ))
      .then(() => self.clients.claim()),
  );
});

// Jede Anfrage: erst Internet, sonst Zwischenspeicher
self.addEventListener('fetch', (event) => {
  const anfrage = event.request;
  if (anfrage.method !== 'GET') return;
  if (new URL(anfrage.url).origin !== self.location.origin) return;

  event.respondWith(ausInternetOderSpeicher(anfrage));
});

async function ausInternetOderSpeicher(anfrage) {
  try {
    // no-cache = beim Server nachfragen, ob es etwas Neues gibt
    const antwort = await fetch(anfrage, { cache: 'no-cache' });
    if (antwort.ok) {
      const kopie = antwort.clone();
      caches.open(SPEICHER).then((speicher) => speicher.put(anfrage, kopie)).catch(() => {});
    }
    return antwort;
  } catch {
    // Kein Internet: gespeicherte Version nehmen
    const gespeichert = await caches.match(anfrage, { ignoreSearch: true });
    if (gespeichert) return gespeichert;
    // Seitenaufruf ohne Treffer: Startseite liefern
    if (anfrage.mode === 'navigate') {
      const start = await caches.match('./');
      if (start) return start;
    }
    return Response.error();
  }
}
