// Service worker de la app: además de habilitar "Agregar a pantalla de
// inicio" (PWA instalable), ahora SÍ guarda en caché la app en sí
// (la página, el CSS, el JS y el ícono) para que pueda ABRIRSE aunque no
// haya señal de internet en ese momento.
//
// Esto es necesario para que el guardado de informes pendientes (ver
// "Informes pendientes" en app.js) sirva de algo: si la página ni siquiera
// carga sin conexión, el técnico no llega ni a abrir la cámara ni a
// completar el formulario. Con esta caché, la app se abre igual (con la
// última versión que haya llegado a cargar con señal al menos una vez), y
// ahí sí funciona el guardado/reintento automático al generar el informe.
//
// Importante: esto NO aplica a los envíos del formulario (POST a
// /generar-pdf) — esos siempre van directo a la red, nunca se sirven desde
// una caché vieja, porque cada envío tiene datos y fotos distintas.

const CACHE_NOMBRE = "auditoria-app-shell-v2";

// Rutas de la "app shell": lo mínimo para que la página se pueda abrir y
// usar (sacar fotos, completar el formulario) sin conexión. Si alguno de
// estos nombres cambia en el futuro (por ejemplo, se agregan más íconos),
// hay que actualizarlos acá también.
const RECURSOS_A_CACHEAR = [
  "/",
  "/static/style.css",
  "/static/app.js",
  "/static/manifest.json",
  "/static/icon-192.png",
];

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NOMBRE).then((cache) =>
      Promise.all(
        RECURSOS_A_CACHEAR.map((url) =>
          fetch(url)
            .then((respuesta) => (respuesta && respuesta.ok ? cache.put(url, respuesta) : null))
            .catch(() => null) // si falta un recurso puntual, no rompe la instalación de los demás
        )
      )
    )
  );
});

self.addEventListener("activate", (event) => {
  // Borra cachés de versiones anteriores del service worker, para no dejar
  // archivos viejos dando vueltas ocupando espacio en el celular.
  event.waitUntil(
    caches
      .keys()
      .then((nombres) => Promise.all(nombres.filter((n) => n !== CACHE_NOMBRE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;

  // Los envíos del formulario (y cualquier otro POST) van siempre directo a
  // la red, nunca se cachean ni se sirven desde la caché.
  if (request.method !== "GET") return;

  event.respondWith(
    fetch(request)
      .then((respuesta) => {
        // Si hay señal y el pedido funcionó, se guarda una copia fresca en
        // la caché para la próxima vez que no haya conexión.
        if (respuesta && respuesta.ok) {
          const copia = respuesta.clone();
          caches.open(CACHE_NOMBRE).then((cache) => cache.put(request, copia));
        }
        return respuesta;
      })
      .catch(() =>
        // Sin conexión: se responde con la última versión guardada en caché,
        // si existe. Si ni eso hay (primera vez que se abre la app y ya sin
        // señal), el navegador muestra su error de "sin conexión" normal.
        caches.match(request)
      )
  );
});
