/* ============================================================================
 * KIRAYAHUB PWA SERVICE WORKER — AUTO-UPDATING NETWORK-FIRST ENGINE
 * Always fetches fresh website code first when online so installed PWAs load
 * the latest version automatically without reinstalling, with offline fallback.
 * ========================================================================== */
"use strict";

const KH_SW_CACHE = "kirayahub-pwa-v5";
const KH_CORE_ASSETS = [
  "./",
  "./index.html",
  "./home.html",
  "./flat.html",
  "./alerts.html",
  "./land.html",
  "./profile.html",
  "./manifest.json",
  "./icon.svg",
  "./apple-touch-icon.png",
  "./pwa-192x192.png",
  "./pwa-512x512.png",
  "./pwa-maskable-512x512.png",
  "./css/styles.css",
  "./js/config.js",
  "./js/utils.js",
  "./js/pwa-install.js",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(KH_SW_CACHE)
      .then((cache) =>
        Promise.allSettled(
          KH_CORE_ASSETS.map((url) =>
            cache.add(new Request(url, { cache: "no-store" })).catch(() => {})
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("kirayahub-pwa-") && key !== KH_SW_CACHE)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  const type = event?.data?.type;
  if (type === "SKIP_WAITING") {
    self.skipWaiting();
  } else if (type === "PURGE_PWA_CACHE") {
    event.waitUntil(
      caches
        .keys()
        .then((keys) =>
          Promise.all(
            keys
              .filter((key) => key.startsWith("kirayahub-pwa-"))
              .map((key) => caches.delete(key))
          )
        )
    );
  }
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (!req || req.method !== "GET") return;

  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }

  // Only handle same-origin app shell & static assets; never intercept Firebase/GAS APIs
  if (url.origin !== self.location.origin) return;

  // Network-First: always bypass browser HTTP cache for HTML, JS, CSS, and manifest
  // so website code updates land immediately in installed standalone apps.
  const isCodeOrDoc =
    req.mode === "navigate" ||
    /\.(html|js|css|json)$/i.test(url.pathname) ||
    url.pathname.endsWith("/");

  const networkPromise = isCodeOrDoc
    ? fetch(req.url, { cache: "no-store", credentials: "same-origin" })
    : fetch(req);

  event.respondWith(
    networkPromise
      .then((networkRes) => {
        if (networkRes && networkRes.ok && networkRes.type === "basic") {
          const clone = networkRes.clone();
          caches.open(KH_SW_CACHE).then((cache) => cache.put(req, clone)).catch(() => {});
        }
        return networkRes;
      })
      .catch(async () => {
        const cached = await caches.match(req, { ignoreSearch: true });
        if (cached) return cached;
        if (req.mode === "navigate") {
          const fallback =
            (await caches.match("./home.html")) ||
            (await caches.match("./index.html")) ||
            (await caches.match("./"));
          if (fallback) return fallback;
        }
        return new Response("Offline", { status: 503, statusText: "Offline" });
      })
  );
});
