"use client";

import { useEffect } from "react";

function collectLoadedStaticUrls(): string[] {
  const urls = new Set<string>();
  const origin = window.location.origin;

  for (const entry of performance.getEntriesByType("resource")) {
    if (entry.name.startsWith(`${origin}/_next/static/`)) {
      urls.add(entry.name);
    }
  }

  document.querySelectorAll<HTMLScriptElement>("script[src]").forEach((el) => {
    if (el.src.startsWith(`${origin}/_next/static/`)) {
      urls.add(el.src);
    }
  });

  document
    .querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"][href]')
    .forEach((el) => {
      if (el.href.startsWith(`${origin}/_next/static/`)) {
        urls.add(el.href);
      }
    });

  return Array.from(urls);
}

export function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
      return;
    }

    // Never register or keep a cached service worker during local development,
    // so stale CSS/JS chunks never mask updated Tailwind styles on localhost.
    if (process.env.NODE_ENV !== "production") {
      void navigator.serviceWorker
        .getRegistrations()
        .then((registrations) => {
          registrations.forEach((reg) => {
            void reg.unregister();
          });
        })
        .catch(() => {});

      if ("caches" in window) {
        void caches
          .keys()
          .then((keys) => {
            keys
              .filter((key) => key.startsWith("pulsepass-"))
              .forEach((key) => {
                void caches.delete(key);
              });
          })
          .catch(() => {});
      }
      return;
    }

    const warmCache = (worker: ServiceWorker | null | undefined) => {
      if (!worker) return;
      const urls = collectLoadedStaticUrls();
      if (urls.length > 0) {
        worker.postMessage({ type: "CACHE_ASSETS", urls });
      }
    };

    const onControllerChange = () => {
      warmCache(navigator.serviceWorker.controller);
    };

    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);

    navigator.serviceWorker
      .register("/sw.js")
      .then(() => navigator.serviceWorker.ready)
      .then((registration) => {
        warmCache(registration.active ?? navigator.serviceWorker.controller);
      })
      .catch(() => {
        // Service worker registration may fail in private browsing or restricted contexts.
      });

    return () => {
      navigator.serviceWorker.removeEventListener(
        "controllerchange",
        onControllerChange
      );
    };
  }, []);

  return null;
}
