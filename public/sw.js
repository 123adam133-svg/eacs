/* ═══════════════════════════════════════════════════════════
 * AEROOPS PWA SERVICE WORKER — v7.0
 * Lock Screen Push, Background Periodic Google Sheets Sync
 * & Full Offline Asset + Flight Document + API Caching
 * ═══════════════════════════════════════════════════════════ */
const CACHE_NAME = "aeroops-pwa-v9";
const DRIVE_CACHE_NAME = "aeroops-drive-cache-v1";
const API_CACHE_NAME = "aeroops-api-cache-v1";
const WB_MANIFEST = self.__WB_MANIFEST || [];

const BACKGROUND_SYNC_SHEETS = [
  "Flights",
  "Settings",
  "Crew",
  "Fleet",
  "Roles",
  "Users",
  "AppConfig",
  "Notifications",
  "CAMO",
  "MEL",
  "Roster",
  "Standby",
  "Leave",
  "Training",
];

const PRECACHE_ASSETS = [
  "/",
  "/index.html",
  "/manifest.json",
  "/pwa-192x192.png",
  "/pwa-512x512.png",
  "/apple-touch-icon.png",
  "/icon.svg",
  ...(Array.isArray(WB_MANIFEST) ? WB_MANIFEST : [])
    .map((entry) => {
      const raw = typeof entry === "string" ? entry : entry?.url;
      if (!raw) return null;
      return raw.startsWith("/") ? raw : `/${raw}`;
    })
    .filter(Boolean),
];

function extractFlightDocumentUrlsFromRows(rows) {
  if (!Array.isArray(rows)) return [];
  const urls = new Set();
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    let docs = Array.isArray(row.flightDocuments) ? row.flightDocuments : null;
    if (!docs && typeof row.actual === "string" && row.actual.trim().startsWith("{")) {
      try {
        const act = JSON.parse(row.actual);
        if (Array.isArray(act?.__meta?.flightDocuments)) {
          docs = act.__meta.flightDocuments;
        }
      } catch {}
    } else if (!docs && row.actual && typeof row.actual === "object") {
      if (Array.isArray(row.actual.__meta?.flightDocuments)) {
        docs = row.actual.__meta.flightDocuments;
      }
    }
    if (Array.isArray(docs)) {
      for (const doc of docs) {
        if (!doc) continue;
        const u = doc.fileId
          ? `/api/drive-file/${doc.fileId}`
          : doc.proxyUrl || "";
        if (u && u.startsWith("/api/drive-file/")) {
          urls.add(u);
        }
      }
    }
  }
  return Array.from(urls);
}

async function precacheDriveUrls(urls = []) {
  if (!Array.isArray(urls) || urls.length === 0) return;
  try {
    const cache = await caches.open(DRIVE_CACHE_NAME);
    const clean = Array.from(
      new Set(
        urls.filter((u) => typeof u === "string" && u.startsWith("/api/drive-file/"))
      )
    ).slice(0, 60);
    await Promise.allSettled(
      clean.map(async (u) => {
        const existing = await cache.match(u);
        if (existing) return;
        const res = await fetch(u, { method: "GET" });
        if (res && res.ok) {
          await cache.put(u, res);
        }
      })
    );
  } catch {}
}

async function refreshSheetsInBackground() {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return false;
  let updatedAny = false;
  try {
    const apiCache = await caches.open(API_CACHE_NAME);
    const batchSize = 4;
    for (let i = 0; i < BACKGROUND_SYNC_SHEETS.length; i += batchSize) {
      const batch = BACKGROUND_SYNC_SHEETS.slice(i, i + batchSize);
      await Promise.allSettled(
        batch.map(async (sheet) => {
          const networkUrl = `/api/gsheet?sheet=${encodeURIComponent(sheet)}&fresh=1`;
          const canonicalKey = `/api/gsheet?sheet=${encodeURIComponent(sheet)}`;
          const res = await fetch(networkUrl, {
            method: "GET",
            cache: "no-store",
          });
          if (!res || !res.ok) return;
          const ct = res.headers.get("content-type") || "";
          if (!ct.includes("application/json")) return;
          const parsed = await res.json();
          if (!parsed || !parsed.ok) return;
          const rows = Array.isArray(parsed.data) ? parsed.data : [];
          const normalizedPayload = JSON.stringify({
            ok: true,
            data: rows,
            swSyncedAt: Date.now(),
          });
          await apiCache.put(
            canonicalKey,
            new Response(normalizedPayload, {
              status: 200,
              headers: {
                "Content-Type": "application/json; charset=utf-8",
                "X-AeroOps-Sw-Synced-At": String(Date.now()),
              },
            })
          );
          updatedAny = true;
          if (sheet === "Flights") {
            const docUrls = extractFlightDocumentUrlsFromRows(rows);
            if (docUrls.length > 0) {
              await precacheDriveUrls(docUrls);
            }
          }
        })
      );
    }
    if (updatedAny) {
      const windowClients = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      for (const client of windowClients) {
        try {
          client.postMessage({
            type: "AEROOPS_BG_DATA_UPDATED",
            syncedAt: Date.now(),
          });
        } catch {}
      }
    }
  } catch {}
  return updatedAny;
}

// 1. Service Worker Installation (Precache App Shell & Built Bundles)
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(
          Array.from(new Set(PRECACHE_ASSETS)).map((assetUrl) =>
            cache.add(assetUrl).catch(() => {})
          )
        )
      )
      .catch(() => {})
  );
  self.skipWaiting();
});

// 2. Service Worker Activation
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (k) =>
                k !== CACHE_NAME &&
                k !== DRIVE_CACHE_NAME &&
                k !== API_CACHE_NAME &&
                k !== "aeroops-pwa-shell"
            )
            .map((k) => caches.delete(k))
        )
      )
  );
  self.clients.claim();
});

// 3. Web Push Event Handler (Lock Screen Push + Background Sheet Refresh)
self.addEventListener("push", (event) => {
  let data = {
    title: "AeroOps Crew Portal",
    body: "تحديث جديد في الجدول التشغيلي",
    url: "/?view=schedule",
  };

  try {
    if (event.data) {
      const parsed = event.data.json();
      data = { ...data, ...parsed };
    }
  } catch {
    if (event.data) {
      data.body = event.data.text();
    }
  }

  const options = {
    body: data.body || "إشعار رحلة جديدة أو تحديث طاقم",
    icon: "/pwa-192x192.png",
    badge: "/pwa-192x192.png",
    vibrate: [200, 100, 200, 100, 200],
    requireInteraction: true,
    renotify: true,
    tag: data.tag || "aeroops-flight-alert",
    data: {
      url: data.url || "/?view=schedule",
    },
  };

  event.waitUntil(
    Promise.allSettled([
      self.registration.showNotification(data.title || "AeroOps Flight Ops", options),
      refreshSheetsInBackground(),
    ])
  );
});

// 3B. Background Sync & Periodic Background Sync (Runs even when app is closed)
self.addEventListener("sync", (event) => {
  if (event.tag === "aeroops-bg-sync") {
    event.waitUntil(refreshSheetsInBackground());
  }
});

self.addEventListener("periodicsync", (event) => {
  if (event.tag === "aeroops-periodic-sync") {
    event.waitUntil(refreshSheetsInBackground());
  }
});

// 4. Client Message Event Handler (Notifications, Force BG Sync, Precache Flight Docs)
self.addEventListener("message", (event) => {
  if (!event.data) return;

  if (event.data.type === "SHOW_LOCKSCREEN_NOTIFICATION") {
    const { title, body, tag, url, category } = event.data;
    const options = {
      body: body || "تحديث جديد من بوابتك التشغيلية",
      icon: "/pwa-192x192.png",
      badge: "/pwa-192x192.png",
      vibrate: [300, 150, 300, 150, 450],
      requireInteraction: true,
      renotify: true,
      tag: tag || `aeroops-${category || "alert"}-${Date.now()}`,
      data: {
        url: url || "/?view=schedule",
      },
      actions: [
        { action: "open", title: "📋 عرض الرحلة" },
        { action: "dismiss", title: "✕ إغلاق" },
      ],
    };
    event.waitUntil(
      self.registration.showNotification(
        title || "AeroOps Crew Portal",
        options
      )
    );
    return;
  }

  if (event.data.type === "FORCE_BG_SYNC") {
    event.waitUntil(refreshSheetsInBackground());
    return;
  }

  if (event.data.type === "PRECACHE_FLIGHT_DOCS" && Array.isArray(event.data.urls)) {
    event.waitUntil(precacheDriveUrls(event.data.urls));
  }
});

// 5. Notification Click Event Handler (Focus app or open window)
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  if (event.action === "dismiss") return;

  const targetUrl = event.notification.data?.url || "/";

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((windowClients) => {
        for (let i = 0; i < windowClients.length; i++) {
          const client = windowClients[i];
          if (client.url.includes(self.location.origin) && "focus" in client) {
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
      })
  );
});

// 6. Fetch Handler:
//    - Google Drive proxy files (/api/drive-file/*): Cache-first with background refresh
//    - Google Sheets GET (/api/gsheet?sheet=...): Network-first with canonical API_CACHE fallback
//    - Static assets (.js, .css, images, fonts): Stale-While-Revalidate (instant startup!)
//    - Navigation (HTML): Network-first with fast offline fallback
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;

  let url;
  try {
    url = new URL(event.request.url);
  } catch {
    return;
  }

  if (url.origin !== self.location.origin) return;

  // Offline-capable Google Drive file cache (images, PDFs, attachments)
  if (url.pathname.startsWith("/api/drive-file/") && !url.searchParams.has("download")) {
    event.respondWith(
      caches.open(DRIVE_CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(event.request);
        const networkFetch = fetch(event.request)
          .then((res) => {
            if (res && res.ok) {
              cache.put(event.request, res.clone()).catch(() => {});
            }
            return res;
          })
          .catch(() => null);
        if (cached) {
          networkFetch.catch(() => {});
          return cached;
        }
        const net = await networkFetch;
        return net || Response.error();
      })
    );
    return;
  }

  // Offline-capable Google Sheets proxy GET cache (normalized without &fresh=1)
  if (url.pathname === "/api/gsheet") {
    const sheetParam = url.searchParams.get("sheet");
    if (sheetParam) {
      const canonicalKey = `/api/gsheet?sheet=${encodeURIComponent(sheetParam)}`;
      event.respondWith(
        caches.open(API_CACHE_NAME).then(async (cache) => {
          try {
            const netRes = await fetch(event.request);
            if (netRes && netRes.ok) {
              const ct = netRes.headers.get("content-type") || "";
              if (ct.includes("application/json")) {
                const clone = netRes.clone();
                clone
                  .json()
                  .then((parsed) => {
                    if (parsed && parsed.ok) {
                      const normalized = JSON.stringify({
                        ok: true,
                        data: Array.isArray(parsed.data) ? parsed.data : [],
                        swSyncedAt: Date.now(),
                      });
                      cache
                        .put(
                          canonicalKey,
                          new Response(normalized, {
                            status: 200,
                            headers: {
                              "Content-Type": "application/json; charset=utf-8",
                              "X-AeroOps-Sw-Synced-At": String(Date.now()),
                            },
                          })
                        )
                        .catch(() => {});
                    }
                  })
                  .catch(() => {});
              }
            }
            return netRes;
          } catch {
            const cached = await cache.match(canonicalKey);
            if (cached) return cached;
            return new Response(JSON.stringify({ ok: false, error: "Offline" }), {
              status: 503,
              headers: { "Content-Type": "application/json; charset=utf-8" },
            });
          }
        })
      );
      return;
    }
  }

  if (
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/@vite/") ||
    url.pathname.startsWith("/@react-refresh") ||
    url.pathname.startsWith("/@id/") ||
    url.pathname.startsWith("/@fs/") ||
    url.pathname.startsWith("/src/") ||
    url.pathname.startsWith("/node_modules/") ||
    url.pathname.includes("__vite_ping")
  ) {
    return;
  }

  const isStaticAsset = /\.(js|mjs|css|woff2?|ttf|svg|png|jpg|jpeg|webp|ico)$/i.test(
    url.pathname
  );

  // Instant Stale-While-Revalidate for JS/CSS/icons/fonts
  if (isStaticAsset) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        const networkPromise = fetch(event.request)
          .then((res) => {
            if (res && res.status === 200 && res.type === "basic") {
              const clone = res.clone();
              caches
                .open(CACHE_NAME)
                .then((c) => c.put(event.request, clone))
                .catch(() => {});
            }
            return res;
          })
          .catch(() => null);
        return cached || networkPromise.then((r) => r || Response.error());
      })
    );
    return;
  }

  // Network-first for HTML navigation with immediate cache fallback
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.status === 200 && res.type === "basic") {
          const clone = res.clone();
          caches
            .open(CACHE_NAME)
            .then((c) => c.put(event.request, clone))
            .catch(() => {});
        }
        return res;
      })
      .catch(async () => {
        const exact = await caches.match(event.request);
        if (exact) return exact;
        const loose = await caches.match(event.request, { ignoreSearch: true });
        if (loose) return loose;
        if (event.request.mode === "navigate") {
          return (
            (await caches.match("/index.html")) ||
            (await caches.match("/")) ||
            Response.error()
          );
        }
        return Response.error();
      })
  );
});
