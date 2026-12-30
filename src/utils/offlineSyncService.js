/* ═══════════════════════════════════════════════════════════
 * OFFLINE SYNC & PERSISTENT OUTBOX SERVICE
 * - Queues offline mutations (Flights/JL, Loadsheets, JL/MEL/FTL Photos,
 *   Incident Reports + Drive Attachments, Compliance QMS/CMS + Evidence,
 *   Internal Messages, Message Groups, and generic AppConfig keys)
 * - Automatically uploads pending files to Google Drive & syncs rows to
 *   Google Sheets as soon as connectivity returns
 * - Warms browser Cache Storage with current app shell & bundle assets
 * ═══════════════════════════════════════════════════════════ */
import { appConfigAPI, flightsAPI, uploadFile, readSheetCache, writeSheetCache } from "../api";

export const OFFLINE_OUTBOX_KEY = "aeroops.offlineOutbox.v1";
export const OFFLINE_OUTBOX_EVENT = "aeroops:offlineOutboxChanged";
export const OFFLINE_SYNC_DONE_EVENT = "aeroops:offlineSyncCompleted";

const JL_PHOTOS_STORAGE = "aeroops.jl_photos_v1";
const JL_PHOTOS_REMOTE = "crew_portal_jl_photos_v1";
const MEL_PHOTOS_STORAGE = "aeroops.mel_photos_v1";
const MEL_PHOTOS_REMOTE = "crew_portal_mel_photos_v1";
const FTL_PHOTOS_STORAGE = "aeroops.ftl_photos_v1";
const FTL_PHOTOS_REMOTE = "crew_portal_ftl_photos_v1";
const LS_RECORDS_STORAGE = "aeroops.loadsheetRecords";
const LOADSHEET_RECORDS_KEY = "aeroops_loadsheet_records";

let _flushing = false;
let _listenersAttached = false;

export function isNavigatorOnline() {
  if (typeof navigator === "undefined") return true;
  return navigator.onLine !== false;
}

export function isLikelyNetworkError(err) {
  if (!isNavigatorOnline()) return true;
  const msg = String(err?.message || err || "").toLowerCase();
  const code = String(err?.code || "").toUpperCase();
  return (
    code === "TIMEOUT" ||
    code === "OFFLINE" ||
    msg.includes("offline") ||
    msg.includes("failed to fetch") ||
    msg.includes("networkerror") ||
    msg.includes("network error") ||
    msg.includes("load failed") ||
    msg.includes("timeout") ||
    msg.includes("abort") ||
    msg.includes("502") ||
    msg.includes("503") ||
    msg.includes("504")
  );
}

export function listOfflineOutbox() {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(OFFLINE_OUTBOX_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeOfflineOutbox(list) {
  const safe = Array.isArray(list) ? list.slice(-60) : [];
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(OFFLINE_OUTBOX_KEY, JSON.stringify(safe));
    } catch {
      try {
        window.localStorage.setItem(OFFLINE_OUTBOX_KEY, JSON.stringify(safe.slice(-20)));
      } catch {}
    }
    try {
      window.dispatchEvent(new CustomEvent(OFFLINE_OUTBOX_EVENT, { detail: safe }));
    } catch {}
  }
  return safe;
}

export function getOfflineOutboxCount() {
  return listOfflineOutbox().length;
}

export function enqueueOfflineAction({ type, key = "", payload, labelAr = "", labelEn = "" }) {
  const current = listOfflineOutbox();
  const item = {
    id: `oq_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    type,
    key: String(key || ""),
    payload,
    labelAr,
    labelEn,
    createdAt: new Date().toISOString(),
    attempts: 0,
    lastError: "",
  };

  // Coalesce identical single-target updates (e.g., same flight ID or loadsheet sync)
  const next = key
    ? [...current.filter((x) => !(x.type === type && x.key === String(key))), item]
    : [...current, item];

  writeOfflineOutbox(next);
  return item;
}

export function removeOfflineAction(actionId) {
  const next = listOfflineOutbox().filter((x) => String(x.id) !== String(actionId));
  writeOfflineOutbox(next);
  return next;
}

async function dataUrlToJpegFile(dataUrl, fileName) {
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  return new File([blob], fileName || `photo_${Date.now()}.jpg`, {
    type: blob.type || "image/jpeg",
  });
}

async function processOutboxItem(item) {
  if (!item || !item.type) return;

  if (item.type === "UPDATE_FLIGHT") {
    const flight = item.payload?.flight;
    const id = item.payload?.id || flight?.id;
    if (!id || !flight) return;
    await flightsAPI.update(id, flight);
    return;
  }

  if (item.type === "SAVE_LOADSHEET") {
    let localList = [];
    try {
      const raw = window.localStorage.getItem(LS_RECORDS_STORAGE);
      localList = raw ? JSON.parse(raw) : [];
    } catch {
      localList = [];
    }
    const localRecords = Array.isArray(localList) ? localList : [];
    const targetRecord = item.payload?.record;
    const remote = await appConfigAPI.get(LOADSHEET_RECORDS_KEY).catch(() => null);
    const mergedMap = new Map();
    if (Array.isArray(remote)) {
      remote.forEach((r) => {
        if (r?.id) mergedMap.set(String(r.id), r);
      });
    }
    localRecords.forEach((r) => {
      if (r?.id) mergedMap.set(String(r.id), r);
    });
    if (targetRecord?.id) {
      mergedMap.set(String(targetRecord.id), { ...targetRecord, pendingSync: false });
    }
    const merged = Array.from(mergedMap.values())
      .sort(
        (a, b) =>
          new Date(b.createdAt || b.updatedAt || 0).getTime() -
          new Date(a.createdAt || a.updatedAt || 0).getTime()
      )
      .slice(0, 80);
    try {
      window.localStorage.setItem(LS_RECORDS_STORAGE, JSON.stringify(merged));
    } catch {}
    await appConfigAPI.set(LOADSHEET_RECORDS_KEY, merged);
    try {
      window.dispatchEvent(new CustomEvent("aeroops:loadsheetUpdated", { detail: merged }));
    } catch {}
    return;
  }

  if (
    item.type === "SAVE_JL_PHOTO" ||
    item.type === "SAVE_MEL_PHOTO" ||
    item.type === "SAVE_FTL_PHOTO"
  ) {
    const isMel = item.type === "SAVE_MEL_PHOTO";
    const isFtl = item.type === "SAVE_FTL_PHOTO";
    const storageKey = isFtl
      ? FTL_PHOTOS_STORAGE
      : isMel
      ? MEL_PHOTOS_STORAGE
      : JL_PHOTOS_STORAGE;
    const remoteKey = isFtl
      ? FTL_PHOTOS_REMOTE
      : isMel
      ? MEL_PHOTOS_REMOTE
      : JL_PHOTOS_REMOTE;
    const folder = isFtl ? "ftl-photos" : isMel ? "mel-photos" : "journey-logs";
    const updateEvent = isFtl
      ? "aeroops:ftl-photos-updated"
      : isMel
      ? "aeroops:mel-photos-updated"
      : "aeroops:jl-photos-updated";

    const rec = item.payload?.record;
    const dataUrl = item.payload?.dataUrl || rec?.url;
    if (!rec?.id || !dataUrl) return;

    let finalRecord = { ...rec, isLocalFallback: false, pendingSync: false };
    if (String(dataUrl).startsWith("data:")) {
      const file = await dataUrlToJpegFile(dataUrl, rec.fileName);
      const uploadRes = await uploadFile(file, folder);
      finalRecord = {
        ...rec,
        fileName: uploadRes?.fileName || rec.fileName,
        fileId: uploadRes?.fileId || "",
        url: uploadRes?.imageUrl || uploadRes?.fileUrl || rec.url,
        viewUrl: uploadRes?.viewUrl || uploadRes?.fileUrl || "",
        isLocalFallback: false,
        pendingSync: false,
      };
    }

    let current = [];
    try {
      const raw = window.localStorage.getItem(storageKey);
      current = raw ? JSON.parse(raw) : [];
    } catch {
      current = [];
    }
    const nextLocal = Array.isArray(current)
      ? [
          finalRecord,
          ...current.filter((p) => String(p?.id) !== String(finalRecord.id)),
        ]
      : [finalRecord];

    try {
      window.localStorage.setItem(storageKey, JSON.stringify(nextLocal));
    } catch {}
    try {
      window.dispatchEvent(new CustomEvent(updateEvent, { detail: nextLocal }));
    } catch {}

    const remoteSafe = nextLocal
      .filter((p) => p && typeof p.url === "string" && !p.url.startsWith("data:"))
      .slice(0, 250);
    await appConfigAPI.set(remoteKey, remoteSafe);
    return;
  }

  if (item.type === "SAVE_SYSTEM_MESSAGES") {
    const msgs = item.payload?.messages || readSheetCache("SystemMessages", []);
    if (Array.isArray(msgs)) {
      await appConfigAPI.set("AeroOpsSystemMessages", msgs);
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("aeroops:messagesUpdated"));
      }
    }
    return;
  }

  if (item.type === "SAVE_MESSAGE_GROUPS") {
    const groups = item.payload?.groups || readSheetCache("MessageGroups", []);
    if (Array.isArray(groups)) {
      await appConfigAPI.set("AeroOpsMessageGroups", groups);
    }
    return;
  }

  if (item.type === "SAVE_INCIDENT_REPORTS") {
    const rawList = Array.isArray(item.payload?.reports)
      ? item.payload.reports
      : readSheetCache("IncidentReports", []);
    const upgraded = [];
    for (const rpt of rawList) {
      if (!rpt) continue;
      let nextAtts = Array.isArray(rpt.attachments) ? rpt.attachments : [];
      if (nextAtts.some((a) => a && typeof a.dataUrl === "string" && a.dataUrl.startsWith("data:") && !a.fileId)) {
        const uploadedAtts = [];
        for (const att of nextAtts) {
          if (att && typeof att.dataUrl === "string" && att.dataUrl.startsWith("data:") && !att.fileId) {
            try {
              const file = await dataUrlToJpegFile(att.dataUrl, att.name);
              const res = await uploadFile(file, "incident-reports");
              uploadedAtts.push({
                id: att.id,
                name: res.fileName || att.name,
                mimeType: res.mimeType || att.mimeType,
                sizeBytes: res.size || att.sizeBytes,
                fileId: res.fileId || "",
                fileUrl: res.fileUrl || "",
                viewUrl: res.viewUrl || "",
                proxyUrl: res.proxyUrl || "",
                pendingSync: false,
              });
            } catch {
              uploadedAtts.push(att);
            }
          } else {
            uploadedAtts.push(att);
          }
        }
        nextAtts = uploadedAtts;
      }
      upgraded.push({ ...rpt, attachments: nextAtts, pendingSync: false });
    }
    writeSheetCache("IncidentReports", upgraded);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("aeroops:incidentReportsUpdated"));
    }
    await appConfigAPI.set("AeroOpsIncidentReports", upgraded);
    return;
  }

  if (item.type === "SAVE_COMPLIANCE_SNAPSHOT") {
    const rawSnap = item.payload?.snapshot || readSheetCache("ComplianceCMS", null);
    if (!rawSnap || !Array.isArray(rawSnap.findings)) return;
    const nextFindings = [];
    for (const finding of rawSnap.findings) {
      const evList = Array.isArray(finding?.evidence) ? finding.evidence : [];
      let nextEv = evList;
      if (evList.some((ev) => ev && typeof ev.dataUrl === "string" && ev.dataUrl.startsWith("data:") && !ev.fileId)) {
        const uploadedEv = [];
        for (const ev of evList) {
          if (ev && typeof ev.dataUrl === "string" && ev.dataUrl.startsWith("data:") && !ev.fileId) {
            try {
              const file = await dataUrlToJpegFile(ev.dataUrl, ev.name);
              const res = await uploadFile(file, "compliance-evidence");
              uploadedEv.push({
                id: ev.id,
                name: res.fileName || ev.name,
                mimeType: res.mimeType || ev.mimeType,
                sizeBytes: res.size || ev.sizeBytes,
                uploaded_by: ev.uploaded_by,
                uploaded_at_utc: ev.uploaded_at_utc,
                fileId: res.fileId || "",
                fileUrl: res.fileUrl || "",
                viewUrl: res.viewUrl || "",
                proxyUrl: res.proxyUrl || "",
                pendingSync: false,
              });
            } catch {
              uploadedEv.push(ev);
            }
          } else {
            uploadedEv.push(ev);
          }
        }
        nextEv = uploadedEv;
      }
      nextFindings.push({ ...finding, evidence: nextEv });
    }
    const finalSnap = {
      ...rawSnap,
      findings: nextFindings,
      updated_at_utc: new Date().toISOString(),
    };
    writeSheetCache("ComplianceCMS", finalSnap);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("aeroops:complianceUpdated"));
    }
    await appConfigAPI.set("AeroOpsComplianceCMS", finalSnap);
    return;
  }

  if (item.type === "SAVE_APP_CONFIG") {
    const key = item.payload?.configKey;
    if (!key) return;
    await appConfigAPI.set(key, item.payload?.value);
  }
}

export function getLocalCacheStorageBytes() {
  if (typeof window === "undefined") return 0;
  let bytes = 0;
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i) || "";
      const v = window.localStorage.getItem(k) || "";
      bytes += (k.length + v.length) * 2;
    }
  } catch {}
  return bytes;
}

export async function flushOfflineOutbox({ force = false } = {}) {
  if (_flushing) return { synced: 0, remaining: getOfflineOutboxCount() };
  if (!force && !isNavigatorOnline()) {
    return { synced: 0, remaining: getOfflineOutboxCount(), offline: true };
  }

  const queue = listOfflineOutbox();
  if (queue.length === 0) {
    return { synced: 0, remaining: 0 };
  }

  _flushing = true;
  let syncedCount = 0;
  const remaining = [];

  try {
    for (let i = 0; i < queue.length; i++) {
      const item = queue[i];
      if (!force && !isNavigatorOnline()) {
        remaining.push(...queue.slice(i));
        break;
      }
      try {
        await processOutboxItem(item);
        syncedCount += 1;
      } catch (err) {
        remaining.push({
          ...item,
          attempts: (Number(item.attempts) || 0) + 1,
          lastError: String(err?.message || "Sync failed"),
        });
      }
    }
    writeOfflineOutbox(remaining);
    if (syncedCount > 0 && typeof window !== "undefined") {
      try {
        window.dispatchEvent(
          new CustomEvent(OFFLINE_SYNC_DONE_EVENT, {
            detail: { syncedCount, remainingCount: remaining.length },
          })
        );
      } catch {}
    }
    return { synced: syncedCount, remaining: remaining.length };
  } finally {
    _flushing = false;
  }
}

export async function warmOfflineAppShellCache() {
  if (typeof window === "undefined" || !("caches" in window) || !isNavigatorOnline()) {
    return false;
  }
  try {
    const urls = new Set([
      "/",
      "/index.html",
      "/manifest.json",
      "/pwa-192x192.png",
      "/pwa-512x512.png",
      "/apple-touch-icon.png",
      "/icon.svg",
    ]);

    document.querySelectorAll('script[src], link[rel="stylesheet"][href], link[rel="icon"][href]').forEach((el) => {
      const raw = el.getAttribute("src") || el.getAttribute("href");
      if (raw && raw.startsWith("/") && !raw.startsWith("/api/")) {
        urls.add(raw);
      }
    });

    const cache = await caches.open("aeroops-pwa-shell");
    await Promise.allSettled(
      Array.from(urls).map(async (u) => {
        try {
          const res = await fetch(u, { cache: "no-cache" });
          if (res.ok) await cache.put(u, res);
        } catch {}
      })
    );
    return true;
  } catch {
    return false;
  }
}

const DRIVE_CACHE_NAME = "aeroops-drive-cache-v1";

export async function precacheFlightDocumentsOffline(flights = []) {
  if (typeof window === "undefined" || !isNavigatorOnline() || !Array.isArray(flights)) {
    return 0;
  }
  const urls = new Set();
  for (const f of flights) {
    if (!f || !Array.isArray(f.flightDocuments)) continue;
    for (const doc of f.flightDocuments) {
      if (!doc) continue;
      const u = doc.fileId ? `/api/drive-file/${doc.fileId}` : doc.proxyUrl || "";
      if (u && u.startsWith("/api/drive-file/")) {
        urls.add(u);
      }
    }
  }
  const urlList = Array.from(urls).slice(0, 60);
  if (urlList.length === 0) return 0;

  try {
    if ("serviceWorker" in navigator && navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage({
        type: "PRECACHE_FLIGHT_DOCS",
        urls: urlList,
      });
    }
  } catch {}

  if (!("caches" in window)) return 0;
  let cachedCount = 0;
  try {
    const cache = await caches.open(DRIVE_CACHE_NAME);
    await Promise.allSettled(
      urlList.map(async (u) => {
        const existing = await cache.match(u);
        if (existing) return;
        const res = await fetch(u, { method: "GET" });
        if (res && res.ok) {
          await cache.put(u, res);
          cachedCount++;
        }
      })
    );
  } catch {}
  return cachedCount;
}

export async function triggerBackgroundSync() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator) || !isNavigatorOnline()) {
    return false;
  }
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (reg) {
      try {
        if (reg.sync && typeof reg.sync.register === "function") {
          await reg.sync.register("aeroops-bg-sync").catch(() => {});
        }
      } catch {}
      try {
        if (reg.periodicSync && typeof reg.periodicSync.register === "function") {
          await reg.periodicSync
            .register("aeroops-periodic-sync", { minInterval: 15 * 60 * 1000 })
            .catch(() => {});
        }
      } catch {}
      if (reg.active) {
        reg.active.postMessage({ type: "FORCE_BG_SYNC" });
        return true;
      }
    }
    if (navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage({ type: "FORCE_BG_SYNC" });
      return true;
    }
  } catch {}
  return false;
}

export function setupOfflineSyncListeners() {
  if (typeof window === "undefined" || _listenersAttached) return () => {};
  _listenersAttached = true;

  const onOnline = () => {
    setTimeout(() => {
      flushOfflineOutbox().catch(() => {});
      triggerBackgroundSync().catch(() => {});
    }, 600);
  };

  const onVisibility = () => {
    if (document.visibilityState === "visible" && isNavigatorOnline()) {
      if (getOfflineOutboxCount() > 0) {
        flushOfflineOutbox().catch(() => {});
      }
      triggerBackgroundSync().catch(() => {});
    }
  };

  window.addEventListener("online", onOnline);
  document.addEventListener("visibilitychange", onVisibility);
  return () => {
    window.removeEventListener("online", onOnline);
    document.removeEventListener("visibilitychange", onVisibility);
    _listenersAttached = false;
  };
}
