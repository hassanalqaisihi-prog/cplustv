/* CPlus TV — PWA shell, offline fallback, and push notifications. */
const PWA_CACHE = "cplus-pwa-v2";

function safeNotificationPath(value) {
  if (typeof value !== "string" || !value) return "/";
  try {
    const url = new URL(value, self.location.origin);
    return url.origin === self.location.origin ? `${url.pathname}${url.search}${url.hash}` : "/";
  } catch {
    return "/";
  }
}

const SHELL_ASSETS = [
  "/",
  "/offline.html",
  "/manifest.json",
  "/favicon.webp",
  "/icon-192.png",
  "/icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(PWA_CACHE)
      .then((cache) => cache.addAll(SHELL_ASSETS))
      .catch(() => undefined)
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith("cplus-pwa-") && key !== PWA_CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  const data = event.data;
  if (data?.type === "cplus-cache-news" && data.item?.id != null) {
    const key = new Request(`/__cplus_offline_news/${encodeURIComponent(String(data.item.id))}.json`);
    const response = new Response(JSON.stringify(data.item), { headers: { "Content-Type": "application/json" } });
    event.waitUntil(caches.open(PWA_CACHE).then((cache) => cache.put(key, response)));
  }
  if (data?.type === "cplus-sync-saved-news") {
    event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      clients.forEach((client) => client.postMessage({ type: "cplus-sync-complete" }));
    }));
  }
});

self.addEventListener("sync", (event) => {
  if (event.tag !== "cplus-saved-news") return;
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
    clients.forEach((client) => client.postMessage({ type: "cplus-sync-complete" }));
  }));
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/media/") || url.pathname.startsWith("/uploads/")) return;
  if (url.pathname.startsWith("/__cplus_offline_news/")) {
    event.respondWith(caches.match(event.request).then((cached) => cached || Response.error()));
    return;
  }

  const isNavigation = event.request.mode === "navigate";
  const isStaticAsset = /\.(js|css|png|jpe?g|webp|svg|woff2?)$/i.test(url.pathname);
  if (!isNavigation && !isStaticAsset) return;

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response.ok && response.type !== "opaque") {
          event.waitUntil(caches.open(PWA_CACHE).then((cache) => cache.put(event.request, response.clone())));
        }
        return response;
      })
      .catch(() => caches.match(event.request).then((cached) => cached || (isNavigation ? caches.match("/offline.html") : Response.error()))),
  );
});

self.addEventListener("push", (event) => {
  let payload = null;
  try { payload = event.data ? event.data.json() : null; } catch { payload = event.data ? { title: "CPlus TV", body: event.data.text() } : null; }
  const title = payload?.title || "قناة سي بلس الفضائية — CPlus TV";
  const kind = payload?.kind === "episode" ? "episode" : payload?.kind === "stream" ? "stream" : "news";
  const url = safeNotificationPath(payload?.url);
  const options = {
    body: payload?.body || "خبر جديد",
    icon: "/icon-192.png",
    badge: "/icon-192.png",
    tag: kind === "episode" ? "new-episode" : kind === "stream" ? "important-stream" : "breaking-news",
    data: { url, kind, id: payload?.id ?? null },
    dir: "rtl",
    lang: "ar",
    requireInteraction: false,
  };
  event.waitUntil(Promise.all([
    self.registration.showNotification(title, options),
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      clients.forEach((client) => client.postMessage({ type: "cplus-push", title, body: payload?.body ?? "", kind, url, id: payload?.id ?? null }));
    }),
  ]));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = safeNotificationPath(event.notification.data?.url);
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (clients) => {
    for (const client of clients) {
      if (!("focus" in client)) continue;
      try {
        const navigated = await client.navigate(target);
        return navigated ? navigated.focus() : client.focus();
      } catch {
        return client.focus();
      }
    }
    return self.clients.openWindow ? self.clients.openWindow(target) : null;
  }));
});
