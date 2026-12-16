const CACHE_NAME = "pulsepass-shell-v3";
const SHELL_URLS = [
  "/",
  "/doctor",
  "/manifest.webmanifest",
  "/icons/icon-192.svg",
  "/icons/icon-512.svg",
];

function extractStaticAssetUrls(html) {
  const matches = html.match(/\/_next\/static\/[^\s"'<>\\]+/g) || [];
  return Array.from(new Set(matches));
}

async function cacheUrlsSafely(cache, urls) {
  await Promise.allSettled(
    urls.map(async (rawUrl) => {
      try {
        const parsed = new URL(rawUrl, self.location.origin);
        if (parsed.origin !== self.location.origin) return;
        const existing = await cache.match(parsed.href);
        if (existing) return;
        const res = await fetch(parsed.href, { credentials: "same-origin" });
        if (res.ok) {
          await cache.put(parsed.href, res.clone());
        }
      } catch {
        // Ignore individual asset warm-cache failures when offline.
      }
    })
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then(async (cache) => {
        const discoveredAssets = new Set();
        await Promise.allSettled(
          SHELL_URLS.map(async (shellUrl) => {
            try {
              const res = await fetch(shellUrl, { credentials: "same-origin" });
              if (!res.ok) return;
              await cache.put(shellUrl, res.clone());
              const contentType = res.headers.get("content-type") || "";
              if (contentType.includes("text/html")) {
                const html = await res.text();
                for (const assetUrl of extractStaticAssetUrls(html)) {
                  discoveredAssets.add(assetUrl);
                }
              }
            } catch {
              // Keep install resilient if a secondary shell route fails.
            }
          })
        );
        if (discoveredAssets.size > 0) {
          await cacheUrlsSafely(cache, Array.from(discoveredAssets));
        }
      })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  const data = event.data;
  if (data && data.type === "CACHE_ASSETS" && Array.isArray(data.urls)) {
    event.waitUntil(
      caches.open(CACHE_NAME).then((cache) => cacheUrlsSafely(cache, data.urls))
    );
  }
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never cache dynamic API or PIN-gated pass responses.
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/pass/")) {
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return response;
        })
        .catch(async () => {
          const hit =
            (await caches.match(request, { ignoreSearch: true })) ||
            (await caches.match(url.pathname)) ||
            (await caches.match("/"));
          return (
            hit ||
            new Response("Offline — please reopen PulsePass after visiting online once.", {
              status: 503,
              headers: { "Content-Type": "text/plain; charset=utf-8" },
            })
          );
        })
    );
    return;
  }

  // Next.js RSC prefetch/data requests: network-first with cache fallback and clean offline handling.
  const isRscRequest =
    request.headers.get("RSC") === "1" || url.searchParams.has("_rsc");
  if (isRscRequest) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          return cached || new Response("", { status: 503, statusText: "Offline" });
        })
    );
    return;
  }

  // Static assets (/_next/static/*, icons, manifest): cache-first with safe offline fallback.
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request)
        .then((response) => {
          if (response.ok) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return response;
        })
        .catch(() => new Response("", { status: 503, statusText: "Offline" }));
    })
  );
});
