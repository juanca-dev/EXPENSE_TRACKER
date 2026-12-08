const CACHE_NAME = "gastos-v10";

// Archivos que se guardan en cache al instalar
const ASSETS = [
  "/",
  "/index.html",
  "/app.js",
  "/styles.css",
  "/lenguaje.json",
  "https://cdn.jsdelivr.net/npm/chart.js",
  "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.5.25/jspdf.plugin.autotable.min.js"
];

// INSTALAR: guarda todos los assets en cache
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS))
  );
  self.skipWaiting();
});

// ACTIVAR: borra caches viejos cuando hay nueva versión
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

// FETCH: estrategia "Network first, Cache fallback"
// - Peticiones a la API (/api/) → siempre red, sin cache
// - Todo lo demás → intenta red, si falla usa cache
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);

  // Las llamadas a MongoDB siempre van a la red (datos en tiempo real)
  if (url.pathname.startsWith("/api/")) {
    event.respondWith(fetch(event.request));
    return;
  }

  // Para el resto: red primero, cache como fallback
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        // Si la red responde bien, actualiza el cache con la versión fresca
        const clone = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        return response;
      })
      .catch(() => {
        // Sin red → sirve desde cache
        return caches.match(event.request);
      })
  );
});