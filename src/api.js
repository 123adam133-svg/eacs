/* ═══════════════════════════════════════════════════════════
 * AeroOps API Client — Google Sheets + Drive
 * Version 5.2 — Added Settings fields (aircraft, COA, etc.)
 *              + route in Flights + toDirectDriveUrl + clearAll
 * ═══════════════════════════════════════════════════════════ */

export const API_URL =
  "https://script.google.com/macros/s/AKfycbyWvE4E4dCzWIpm4t6Vul_27CqqYQJ1MsKIUVDZVxAdGogXf76MlR0_Bzs1WHtqYvEXQQ/exec";
import { sendNotification } from "./utils/notificationService";
import {
  listEmailAccounts,
  sendThroughEmailAccount,
} from "./utils/emailAccounts";
/* ═══════════════════════════════════════════════════════════
 * SAFE HELPERS
 * ═══════════════════════════════════════════════════════════ */
function safeArray(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val;
  if (typeof val === "string") {
    try {
      const parsed = JSON.parse(val);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function safeObject(val) {
  if (!val) return null;
  if (typeof val === "object" && !Array.isArray(val)) {
    if (val instanceof Date) return null;
    return Object.keys(val).length > 0 ? val : null;
  }
  if (typeof val === "string") {
    let trimmed = val.trim();
    if (trimmed.startsWith("'")) trimmed = trimmed.slice(1);
    if (!trimmed || trimmed === "null" || trimmed === "undefined") return null;
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed))
        return parsed;
      return null;
    } catch {
      return null;
    }
  }
  return null;
}

function safeNumber(val, fallback = 0) {
  if (val === null || val === undefined || val === "") return fallback;
  const n = Number(val);
  return isNaN(n) ? fallback : n;
}

function safeBool(val) {
  return (
    val === true || val === "true" || val === "TRUE" || val === 1 || val === "1"
  );
}

function safeString(val, fallback = "") {
  if (val === null || val === undefined) return fallback;
  return String(val);
}

function safeActiveBool(val) {
  if (val === false || val === 0 || val === "0") return false;
  if (typeof val === "string") {
    const s = val.trim().toLowerCase();
    if (s === "false" || s === "no" || s === "inactive") return false;
  }
  return true;
}

/* ═══════════════════════════════════════════════════════════
 * FAST GOOGLE SHEETS CACHE & MUTATION GUARD
 * Enables instant 0ms login & hydration + safe background sync
 * ═══════════════════════════════════════════════════════════ */
const SHEET_CACHE_PREFIX = "aeroops.sheetCache.";
let _pendingMutations = 0;
let _lastMutationAt = 0;

export function hasPendingSheetMutations() {
  return _pendingMutations > 0 || Date.now() - _lastMutationAt < 2500;
}

/**
 * @param {string} sheetName
 * @param {any} [fallbackArg]
 */
export function readSheetCache(sheetName, fallbackArg) {
  const fallback = arguments.length >= 2 ? fallbackArg : [];
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(`${SHEET_CACHE_PREFIX}${sheetName}`);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed !== null && parsed !== undefined ? parsed : fallback;
  } catch {
    return fallback;
  }
}

export function writeSheetCache(sheetName, data) {
  if (typeof window === "undefined") return data;
  try {
    const serialized = JSON.stringify(data);
    // Avoid exceeding ~5MB browser localStorage quota with bloated duplicate snapshots
    if (serialized.length > 2_500_000) {
      return data;
    }
    window.localStorage.setItem(`${SHEET_CACHE_PREFIX}${sheetName}`, serialized);
    queueMicrotask(() => {
      window.dispatchEvent(
        new CustomEvent("aeroops:sheetCacheUpdated", { detail: { sheetName } })
      );
    });
  } catch {}
  return data;
}

function cleanUrl(url) {
  if (!url) return "";
  let str = String(url).trim();
  if (str.startsWith("'")) str = str.slice(1);
  if (str === "undefined" || str === "null") return "";
  return str;
}

/* ═══ Google Drive File ID & Same-Origin Preview/Download Helpers ═══ */
export function extractDriveFileId(url) {
  if (!url || typeof url !== "string") return "";
  const str = url.trim().replace(/^'/, "");
  if (
    !str ||
    str === "undefined" ||
    str === "null" ||
    str.startsWith("data:") ||
    str.startsWith("blob:") ||
    str.includes("[Data URL")
  ) {
    return "";
  }

  const proxyMatch = str.match(/\/api\/drive-file\/([a-zA-Z0-9_-]+)/);
  if (proxyMatch) return proxyMatch[1];

  const patterns = [
    /\/file\/d\/([a-zA-Z0-9_-]+)/,
    /\/d\/([a-zA-Z0-9_-]+)/,
    /[?&]id=([a-zA-Z0-9_-]+)/,
    /lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]+)/,
  ];

  for (const pattern of patterns) {
    const match = str.match(pattern);
    if (match && match[1]) return match[1];
  }
  return "";
}

export function toDirectDriveUrl(url) {
  if (!url) return null;
  const str = cleanUrl(url);
  if (!str || str.includes("[Data URL")) return null;

  const fileId = extractDriveFileId(str);
  if (!fileId) return str;

  return `https://drive.google.com/uc?export=download&confirm=t&id=${fileId}`;
}

export function toPreviewFileUrl(url, fileName = "") {
  if (!url) return null;
  const str = cleanUrl(url);
  if (!str || str.includes("[Data URL")) return null;
  if (str.startsWith("data:") || str.startsWith("blob:")) return str;
  const fileId = extractDriveFileId(str);
  if (fileId) {
    const qs = fileName ? `?name=${encodeURIComponent(fileName)}` : "";
    return `/api/drive-file/${fileId}${qs}`;
  }
  return str;
}

export function toDownloadFileUrl(url, fileName = "") {
  if (!url) return undefined;
  const str = cleanUrl(url);
  if (!str || str.includes("[Data URL")) return undefined;
  if (str.startsWith("data:") || str.startsWith("blob:")) return str;
  const fileId = extractDriveFileId(str);
  if (fileId) {
    const nameParam = fileName ? `&name=${encodeURIComponent(fileName)}` : "";
    return `/api/drive-file/${fileId}?download=1${nameParam}`;
  }
  return str;
}

export function toDisplayImageUrl(url) {
  if (!url) return null;
  const str = cleanUrl(url);
  if (!str || str.includes("[Data URL")) return null;
  if (str.startsWith("data:") || str.startsWith("blob:")) return str;
  const fileId = extractDriveFileId(str);
  if (fileId) {
    return `/api/drive-file/${fileId}`;
  }
  return str;
}

/* ═══ Attachments ═══ */
function serializeAttachments(att) {
  if (att === null || att === undefined) return "[]";
  const cleaned = sanitizeAttachmentsForSheets(att);
  const json = JSON.stringify(cleaned);
  if (json.length <= 48000) return json;
  // Secondary trim if many attachments with large inline htmlContent exist
  const compact = cleaned.map((item) => {
    if (item && typeof item === "object" && item.htmlContent) {
      const { htmlContent, ...rest } = item;
      return { ...rest, htmlContent: String(htmlContent).slice(0, 12000) };
    }
    return item;
  });
  return JSON.stringify(compact);
}

function normalizeAttachments(val) {
  if (!val) return [];
  let current = val;
  for (let i = 0; i < 3; i++) {
    if (Array.isArray(current)) return current.filter((x) => !(x && typeof x === "object" && x.__aeroMeta === true));
    if (typeof current !== "string") break;
    const trimmed = current.trim();
    if (!trimmed) return [];
    try {
      current = JSON.parse(trimmed);
    } catch {
      return [];
    }
  }
  return Array.isArray(current)
    ? current.filter((x) => !(x && typeof x === "object" && x.__aeroMeta === true))
    : [];
}

function normalizeAttachmentsRaw(val) {
  if (!val) return [];
  let current = val;
  for (let i = 0; i < 3; i++) {
    if (Array.isArray(current)) return current;
    if (typeof current !== "string") break;
    const trimmed = current.trim();
    if (!trimmed) return [];
    try {
      current = JSON.parse(trimmed);
    } catch {
      return [];
    }
  }
  return Array.isArray(current) ? current : [];
}

export const FLEET_EXTRA_KEYS = [
  "icaoCode",
  "manufacturer",
  "msn",
  "yearBuilt",
  "homeBase",
  "maxPax",
  "rangeNm",
  "mtowKg",
  "fuelCapacity",
  "cruiseSpeed",
  "operatorName",
  "coaExpiry",
  "insuranceExpiry",
  "noiseCertExpiry",
  "arcExpiry",
  "radioLicenseExpiry",
  "lastCheckType",
  "nextCheckType",
  "engine1Hours",
  "engine1Cycles",
  "engine2Hours",
  "engine2Cycles",
  "apuHours",
  "apuCycles",
  "llpHours",
  "llpCycles",
  "notes",
  "updateHistory",
  "lastUpdatedAt",
  "lastUpdatedBy",
  "lastUpdatedByUsername",
  "lastUpdatedSource",
];

export const CREW_EXTRA_KEYS = [
  "licenseType",
  "medicalClass",
  "hireDate",
  "contractType",
  "emergencyContact",
  "emergencyPhone",
  "address",
  "notes",
  "updateHistory",
  "lastUpdatedAt",
  "lastUpdatedBy",
  "lastUpdatedByUsername",
  "ftlManualData",
];

function extractMetaAndCleanAttachments(rawVal, rawExtraJson) {
  const arr = normalizeAttachmentsRaw(rawVal);
  let meta = {};
  if (rawExtraJson) {
    if (typeof rawExtraJson === "object" && !Array.isArray(rawExtraJson)) {
      meta = { ...rawExtraJson };
    } else if (typeof rawExtraJson === "string") {
      try {
        const parsed = JSON.parse(rawExtraJson);
        if (parsed && typeof parsed === "object") meta = { ...parsed };
      } catch {}
    }
  }
  const docs = [];
  for (const item of arr) {
    if (item && typeof item === "object" && item.__aeroMeta === true) {
      if (item.data && typeof item.data === "object") {
        meta = { ...meta, ...item.data };
      }
    } else if (item) {
      docs.push(item);
    }
  }
  return { docs, meta };
}

function packExtraMetaIntoAttachments(att, obj, keys) {
  const { docs } = extractMetaAndCleanAttachments(att);
  const metaData = {};
  for (const k of keys) {
    const v = obj?.[k];
    if (Array.isArray(v)) {
      if (v.length > 0) metaData[k] = v;
    } else if (v !== undefined && v !== null && String(v).trim() !== "") {
      metaData[k] = v;
    }
  }
  if (Object.keys(metaData).length > 0) {
    return [...docs, { __aeroMeta: true, data: metaData }];
  }
  return docs;
}

export function sanitizeAttachmentsForSheets(val) {
  const norm = normalizeAttachmentsRaw(val);
  if (!Array.isArray(norm)) return [];
  return norm.map((item) => {
    if (item && typeof item === "object") {
      if (item.__aeroMeta === true) return item;
      const copy = { ...item };
      // Normalize fileUrl -> url if needed
      if (!copy.url && copy.fileUrl) {
        copy.url = copy.fileUrl;
      }
      // Cap inline htmlContent so Google Sheets 50,000-char cell limit is never exceeded
      if (typeof copy.htmlContent === "string" && copy.htmlContent.length > 32000) {
        copy.htmlContent = copy.htmlContent.slice(0, 32000);
      }
      // Strip raw base64 data URLs > 4KB to prevent Google Sheets cell overflow
      if (
        typeof copy.url === "string" &&
        (copy.url.startsWith("data:") || copy.url.length > 5000)
      ) {
        if (copy.viewUrl && !copy.viewUrl.startsWith("data:")) {
          copy.url = toDirectDriveUrl(copy.viewUrl);
        } else if (copy.fileId) {
          copy.url = `https://drive.google.com/uc?export=download&confirm=t&id=${copy.fileId}`;
        } else {
          copy.url = copy.isHtml ? "" : "[Data URL - Local Only]";
        }
      }
      return copy;
    }
    return item;
  });
}

/* ═══ Aircraft ═══ */
function normalizeAircraft(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val.map(String).filter(Boolean);
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return parsed.map(String).filter(Boolean);
    } catch {
      return trimmed
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }
  return [];
}

function serializeAircraft(arr) {
  if (arr === null || arr === undefined) return "[]";
  if (typeof arr === "string") {
    const trimmed = arr.trim();
    if (!trimmed) return "[]";
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return JSON.stringify(parsed);
    } catch {
      return JSON.stringify(
        trimmed
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      );
    }
  }
  if (Array.isArray(arr)) return JSON.stringify(arr);
  return "[]";
}

/* ═══ Positions ═══ */
function normalizePositions(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val;
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      return [];
    }
  }
  return [];
}

function serializePositions(arr) {
  if (arr === null || arr === undefined) return "";
  if (typeof arr === "string") {
    const trimmed = arr.trim();
    if (!trimmed) return "";
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return JSON.stringify(parsed);
    } catch {
      return "";
    }
  }
  if (Array.isArray(arr)) return JSON.stringify(arr);
  return "";
}

/* ═══ Secondary Roles ═══ */
function normalizeSecondaryRoles(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val.map(String).filter(Boolean);
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return parsed.map(String).filter(Boolean);
    } catch {
      return trimmed
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }
  return [];
}

function serializeSecondaryRoles(arr) {
  if (arr === null || arr === undefined) return "[]";
  if (typeof arr === "string") {
    const trimmed = arr.trim();
    if (!trimmed) return "[]";
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return JSON.stringify(parsed);
    } catch {
      return JSON.stringify(
        trimmed
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      );
    }
  }
  if (Array.isArray(arr)) return JSON.stringify(arr);
  return "[]";
}

/* ═══ Legs ═══ */
function sanitizeSlotArrayForPersist(slots) {
  return safeArray(slots)
    .filter((s) => s && safeString(s.crewId).trim() && safeString(s.position).trim())
    .map((s) => ({
      crewId: safeString(s.crewId).trim(),
      position: safeString(s.position).trim(),
      ...(s.email ? { email: safeString(s.email).trim().toLowerCase() } : {}),
    }));
}

function normalizeLegs(val) {
  let list = [];
  if (Array.isArray(val)) list = val;
  else if (typeof val === "string") {
    const trimmed = val.trim();
    if (trimmed && trimmed !== "null" && trimmed !== "undefined") {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) list = parsed;
      } catch {}
    }
  }
  return list.map((leg) => {
    if (!leg || typeof leg !== "object") return leg;
    return {
      ...leg,
      permits: safeString(leg.permits),
      departurePermit: safeString(leg.departurePermit),
      landingPermit: safeString(leg.landingPermit),
      overflightPermit: safeString(leg.overflightPermit),
      depHandling: safeString(leg.depHandling),
      arrHandling: safeString(leg.arrHandling),
      depHandlingInfo: safeObject(leg.depHandlingInfo) || undefined,
      arrHandlingInfo: safeObject(leg.arrHandlingInfo) || undefined,
      crewSlots: safeArray(leg.crewSlots)
        .filter((s) => s && safeString(s.crewId).trim() && safeString(s.position).trim())
        .map((s) => ({
          ...s,
          crewId: safeString(s.crewId).trim(),
          position: safeString(s.position).trim(),
          ...(s.email ? { email: safeString(s.email).trim().toLowerCase() } : {}),
        })),
    };
  });
}

function serializeLegs(arr) {
  let list = [];
  if (Array.isArray(arr)) list = arr;
  else if (typeof arr === "string") {
    const trimmed = arr.trim();
    if (trimmed) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) list = parsed;
      } catch {}
    }
  }
  const cleaned = list.map((leg) => {
    if (!leg || typeof leg !== "object") return leg;
    const { _customCrew, ...rest } = leg;
    return {
      ...rest,
      crewSlots: sanitizeSlotArrayForPersist(leg.crewSlots),
    };
  });
  return JSON.stringify(cleaned);
}

function normalizeCamoAttachments(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val;
  if (typeof val === "string") {
    try {
      const p = JSON.parse(val);
      return Array.isArray(p) ? p : [];
    } catch {
      return [];
    }
  }
  return [];
}

function normalizeMenuItems(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val;
  if (typeof val === "string") {
    try {
      const p = JSON.parse(val);
      return Array.isArray(p) ? p : [];
    } catch {
      return [];
    }
  }
  return [];
}

/* ═══════════════════════════════════════════════════════════
 * Core (Same-Origin Express Proxy -> Apps Script Fallback)
 * ═══════════════════════════════════════════════════════════ */
async function postAppsScriptPayload(payloadObj) {
  const payloadStr = JSON.stringify(payloadObj);

  // Primary: Same-Origin Express Proxy (/api/gsheet) — immune to iframe CORS & 302 issues
  try {
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 32000) : null;
    try {
      const proxyRes = await fetch("/api/gsheet", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: payloadStr,
        ...(controller ? { signal: controller.signal } : {}),
      });
      const proxyContentType = proxyRes.headers.get("content-type") || "";
      if (proxyContentType.includes("application/json")) {
        const parsed = await proxyRes.json();
        if (proxyRes.ok || parsed?.error) {
          return parsed;
        }
      }
    } finally {
      if (timer) clearTimeout(timer);
    }
  } catch {
    // Fallback to direct Apps Script URL below
  }

  // Fallback: Direct Google Apps Script Web App
  const body = "payload=" + encodeURIComponent(payloadStr);
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 32000) : null;
  const res = await fetch(API_URL, {
    method: "POST",
    body,
    headers: {
      "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
    },
    redirect: "follow",
    ...(controller ? { signal: controller.signal } : {}),
  }).finally(() => {
    if (timer) clearTimeout(timer);
  });

  const text = await res.text();
  if (text.trim().startsWith("<")) {
    const m = text.match(/<title>(.*?)<\/title>/i);
    throw new Error("Apps Script error: " + (m ? m[1] : "HTML"));
  }

  try {
    return JSON.parse(text);
  } catch {
    throw new Error("Non-JSON: " + text.substring(0, 500));
  }
}

const _memSheetCache = new Map();
const _inflightSheetReads = new Map();
const CLIENT_READ_TTL_MS = 20000;

export function invalidateClientSheetCache(sheet) {
  if (!sheet) {
    _memSheetCache.clear();
    _inflightSheetReads.clear();
    return;
  }
  _memSheetCache.delete(String(sheet));
  _inflightSheetReads.delete(String(sheet));
}

export async function apiCall(action, sheet, data = {}, id = null) {
  const isMutation =
    action === "create" ||
    action === "update" ||
    action === "delete" ||
    action === "clearAll";

  if (isMutation) {
    _pendingMutations++;
    _lastMutationAt = Date.now();
    if (action === "clearAll") {
      invalidateClientSheetCache();
    } else if (sheet) {
      invalidateClientSheetCache(sheet);
    }
  }

  try {
    const result = await postAppsScriptPayload({ action, sheet, data, id });
    if (!result || !result.ok) {
      throw new Error(result?.error || "API Error");
    }
    if (isMutation && sheet) {
      invalidateClientSheetCache(sheet);
    }
    return result.data;
  } catch (e) {
    console.warn(`Fetch failed for ${action}/${sheet}:`, e?.message || e);
    throw e;
  } finally {
    if (isMutation) {
      _pendingMutations = Math.max(0, _pendingMutations - 1);
      _lastMutationAt = Date.now();
    }
  }
}

const API_SW_CACHE_NAME = "aeroops-api-cache-v1";

async function writeSwApiCacheSnapshot(sheetKey, rows) {
  if (typeof window === "undefined" || !("caches" in window) || !sheetKey) return;
  try {
    const cache = await caches.open(API_SW_CACHE_NAME);
    const url = `/api/gsheet?sheet=${encodeURIComponent(sheetKey)}`;
    const payload = JSON.stringify({
      ok: true,
      data: Array.isArray(rows) ? rows : [],
      swSyncedAt: Date.now(),
    });
    await cache.put(
      url,
      new Response(payload, {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "X-AeroOps-Sw-Synced-At": String(Date.now()),
        },
      })
    );
  } catch {}
}

export async function readSwApiCacheSnapshot(sheetKey) {
  if (typeof window === "undefined" || !("caches" in window) || !sheetKey) return null;
  try {
    const cache = await caches.open(API_SW_CACHE_NAME);
    const url = `/api/gsheet?sheet=${encodeURIComponent(sheetKey)}`;
    const res = await cache.match(url);
    if (!res) return null;
    const parsed = await res.json();
    if (parsed?.ok && Array.isArray(parsed.data)) {
      return {
        data: parsed.data,
        syncedAt: Number(parsed.swSyncedAt || res.headers.get("X-AeroOps-Sw-Synced-At") || 0),
      };
    }
  } catch {}
  return null;
}

export async function apiRead(sheet, opts = {}) {
  const sheetKey = String(sheet || "");
  const force = Boolean(opts?.force);

  if (!force) {
    const cached = _memSheetCache.get(sheetKey);
    if (cached && Date.now() - cached.ts < CLIENT_READ_TTL_MS) {
      return cached.data;
    }
    const existingPromise = _inflightSheetReads.get(sheetKey);
    if (existingPromise) {
      return existingPromise;
    }
  }

  const readPromise = (async () => {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      const swSnap = await readSwApiCacheSnapshot(sheetKey);
      if (swSnap && Array.isArray(swSnap.data)) {
        _memSheetCache.set(sheetKey, { data: swSnap.data, ts: Date.now() });
        return swSnap.data;
      }
    }
    // Primary: Same-Origin Express Proxy (/api/gsheet)
    try {
      const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 16000) : null;
      try {
        const proxyRes = await fetch(
          `/api/gsheet?sheet=${encodeURIComponent(sheetKey)}${force ? "&fresh=1" : ""}`,
          { method: "GET", ...(controller ? { signal: controller.signal } : {}) }
        );
        const ct = proxyRes.headers.get("content-type") || "";
        if (ct.includes("application/json")) {
          const parsed = await proxyRes.json();
          if (parsed?.ok) {
            const rows = parsed.data || [];
            _memSheetCache.set(sheetKey, { data: rows, ts: Date.now() });
            writeSwApiCacheSnapshot(sheetKey, rows).catch(() => {});
            return rows;
          }
          if (proxyRes.status >= 500 || (parsed?.error && /aborted|proxy failed|timeout/i.test(String(parsed.error)))) {
            throw new Error(`Proxy transient failure: ${parsed?.error || proxyRes.status}`);
          }
          if (parsed?.error) throw new Error(parsed.error);
        }
      } finally {
        if (timer) clearTimeout(timer);
      }
    } catch (proxyErr) {
      const msg = String(proxyErr?.message || "");
      // Only rethrow if it was an explicit Apps Script logical error (not network/proxy/abort)
      if (
        msg &&
        !msg.includes("Failed to fetch") &&
        !msg.includes("NetworkError") &&
        !msg.includes("Proxy transient failure") &&
        !msg.includes("proxy failed") &&
        !msg.includes("aborted")
      ) {
        throw proxyErr;
      }
    }

    // Fallback: Direct Google Apps Script GET
    try {
      const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 18000) : null;
      const res = await fetch(`${API_URL}?sheet=${encodeURIComponent(sheetKey)}`, {
        method: "GET",
        redirect: "follow",
        ...(controller ? { signal: controller.signal } : {}),
      }).finally(() => {
        if (timer) clearTimeout(timer);
      });

      const text = await res.text();
      if (text.trim().startsWith("<")) {
        const m = text.match(/<title>(.*?)<\/title>/i);
        throw new Error("Apps Script error: " + (m ? m[1] : "HTML"));
      }

      let result;
      try {
        result = JSON.parse(text);
      } catch {
        throw new Error("Non-JSON: " + text.substring(0, 200));
      }

      if (!result.ok) throw new Error(result.error || "Read Error");
      const rows = result.data || [];
      _memSheetCache.set(sheetKey, { data: rows, ts: Date.now() });
      writeSwApiCacheSnapshot(sheetKey, rows).catch(() => {});
      return rows;
    } catch (directErr) {
      // Offline / Service Worker Background Cache Fallback
      const swSnap = await readSwApiCacheSnapshot(sheetKey);
      if (swSnap && Array.isArray(swSnap.data)) {
        _memSheetCache.set(sheetKey, { data: swSnap.data, ts: Date.now() });
        return swSnap.data;
      }
      throw directErr;
    }
  })().finally(() => {
    _inflightSheetReads.delete(sheetKey);
  });

  if (!force) {
    _inflightSheetReads.set(sheetKey, readPromise);
  }
  return readPromise;
}

/* ═══════════════════════════════════════════════════════════
 * CREW
 * ═══════════════════════════════════════════════════════════ */
export const crewAPI = {
  list: async () => {
    const list = await apiRead("Crew");
    const normalized = list.map((c) => {
      const { docs, meta } = extractMetaAndCleanAttachments(c.attachments, c.extraJson);
      const merged = { ...meta, ...c };
      return {
        ...merged,
        id: safeString(c.id),
        fullName: safeString(c.fullName),
        role: safeString(c.role),
        empNo: safeString(c.empNo),
        email: safeString(c.email),
        phone: safeString(c.phone),
        nationality: safeString(c.nationality),
        dob: safeString(c.dob),
        gender: safeString(c.gender, "male"),
        base: safeString(c.base),
        licenseNo: safeString(c.licenseNo),
        licenseExpiry: safeString(c.licenseExpiry),
        medicalExpiry: safeString(c.medicalExpiry),
        passportNo: safeString(c.passportNo),
        passportExpiry: safeString(c.passportExpiry),
        eNumber: safeString(c.eNumber),
        licenseType: safeString(merged.licenseType),
        medicalClass: safeString(merged.medicalClass),
        hireDate: safeString(merged.hireDate),
        contractType: safeString(merged.contractType),
        emergencyContact: safeString(merged.emergencyContact),
        emergencyPhone: safeString(merged.emergencyPhone),
        address: safeString(merged.address),
        notes: safeString(merged.notes),
        updateHistory: Array.isArray(merged.updateHistory) ? merged.updateHistory : [],
        lastUpdatedAt: safeString(merged.lastUpdatedAt),
        lastUpdatedBy: safeString(merged.lastUpdatedBy),
        lastUpdatedByUsername: safeString(merged.lastUpdatedByUsername),
        avatar: cleanUrl(c.avatar),
        attachments: docs,
        assignedAircraft: normalizeAircraft(c.assignedAircraft),
        secondaryRoles: normalizeSecondaryRoles(c.secondaryRoles),
        ftl28: safeNumber(c.ftl28, 0),
        active: safeActiveBool(c.active),
        status: safeString(c.status, "active") || "active",
      };
    });
    return writeSheetCache("Crew", normalized);
  },
  create: async (c) => {
    const packedAtt = packExtraMetaIntoAttachments(c.attachments, c, CREW_EXTRA_KEYS);
    const res = await apiCall("create", "Crew", {
      fullName: safeString(c.fullName),
      role: safeString(c.role),
      secondaryRoles: serializeSecondaryRoles(c.secondaryRoles),
      empNo: safeString(c.empNo),
      email: safeString(c.email),
      phone: safeString(c.phone),
      nationality: safeString(c.nationality),
      dob: safeString(c.dob),
      gender: safeString(c.gender, "male"),
      base: safeString(c.base),
      licenseNo: safeString(c.licenseNo),
      licenseExpiry: safeString(c.licenseExpiry),
      medicalExpiry: safeString(c.medicalExpiry),
      passportNo: safeString(c.passportNo),
      passportExpiry: safeString(c.passportExpiry),
      eNumber: safeString(c.eNumber),
      licenseType: safeString(c.licenseType),
      medicalClass: safeString(c.medicalClass),
      hireDate: safeString(c.hireDate),
      contractType: safeString(c.contractType),
      emergencyContact: safeString(c.emergencyContact),
      emergencyPhone: safeString(c.emergencyPhone),
      address: safeString(c.address),
      notes: safeString(c.notes),
      ftl28: safeNumber(c.ftl28, 0),
      avatar: c.avatar || "",
      status: safeString(c.status, "active") || "active",
      attachments: serializeAttachments(packedAtt),
      assignedAircraft: serializeAircraft(c.assignedAircraft),
    });
    return res;
  },
  update: async (id, c) => {
    const prevList = readSheetCache("Crew", []);
    const prevMember = prevList.find((m) => String(m.id) === String(id));
    const mergedDraft = { ...(prevMember || {}), ...c };
    const packedAtt = packExtraMetaIntoAttachments(
      c.attachments !== undefined ? c.attachments : prevMember?.attachments,
      mergedDraft,
      CREW_EXTRA_KEYS
    );
    const res = await apiCall(
      "update",
      "Crew",
      {
        fullName: safeString(mergedDraft.fullName),
        role: safeString(mergedDraft.role),
        secondaryRoles: serializeSecondaryRoles(mergedDraft.secondaryRoles),
        empNo: safeString(mergedDraft.empNo),
        email: safeString(mergedDraft.email),
        phone: safeString(mergedDraft.phone),
        nationality: safeString(mergedDraft.nationality),
        dob: safeString(mergedDraft.dob),
        gender: safeString(mergedDraft.gender, "male"),
        base: safeString(mergedDraft.base),
        licenseNo: safeString(mergedDraft.licenseNo),
        licenseExpiry: safeString(mergedDraft.licenseExpiry),
        medicalExpiry: safeString(mergedDraft.medicalExpiry),
        passportNo: safeString(mergedDraft.passportNo),
        passportExpiry: safeString(mergedDraft.passportExpiry),
        eNumber: safeString(mergedDraft.eNumber),
        licenseType: safeString(mergedDraft.licenseType),
        medicalClass: safeString(mergedDraft.medicalClass),
        hireDate: safeString(mergedDraft.hireDate),
        contractType: safeString(mergedDraft.contractType),
        emergencyContact: safeString(mergedDraft.emergencyContact),
        emergencyPhone: safeString(mergedDraft.emergencyPhone),
        address: safeString(mergedDraft.address),
        notes: safeString(mergedDraft.notes),
        ftl28: safeNumber(mergedDraft.ftl28, 0),
        avatar: mergedDraft.avatar || "",
        status: safeString(mergedDraft.status, "active") || "active",
        attachments: serializeAttachments(packedAtt),
        assignedAircraft: serializeAircraft(mergedDraft.assignedAircraft),
      },
      id
    );

    const prevAcft = normalizeAircraft(prevMember?.assignedAircraft).join(",");
    const nextAcftList = normalizeAircraft(c.assignedAircraft);
    if (nextAcftList.join(",") !== prevAcft && nextAcftList.length > 0) {
      Promise.resolve().then(() =>
        sendNotification(
          String(id),
          {
            ar: `✈️ تم تحديث الطائرات المؤهلة لك: ${nextAcftList.join(", ")}`,
            en: `✈️ Your qualified aircraft list updated: ${nextAcftList.join(", ")}`,
          },
          {
            type: "GENERAL",
            recipientEmail: safeString(c.email),
            crewName: safeString(c.fullName),
          }
        ).catch(() => {})
      );
    }
    return res;
  },
  remove: (id) => apiCall("delete", "Crew", {}, id),
};

/* ═══════════════════════════════════════════════════════════
 * FLEET
 * ═══════════════════════════════════════════════════════════ */
export const fleetAPI = {
  list: async () => {
    const list = await apiRead("Fleet");
    const normalized = list.map((a) => {
      const { docs, meta } = extractMetaAndCleanAttachments(a.attachments, a.extraJson);
      const merged = { ...meta, ...a };
      return {
        ...merged,
        id: safeString(a.id),
        reg: safeString(a.reg).toUpperCase().trim(),
        type: safeString(a.type),
        icaoCode: safeString(merged.icaoCode).toUpperCase(),
        manufacturer: safeString(merged.manufacturer),
        msn: safeString(merged.msn || merged.serialNo),
        yearBuilt: safeString(merged.yearBuilt),
        homeBase: safeString(merged.homeBase).toUpperCase(),
        maxPax: merged.maxPax ? safeNumber(merged.maxPax, 0) : "",
        rangeNm: merged.rangeNm ? safeNumber(merged.rangeNm, 0) : "",
        mtowKg: merged.mtowKg ? safeNumber(merged.mtowKg, 0) : "",
        fuelCapacity: safeString(merged.fuelCapacity),
        cruiseSpeed: safeString(merged.cruiseSpeed),
        operatorName: safeString(merged.operatorName),
        coaExpiry: safeString(merged.coaExpiry),
        insuranceExpiry: safeString(merged.insuranceExpiry),
        noiseCertExpiry: safeString(merged.noiseCertExpiry),
        arcExpiry: safeString(merged.arcExpiry),
        radioLicenseExpiry: safeString(merged.radioLicenseExpiry),
        notes: safeString(merged.notes),
        lastCheckType: safeString(merged.lastCheckType || "A"),
        nextCheckType: safeString(merged.nextCheckType || "A"),
        engine1Hours: safeNumber(merged.engine1Hours, 0),
        engine1Cycles: safeNumber(merged.engine1Cycles, 0),
        engine2Hours: safeNumber(merged.engine2Hours, 0),
        engine2Cycles: safeNumber(merged.engine2Cycles, 0),
        apuHours: safeNumber(merged.apuHours, 0),
        apuCycles: safeNumber(merged.apuCycles, 0),
        llpHours: safeNumber(merged.llpHours, 0),
        llpCycles: safeNumber(merged.llpCycles, 0),
        updateHistory: Array.isArray(merged.updateHistory) ? merged.updateHistory : [],
        lastUpdatedAt: safeString(merged.lastUpdatedAt),
        lastUpdatedBy: safeString(merged.lastUpdatedBy),
        lastUpdatedByUsername: safeString(merged.lastUpdatedByUsername),
        lastUpdatedSource: safeString(merged.lastUpdatedSource),
        lastCheck: safeString(a.lastCheck),
        nextCheck: safeString(a.nextCheck),
        attachments: docs,
        tah: safeNumber(a.tah, 0),
        tac: safeNumber(a.tac, 0),
        status: safeString(a.status, "AIRWORTHY"),
      };
    });
    return writeSheetCache("Fleet", normalized);
  },
  create: (a) => {
    const packedAtt = packExtraMetaIntoAttachments(a.attachments, a, FLEET_EXTRA_KEYS);
    return apiCall("create", "Fleet", {
      reg: safeString(a.reg).toUpperCase().trim(),
      type: safeString(a.type),
      icaoCode: safeString(a.icaoCode).toUpperCase(),
      manufacturer: safeString(a.manufacturer),
      msn: safeString(a.msn || a.serialNo),
      yearBuilt: safeString(a.yearBuilt),
      homeBase: safeString(a.homeBase).toUpperCase(),
      maxPax: a.maxPax ? safeNumber(a.maxPax, 0) : "",
      rangeNm: a.rangeNm ? safeNumber(a.rangeNm, 0) : "",
      mtowKg: a.mtowKg ? safeNumber(a.mtowKg, 0) : "",
      fuelCapacity: safeString(a.fuelCapacity),
      cruiseSpeed: safeString(a.cruiseSpeed),
      operatorName: safeString(a.operatorName),
      coaExpiry: safeString(a.coaExpiry),
      insuranceExpiry: safeString(a.insuranceExpiry),
      noiseCertExpiry: safeString(a.noiseCertExpiry),
      arcExpiry: safeString(a.arcExpiry),
      radioLicenseExpiry: safeString(a.radioLicenseExpiry),
      notes: safeString(a.notes),
      status: a.status || "AIRWORTHY",
      tah: safeNumber(a.tah, 0),
      tac: safeNumber(a.tac, 0),
      lastCheck: safeString(a.lastCheck),
      nextCheck: safeString(a.nextCheck),
      attachments: serializeAttachments(packedAtt),
    });
  },
  update: (id, a) => {
    const prevList = readSheetCache("Fleet", []);
    const prevAcft = prevList.find((x) => String(x.id) === String(id));
    const mergedDraft = { ...(prevAcft || {}), ...a };
    const packedAtt = packExtraMetaIntoAttachments(
      a.attachments !== undefined ? a.attachments : prevAcft?.attachments,
      mergedDraft,
      FLEET_EXTRA_KEYS
    );
    return apiCall(
      "update",
      "Fleet",
      {
        reg: safeString(mergedDraft.reg).toUpperCase().trim(),
        type: safeString(mergedDraft.type),
        icaoCode: safeString(mergedDraft.icaoCode).toUpperCase(),
        manufacturer: safeString(mergedDraft.manufacturer),
        msn: safeString(mergedDraft.msn || mergedDraft.serialNo),
        yearBuilt: safeString(mergedDraft.yearBuilt),
        homeBase: safeString(mergedDraft.homeBase).toUpperCase(),
        maxPax: mergedDraft.maxPax ? safeNumber(mergedDraft.maxPax, 0) : "",
        rangeNm: mergedDraft.rangeNm ? safeNumber(mergedDraft.rangeNm, 0) : "",
        mtowKg: mergedDraft.mtowKg ? safeNumber(mergedDraft.mtowKg, 0) : "",
        fuelCapacity: safeString(mergedDraft.fuelCapacity),
        cruiseSpeed: safeString(mergedDraft.cruiseSpeed),
        operatorName: safeString(mergedDraft.operatorName),
        coaExpiry: safeString(mergedDraft.coaExpiry),
        insuranceExpiry: safeString(mergedDraft.insuranceExpiry),
        noiseCertExpiry: safeString(mergedDraft.noiseCertExpiry),
        arcExpiry: safeString(mergedDraft.arcExpiry),
        radioLicenseExpiry: safeString(mergedDraft.radioLicenseExpiry),
        notes: safeString(mergedDraft.notes),
        status: mergedDraft.status || "AIRWORTHY",
        tah: safeNumber(mergedDraft.tah, 0),
        tac: safeNumber(mergedDraft.tac, 0),
        lastCheck: safeString(mergedDraft.lastCheck),
        nextCheck: safeString(mergedDraft.nextCheck),
        attachments: serializeAttachments(packedAtt),
      },
      id
    );
  },
  remove: (id) => apiCall("delete", "Fleet", {}, id),
};

/* ═══════════════════════════════════════════════════════════
 * FLIGHT CREW NOTIFICATION DISPATCHER (NON-BLOCKING)
 * ═══════════════════════════════════════════════════════════ */
function resolveCrewMeta(crewId, slot = {}) {
  const cachedCrew = readSheetCache("Crew", []);
  const cachedUsers = readSheetCache("Users", []);
  const member = cachedCrew.find((c) => String(c.id) === String(crewId));
  const linkedUser = cachedUsers.find(
    (u) =>
      (u.crewId && String(u.crewId) === String(crewId)) ||
      (member?.email &&
        u.email &&
        String(u.email).trim().toLowerCase() ===
          String(member.email).trim().toLowerCase()) ||
      (member?.fullName &&
        u.fullName &&
        String(u.fullName).trim().toLowerCase() ===
          String(member.fullName).trim().toLowerCase())
  );

  return {
    crewName: safeString(slot.crewName || member?.fullName || linkedUser?.fullName),
    recipientEmail: safeString(
      slot.email || member?.email || linkedUser?.email
    )
      .trim()
      .toLowerCase(),
    recipientUsername: safeString(linkedUser?.username).trim().toLowerCase(),
  };
}

function formatFlightSummaryForNotif(f) {
  const fn = safeString(f.flightNo, "Flight").trim();
  const dep = safeString(f.dep).toUpperCase().trim() || "—";
  const arr = safeString(f.arr).toUpperCase().trim() || "—";
  const datePart = f.std ? String(f.std).slice(0, 10) : safeString(f.date);
  const stdTime = f.std && String(f.std).length >= 16 ? String(f.std).slice(11, 16) : safeString(f.std);
  const staTime = f.sta && String(f.sta).length >= 16 ? String(f.sta).slice(11, 16) : safeString(f.sta);
  const timePart = stdTime ? ` · ${stdTime}${staTime ? `-${staTime}` : ""} UTC` : "";
  const acftPart = f.acft ? ` · ${f.acft}` : "";
  return { fn, dep, arr, datePart, stdTime, staTime, summary: `${fn} (${dep} → ${arr})${datePart ? ` [${datePart}]` : ""}${timePart}${acftPart}` };
}

function collectAllFlightCrewSlots(flight) {
  if (!flight) return [];
  const merged = [];
  const seen = new Set();
  const pushSlot = (slot) => {
    if (!slot || !safeString(slot.crewId).trim()) return;
    const cid = String(slot.crewId).trim();
    if (seen.has(cid)) return;
    seen.add(cid);
    merged.push(slot);
  };
  safeArray(flight.crewSlots).forEach(pushSlot);
  safeArray(flight.legs).forEach((leg) => {
    safeArray(leg?.crewSlots).forEach(pushSlot);
  });
  return merged;
}

function dispatchFlightNotificationsAsync(mode, flight, prevFlight = null) {
  if (flight?.skipNotifications) return;

  Promise.resolve().then(async () => {
    const nextSlots = collectAllFlightCrewSlots(flight);
    const prevSlots = collectAllFlightCrewSlots(prevFlight);
    const prevMap = new Map(
      prevSlots.map((s) => [String(s.crewId).trim(), safeString(s.position)])
    );
    const nextMap = new Map(
      nextSlots.map((s) => [String(s.crewId).trim(), safeString(s.position)])
    );

    const { fn, dep, arr, stdTime, staTime, summary } =
      formatFlightSummaryForNotif(flight);

    const tasks = [];

    for (const slot of nextSlots) {
      const cid = String(slot.crewId).trim();
      const pos = safeString(slot.position || "Crew").toUpperCase();
      const wasAssigned = prevMap.has(cid);
      const prevPos = prevMap.get(cid);
      const isNewAssignment =
        mode === "create" || !wasAssigned || (prevPos && prevPos.toUpperCase() !== pos);

      const metaInfo = resolveCrewMeta(cid, slot);
      const msg = isNewAssignment
        ? {
            ar: `✈️ رحلة جديدة مسندة إليك (${pos}): ${summary}`,
            en: `✈️ New flight assigned (${pos}): ${summary}`,
          }
        : {
            ar: `🔄 تحديث بيانات الرحلة (${pos}): ${summary}`,
            en: `🔄 Flight details updated (${pos}): ${summary}`,
          };

      tasks.push(
        sendNotification(cid, msg, {
          flightId: safeString(flight.id),
          flightNo: fn,
          dep,
          arr,
          std: safeString(flight.std),
          sta: safeString(flight.sta),
          acft: safeString(flight.acft),
          position: safeString(slot.position),
          type: isNewAssignment ? "FLIGHT_ASSIGNED" : "FLIGHT_UPDATED",
          recipientEmail: metaInfo.recipientEmail,
          recipientUsername: metaInfo.recipientUsername,
          crewName: metaInfo.crewName,
        }).catch((err) => console.warn("Crew notification warning:", err))
      );
    }

    if (mode === "update" && prevSlots.length > 0) {
      for (const oldSlot of prevSlots) {
        const oldCid = String(oldSlot.crewId).trim();
        if (!nextMap.has(oldCid)) {
          const metaInfo = resolveCrewMeta(oldCid, oldSlot);
          tasks.push(
            sendNotification(
              oldCid,
              {
                ar: `ℹ️ تم رفع تكليفك من الرحلة: ${summary}`,
                en: `ℹ️ You have been unassigned from flight: ${summary}`,
              },
              {
                flightId: safeString(flight.id),
                flightNo: fn,
                dep,
                arr,
                std: safeString(flight.std),
                sta: safeString(flight.sta),
                acft: safeString(flight.acft),
                type: "FLIGHT_UPDATED",
                recipientEmail: metaInfo.recipientEmail,
                recipientUsername: metaInfo.recipientUsername,
                crewName: metaInfo.crewName,
              }
            ).catch(() => {})
          );
        }
      }
    }

    await Promise.allSettled(tasks);
  });
}

/* ═══════════════════════════════════════════════════════════
 * FLIGHTS
 * ═══════════════════════════════════════════════════════════ */
function splitFlightActualAndMeta(rawActualVal) {
  const parsed = safeObject(rawActualVal);
  if (!parsed) return { cleanActual: {}, sheetMeta: null };
  const { __meta: sheetMeta, ...cleanActual } = parsed;
  return {
    cleanActual,
    sheetMeta: sheetMeta && typeof sheetMeta === "object" ? sheetMeta : null,
  };
}

function buildFlightActualPayload(f = {}, prevFlight = null) {
  const { cleanActual: prevActual, sheetMeta: prevMeta } = splitFlightActualAndMeta(
    prevFlight?.actual
  );
  const { cleanActual: nextActual, sheetMeta: nextMeta } = splitFlightActualAndMeta(
    f?.actual
  );
  const mergedActual = { ...prevActual, ...nextActual };

  const paxNum = safeNumber(f?.pax ?? prevFlight?.pax, 0);
  const resolvedType =
    safeString(
      f?.flightType ?? nextMeta?.flightType ?? prevFlight?.flightType ?? prevMeta?.flightType,
      "SCHEDULED"
    ).trim() || "SCHEDULED";
  const resolvedNature =
    safeString(
      f?.flightNature ??
        nextMeta?.flightNature ??
        prevFlight?.flightNature ??
        prevMeta?.flightNature,
      paxNum > 0 ? "PAX" : "FERRY"
    ).trim() || (paxNum > 0 ? "PAX" : "FERRY");

  const meta = {
    flightType: resolvedType,
    flightNature: resolvedNature,
  };

  const strKeys = [
    "notes",
    "permits",
    "departurePermit",
    "landingPermit",
    "overflightPermit",
    "services",
    "paxManifest",
    "tripNo",
    "client",
    "assignee",
    "depHandling",
    "arrHandling",
  ];
  strKeys.forEach((k) => {
    const val = safeString(f?.[k] ?? nextMeta?.[k] ?? prevFlight?.[k] ?? prevMeta?.[k]);
    if (val) meta[k] = val;
  });

  const baggageVal = safeNumber(
    f?.baggage ?? nextMeta?.baggage ?? prevFlight?.baggage ?? prevMeta?.baggage,
    0
  );
  if (baggageVal > 0) meta.baggage = baggageVal;

  if (f?.statusManual ?? nextMeta?.statusManual ?? prevFlight?.statusManual ?? prevMeta?.statusManual) {
    meta.statusManual = true;
  }

  const fuelObj = safeObject(f?.fuel) || safeObject(nextMeta?.fuel) || safeObject(prevFlight?.fuel);
  if (fuelObj) meta.fuel = fuelObj;

  const wbObj = safeObject(f?.wb) || safeObject(nextMeta?.wb) || safeObject(prevFlight?.wb);
  if (wbObj) meta.wb = wbObj;

  const depHandlingInfoObj =
    safeObject(f?.depHandlingInfo) ||
    safeObject(nextMeta?.depHandlingInfo) ||
    safeObject(prevFlight?.depHandlingInfo) ||
    safeObject(prevMeta?.depHandlingInfo);
  if (depHandlingInfoObj) meta.depHandlingInfo = depHandlingInfoObj;

  const arrHandlingInfoObj =
    safeObject(f?.arrHandlingInfo) ||
    safeObject(nextMeta?.arrHandlingInfo) ||
    safeObject(prevFlight?.arrHandlingInfo) ||
    safeObject(prevMeta?.arrHandlingInfo);
  if (arrHandlingInfoObj) meta.arrHandlingInfo = arrHandlingInfoObj;

  const docsCandidate = Array.isArray(f?.flightDocuments)
    ? f.flightDocuments
    : Array.isArray(nextMeta?.flightDocuments)
    ? nextMeta.flightDocuments
    : Array.isArray(prevFlight?.flightDocuments)
    ? prevFlight.flightDocuments
    : Array.isArray(prevMeta?.flightDocuments)
    ? prevMeta.flightDocuments
    : null;
  if (Array.isArray(docsCandidate) && docsCandidate.length > 0) {
    meta.flightDocuments = docsCandidate
      .filter((d) => d && typeof d === "object")
      .slice(0, 30)
      .map((d) => ({
        id: safeString(d.id || `doc_${Date.now()}`),
        title: safeString(d.title || d.fileName || "Document"),
        fileName: safeString(d.fileName || d.title || "document"),
        fileId: safeString(d.fileId),
        url: safeString(d.url || d.proxyUrl || d.imageUrl || d.fileUrl),
        fileUrl: safeString(d.fileUrl),
        viewUrl: safeString(d.viewUrl),
        proxyUrl: safeString(d.proxyUrl),
        mimeType: safeString(d.mimeType),
        size: safeNumber(d.size, 0),
        uploadedAt: safeString(d.uploadedAt),
        uploadedBy: safeString(d.uploadedBy),
        sectorIdx: d.sectorIdx !== undefined ? Number(d.sectorIdx) : -1,
      }));
  }

  const gsObj =
    safeObject(f?.groundServices) ||
    safeObject(nextMeta?.groundServices) ||
    safeObject(prevFlight?.groundServices) ||
    safeObject(prevMeta?.groundServices);
  if (gsObj) {
    meta.groundServices = {
      ...gsObj,
      handoverLog: Array.isArray(gsObj.handoverLog) ? gsObj.handoverLog.slice(0, 20) : [],
      events: Array.isArray(gsObj.events) ? gsObj.events.slice(0, 15) : [],
    };
  }

  return {
    cleanActual: mergedActual,
    serializedActual: JSON.stringify({ ...mergedActual, __meta: meta }),
    resolvedType,
    resolvedNature,
  };
}

function normalizeFlightRecord(f) {
  const { cleanActual, sheetMeta } = splitFlightActualAndMeta(f.actual);
  const dep = safeString(f.dep).toUpperCase().trim();
  const arr = safeString(f.arr).toUpperCase().trim();
  const rawSlots = safeArray(f.crewSlots);
  const crewSlots = rawSlots
    .filter((s) => s && safeString(s.crewId).trim())
    .map((s) => ({
      ...s,
      crewId: safeString(s.crewId).trim(),
      position: safeString(s.position).trim(),
      email: safeString(s.email).trim().toLowerCase(),
    }));

  const paxNum = safeNumber(f.pax, 0);
  const flightType =
    safeString(f.flightType || sheetMeta?.flightType, "SCHEDULED").trim() || "SCHEDULED";
  const flightNature =
    safeString(
      f.flightNature || sheetMeta?.flightNature,
      paxNum > 0 ? "PAX" : "FERRY"
    ).trim() || (paxNum > 0 ? "PAX" : "FERRY");

  return {
    ...f,
    id: safeString(f.id),
    flightNo: safeString(f.flightNo).trim(),
    dep,
    arr,
    altn: safeString(f.altn).toUpperCase().trim(),
    altn2: safeString(f.altn2).toUpperCase().trim(),
    std: safeString(f.std),
    sta: safeString(f.sta),
    acft: safeString(f.acft).trim(),
    crewSlots,
    legs: normalizeLegs(f.legs),
    actual: cleanActual || {},
    pax: paxNum,
    cargo: safeNumber(f.cargo, 0),
    baggage: safeNumber(f.baggage ?? sheetMeta?.baggage, 0),
    paxManifest: safeString(f.paxManifest || sheetMeta?.paxManifest),
    tripNo: safeString(f.tripNo || sheetMeta?.tripNo),
    client: safeString(f.client || sheetMeta?.client),
    assignee: safeString(f.assignee || sheetMeta?.assignee),
    status: safeString(f.status, "SCHEDULED") || "SCHEDULED",
    statusManual: Boolean(f.statusManual ?? sheetMeta?.statusManual),
    flightType,
    flightNature,
    notes: safeString(f.notes || sheetMeta?.notes),
    permits: safeString(f.permits || sheetMeta?.permits),
    departurePermit: safeString(f.departurePermit || sheetMeta?.departurePermit),
    landingPermit: safeString(f.landingPermit || sheetMeta?.landingPermit),
    overflightPermit: safeString(f.overflightPermit || sheetMeta?.overflightPermit),
    services: safeString(f.services || sheetMeta?.services),
    depHandling: safeString(f.depHandling || sheetMeta?.depHandling),
    arrHandling: safeString(f.arrHandling || sheetMeta?.arrHandling),
    depHandlingInfo: safeObject(f.depHandlingInfo) || safeObject(sheetMeta?.depHandlingInfo) || null,
    arrHandlingInfo: safeObject(f.arrHandlingInfo) || safeObject(sheetMeta?.arrHandlingInfo) || null,
    flightDocuments: Array.isArray(f.flightDocuments)
      ? f.flightDocuments
      : Array.isArray(sheetMeta?.flightDocuments)
      ? sheetMeta.flightDocuments
      : [],
    route: safeString(f.route, `${dep}/${arr}`),
    fuel: safeObject(f.fuel) || safeObject(sheetMeta?.fuel),
    wb: safeObject(f.wb) || safeObject(sheetMeta?.wb),
    groundServices:
      safeObject(f.groundServices) ||
      safeObject(sheetMeta?.groundServices) ||
      null,
  };
}

export const flightsAPI = {
  list: async () => {
    const list = await apiRead("Flights");
    const normalized = list.map(normalizeFlightRecord);
    return writeSheetCache("Flights", normalized);
  },
  create: async (f) => {
    const cleanSlots = safeArray(f.crewSlots)
      .filter((s) => s && safeString(s.crewId).trim() && safeString(s.position).trim())
      .map((s) => ({
        crewId: safeString(s.crewId).trim(),
        position: safeString(s.position).trim(),
        ...(s.email ? { email: safeString(s.email).trim().toLowerCase() } : {}),
      }));
    const dep = safeString(f.dep).toUpperCase().trim();
    const arr = safeString(f.arr).toUpperCase().trim();
    const {
      cleanActual,
      serializedActual,
      resolvedType,
      resolvedNature,
    } = buildFlightActualPayload(f);

    const payload = {
      flightNo: safeString(f.flightNo).trim(),
      dep,
      arr,
      altn: safeString(f.altn).toUpperCase().trim(),
      altn2: safeString(f.altn2).toUpperCase().trim(),
      std: safeString(f.std),
      sta: safeString(f.sta),
      acft: safeString(f.acft).trim(),
      status: safeString(f.status, "SCHEDULED") || "SCHEDULED",
      flightType: resolvedType,
      flightNature: resolvedNature,
      notes: safeString(f.notes),
      permits: safeString(f.permits),
      services: safeString(f.services),
      pax: safeNumber(f.pax, 0),
      cargo: safeNumber(f.cargo, 0),
      baggage: safeNumber(f.baggage, 0),
      paxManifest: safeString(f.paxManifest),
      tripNo: safeString(f.tripNo),
      client: safeString(f.client),
      assignee: safeString(f.assignee),
      fuel: f.fuel ? (typeof f.fuel === "object" ? JSON.stringify(f.fuel) : safeString(f.fuel)) : "",
      wb: f.wb ? (typeof f.wb === "object" ? JSON.stringify(f.wb) : safeString(f.wb)) : "",
      crewSlots: JSON.stringify(cleanSlots),
      actual: serializedActual,
      legs: serializeLegs(f.legs || []),
      route: safeString(f.route) || `${dep}/${arr}`,
    };

    const res = await apiCall("create", "Flights", payload);
    const createdRecord = normalizeFlightRecord({
      ...f,
      ...payload,
      crewSlots: cleanSlots,
      legs: f.legs || [],
      actual: cleanActual,
      id: res?.id || f.id || `fl_${Date.now()}`,
    });

    const cached = readSheetCache("Flights", []);
    writeSheetCache("Flights", [
      ...cached.filter((x) => String(x.id) !== String(createdRecord.id)),
      createdRecord,
    ]);

    dispatchFlightNotificationsAsync("create", {
      ...createdRecord,
      skipNotifications: f.skipNotifications,
    });

    return { ...(res || {}), id: createdRecord.id };
  },
  update: async (id, f) => {
    const cached = readSheetCache("Flights", []);
    const prevFlight = cached.find((x) => String(x.id) === String(id)) || null;
    // Merge with previous cached flight so partial patches (e.g. { groundServices }) never wipe core fields
    const src = prevFlight ? { ...prevFlight, ...f } : f;

    const cleanSlots = safeArray(src.crewSlots)
      .filter((s) => s && safeString(s.crewId).trim() && safeString(s.position).trim())
      .map((s) => ({
        crewId: safeString(s.crewId).trim(),
        position: safeString(s.position).trim(),
        ...(s.email ? { email: safeString(s.email).trim().toLowerCase() } : {}),
      }));
    const dep = safeString(src.dep).toUpperCase().trim();
    const arr = safeString(src.arr).toUpperCase().trim();
    const {
      cleanActual,
      serializedActual,
      resolvedType,
      resolvedNature,
    } = buildFlightActualPayload(src, prevFlight);

    const payload = {
      flightNo: safeString(src.flightNo).trim(),
      dep,
      arr,
      altn: safeString(src.altn).toUpperCase().trim(),
      altn2: safeString(src.altn2).toUpperCase().trim(),
      std: safeString(src.std),
      sta: safeString(src.sta),
      acft: safeString(src.acft).trim(),
      status: safeString(src.status, "SCHEDULED") || "SCHEDULED",
      flightType: resolvedType,
      flightNature: resolvedNature,
      notes: safeString(src.notes),
      permits: safeString(src.permits),
      services: safeString(src.services),
      pax: safeNumber(src.pax, 0),
      cargo: safeNumber(src.cargo, 0),
      baggage: safeNumber(src.baggage, 0),
      paxManifest: safeString(src.paxManifest),
      tripNo: safeString(src.tripNo),
      client: safeString(src.client),
      assignee: safeString(src.assignee),
      fuel: src.fuel ? (typeof src.fuel === "object" ? JSON.stringify(src.fuel) : safeString(src.fuel)) : "",
      wb: src.wb ? (typeof src.wb === "object" ? JSON.stringify(src.wb) : safeString(src.wb)) : "",
      crewSlots: JSON.stringify(cleanSlots),
      actual: serializedActual,
      legs: serializeLegs(src.legs || []),
      route: safeString(src.route) || `${dep}/${arr}`,
    };

    const res = await apiCall("update", "Flights", payload, id);
    const updatedRecord = normalizeFlightRecord({
      ...prevFlight,
      ...src,
      ...payload,
      groundServices: src.groundServices || prevFlight?.groundServices || null,
      crewSlots: cleanSlots,
      legs: src.legs || [],
      actual: cleanActual,
      id: safeString(id),
    });

    writeSheetCache(
      "Flights",
      cached.some((x) => String(x.id) === String(id))
        ? cached.map((x) => (String(x.id) === String(id) ? updatedRecord : x))
        : [...cached, updatedRecord]
    );

    dispatchFlightNotificationsAsync(
      "update",
      { ...updatedRecord, skipNotifications: f.skipNotifications },
      prevFlight
    );

    return res;
  },
  remove: async (id) => {
    const res = await apiCall("delete", "Flights", {}, id);
    const cached = readSheetCache("Flights", []);
    writeSheetCache(
      "Flights",
      cached.filter((x) => String(x.id) !== String(id))
    );
    return res;
  },
};

/* ═══════════════════════════════════════════════════════════
 * USERS / ROLES
 * ═══════════════════════════════════════════════════════════ */
export const USER_EXTRA_KEYS = [
  "empNo",
  "department",
  "base",
  "nationality",
  "dob",
  "gender",
  "nationalId",
  "passportNo",
  "passportExpiry",
  "hireDate",
  "contractType",
  "whatsapp",
  "altPhone",
  "bloodType",
  "address",
  "emergencyContact",
  "emergencyPhone",
  "emergencyRelation",
  "notes",
  "accountType",
  "unit",
  "eNumber",
  "preferredLang",
  "lastUpdatedAt",
  "lastUpdatedBy",
  "lastUpdatedByUsername",
  "lastUpdatedSource",
];

function safeUpdateHistoryArray(val) {
  if (Array.isArray(val)) return val.filter((x) => x && typeof x === "object");
  if (typeof val === "string" && val.trim()) {
    try {
      const parsed = JSON.parse(val);
      return Array.isArray(parsed)
        ? parsed.filter((x) => x && typeof x === "object")
        : [];
    } catch {
      return [];
    }
  }
  return [];
}

function extractUserProfileMeta(rawPerms) {
  const arr = safeArray(rawPerms);
  let profile = {};
  const cleanPerms = [];
  for (const p of arr) {
    if (typeof p === "string" && p.startsWith("__profile:")) {
      try {
        const parsed = JSON.parse(p.slice("__profile:".length));
        if (parsed && typeof parsed === "object") {
          profile = { ...profile, ...parsed };
        }
      } catch {}
    } else if (typeof p === "string") {
      cleanPerms.push(p);
    }
  }
  return { cleanPerms, profile };
}

function buildUserPayload(u, prevUser = null) {
  const merged = { ...(prevUser || {}), ...(u || {}) };
  const basePerms = safeArray(merged.perms).filter(
    (p) => typeof p === "string" && !p.startsWith("__profile:")
  );
  const meta = {};
  for (const k of USER_EXTRA_KEYS) {
    const val = merged[k];
    if (val !== undefined && val !== null && String(val).trim() !== "") {
      meta[k] = safeString(val).trim();
    }
  }
  const cleanedAtts = sanitizeAttachmentsForSheets(merged.attachments || []).filter(
    (a) => !(a && typeof a === "object" && a.__aeroMeta === true)
  );
  if (cleanedAtts.length > 0) {
    meta.__atts = cleanedAtts;
  }
  const historyList = safeUpdateHistoryArray(merged.updateHistory).slice(0, 35);
  if (historyList.length > 0) {
    meta.updateHistory = historyList;
  }
  const permsWithMeta =
    Object.keys(meta).length > 0
      ? [...basePerms, `__profile:${JSON.stringify(meta)}`]
      : basePerms;
  let finalPermsJson = JSON.stringify(permsWithMeta);
  if (finalPermsJson.length > 45000 && Object.keys(meta).length > 0) {
    const trimmedMeta = {
      ...meta,
      updateHistory: historyList.slice(0, 10),
    };
    const attempt = JSON.stringify([...basePerms, `__profile:${JSON.stringify(trimmedMeta)}`]);
    finalPermsJson =
      attempt.length <= 45000
        ? attempt
        : JSON.stringify([
            ...basePerms,
            `__profile:${JSON.stringify({ ...trimmedMeta, __atts: undefined, updateHistory: historyList.slice(0, 5) })}`,
          ]);
  }

  const directExtra = {};
  for (const k of USER_EXTRA_KEYS) {
    directExtra[k] = safeString(merged[k]).trim();
  }

  return {
    username: safeString(merged.username).trim(),
    password: safeString(merged.password),
    fullName: safeString(merged.fullName),
    role: merged.role || "dispatcher",
    email: safeString(merged.email).trim(),
    phone: safeString(merged.phone),
    jobTitle: safeString(merged.jobTitle),
    active: merged.active !== false,
    crewId: safeString(merged.crewId).trim(),
    perms: finalPermsJson,
    avatar: merged.avatar || "",
    attachments: serializeAttachments(cleanedAtts),
    updateHistory: historyList.length > 0 ? JSON.stringify(historyList).slice(0, 45000) : "[]",
    ...directExtra,
  };
}

export const usersAPI = {
  list: async () => {
    const list = await apiRead("Users");
    const normalized = list.map((u) => {
      const { cleanPerms, profile } = extractUserProfileMeta(u.perms);
      const accessToken = [...cleanPerms]
        .reverse()
        .find((p) => typeof p === "string" && p.startsWith("__access:"));
      const portalAccessMode = accessToken
        ? accessToken.slice("__access:".length)
        : "role_default";
      const directAtts = normalizeAttachments(u.attachments);
      const fallbackAtts = Array.isArray(profile.__atts)
        ? normalizeAttachments(profile.__atts)
        : [];
      const extraFields = {};
      for (const k of USER_EXTRA_KEYS) {
        extraFields[k] = safeString(u[k] || profile[k]);
      }
      const directHist = safeUpdateHistoryArray(u.updateHistory);
      const profileHist = safeUpdateHistoryArray(profile.updateHistory);
      const updateHistory = directHist.length >= profileHist.length ? directHist : profileHist;
      return {
        ...u,
        ...extraFields,
        id: safeString(u.id),
        perms: cleanPerms,
        portalAccessMode,
        active: safeActiveBool(u.active),
        username: safeString(u.username).trim(),
        password: safeString(u.password),
        fullName: safeString(u.fullName),
        email: safeString(u.email).trim(),
        phone: safeString(u.phone),
        jobTitle: safeString(u.jobTitle),
        crewId: safeString(u.crewId).trim(),
        avatar: cleanUrl(u.avatar),
        attachments: directAtts.length > 0 ? directAtts : fallbackAtts,
        updateHistory,
        role: safeString(u.role, "crewMember") || "crewMember",
      };
    });
    return writeSheetCache("Users", normalized);
  },
  create: (u) => apiCall("create", "Users", buildUserPayload(u)),
  update: (id, u) => {
    const prevUsers = readSheetCache("Users", []);
    const prevUser = prevUsers.find((x) => String(x.id) === String(id)) || null;
    return apiCall("update", "Users", buildUserPayload(u, prevUser), id);
  },
  remove: (id) => apiCall("delete", "Users", {}, id),
};

export const rolesAPI = {
  list: async () => {
    const list = await apiRead("Roles");
    const normalized = list.map((r) => ({
      id: safeString(r.id),
      name: safeString(r.name),
      nameAr: safeString(r.nameAr, r.name),
      description: safeString(r.description),
      perms: safeArray(r.perms),
      active: safeActiveBool(r.active),
    }));
    return writeSheetCache("Roles", normalized);
  },
  create: (role) =>
    apiCall("create", "Roles", {
      name: role.name || "",
      nameAr: role.nameAr || role.name || "",
      description: role.description || "",
      perms: JSON.stringify(role.perms || []),
      active: role.active !== false,
    }),
  update: (id, role) =>
    apiCall(
      "update",
      "Roles",
      {
        name: role.name || "",
        nameAr: role.nameAr || role.name || "",
        description: role.description || "",
        perms: JSON.stringify(role.perms || []),
        active: role.active !== false,
      },
      id
    ),
  remove: (id) => apiCall("delete", "Roles", {}, id),
};

/* ═══════════════════════════════════════════════════════════
 * SETTINGS
 * ═══════════════════════════════════════════════════════════ */
const LOCAL_TIME_FORMAT_KEY = "aeroops.timeFormat";

function readLocalTimeFormat() {
  if (typeof window === "undefined") return null;
  try {
    const v = window.localStorage.getItem(LOCAL_TIME_FORMAT_KEY);
    return v === "12" || v === "24" ? v : null;
  } catch {
    return null;
  }
}

export function applyGlobalTimeFormat(tf) {
  const normalized = String(tf) === "12" ? "12" : "24";
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(LOCAL_TIME_FORMAT_KEY, normalized);
    } catch {}
    window.__AEROOPS_TIME_FORMAT = normalized;
    window.dispatchEvent(
      new CustomEvent("aeroops:timeFormatChanged", { detail: normalized })
    );
  }
  return normalized;
}

export const settingsAPI = {
  get: async () => {
    const list = await apiRead("Settings");
    if (!list[0]) return null;
    const s = list[0];
    const sheetTf =
      s.timeFormat === "12" || s.timeFormat === 12
        ? "12"
        : s.timeFormat === "24" || s.timeFormat === 24
        ? "24"
        : null;
    const localTf = readLocalTimeFormat();
    const resolvedTimeFormat = localTf || sheetTf || "24";
    if (typeof window !== "undefined") {
      window.__AEROOPS_TIME_FORMAT = resolvedTimeFormat;
    }

    const resolvedSettings = {
      ...s,
      companyName: safeString(s.companyName, "Flight Operations"),
      companyNameAr: safeString(s.companyNameAr, "إدارة العمليات الجوية"),
      operatorCode: safeString(s.operatorCode, "EACS"),
      country: safeString(s.country, ""),
      navLayout: safeString(s.navLayout, "top"),
      tabPreferences: safeObject(s.tabPreferences) || null,
      tabOrder: (() => {
        if (Array.isArray(s.tabOrder)) return s.tabOrder;
        const tp = safeObject(s.tabPreferences);
        return Array.isArray(tp?.__tabOrder) ? tp.__tabOrder : null;
      })(),
      moreMenuConfig: (() => {
        const direct = safeObject(s.moreMenuConfig);
        if (direct) return direct;
        const tp = safeObject(s.tabPreferences);
        return safeObject(tp?.__moreMenuConfig) || null;
      })(),
      navItemsOrder: (() => {
        if (Array.isArray(s.navItemsOrder)) return s.navItemsOrder;
        const tp = safeObject(s.tabPreferences);
        return Array.isArray(tp?.__navItemsOrder) ? tp.__navItemsOrder : null;
      })(),
      headerToolsList: (() => {
        if (Array.isArray(s.headerToolsList)) return s.headerToolsList;
        const tp = safeObject(s.tabPreferences);
        return Array.isArray(tp?.__headerToolsList) ? tp.__headerToolsList : null;
      })(),
      headerToolsLayout: (() => {
        const direct = safeString(s.headerToolsLayout, "");
        if (direct) return direct;
        const tp = safeObject(s.tabPreferences);
        return safeString(tp?.__headerToolsLayout, "") || undefined;
      })(),
      crewContactCard: (() => {
        const direct = safeObject(s.crewContactCard);
        if (direct) return direct;
        const tp = safeObject(s.tabPreferences);
        return safeObject(tp?.__crewContactCard) || null;
      })(),
      airportCard: (() => {
        const direct = safeObject(s.airportCard);
        if (direct) return direct;
        const tp = safeObject(s.tabPreferences);
        return safeObject(tp?.__airportCard) || null;
      })(),
      customMenus: (() => {
        if (Array.isArray(s.customMenus)) return s.customMenus;
        const tp = safeObject(s.tabPreferences);
        if (Array.isArray(tp?.__customMenus)) return tp.__customMenus;
        if (Array.isArray(tp?.customMenus)) return tp.customMenus;
        try {
          if (typeof s.customMenus === "string") {
            const p = JSON.parse(s.customMenus);
            if (Array.isArray(p)) return p;
          }
        } catch {}
        return [];
      })(),
      defaultOccTab: (() => {
        const direct = safeString(s.defaultOccTab, "");
        if (direct) return direct;
        const tp = safeObject(s.tabPreferences);
        if (tp?.__defaultOccTab) return safeString(tp.__defaultOccTab, "schedule");
        try {
          if (typeof window !== "undefined") {
            return window.localStorage.getItem("aeroops.defaultOccTab") || "schedule";
          }
        } catch {}
        return "schedule";
      })(),
      logo: cleanUrl(s.logo),
      stamp: cleanUrl(s.stamp),
      timeMode: safeString(s.timeMode, "utc"),
      timeFormat: resolvedTimeFormat,
      emailFrom: cleanUrl(s.emailFrom || ""),
      autoFlightEmails: s.autoFlightEmails !== false,
      autoExpiryAlerts: s.autoExpiryAlerts !== false,
      positions: normalizePositions(s.positions),
      globalTheme: safeString(s.globalTheme || s.portalTheme, "modern"),
      portalTheme: safeString(s.globalTheme || s.portalTheme, "modern"),
      portalIconStyle: safeString(s.portalIconStyle, "vector3d"),
      portalCustomIcons: safeObject(s.portalCustomIcons) || {},
      portalWatermarkLogo: cleanUrl(s.portalWatermarkLogo),
      portalWatermarkOpacity: safeNumber(s.portalWatermarkOpacity, 0.18),
      aircraftType: safeString(s.aircraftType, "A319"),
      coaExpiry: safeString(s.coaExpiry, ""),
      address: safeString(s.address, ""),
      phone: safeString(s.phone, ""),
      email: safeString(s.email, ""),
      sita: safeString(s.sita, ""),
      fax: safeString(s.fax, ""),
      contactPerson: safeString(s.contactPerson, ""),
      seatCapacity: safeNumber(s.seatCapacity, 0),
      cargoCapacity: safeNumber(s.cargoCapacity, 0),
      noiseCertificate: safeString(s.noiseCertificate, ""),
      scheduleDesign: (() => {
        const direct = safeString(s.scheduleDesign, "");
        if (direct) return direct;
        const tp = safeObject(s.tabPreferences);
        if (tp?.__scheduleDesign) return safeString(tp.__scheduleDesign, "dispatch_grid");
        try {
          if (typeof window !== "undefined") {
            return window.localStorage.getItem("aeroops.scheduleDesign") || "dispatch_grid";
          }
        } catch {}
        return "dispatch_grid";
      })(),
      crewAllowanceRates: (() => {
        const direct = safeObject(s.crewAllowanceRates);
        const tp = safeObject(s.tabPreferences);
        let resolved = direct || safeObject(tp?.__crewAllowanceRates) || null;
        if (!resolved && typeof window !== "undefined") {
          try {
            const raw = window.localStorage.getItem("aeroops.crewAllowanceRates");
            if (raw) resolved = JSON.parse(raw);
          } catch {}
        }
        return resolved || {};
      })(),
      crewAllowanceCurrency: (() => {
        const tp = safeObject(s.tabPreferences);
        const direct = safeString(s.crewAllowanceCurrency, "") || safeString(tp?.__crewAllowanceCurrency, "");
        if (direct) return direct;
        try {
          if (typeof window !== "undefined") {
            return window.localStorage.getItem("aeroops.crewAllowanceCurrency") || "$";
          }
        } catch {}
        return "$";
      })(),
      crewDefaultNightStops: (() => {
        const tp = safeObject(s.tabPreferences);
        const raw = s.crewDefaultNightStops ?? tp?.__crewDefaultNightStops;
        if (raw !== undefined && raw !== null && raw !== "") return safeNumber(raw, 1);
        try {
          if (typeof window !== "undefined") {
            const cached = window.localStorage.getItem("aeroops.crewDefaultNightStops");
            if (cached !== null) return safeNumber(cached, 1);
          }
        } catch {}
        return 1;
      })(),
      aircraftDefaultPositions: (() => {
        const direct = safeObject(s.aircraftDefaultPositions);
        const tp = safeObject(s.tabPreferences);
        let resolved = direct || safeObject(tp?.__aircraftDefaultPositions) || null;
        if (!resolved && typeof window !== "undefined") {
          try {
            const raw = window.localStorage.getItem("aeroops.aircraftDefaultPositions");
            if (raw) resolved = JSON.parse(raw);
          } catch {}
        }
        return resolved && typeof resolved === "object" && !Array.isArray(resolved) ? resolved : {};
      })(),
      ftlConfig: (() => {
        const direct = safeObject(s.ftlConfig);
        const tp = safeObject(s.tabPreferences);
        const resolved = direct || safeObject(tp?.__ftlConfig) || null;
        if (resolved && typeof window !== "undefined") {
          window.__AEROOPS_FTL_CONFIG = resolved;
          try {
            window.localStorage.setItem("aeroops.ftlConfig", JSON.stringify(resolved));
          } catch {}
        }
        return resolved;
      })(),
    };
    writeSheetCache("Settings", resolvedSettings);
    return resolvedSettings;
  },
  save: async (data) => {
    let existing = null;
    try {
      existing = await settingsAPI.get();
    } catch {}

    const pick = (key, fallback) =>
      data[key] !== undefined ? data[key] : existing?.[key] ?? fallback;

    const chosenTimeFormat =
      String(pick("timeFormat", readLocalTimeFormat() || "24")) === "12"
        ? "12"
        : "24";
    applyGlobalTimeFormat(chosenTimeFormat);

    const unifiedTheme = safeString(
      data.globalTheme ??
        data.portalTheme ??
        existing?.globalTheme ??
        existing?.portalTheme,
      "modern"
    );

    const merged = {
      companyName: pick("companyName", ""),
      companyNameAr: pick("companyNameAr", ""),
      operatorCode: String(pick("operatorCode", "EACS")).toUpperCase(),
      country: pick("country", ""),
      navLayout: pick("navLayout", "top"),
      customMenus: pick("customMenus", existing?.customMenus || []),
      defaultOccTab: pick("defaultOccTab", existing?.defaultOccTab || "schedule"),
      tabPreferences: (() => {
        const incoming = data.tabPreferences !== undefined ? data.tabPreferences : null;
        const prevTp =
          existing?.tabPreferences && typeof existing.tabPreferences === "object"
            ? existing.tabPreferences
            : {};
        const base =
          incoming && typeof incoming === "object"
            ? { ...prevTp, ...incoming }
            : { ...prevTp };

        if (Array.isArray(data.customMenus)) {
          base.__customMenus = data.customMenus;
        } else if (!base.__customMenus && Array.isArray(existing?.customMenus)) {
          base.__customMenus = existing.customMenus;
        }

        const chosenDefaultOccTab =
          data.defaultOccTab !== undefined
            ? data.defaultOccTab
            : existing?.defaultOccTab || base.__defaultOccTab;
        if (typeof chosenDefaultOccTab === "string" && chosenDefaultOccTab) {
          base.__defaultOccTab = chosenDefaultOccTab;
        }

        if (Array.isArray(data.tabOrder)) {
          base.__tabOrder = data.tabOrder;
        }
        if (data.moreMenuConfig && typeof data.moreMenuConfig === "object") {
          base.__moreMenuConfig = data.moreMenuConfig;
        }
        if (Array.isArray(data.navItemsOrder)) {
          base.__navItemsOrder = data.navItemsOrder;
        }
        if (Array.isArray(data.headerToolsList)) {
          base.__headerToolsList = data.headerToolsList;
        }
        if (typeof data.headerToolsLayout === "string" && data.headerToolsLayout) {
          base.__headerToolsLayout = data.headerToolsLayout;
        }
        if (data.crewContactCard && typeof data.crewContactCard === "object") {
          base.__crewContactCard = data.crewContactCard;
        }
        if (data.airportCard && typeof data.airportCard === "object") {
          base.__airportCard = data.airportCard;
        }
        const chosenDesign =
          data.scheduleDesign !== undefined
            ? data.scheduleDesign
            : existing?.scheduleDesign || base.__scheduleDesign;
        if (typeof chosenDesign === "string" && chosenDesign) {
          base.__scheduleDesign = chosenDesign;
        }

        const chosenFtlCfg =
          data.ftlConfig && typeof data.ftlConfig === "object"
            ? data.ftlConfig
            : existing?.ftlConfig || base.__ftlConfig || null;
        if (chosenFtlCfg && typeof chosenFtlCfg === "object") {
          base.__ftlConfig = chosenFtlCfg;
        }

        const chosenAllowanceRates =
          data.crewAllowanceRates && typeof data.crewAllowanceRates === "object"
            ? data.crewAllowanceRates
            : existing?.crewAllowanceRates || base.__crewAllowanceRates || null;
        if (chosenAllowanceRates && typeof chosenAllowanceRates === "object") {
          base.__crewAllowanceRates = chosenAllowanceRates;
          if (typeof window !== "undefined") {
            try {
              window.localStorage.setItem("aeroops.crewAllowanceRates", JSON.stringify(chosenAllowanceRates));
            } catch {}
          }
        }

        const chosenAllowanceCurrency =
          data.crewAllowanceCurrency !== undefined
            ? data.crewAllowanceCurrency
            : existing?.crewAllowanceCurrency || base.__crewAllowanceCurrency;
        if (chosenAllowanceCurrency) {
          base.__crewAllowanceCurrency = chosenAllowanceCurrency;
          if (typeof window !== "undefined") {
            try {
              window.localStorage.setItem("aeroops.crewAllowanceCurrency", String(chosenAllowanceCurrency));
            } catch {}
          }
        }

        const chosenDefaultNights =
          data.crewDefaultNightStops !== undefined
            ? data.crewDefaultNightStops
            : existing?.crewDefaultNightStops ?? base.__crewDefaultNightStops;
        if (chosenDefaultNights !== undefined && chosenDefaultNights !== null) {
          base.__crewDefaultNightStops = Number(chosenDefaultNights) || 0;
          if (typeof window !== "undefined") {
            try {
              window.localStorage.setItem("aeroops.crewDefaultNightStops", String(base.__crewDefaultNightStops));
            } catch {}
          }
        }

        const chosenAircraftDefaults =
          data.aircraftDefaultPositions && typeof data.aircraftDefaultPositions === "object"
            ? data.aircraftDefaultPositions
            : existing?.aircraftDefaultPositions || base.__aircraftDefaultPositions || null;
        if (chosenAircraftDefaults && typeof chosenAircraftDefaults === "object") {
          base.__aircraftDefaultPositions = chosenAircraftDefaults;
          if (typeof window !== "undefined") {
            try {
              window.localStorage.setItem(
                "aeroops.aircraftDefaultPositions",
                JSON.stringify(chosenAircraftDefaults)
              );
            } catch {}
          }
        }

        return Object.keys(base).length > 0 ? base : null;
      })(),
      logo: pick("logo", ""),
      stamp: pick("stamp", ""),
      timeMode: pick("timeMode", "utc"),
      timeFormat: chosenTimeFormat,
      emailFrom: pick("emailFrom", ""),
      autoFlightEmails: pick("autoFlightEmails", true),
      autoExpiryAlerts: pick("autoExpiryAlerts", true),
      positions: pick("positions", []),
      globalTheme: unifiedTheme,
      portalTheme: unifiedTheme,
      portalIconStyle: pick("portalIconStyle", "vector3d"),
      portalCustomIcons: pick("portalCustomIcons", existing?.portalCustomIcons || {}),
      portalWatermarkLogo: pick("portalWatermarkLogo", existing?.portalWatermarkLogo || ""),
      portalWatermarkOpacity: pick("portalWatermarkOpacity", existing?.portalWatermarkOpacity || 0.18),
      aircraftType: pick("aircraftType", ""),
      coaExpiry: pick("coaExpiry", ""),
      address: pick("address", ""),
      phone: pick("phone", ""),
      email: pick("email", ""),
      sita: pick("sita", ""),
      fax: pick("fax", ""),
      contactPerson: pick("contactPerson", ""),
      seatCapacity: pick("seatCapacity", 0),
      cargoCapacity: pick("cargoCapacity", 0),
      noiseCertificate: pick("noiseCertificate", ""),
      scheduleDesign: pick("scheduleDesign", existing?.scheduleDesign || "dispatch_grid"),
      crewAllowanceRates: pick("crewAllowanceRates", existing?.crewAllowanceRates || {}),
      crewAllowanceCurrency: pick("crewAllowanceCurrency", existing?.crewAllowanceCurrency || "$"),
      crewDefaultNightStops: pick("crewDefaultNightStops", existing?.crewDefaultNightStops ?? 1),
      aircraftDefaultPositions: pick("aircraftDefaultPositions", existing?.aircraftDefaultPositions || {}),
      ftlConfig: (() => {
        const cfg =
          data.ftlConfig && typeof data.ftlConfig === "object"
            ? data.ftlConfig
            : existing?.ftlConfig || null;
        if (cfg && typeof window !== "undefined") {
          window.__AEROOPS_FTL_CONFIG = cfg;
          try {
            window.localStorage.setItem("aeroops.ftlConfig", JSON.stringify(cfg));
          } catch {}
          try {
            window.dispatchEvent(new CustomEvent("aeroops:ftlConfigChanged", { detail: cfg }));
          } catch {}
        }
        return cfg;
      })(),
    };

    const payload = {
      ...merged,
      tabPreferences: merged.tabPreferences
        ? JSON.stringify(merged.tabPreferences)
        : "",
      positions: serializePositions(merged.positions),
    };

    if (existing && existing.id)
      return apiCall("update", "Settings", payload, existing.id);
    return apiCall("create", "Settings", payload);
  },
};

/* ═══════════════════════════════════════════════════════════
 * AUDIT / ROSTER / STANDBY / LEAVE / TRAINING
 * ═══════════════════════════════════════════════════════════ */
export const auditAPI = {
  list: async () => {
    const list = await apiRead("AuditLog");
    const normalized = list.map((l) => ({
      ...l,
      id: safeString(l.id),
      timestamp: safeString(l.timestamp),
      userId: safeString(l.userId),
      userName: safeString(l.userName),
      userRole: safeString(l.userRole),
      action: safeString(l.action),
      entity: safeString(l.entity),
      entityId: safeString(l.entityId),
      entityName: safeString(l.entityName),
      details: safeString(l.details, "{}"),
      ipAddress: safeString(l.ipAddress),
      userAgent: safeString(l.userAgent),
    }));
    return writeSheetCache("AuditLog", normalized);
  },
  create: (log) =>
    apiCall("create", "AuditLog", {
      timestamp: log.timestamp || new Date().toISOString(),
      userId: log.userId || "",
      userName: log.userName || "",
      userRole: log.userRole || "",
      action: log.action || "",
      entity: log.entity || "",
      entityId: log.entityId || "",
      entityName: log.entityName || "",
      details:
        typeof log.details === "string"
          ? log.details
          : JSON.stringify(log.details || {}),
      ipAddress: log.ipAddress || "",
      userAgent: log.userAgent || "",
    }),
  remove: (id) => apiCall("delete", "AuditLog", {}, id),
  clearAll: async () => {
    try {
      return await apiCall("clearAll", "AuditLog", {});
    } catch {
      const items = await auditAPI.list();
      for (const item of items) {
        if (item.id) await auditAPI.remove(item.id).catch(() => {});
      }
      return { ok: true };
    }
  },
};

export const rosterAPI = {
  list: async () => {
    const list = await apiRead("Roster");
    const normalized = list.map((r) => ({
      ...r,
      id: safeString(r.id),
      date: safeString(r.date),
      crewId: safeString(r.crewId),
      crewName: safeString(r.crewName),
      groupId: safeString(r.groupId),
      type: safeString(r.type, "FLIGHT"),
      flightIds: safeArray(r.flightIds),
      startTime: safeString(r.startTime),
      endTime: safeString(r.endTime),
      notes: safeString(r.notes),
      status: safeString(r.status, "published"),
      publishedAt: safeString(r.publishedAt),
    }));
    return writeSheetCache("Roster", normalized);
  },
  create: async (r, options = {}) => {
    const res = await apiCall("create", "Roster", {
      date: r.date || "",
      crewId: r.crewId || "",
      crewName: r.crewName || "",
      groupId: r.groupId || "",
      type: r.type || "FLIGHT",
      flightIds: JSON.stringify(r.flightIds || []),
      startTime: r.startTime || "",
      endTime: r.endTime || "",
      notes: r.notes || "",
      status: r.status || "published",
      publishedAt: r.publishedAt || "",
    });
    if (r.crewId && !options?.silentNotification) {
      const meta = resolveCrewMeta(r.crewId, { crewName: r.crewName });
      Promise.resolve().then(() =>
        sendNotification(
          String(r.crewId),
          {
            ar: `📅 تحديث الجدول الشهري (Roster): ${r.type || "FLIGHT"} بتاريخ ${r.date || ""}${r.startTime ? ` (${r.startTime}${r.endTime ? `-${r.endTime}` : ""} UTC)` : ""}`,
            en: `📅 Roster assignment updated: ${r.type || "FLIGHT"} on ${r.date || ""}${r.startTime ? ` (${r.startTime}${r.endTime ? `-${r.endTime}` : ""} UTC)` : ""}`,
          },
          {
            type: "FLIGHT_ASSIGNED",
            recipientEmail: meta.recipientEmail,
            recipientUsername: meta.recipientUsername,
            crewName: meta.crewName,
          }
        ).catch(() => {})
      );
    }
    return res;
  },
  update: async (id, r, options = {}) => {
    const res = await apiCall(
      "update",
      "Roster",
      {
        date: r.date || "",
        crewId: r.crewId || "",
        crewName: r.crewName || "",
        groupId: r.groupId || "",
        type: r.type || "FLIGHT",
        flightIds: JSON.stringify(r.flightIds || []),
        startTime: r.startTime || "",
        endTime: r.endTime || "",
        notes: r.notes || "",
        status: r.status || "published",
        publishedAt: r.publishedAt || "",
      },
      id
    );
    if (r.crewId && !options?.silentNotification) {
      const meta = resolveCrewMeta(r.crewId, { crewName: r.crewName });
      Promise.resolve().then(() =>
        sendNotification(
          String(r.crewId),
          {
            ar: `📅 تعديل في الجدول الشهري (Roster): ${r.type || "FLIGHT"} بتاريخ ${r.date || ""}`,
            en: `📅 Roster shift modified: ${r.type || "FLIGHT"} on ${r.date || ""}`,
          },
          {
            type: "FLIGHT_UPDATED",
            recipientEmail: meta.recipientEmail,
            recipientUsername: meta.recipientUsername,
            crewName: meta.crewName,
          }
        ).catch(() => {})
      );
    }
    return res;
  },
  remove: (id) => apiCall("delete", "Roster", {}, id),
};

export const standbyAPI = {
  list: async () => {
    const list = await apiRead("Standby");
    const normalized = list.map((s) => ({
      ...s,
      id: safeString(s.id),
      date: safeString(s.date),
      crewId: safeString(s.crewId),
      crewName: safeString(s.crewName),
      type: safeString(s.type, "AIRPORT"),
      startTime: safeString(s.startTime),
      endTime: safeString(s.endTime),
      durationMin: safeNumber(s.durationMin, 0),
      activated: safeBool(s.activated),
      activatedAt: safeString(s.activatedAt),
      flightId: safeString(s.flightId),
      notes: safeString(s.notes),
    }));
    return writeSheetCache("Standby", normalized);
  },
  create: async (s) => {
    const res = await apiCall("create", "Standby", {
      date: s.date || "",
      crewId: s.crewId || "",
      crewName: s.crewName || "",
      type: s.type || "AIRPORT",
      startTime: s.startTime || "",
      endTime: s.endTime || "",
      durationMin: s.durationMin || 0,
      activated: s.activated || false,
      activatedAt: s.activatedAt || "",
      flightId: s.flightId || "",
      notes: s.notes || "",
    });
    if (s.crewId) {
      const meta = resolveCrewMeta(s.crewId, { crewName: s.crewName });
      Promise.resolve().then(() =>
        sendNotification(
          String(s.crewId),
          {
            ar: `⚡ تكليف نوبة احتياط (Standby - ${s.type || "AIRPORT"}): ${s.date || ""} (${s.startTime || ""} - ${s.endTime || ""} UTC)`,
            en: `⚡ Standby duty assigned (${s.type || "AIRPORT"}): ${s.date || ""} (${s.startTime || ""} - ${s.endTime || ""} UTC)`,
          },
          {
            type: "FLIGHT_ASSIGNED",
            recipientEmail: meta.recipientEmail,
            recipientUsername: meta.recipientUsername,
            crewName: meta.crewName,
          }
        ).catch(() => {})
      );
    }
    return res;
  },
  update: async (id, s) => {
    const res = await apiCall(
      "update",
      "Standby",
      {
        date: s.date || "",
        crewId: s.crewId || "",
        crewName: s.crewName || "",
        type: s.type || "AIRPORT",
        startTime: s.startTime || "",
        endTime: s.endTime || "",
        durationMin: s.durationMin || 0,
        activated: s.activated || false,
        activatedAt: s.activatedAt || "",
        flightId: s.flightId || "",
        notes: s.notes || "",
      },
      id
    );
    if (s.crewId) {
      const meta = resolveCrewMeta(s.crewId, { crewName: s.crewName });
      Promise.resolve().then(() =>
        sendNotification(
          String(s.crewId),
          s.activated
            ? {
                ar: `🚨 تفعيل نوبة الاحتياط (Standby Activated): ${s.date || ""}`,
                en: `🚨 Standby duty activated: ${s.date || ""}`,
              }
            : {
                ar: `⚡ تحديث نوبة الاحتياط (Standby): ${s.date || ""} (${s.startTime || ""} - ${s.endTime || ""} UTC)`,
                en: `⚡ Standby duty updated: ${s.date || ""} (${s.startTime || ""} - ${s.endTime || ""} UTC)`,
              },
          {
            type: "FLIGHT_UPDATED",
            recipientEmail: meta.recipientEmail,
            recipientUsername: meta.recipientUsername,
            crewName: meta.crewName,
          }
        ).catch(() => {})
      );
    }
    return res;
  },
  remove: (id) => apiCall("delete", "Standby", {}, id),
};

export const leaveAPI = {
  list: async () => {
    const list = await apiRead("Leave");
    const normalized = list.map((l) => ({
      ...l,
      id: safeString(l.id),
      crewId: safeString(l.crewId),
      crewName: safeString(l.crewName),
      type: safeString(l.type, "ANNUAL"),
      fromDate: safeString(l.fromDate),
      toDate: safeString(l.toDate),
      days: safeNumber(l.days, 0),
      reason: safeString(l.reason),
      status: safeString(l.status, "pending"),
      requestedAt: safeString(l.requestedAt),
      approvedBy: safeString(l.approvedBy),
      approvedAt: safeString(l.approvedAt),
      notes: safeString(l.notes),
    }));
    return writeSheetCache("Leave", normalized);
  },
  create: (l) =>
    apiCall("create", "Leave", {
      crewId: l.crewId || "",
      crewName: l.crewName || "",
      type: l.type || "ANNUAL",
      fromDate: l.fromDate || "",
      toDate: l.toDate || "",
      days: l.days || 0,
      reason: l.reason || "",
      status: l.status || "pending",
      requestedAt: l.requestedAt || new Date().toISOString(),
      approvedBy: l.approvedBy || "",
      approvedAt: l.approvedAt || "",
      notes: l.notes || "",
    }),
  update: (id, l) =>
    apiCall(
      "update",
      "Leave",
      {
        crewId: l.crewId || "",
        crewName: l.crewName || "",
        type: l.type || "ANNUAL",
        fromDate: l.fromDate || "",
        toDate: l.toDate || "",
        days: l.days || 0,
        reason: l.reason || "",
        status: l.status || "pending",
        requestedAt: l.requestedAt || "",
        approvedBy: l.approvedBy || "",
        approvedAt: l.approvedAt || "",
        notes: l.notes || "",
      },
      id
    ),
  remove: (id) => apiCall("delete", "Leave", {}, id),
};

const TR_META_PREFIX = "[[TRMETA:";
const TR_META_SUFFIX = "]]";

function unpackTrainingRecord(t = {}) {
  const rawNotes = safeString(t.notes);
  let meta = {};
  let cleanNotes = rawNotes;
  const idx = rawNotes.lastIndexOf(TR_META_PREFIX);
  if (idx !== -1) {
    const endIdx = rawNotes.indexOf(TR_META_SUFFIX, idx + TR_META_PREFIX.length);
    if (endIdx !== -1) {
      const jsonStr = rawNotes.slice(idx + TR_META_PREFIX.length, endIdx);
      try {
        const parsed = JSON.parse(jsonStr);
        if (parsed && typeof parsed === "object") meta = parsed;
      } catch {}
      cleanNotes = (
        rawNotes.slice(0, idx) + rawNotes.slice(endIdx + TR_META_SUFFIX.length)
      ).trim();
    }
  }
  const parseArr = (val) => {
    if (Array.isArray(val)) return val.map((x) => safeString(x).trim()).filter(Boolean);
    if (typeof val === "string" && val.trim()) {
      try {
        const p = JSON.parse(val);
        if (Array.isArray(p)) return p.map((x) => safeString(x).trim()).filter(Boolean);
      } catch {}
      return val.split(",").map((x) => x.trim()).filter(Boolean);
    }
    return [];
  };
  return {
    ...t,
    id: safeString(t.id),
    crewId: safeString(t.crewId),
    crewName: safeString(t.crewName),
    type: safeString(t.type, "SIMULATOR"),
    title: safeString(t.title),
    date: safeString(t.date),
    expiryDate: safeString(t.expiryDate),
    instructor: safeString(t.instructor),
    location: safeString(t.location),
    result: safeString(t.result, "PASS"),
    score: safeString(t.score),
    notes: cleanNotes,
    certificate: safeString(t.certificate),
    targetGroup: safeString(t.targetGroup || meta.tg || "all") || "all",
    positionCode: safeString(t.positionCode || meta.pos || ""),
    allowedRoles: parseArr(t.allowedRoles?.length ? t.allowedRoles : meta.roles),
    allowedPerms: parseArr(t.allowedPerms?.length ? t.allowedPerms : meta.perms),
  };
}

function packTrainingPayload(t = {}) {
  const cleanNotes = unpackTrainingRecord({ notes: t.notes }).notes;
  const tg = safeString(t.targetGroup, "all") || "all";
  const pos = safeString(t.positionCode);
  const roles = Array.isArray(t.allowedRoles) ? t.allowedRoles.filter(Boolean) : [];
  const perms = Array.isArray(t.allowedPerms) ? t.allowedPerms.filter(Boolean) : [];
  const needsMeta =
    tg !== "all" || Boolean(pos) || roles.length > 0 || perms.length > 0;
  const metaTag = needsMeta
    ? `${TR_META_PREFIX}${JSON.stringify({
        tg,
        ...(pos ? { pos } : {}),
        ...(roles.length ? { roles } : {}),
        ...(perms.length ? { perms } : {}),
      })}${TR_META_SUFFIX}`
    : "";
  const packedNotes = cleanNotes
    ? metaTag
      ? `${cleanNotes}\n${metaTag}`
      : cleanNotes
    : metaTag;

  return {
    crewId: t.crewId || "",
    crewName: t.crewName || "",
    type: t.type || "SIMULATOR",
    title: t.title || "",
    date: t.date || "",
    expiryDate: t.expiryDate || "",
    instructor: t.instructor || "",
    location: t.location || "",
    result: t.result || "PASS",
    score: t.score || "",
    notes: packedNotes,
    certificate: t.certificate || "",
    targetGroup: tg,
    positionCode: pos,
    allowedRoles: JSON.stringify(roles),
    allowedPerms: JSON.stringify(perms),
  };
}

export const trainingAPI = {
  list: async () => {
    const list = await apiRead("Training");
    const normalized = list.map((t) => unpackTrainingRecord(t));
    return writeSheetCache("Training", normalized);
  },
  create: (t) => apiCall("create", "Training", packTrainingPayload(t)),
  update: (id, t) => apiCall("update", "Training", packTrainingPayload(t), id),
  remove: (id) => apiCall("delete", "Training", {}, id),
};

/* ═══════════════════════════════════════════════════════════
 * LOGIN HISTORY / MANUALS / MANUALS AUDIT
 * ═══════════════════════════════════════════════════════════ */
export const loginHistoryAPI = {
  list: async () => {
    const list = await apiRead("LoginHistory");
    const normalized = list.map((h) => ({
      ...h,
      id: safeString(h.id),
      timestamp: safeString(h.timestamp),
      userId: safeString(h.userId),
      userName: safeString(h.userName),
      username: safeString(h.username),
      userRole: safeString(h.userRole),
      action: safeString(h.action, "LOGIN"),
      browser: safeString(h.browser),
      os: safeString(h.os),
      userAgent: safeString(h.userAgent),
      ipAddress: safeString(h.ipAddress),
      success: safeBool(h.success) || h.success === undefined,
      reason: safeString(h.reason),
    }));
    return writeSheetCache("LoginHistory", normalized);
  },
  create: (h) =>
    apiCall("create", "LoginHistory", {
      timestamp: h.timestamp || new Date().toISOString(),
      userId: h.userId || "",
      userName: h.userName || "",
      username: h.username || "",
      userRole: h.userRole || "",
      action: h.action || "LOGIN",
      browser: h.browser || "",
      os: h.os || "",
      userAgent: h.userAgent || "",
      ipAddress: h.ipAddress || "",
      success: h.success !== false,
      reason: h.reason || "",
    }),
  remove: (id) => apiCall("delete", "LoginHistory", {}, id),
  clearAll: async () => {
    try {
      return await apiCall("clearAll", "LoginHistory", {});
    } catch {
      const items = await loginHistoryAPI.list();
      for (const item of items) {
        if (item.id) await loginHistoryAPI.remove(item.id).catch(() => {});
      }
      return { ok: true };
    }
  },
};

function unpackManualChaptersAndMeta(rawChapters) {
  const arr = safeArray(rawChapters);
  let meta = {};
  const cleanChapters = [];
  for (const item of arr) {
    if (item && typeof item === "object" && item.__manualMeta === true) {
      meta = { ...meta, ...(item.data || {}) };
    } else if (item && typeof item === "object") {
      cleanChapters.push(item);
    }
  }
  return { chapters: cleanChapters, meta };
}

function packManualChaptersWithMeta(m) {
  const rawChapters = safeArray(m?.chapters).filter(
    (c) => !(c && typeof c === "object" && c.__manualMeta === true)
  );
  const historyList = safeUpdateHistoryArray(m?.updateHistory).slice(0, 35);
  const metaData = {};
  if (historyList.length > 0) metaData.updateHistory = historyList;
  if (m?.lastUpdatedByUsername) metaData.lastUpdatedByUsername = safeString(m.lastUpdatedByUsername);
  if (m?.lastUpdatedSource) metaData.lastUpdatedSource = safeString(m.lastUpdatedSource);
  if (m?.lastUpdatedAt) metaData.lastUpdatedAt = safeString(m.lastUpdatedAt);
  if (Object.keys(metaData).length === 0) return JSON.stringify(rawChapters);
  const packed = JSON.stringify([...rawChapters, { __manualMeta: true, data: metaData }]);
  if (packed.length <= 45000) return packed;
  const trimmedPacked = JSON.stringify([
    ...rawChapters,
    { __manualMeta: true, data: { ...metaData, updateHistory: historyList.slice(0, 10) } },
  ]);
  return trimmedPacked.length <= 45000 ? trimmedPacked : JSON.stringify(rawChapters);
}

export const manualsAPI = {
  list: async () => {
    const list = await apiRead("Manuals");
    const normalized = list.map((m) => {
      const { chapters, meta } = unpackManualChaptersAndMeta(m.chapters);
      const directHist = safeUpdateHistoryArray(m.updateHistory);
      const metaHist = safeUpdateHistoryArray(meta.updateHistory);
      const updateHistory = directHist.length >= metaHist.length ? directHist : metaHist;
      return {
        ...m,
        id: safeString(m.id),
        code: safeString(m.code, ""),
        title_en: safeString(m.title_en, "Untitled"),
        title_ar: safeString(m.title_ar, ""),
        category: safeString(m.category, "Operations"),
        rev: safeString(m.rev, ""),
        effectiveDate: safeString(m.effectiveDate, ""),
        approval: safeString(m.approval, ""),
        status: safeString(m.status, "active"),
        pages: safeNumber(m.pages, 0),
        fileSize: safeString(m.fileSize, ""),
        pdfData: cleanUrl(m.pdfData || ""),
        pdfName: safeString(m.pdfName, ""),
        visibleTo: safeString(m.visibleTo, "all"),
        lastUpdated: safeString(m.lastUpdated || meta.lastUpdatedAt, ""),
        lastUpdatedAt: safeString(m.lastUpdatedAt || meta.lastUpdatedAt || m.lastUpdated, ""),
        lastUpdatedBy: safeString(m.lastUpdatedBy, ""),
        lastUpdatedById: safeString(m.lastUpdatedById, ""),
        lastUpdatedByUsername: safeString(m.lastUpdatedByUsername || meta.lastUpdatedByUsername, ""),
        lastUpdatedSource: safeString(m.lastUpdatedSource || meta.lastUpdatedSource, ""),
        summary: safeString(m.summary, ""),
        chapters,
        updateHistory,
      };
    });
    return writeSheetCache("Manuals", normalized);
  },
  create: (m) => {
    const safePdfUrl =
      typeof m.pdfData === "string" &&
      !m.pdfData.startsWith("data:") &&
      m.pdfData.length <= 45000
        ? m.pdfData
        : "";
    const historyList = safeUpdateHistoryArray(m.updateHistory).slice(0, 35);
    return apiCall("create", "Manuals", {
      code: m.code || "",
      title_en: m.title_en || "",
      title_ar: m.title_ar || "",
      category: m.category || "Operations",
      rev: m.rev || "",
      effectiveDate: m.effectiveDate || "",
      approval: m.approval || "",
      status: m.status || "active",
      pages: m.pages || 0,
      fileSize: m.fileSize || "",
      pdfData: safePdfUrl,
      pdfName: m.pdfName || "",
      visibleTo: m.visibleTo || "all",
      lastUpdated: m.lastUpdated || new Date().toISOString(),
      lastUpdatedAt: m.lastUpdatedAt || m.lastUpdated || new Date().toISOString(),
      lastUpdatedBy: m.lastUpdatedBy || "",
      lastUpdatedById: m.lastUpdatedById || "",
      lastUpdatedByUsername: m.lastUpdatedByUsername || "",
      lastUpdatedSource: m.lastUpdatedSource || "",
      summary: String(m.summary || "").slice(0, 20000),
      chapters: packManualChaptersWithMeta(m),
      updateHistory: historyList.length > 0 ? JSON.stringify(historyList).slice(0, 45000) : "[]",
    });
  },
  update: (id, m) => {
    const safePdfUrl =
      typeof m.pdfData === "string" &&
      !m.pdfData.startsWith("data:") &&
      m.pdfData.length <= 45000
        ? m.pdfData
        : "";
    const historyList = safeUpdateHistoryArray(m.updateHistory).slice(0, 35);
    return apiCall(
      "update",
      "Manuals",
      {
        code: m.code || "",
        title_en: m.title_en || "",
        title_ar: m.title_ar || "",
        category: m.category || "Operations",
        rev: m.rev || "",
        effectiveDate: m.effectiveDate || "",
        approval: m.approval || "",
        status: m.status || "active",
        pages: m.pages || 0,
        fileSize: m.fileSize || "",
        pdfData: safePdfUrl,
        pdfName: m.pdfName || "",
        visibleTo: m.visibleTo || "all",
        lastUpdated: m.lastUpdated || new Date().toISOString(),
        lastUpdatedAt: m.lastUpdatedAt || m.lastUpdated || new Date().toISOString(),
        lastUpdatedBy: m.lastUpdatedBy || "",
        lastUpdatedById: m.lastUpdatedById || "",
        lastUpdatedByUsername: m.lastUpdatedByUsername || "",
        lastUpdatedSource: m.lastUpdatedSource || "",
        summary: String(m.summary || "").slice(0, 20000),
        chapters: packManualChaptersWithMeta(m),
        updateHistory: historyList.length > 0 ? JSON.stringify(historyList).slice(0, 45000) : "[]",
      },
      id
    );
  },
  remove: (id) => apiCall("delete", "Manuals", {}, id),
};

export const manualAuditAPI = {
  list: async () => {
    const list = await apiRead("ManualsAuditLog");
    return list.map((l) => ({
      ...l,
      timestamp: safeString(l.timestamp),
      userId: safeString(l.userId),
      userName: safeString(l.userName),
      userRole: safeString(l.userRole),
      action: safeString(l.action),
      manualId: safeString(l.manualId),
      manualCode: safeString(l.manualCode),
      manualTitle: safeString(l.manualTitle),
      previousUpdate: safeString(l.previousUpdate),
      newUpdate: safeString(l.newUpdate),
      details: safeString(l.details, "{}"),
    }));
  },
  create: (log) => apiCall("logManualAudit", null, log),
  remove: (id) => apiCall("deleteManualAuditLog", null, {}, id),
  clearOld: async (beforeDate) =>
    apiCall("clearOldManualAuditLog", null, { beforeDate }),
};

/* ═══════════════════════════════════════════════════════════
 * ALERTS
 * ═══════════════════════════════════════════════════════════ */
export const alertsAPI = {
  listDismissed: async () => {
    const list = await apiRead("DismissedAlerts");
    return list.map((d) => ({
      id: safeString(d.id),
      alertKey: safeString(d.alertKey),
      dismissedBy: safeString(d.dismissedBy),
      dismissedAt: safeString(d.dismissedAt),
      reason: safeString(d.reason),
    }));
  },
  dismiss: (alertKey, userId, userName, reason = "") =>
    apiCall("dismissAlert", null, { alertKey, dismissedBy: userName, reason }),
  undismiss: (alertKey) => apiCall("undismissAlert", null, { alertKey }),
};

/* ═══════════════════════════════════════════════════════════
 * CAMO / MEL
 * ═══════════════════════════════════════════════════════════ */
const CAMO_META_KEYS = [
  "icaoCode",
  "manufacturer",
  "msn",
  "yearBuilt",
  "homeBase",
  "maxPax",
  "rangeNm",
  "mtowKg",
  "fuelCapacity",
  "cruiseSpeed",
  "operatorName",
  "arcExpiry",
  "radioLicenseExpiry",
  "updateHistory",
  "lastUpdatedAt",
  "lastUpdatedBy",
  "lastUpdatedByUsername",
  "lastUpdatedSource",
];

export const camoAPI = {
  list: async () => {
    const list = await apiRead("CAMO");
    const normalized = list.map((c) => {
      const { docs, meta } = extractMetaAndCleanAttachments(c.attachments, c.extraJson);
      const merged = { ...meta, ...c };
      return {
        ...merged,
        id: safeString(c.id),
        reg: safeString(c.reg).toUpperCase().trim(),
        type: safeString(c.type),
        icaoCode: safeString(merged.icaoCode).toUpperCase(),
        manufacturer: safeString(merged.manufacturer),
        msn: safeString(merged.msn || merged.serialNo),
        yearBuilt: safeString(merged.yearBuilt),
        homeBase: safeString(merged.homeBase).toUpperCase(),
        maxPax: merged.maxPax ? safeNumber(merged.maxPax, 0) : "",
        rangeNm: merged.rangeNm ? safeNumber(merged.rangeNm, 0) : "",
        mtowKg: merged.mtowKg ? safeNumber(merged.mtowKg, 0) : "",
        fuelCapacity: safeString(merged.fuelCapacity),
        cruiseSpeed: safeString(merged.cruiseSpeed),
        operatorName: safeString(merged.operatorName),
        arcExpiry: safeString(merged.arcExpiry),
        radioLicenseExpiry: safeString(merged.radioLicenseExpiry),
        tah: safeNumber(c.tah, 0),
        tac: safeNumber(c.tac, 0),
        engine1Hours: safeNumber(c.engine1Hours, 0),
        engine1Cycles: safeNumber(c.engine1Cycles, 0),
        engine2Hours: safeNumber(c.engine2Hours, 0),
        engine2Cycles: safeNumber(c.engine2Cycles, 0),
        apuHours: safeNumber(c.apuHours, 0),
        apuCycles: safeNumber(c.apuCycles, 0),
        llpHours: safeNumber(c.llpHours, 0),
        llpCycles: safeNumber(c.llpCycles, 0),
        adCompliance: safeArray(c.adCompliance),
        sbCompliance: safeArray(c.sbCompliance),
        damageList: safeArray(c.damageList),
        updateHistory: Array.isArray(merged.updateHistory) ? merged.updateHistory : [],
        lastUpdatedAt: safeString(merged.lastUpdatedAt),
        lastUpdatedBy: safeString(merged.lastUpdatedBy || c.updatedBy),
        lastUpdatedByUsername: safeString(merged.lastUpdatedByUsername),
        lastUpdatedSource: safeString(merged.lastUpdatedSource),
        attachments: docs,
        status: safeString(c.status, "AIRWORTHY"),
      };
    });
    return writeSheetCache("CAMO", normalized);
  },
  create: (c) => {
    const packedAtt = packExtraMetaIntoAttachments(c.attachments, c, CAMO_META_KEYS);
    return apiCall("create", "CAMO", {
      reg: c.reg || "",
      type: c.type || "",
      tah: c.tah || 0,
      tac: c.tac || 0,
      lastCheckDate: c.lastCheckDate || "",
      lastCheckType: c.lastCheckType || "",
      nextCheckDate: c.nextCheckDate || "",
      nextCheckType: c.nextCheckType || "",
      coaExpiry: c.coaExpiry || "",
      insuranceExpiry: c.insuranceExpiry || "",
      noiseCertExpiry: c.noiseCertExpiry || "",
      engine1Hours: c.engine1Hours || 0,
      engine1Cycles: c.engine1Cycles || 0,
      engine2Hours: c.engine2Hours || 0,
      engine2Cycles: c.engine2Cycles || 0,
      apuHours: c.apuHours || 0,
      apuCycles: c.apuCycles || 0,
      llpHours: c.llpHours || 0,
      llpCycles: c.llpCycles || 0,
      adCompliance: JSON.stringify(c.adCompliance || []),
      sbCompliance: JSON.stringify(c.sbCompliance || []),
      damageList: JSON.stringify(c.damageList || []),
      notes: c.notes || "",
      status: c.status || "AIRWORTHY",
      attachments: serializeAttachments(packedAtt),
      lastUpdated: new Date().toISOString(),
      updatedBy: c.updatedBy || c.lastUpdatedBy || "",
    });
  },
  update: (id, c) => {
    const prevList = readSheetCache("CAMO", []);
    const prevCamo = prevList.find((x) => String(x.id) === String(id));
    const mergedDraft = { ...(prevCamo || {}), ...c };
    const packedAtt = packExtraMetaIntoAttachments(
      c.attachments !== undefined ? c.attachments : prevCamo?.attachments,
      mergedDraft,
      CAMO_META_KEYS
    );
    return apiCall(
      "update",
      "CAMO",
      {
        reg: mergedDraft.reg || "",
        type: mergedDraft.type || "",
        tah: mergedDraft.tah || 0,
        tac: mergedDraft.tac || 0,
        lastCheckDate: mergedDraft.lastCheckDate || "",
        lastCheckType: mergedDraft.lastCheckType || "",
        nextCheckDate: mergedDraft.nextCheckDate || "",
        nextCheckType: mergedDraft.nextCheckType || "",
        coaExpiry: mergedDraft.coaExpiry || "",
        insuranceExpiry: mergedDraft.insuranceExpiry || "",
        noiseCertExpiry: mergedDraft.noiseCertExpiry || "",
        engine1Hours: mergedDraft.engine1Hours || 0,
        engine1Cycles: mergedDraft.engine1Cycles || 0,
        engine2Hours: mergedDraft.engine2Hours || 0,
        engine2Cycles: mergedDraft.engine2Cycles || 0,
        apuHours: mergedDraft.apuHours || 0,
        apuCycles: mergedDraft.apuCycles || 0,
        llpHours: mergedDraft.llpHours || 0,
        llpCycles: mergedDraft.llpCycles || 0,
        adCompliance: JSON.stringify(mergedDraft.adCompliance || []),
        sbCompliance: JSON.stringify(mergedDraft.sbCompliance || []),
        damageList: JSON.stringify(mergedDraft.damageList || []),
        notes: mergedDraft.notes || "",
        status: mergedDraft.status || "AIRWORTHY",
        attachments: serializeAttachments(packedAtt),
        lastUpdated: new Date().toISOString(),
        updatedBy: mergedDraft.updatedBy || mergedDraft.lastUpdatedBy || "",
      },
      id
    );
  },
  remove: (id) => apiCall("delete", "CAMO", {}, id),
};

export const melAPI = {
  list: async () => {
    const list = await apiRead("MEL");
    const normalized = list.map((m) => ({
      ...m,
      id: safeString(m.id),
      reg: safeString(m.reg).toUpperCase().trim(),
      status: safeString(m.status, "OPEN"),
      category: safeString(m.category, "C"),
      attachments: normalizeCamoAttachments(m.attachments),
    }));
    return writeSheetCache("MEL", normalized);
  },
  create: (m) =>
    apiCall("create", "MEL", {
      reg: m.reg || "",
      melRef: m.melRef || "",
      item: m.item || "",
      status: m.status || "OPEN",
      category: m.category || "C",
      openedDate: m.openedDate || "",
      dueDate: m.dueDate || "",
      closedDate: m.closedDate || "",
      restrictions: m.restrictions || "",
      remarks: m.remarks || "",
      deferredReason: m.deferredReason || "",
      reportedBy: m.reportedBy || "",
      closedBy: m.closedBy || "",
      attachments: serializeAttachments(m.attachments),
    }),
  update: (id, m) =>
    apiCall(
      "update",
      "MEL",
      {
        reg: m.reg || "",
        melRef: m.melRef || "",
        item: m.item || "",
        status: m.status || "OPEN",
        category: m.category || "C",
        openedDate: m.openedDate || "",
        dueDate: m.dueDate || "",
        closedDate: m.closedDate || "",
        restrictions: m.restrictions || "",
        remarks: m.remarks || "",
        deferredReason: m.deferredReason || "",
        reportedBy: m.reportedBy || "",
        closedBy: m.closedBy || "",
        attachments: serializeAttachments(m.attachments),
      },
      id
    ),
  remove: (id) => apiCall("delete", "MEL", {}, id),
};

/* ═══════════════════════════════════════════════════════════
 * PERMITS
 * ═══════════════════════════════════════════════════════════ */
const PERMIT_TEMPLATES_CATALOG_KEY = "permit_templates_catalog_v2";
const PERMIT_TPLS_EXTRA_KEYS = [
  "templateId",
  "countries",
  "showInContextMenu",
  "createdAt",
  "updatedAt",
];

function normalizePermitTemplateRecord(t = {}) {
  const { docs, meta } = extractMetaAndCleanAttachments(t.attachments, t.extraJson);
  const merged = { ...meta, ...t };
  const rawCountries = Array.isArray(merged.countries)
    ? merged.countries
    : safeArray(merged.countries);
  const countryStr = safeString(merged.country).trim();
  const countries =
    rawCountries.length > 0
      ? rawCountries.map((c) => String(c || "").trim()).filter(Boolean)
      : countryStr
      ? countryStr
          .split(/[,،/|]+/)
          .map((c) => c.trim())
          .filter(Boolean)
      : [];

  return {
    ...merged,
    id: safeString(merged.templateId || merged.id),
    _sheetRowId: safeString(t.id),
    country: countryStr || countries.join(", "),
    countries,
    name: safeString(merged.name),
    permitType: safeString(merged.permitType, "OVERFLIGHT") || "OVERFLIGHT",
    showInContextMenu:
      merged.showInContextMenu !== false && merged.showInContextMenu !== "false",
    fields: safeArray(merged.fields),
    flightFields: safeArray(merged.flightFields),
    attachments: docs.length > 0 ? docs : normalizeCamoAttachments(t.attachments),
    notes: safeString(merged.notes),
    createdAt: safeString(merged.createdAt),
    updatedAt: safeString(merged.updatedAt),
  };
}

function serializePermitTemplateForSheet(t = {}) {
  const countries = Array.isArray(t.countries)
    ? t.countries.map((c) => String(c || "").trim()).filter(Boolean)
    : safeArray(t.countries);
  const packedAtts = packExtraMetaIntoAttachments(
    t.attachments,
    {
      templateId: safeString(t.id || t.templateId),
      countries,
      showInContextMenu: t.showInContextMenu !== false,
      createdAt: t.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
    PERMIT_TPLS_EXTRA_KEYS
  );
  return {
    templateId: safeString(t.id || t.templateId),
    country: t.country || countries.join(", ") || "",
    countries: JSON.stringify(countries),
    name: t.name || "",
    permitType: t.permitType || "OVERFLIGHT",
    showInContextMenu: t.showInContextMenu !== false,
    fields: typeof t.fields === "string" ? t.fields : JSON.stringify(t.fields || []),
    flightFields:
      typeof t.flightFields === "string"
        ? t.flightFields
        : JSON.stringify(t.flightFields || []),
    attachments: serializeAttachments(packedAtts),
    notes: t.notes || "",
    updatedAt: new Date().toISOString(),
  };
}

function mergePermitTemplatesLists(primaryList = [], secondaryList = []) {
  const map = new Map();
  const addItem = (item) => {
    if (!item) return;
    const norm = normalizePermitTemplateRecord(item);
    const key =
      norm.id ||
      `${String(norm.name || "").toLowerCase()}::${String(norm.country || "").toLowerCase()}`;
    if (!key) return;
    const prev = map.get(key);
    if (!prev) {
      map.set(key, norm);
      return;
    }
    const prevTs = Date.parse(prev.updatedAt || "") || 0;
    const curTs = Date.parse(norm.updatedAt || "") || 0;
    const newer = curTs >= prevTs ? norm : prev;
    const older = curTs >= prevTs ? prev : norm;
    map.set(key, {
      ...older,
      ...newer,
      id: newer.id || older.id,
      _sheetRowId: newer._sheetRowId || older._sheetRowId || newer.id || older.id,
      countries:
        Array.isArray(newer.countries) && newer.countries.length > 0
          ? newer.countries
          : older.countries,
      fields:
        Array.isArray(newer.fields) && newer.fields.length > 0
          ? newer.fields
          : older.fields,
      flightFields:
        Array.isArray(newer.flightFields) && newer.flightFields.length > 0
          ? newer.flightFields
          : older.flightFields,
      attachments:
        Array.isArray(newer.attachments) && newer.attachments.length > 0
          ? newer.attachments
          : older.attachments,
    });
  };
  (secondaryList || []).forEach(addItem);
  (primaryList || []).forEach(addItem);
  return Array.from(map.values());
}

function preserveAttachmentsForChunkedSnapshot(val) {
  const norm = normalizeAttachmentsRaw(val);
  if (!Array.isArray(norm)) return [];
  return norm.map((item) => {
    if (!item || typeof item !== "object" || item.__aeroMeta === true) return item;
    const copy = { ...item };
    if (!copy.url && copy.fileUrl) copy.url = copy.fileUrl;
    if (
      typeof copy.url === "string" &&
      copy.url.startsWith("data:") &&
      copy.url.length > 350000
    ) {
      if (copy.viewUrl && !copy.viewUrl.startsWith("data:")) {
        copy.url = toDirectDriveUrl(copy.viewUrl);
      } else if (copy.fileId) {
        copy.url = `https://drive.google.com/uc?export=download&confirm=t&id=${copy.fileId}`;
      } else {
        copy.url = copy.isHtml ? "" : "[Data URL - Local Only]";
      }
    }
    return copy;
  });
}

export async function syncPermitTemplatesCatalogSnapshot(list) {
  const clean = (Array.isArray(list) ? list : []).map((t) => ({
    ...normalizePermitTemplateRecord(t),
    attachments: preserveAttachmentsForChunkedSnapshot(t.attachments),
  }));
  writeSheetCache("PermitTemplates", clean);
  try {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(
        "aeroops.permit_templates_cache_v1",
        JSON.stringify(clean)
      );
      window.dispatchEvent(
        new CustomEvent("aeroops:permit-templates-updated", { detail: clean })
      );
    }
  } catch {}
  try {
    await appConfigAPI.set(PERMIT_TEMPLATES_CATALOG_KEY, clean);
  } catch {}
  return clean;
}

export const permitTemplatesAPI = {
  list: async () => {
    const [sheetRows, cfgSnapshot] = await Promise.all([
      apiRead("PermitTemplates").catch(() => null),
      appConfigAPI.get(PERMIT_TEMPLATES_CATALOG_KEY).catch(() => null),
    ]);

    const normalizedSheet = Array.isArray(sheetRows)
      ? sheetRows.map((t) => normalizePermitTemplateRecord(t))
      : [];
    const normalizedCfg = Array.isArray(cfgSnapshot)
      ? cfgSnapshot.map((t) => normalizePermitTemplateRecord(t))
      : [];

    let localCached = [];
    try {
      const raw =
        typeof window !== "undefined"
          ? window.localStorage.getItem("aeroops.permit_templates_cache_v1")
          : null;
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          localCached = parsed.map((t) => normalizePermitTemplateRecord(t));
        }
      }
    } catch {}

    const remoteMerged = mergePermitTemplatesLists(normalizedCfg, normalizedSheet);
    if (remoteMerged.length > 0) {
      const remoteKeys = new Set(remoteMerged.map((t) => String(t.id || t.name)));
      const localUnsynced = localCached.filter(
        (lt) => !remoteKeys.has(String(lt.id || lt.name))
      );
      const finalMerged =
        localUnsynced.length > 0
          ? mergePermitTemplatesLists(remoteMerged, localUnsynced)
          : remoteMerged;
      writeSheetCache("PermitTemplates", finalMerged);
      try {
        if (typeof window !== "undefined") {
          window.localStorage.setItem(
            "aeroops.permit_templates_cache_v1",
            JSON.stringify(finalMerged)
          );
        }
      } catch {}
      if (localUnsynced.length > 0) {
        syncPermitTemplatesCatalogSnapshot(finalMerged).catch(() => {});
      }
      return finalMerged;
    }

    if (localCached.length > 0) {
      syncPermitTemplatesCatalogSnapshot(localCached).catch(() => {});
      return localCached;
    }

    return readSheetCache("PermitTemplates", []);
  },
  create: async (t) => {
    const templateId =
      safeString(t.id || t.templateId) ||
      `ptpl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const nowIso = new Date().toISOString();
    const record = normalizePermitTemplateRecord({
      ...t,
      id: templateId,
      templateId,
      createdAt: t.createdAt || nowIso,
      updatedAt: nowIso,
    });

    let created = null;
    try {
      created = await apiCall(
        "create",
        "PermitTemplates",
        serializePermitTemplateForSheet(record)
      );
    } catch (e) {
      console.warn("PermitTemplates sheet create fallback:", e?.message || e);
    }

    const finalId = safeString(created?.id || templateId);
    const savedRecord = {
      ...record,
      id: record.id || finalId,
      _sheetRowId: safeString(created?.id || record._sheetRowId || finalId),
    };

    const current = readSheetCache("PermitTemplates", []);
    const nextList = mergePermitTemplatesLists([savedRecord], current);
    await syncPermitTemplatesCatalogSnapshot(nextList);
    return { ...(created || {}), id: savedRecord.id };
  },
  update: async (id, t) => {
    const cleanId = safeString(id || t.id);
    const current = readSheetCache("PermitTemplates", []);
    const existing = current.find(
      (x) => String(x.id) === cleanId || String(x._sheetRowId) === cleanId
    );
    const sheetRowId = existing?._sheetRowId || cleanId;
    const updatedRecord = normalizePermitTemplateRecord({
      ...(existing || {}),
      ...t,
      id: cleanId,
      templateId: cleanId,
      _sheetRowId: sheetRowId,
      updatedAt: new Date().toISOString(),
    });

    let res = null;
    try {
      res = await apiCall(
        "update",
        "PermitTemplates",
        serializePermitTemplateForSheet(updatedRecord),
        sheetRowId
      );
    } catch (e) {
      console.warn("PermitTemplates sheet update fallback:", e?.message || e);
    }

    const nextList = mergePermitTemplatesLists([updatedRecord], current);
    await syncPermitTemplatesCatalogSnapshot(nextList);
    return res || { id: cleanId };
  },
  remove: async (id) => {
    const cleanId = safeString(id);
    const current = readSheetCache("PermitTemplates", []);
    const existing = current.find(
      (x) => String(x.id) === cleanId || String(x._sheetRowId) === cleanId
    );
    const sheetRowId = existing?._sheetRowId || cleanId;
    try {
      await apiCall("delete", "PermitTemplates", {}, sheetRowId);
    } catch {}
    const nextList = current.filter(
      (x) => String(x.id) !== cleanId && String(x._sheetRowId) !== cleanId
    );
    await syncPermitTemplatesCatalogSnapshot(nextList);
    return { ok: true };
  },
};

export const flightPermitsAPI = {
  list: async () => {
    const list = await apiRead("FlightPermits");
    return list.map((p) => ({
      ...p,
      customFields: safeObject(p.customFields) || {},
      attachments: normalizeCamoAttachments(p.attachments),
      status: safeString(p.status, "DRAFT"),
    }));
  },
  listByFlight: async (flightId) => {
    const all = await flightPermitsAPI.list();
    return all.filter((p) => String(p.flightId) === String(flightId));
  },
  create: (p) =>
    apiCall("create", "FlightPermits", {
      flightId: p.flightId || "",
      country: p.country || "",
      permitType: p.permitType || "",
      permitNo: p.permitNo || "",
      issuedDate: p.issuedDate || "",
      expiryDate: p.expiryDate || "",
      issuedBy: p.issuedBy || "",
      customFields: JSON.stringify(p.customFields || {}),
      attachments: serializeAttachments(p.attachments),
      status: p.status || "DRAFT",
      notes: p.notes || "",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      updatedBy: p.updatedBy || "",
    }),
  update: (id, p) =>
    apiCall(
      "update",
      "FlightPermits",
      {
        flightId: p.flightId || "",
        country: p.country || "",
        permitType: p.permitType || "",
        permitNo: p.permitNo || "",
        issuedDate: p.issuedDate || "",
        expiryDate: p.expiryDate || "",
        issuedBy: p.issuedBy || "",
        customFields: JSON.stringify(p.customFields || {}),
        attachments: serializeAttachments(p.attachments),
        status: p.status || "DRAFT",
        notes: p.notes || "",
        updatedAt: new Date().toISOString(),
        updatedBy: p.updatedBy || "",
      },
      id
    ),
  remove: (id) => apiCall("delete", "FlightPermits", {}, id),
};

/* ═══════════════════════════════════════════════════════════
 * CATERING (Templates, Orders, & Pre-Stored Items Catalog)
 * ═══════════════════════════════════════════════════════════ */
let _cateringItemsSheetAvailable = null;

function normalizeCateringItemRecord(item = {}) {
  const nameAr = safeString(item.nameAr).trim();
  const nameEn = safeString(item.nameEn).trim();
  const fallbackName = safeString(item.name || item.item).trim();
  return {
    id: safeString(item.id || item.itemId),
    code: safeString(item.code || item.itemCode),
    nameAr: nameAr || (!nameEn ? fallbackName : ""),
    nameEn,
    category: safeString(item.category, "HOT_MEAL") || "HOT_MEAL",
    unit: safeString(item.unit, "وجبة / Meal") || "وجبة / Meal",
    defaultQty: safeString(item.defaultQty, "1 per pax") || "1 per pax",
    notes: safeString(item.notes),
    active: safeActiveBool(item.active),
    createdAt: safeString(item.createdAt),
    updatedAt: safeString(item.updatedAt),
  };
}

function serializeCateringItemForSheet(item) {
  const norm = normalizeCateringItemRecord(item);
  return {
    itemId: norm.id,
    code: norm.code,
    nameAr: norm.nameAr,
    nameEn: norm.nameEn,
    category: norm.category,
    unit: norm.unit,
    defaultQty: norm.defaultQty,
    notes: norm.notes,
    active: Boolean(norm.active),
    createdAt: norm.createdAt || new Date().toISOString(),
    updatedAt: norm.updatedAt || new Date().toISOString(),
  };
}

async function persistCateringItemsFallback(cleanList) {
  try {
    await appConfigAPI.set("catering_items_v1", cleanList);
    return { ok: true, via: "AppConfig" };
  } catch {}

  const currentSettings = (await settingsAPI.get().catch(() => null)) || {};
  const prevTabPrefs =
    currentSettings.tabPreferences &&
    typeof currentSettings.tabPreferences === "object"
      ? currentSettings.tabPreferences
      : {};
  await settingsAPI.save({
    tabPreferences: {
      ...prevTabPrefs,
      __cateringItems: cleanList,
    },
  });
  return { ok: true, via: "Settings" };
}

export const cateringItemsAPI = {
  list: async () => {
    if (_cateringItemsSheetAvailable !== false) {
      try {
        const rows = await apiRead("CateringItems");
        _cateringItemsSheetAvailable = true;
        const normalized = (rows || [])
          .map((r) =>
            normalizeCateringItemRecord({
              ...r,
              id: safeString(r.itemId || r.id),
              _sheetRowId: safeString(r.id),
            })
          )
          .filter((x) => x.id && (x.nameAr || x.nameEn));
        if (normalized.length > 0) {
          return writeSheetCache("CateringItems", normalized);
        }
      } catch {
        _cateringItemsSheetAvailable = false;
      }
    }

    try {
      const cfgList = await appConfigAPI.get("catering_items_v1");
      if (Array.isArray(cfgList)) {
        const normalized = cfgList
          .map((it) => normalizeCateringItemRecord(it))
          .filter((x) => x.id && (x.nameAr || x.nameEn));
        return writeSheetCache("CateringItems", normalized);
      }
    } catch {}

    try {
      const s = await settingsAPI.get();
      const sList = s?.tabPreferences?.__cateringItems;
      if (Array.isArray(sList)) {
        const normalized = sList
          .map((it) => normalizeCateringItemRecord(it))
          .filter((x) => x.id && (x.nameAr || x.nameEn));
        return writeSheetCache("CateringItems", normalized);
      }
    } catch {}

    return readSheetCache("CateringItems", null);
  },

  saveAll: async (itemsList = []) => {
    const cleanList = (Array.isArray(itemsList) ? itemsList : [])
      .map((it) => normalizeCateringItemRecord(it))
      .filter((x) => x.id && (x.nameAr || x.nameEn));

    writeSheetCache("CateringItems", cleanList);

    if (_cateringItemsSheetAvailable !== false) {
      try {
        const existingRows = await apiRead("CateringItems");
        _cateringItemsSheetAvailable = true;
        const rowByItemId = new Map();
        (existingRows || []).forEach((r) => {
          const key = safeString(r.itemId || r.id);
          if (key) rowByItemId.set(key, r);
        });

        const nextIds = new Set(cleanList.map((it) => it.id));
        for (const it of cleanList) {
          const rowPayload = serializeCateringItemForSheet(it);
          const match = rowByItemId.get(it.id);
          if (match && match.id) {
            await apiCall("update", "CateringItems", rowPayload, match.id);
          } else {
            await apiCall("create", "CateringItems", rowPayload);
          }
        }
        for (const [itId, row] of rowByItemId.entries()) {
          if (!nextIds.has(itId) && row?.id) {
            await apiCall("delete", "CateringItems", {}, row.id).catch(() => {});
          }
        }
        return { ok: true, via: "CateringItems", items: cleanList };
      } catch {
        _cateringItemsSheetAvailable = false;
      }
    }

    await persistCateringItemsFallback(cleanList);
    return { ok: true, via: "Fallback", items: cleanList };
  },

  create: async (item) => {
    const nowIso = new Date().toISOString();
    const norm = normalizeCateringItemRecord({
      ...item,
      id:
        safeString(item?.id) ||
        `cat_item_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      createdAt: item?.createdAt || nowIso,
      updatedAt: nowIso,
    });
    const current = readSheetCache("CateringItems", []) || [];
    const nextList = [
      ...current.filter((x) => String(x.id) !== String(norm.id)),
      norm,
    ];
    await cateringItemsAPI.saveAll(nextList);
    return norm;
  },

  update: async (id, patch) => {
    const current = readSheetCache("CateringItems", []) || [];
    const existing = current.find((x) => String(x.id) === String(id)) || {};
    const updated = normalizeCateringItemRecord({
      ...existing,
      ...patch,
      id: safeString(id),
      updatedAt: new Date().toISOString(),
    });
    const nextList = current.some((x) => String(x.id) === String(id))
      ? current.map((x) => (String(x.id) === String(id) ? updated : x))
      : [...current, updated];
    await cateringItemsAPI.saveAll(nextList);
    return updated;
  },

  remove: async (id) => {
    const current = readSheetCache("CateringItems", []) || [];
    const nextList = current.filter((x) => String(x.id) !== String(id));
    await cateringItemsAPI.saveAll(nextList);
    return { ok: true };
  },
};

export const cateringTemplatesAPI = {
  list: async () => {
    const list = await apiRead("CateringTemplates");
    const normalized = list.map((t) => ({
      ...t,
      id: safeString(t.id),
      items: normalizeMenuItems(t.items),
      mealType: safeString(t.mealType, "LUNCH"),
    }));
    return writeSheetCache("CateringTemplates", normalized);
  },
  create: async (t) => {
    const res = await apiCall("create", "CateringTemplates", {
      name: t.name || "",
      mealType: t.mealType || "LUNCH",
      items: JSON.stringify(t.items || []),
      notes: t.notes || "",
    });
    const created = {
      ...t,
      id: safeString(res?.id || t.id || `tpl_${Date.now()}`),
      items: normalizeMenuItems(t.items),
      mealType: safeString(t.mealType, "LUNCH"),
    };
    const cached = readSheetCache("CateringTemplates", []);
    writeSheetCache("CateringTemplates", [
      ...cached.filter((x) => String(x.id) !== String(created.id)),
      created,
    ]);
    return { ...(res || {}), id: created.id };
  },
  update: async (id, t) => {
    const res = await apiCall(
      "update",
      "CateringTemplates",
      {
        name: t.name || "",
        mealType: t.mealType || "LUNCH",
        items: JSON.stringify(t.items || []),
        notes: t.notes || "",
      },
      id
    );
    const cached = readSheetCache("CateringTemplates", []);
    const updated = {
      ...t,
      id: safeString(id),
      items: normalizeMenuItems(t.items),
      mealType: safeString(t.mealType, "LUNCH"),
    };
    writeSheetCache(
      "CateringTemplates",
      cached.some((x) => String(x.id) === String(id))
        ? cached.map((x) => (String(x.id) === String(id) ? updated : x))
        : [...cached, updated]
    );
    return res;
  },
  remove: async (id) => {
    const res = await apiCall("delete", "CateringTemplates", {}, id);
    const cached = readSheetCache("CateringTemplates", []);
    writeSheetCache(
      "CateringTemplates",
      cached.filter((x) => String(x.id) !== String(id))
    );
    return res;
  },
};

export const cateringOrdersAPI = {
  list: async () => {
    const list = await apiRead("CateringOrders");
    const normalized = list.map((o) => ({
      ...o,
      id: safeString(o.id),
      items: normalizeMenuItems(o.items),
      attachments: normalizeCamoAttachments(o.attachments),
      paxCount: safeNumber(o.paxCount, 0),
      crewCount: safeNumber(o.crewCount, 0),
      status: safeString(o.status, "PENDING"),
    }));
    return writeSheetCache("CateringOrders", normalized);
  },
  create: async (o) => {
    const res = await apiCall("create", "CateringOrders", {
      flightId: o.flightId || "",
      flightNo: o.flightNo || "",
      date: o.date || "",
      templateId: o.templateId || "",
      templateName: o.templateName || "",
      mealType: o.mealType || "LUNCH",
      paxCount: o.paxCount || 0,
      crewCount: o.crewCount || 0,
      items: JSON.stringify(o.items || []),
      specialMeals: o.specialMeals || "",
      status: o.status || "PENDING",
      notes: o.notes || "",
      attachments: serializeAttachments(o.attachments),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      updatedBy: o.updatedBy || "",
    });
    const created = {
      ...o,
      id: safeString(res?.id || o.id || `ord_${Date.now()}`),
      items: normalizeMenuItems(o.items),
      attachments: normalizeCamoAttachments(o.attachments),
      paxCount: safeNumber(o.paxCount, 0),
      crewCount: safeNumber(o.crewCount, 0),
      status: safeString(o.status, "PENDING"),
    };
    const cached = readSheetCache("CateringOrders", []);
    writeSheetCache("CateringOrders", [
      ...cached.filter((x) => String(x.id) !== String(created.id)),
      created,
    ]);
    return { ...(res || {}), id: created.id };
  },
  update: async (id, o) => {
    const res = await apiCall(
      "update",
      "CateringOrders",
      {
        flightId: o.flightId || "",
        flightNo: o.flightNo || "",
        date: o.date || "",
        templateId: o.templateId || "",
        templateName: o.templateName || "",
        mealType: o.mealType || "LUNCH",
        paxCount: o.paxCount || 0,
        crewCount: o.crewCount || 0,
        items: JSON.stringify(o.items || []),
        specialMeals: o.specialMeals || "",
        status: o.status || "PENDING",
        notes: o.notes || "",
        attachments: serializeAttachments(o.attachments),
        updatedAt: new Date().toISOString(),
        updatedBy: o.updatedBy || "",
      },
      id
    );
    const cached = readSheetCache("CateringOrders", []);
    const updated = {
      ...o,
      id: safeString(id),
      items: normalizeMenuItems(o.items),
      attachments: normalizeCamoAttachments(o.attachments),
      paxCount: safeNumber(o.paxCount, 0),
      crewCount: safeNumber(o.crewCount, 0),
      status: safeString(o.status, "PENDING"),
    };
    writeSheetCache(
      "CateringOrders",
      cached.some((x) => String(x.id) === String(id))
        ? cached.map((x) => (String(x.id) === String(id) ? updated : x))
        : [...cached, updated]
    );
    return res;
  },
  remove: async (id) => {
    const res = await apiCall("delete", "CateringOrders", {}, id);
    const cached = readSheetCache("CateringOrders", []);
    writeSheetCache(
      "CateringOrders",
      cached.filter((x) => String(x.id) !== String(id))
    );
    return res;
  },
};

/* ═══════════════════════════════════════════════════════════
 * FILES — Upload to Google Drive via Apps Script
 * ═══════════════════════════════════════════════════════════ */
export async function uploadFile(file, folder = "general") {
  if (!file) throw new Error("لم يتم اختيار ملف");
  if (file.size === 0) throw new Error("الملف فارغ");
  if (file.size > 25 * 1024 * 1024) throw new Error("حجم الملف يتجاوز 25 MB");

  const base64 = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (!result || typeof result !== "string")
        return reject(new Error("FileReader result invalid"));
      const parts = result.split(",");
      if (parts.length < 2 || !parts[1])
        return reject(new Error("Cannot extract base64"));
      resolve(parts[1]);
    };
    reader.onerror = () => reject(new Error("FileReader failed"));
    reader.readAsDataURL(file);
  });

  const result = await postAppsScriptPayload({
    action: "upload",
    fileName: file.name || "file",
    mimeType: file.type || "application/octet-stream",
    base64,
    folder,
  });

  if (!result || !result.ok) {
    throw new Error(result?.error || "فشل رفع الملف إلى Google Drive");
  }

  const rawData = result.data || {};
  const fileId =
    rawData.fileId ||
    rawData.id ||
    extractDriveFileId(rawData.fileUrl || rawData.url || rawData.viewUrl || "");
  const fileUrl =
    rawData.fileUrl ||
    rawData.url ||
    (fileId ? `https://drive.google.com/uc?export=download&confirm=t&id=${fileId}` : "");
  const viewUrl =
    rawData.viewUrl ||
    (fileId ? `https://drive.google.com/file/d/${fileId}/view` : fileUrl);

  return {
    ...rawData,
    fileId: fileId || "",
    fileName: rawData.fileName || rawData.name || file.name,
    fileUrl,
    viewUrl,
    imageUrl: fileId ? `/api/drive-file/${fileId}` : rawData.imageUrl || fileUrl,
    proxyUrl: fileId ? `/api/drive-file/${fileId}` : fileUrl,
    filePath: rawData.filePath || rawData.path || fileId || "",
    mimeType: rawData.mimeType || file.type || "application/octet-stream",
    size: rawData.size || file.size || 0,
  };
}

export async function deleteFile(filePath) {
  if (!filePath) return { ok: true };
  return apiCall("deleteFile", null, { filePath });
}

/* ═══════════════════════════════════════════════════════════
 * CENTRAL AVIATION DEPARTMENTS & DOCUMENTS DASHBOARD
 * Google Drive file storage + Google Sheets multi-tier persistence
 * ═══════════════════════════════════════════════════════════ */
export const DEFAULT_AVIATION_DEPARTMENTS = [
  {
    id: "flight_ops",
    nameAr: "عمليات الطيران (Flight Operations)",
    nameEn: "Flight Operations",
    icon: "Plane",
    color: "#0284c7",
    headName: "Captain Ahmed Mansoor (Chief Pilot)",
    headEmail: "ops@aeroops.aero",
    roles: ["CPT", "FO", "FE", "TRE", "TRI"],
    allowedUserRoles: ["superAdmin", "dispatcher", "captain"],
    description: "طياري الخطوط، طاقم قمرة القيادة، مدربي الطيران، ورخص الطيران ATPL/CPL والشهادات الطبية",
  },
  {
    id: "cabin_crew",
    nameAr: "الضيافة الجوية (In-Flight Services)",
    nameEn: "Cabin Crew & In-Flight Services",
    icon: "Users",
    color: "#ec4899",
    headName: "Sarah Al-Ghamdi (In-Flight Manager)",
    headEmail: "cabin@aeroops.aero",
    roles: ["CC", "SCC", "PURSER", "FA"],
    allowedUserRoles: ["superAdmin", "dispatcher", "cabinCrewManager"],
    description: "طواقم الضيافة الجوية، شهادات السلامة، التدريب الأمني، وشهادات اللياقة",
  },
  {
    id: "dispatch",
    nameAr: "الترحيل الجوي والعمليات الأرضية (Dispatch & Ground Ops)",
    nameEn: "Flight Dispatch & Ground Operations",
    icon: "Compass",
    color: "#f59e0b",
    headName: "Khaled Al-Otaibi (Operations Controller)",
    headEmail: "dispatch@aeroops.aero",
    roles: ["DISP", "OPS", "OCC"],
    allowedUserRoles: ["superAdmin", "dispatcher"],
    description: "مرحلي الطيران، مراقبو العمليات، وتصاريح الطيران والعبور والتصاريح الأمنية",
  },
  {
    id: "camo_eng",
    nameAr: "الصيانة وصلاحية الطيران (CAMO & Maintenance)",
    nameEn: "CAMO & Engineering",
    icon: "Wrench",
    color: "#8b5cf6",
    headName: "Eng. Tariq Al-Najjar (CAMO Postholder)",
    headEmail: "camo@aeroops.aero",
    roles: ["ENG", "CAMO", "TECH", "MECH"],
    allowedUserRoles: ["superAdmin", "camo", "dispatcher"],
    description: "مهندسي وفنيي الطيران، رخص صيانة الطائرات EASA/FAA/GACA، وشهادات الصلاحية",
  },
  {
    id: "safety_quality",
    nameAr: "الجودة والسلامة والامتثال (Safety & Compliance)",
    nameEn: "Safety, Security & Quality Compliance",
    icon: "ShieldCheck",
    color: "#10b981",
    headName: "Dr. Faisal Al-Harbi (Quality & Safety Director)",
    headEmail: "safety@aeroops.aero",
    roles: ["SAFETY", "QUALITY", "AUDITOR", "SMS"],
    allowedUserRoles: ["superAdmin", "dispatcher"],
    description: "سجلات التدقيق، تراخيص المشغل الجوي AOC، تصاريح سلطات الطيران المدني وإدارة السلامة SMS",
  },
  {
    id: "hr_admin",
    nameAr: "الموارد البشرية والإدارة (HR & Administration)",
    nameEn: "Human Resources & Administration",
    icon: "Building2",
    color: "#64748b",
    headName: "Mona Al-Saleh (HR Director)",
    headEmail: "hr@aeroops.aero",
    roles: ["HR", "ADMIN", "LEGAL", "FINANCE"],
    allowedUserRoles: ["superAdmin"],
    description: "عقود التوظيف، الإقامات، التأمينات الطبية، الجوازات، والبطاقات الأمنية للموظفين",
  },
  {
    id: "catering_logistics",
    nameAr: "التموين والإمداد اللوجستي (Catering & Logistics)",
    nameEn: "Catering & Logistics",
    icon: "UtensilsCrossed",
    color: "#06b6d4",
    headName: "Zaid Al-Dossari (Catering Supervisor)",
    headEmail: "catering@aeroops.aero",
    roles: ["CATERING", "LOGISTICS", "STORE"],
    allowedUserRoles: ["superAdmin", "dispatcher"],
    description: "شهادات صحة الغذاء، تصاريح الدخول لساحة المطار، والاتفاقيات مع مزودي التموين",
  },
];

const STORAGE_KEY_DOCUMENTS = "aeroops.documents_v1";
const STORAGE_KEY_DOC_DEPTS = "aeroops.doc_departments_v1";

export const documentDepartmentsAPI = {
  list: async () => {
    try {
      const sheetData = await apiRead("DocumentDepartments").catch(() => null);
      if (Array.isArray(sheetData) && sheetData.length > 0) {
        const normalized = sheetData.map((d) => ({
          ...d,
          id: safeString(d.id),
          nameAr: safeString(d.nameAr, d.name),
          nameEn: safeString(d.nameEn, d.name),
          icon: safeString(d.icon, "Building2"),
          color: safeString(d.color, "#0284c7"),
          headName: safeString(d.headName),
          headEmail: safeString(d.headEmail),
          roles: safeArray(d.roles),
          allowedUserRoles: safeArray(d.allowedUserRoles),
          description: safeString(d.description),
        }));
        writeSheetCache("DocumentDepartments", normalized);
        return normalized;
      }
    } catch {}

    const cached = readSheetCache("DocumentDepartments", null);
    if (Array.isArray(cached) && cached.length > 0) return cached;

    try {
      const saved = localStorage.getItem(STORAGE_KEY_DOC_DEPTS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}

    return DEFAULT_AVIATION_DEPARTMENTS;
  },

  saveAll: async (departments) => {
    const safe = Array.isArray(departments) ? departments : [];
    try {
      localStorage.setItem(STORAGE_KEY_DOC_DEPTS, JSON.stringify(safe));
    } catch {}
    writeSheetCache("DocumentDepartments", safe);
    try {
      await apiCall("saveAll", "DocumentDepartments", { data: safe });
    } catch {}
    return safe;
  },

  create: async (dept) => {
    const list = await documentDepartmentsAPI.list();
    const id = dept.id || `dept_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const newDept = { ...dept, id };
    const nextList = [...list, newDept];
    await documentDepartmentsAPI.saveAll(nextList);
    return newDept;
  },

  update: async (id, patch) => {
    const list = await documentDepartmentsAPI.list();
    const nextList = list.map((d) =>
      String(d.id) === String(id) ? { ...d, ...patch } : d
    );
    await documentDepartmentsAPI.saveAll(nextList);
    return nextList.find((d) => String(d.id) === String(id));
  },

  remove: async (id) => {
    const list = await documentDepartmentsAPI.list();
    const nextList = list.filter((d) => String(d.id) !== String(id));
    await documentDepartmentsAPI.saveAll(nextList);
    return { ok: true };
  },
};

export const documentsAPI = {
  list: async () => {
    let rawDocs = null;
    try {
      rawDocs = await apiRead("Documents").catch(() => null);
    } catch {}

    if (!Array.isArray(rawDocs) || rawDocs.length === 0) {
      const cached = readSheetCache("Documents", null);
      if (Array.isArray(cached) && cached.length > 0) {
        rawDocs = cached;
      } else {
        try {
          const saved = localStorage.getItem(STORAGE_KEY_DOCUMENTS);
          if (saved) {
            const parsed = JSON.parse(saved);
            if (Array.isArray(parsed)) rawDocs = parsed;
          }
        } catch {}
      }
    }

    // Auto-seed: If documents list is empty, aggregate any existing crew licenses/medicals/passports
    if (!Array.isArray(rawDocs) || rawDocs.length === 0) {
      const crewList = readSheetCache("Crew", []);
      const usersList = readSheetCache("Users", []);
      const seeded = [];

      crewList.forEach((c) => {
        const personId = String(c.id || "");
        const personName = String(c.fullName || "").trim();
        const personRole = String(c.role || "").toUpperCase();
        const personEmail = String(c.email || "").trim();
        const isPilot = ["CPT", "FO", "FE", "TRE", "TRI"].includes(personRole);
        const deptId = isPilot ? "flight_ops" : "cabin_crew";
        const deptName = isPilot ? "عمليات الطيران" : "الضيافة الجوية";

        if (c.licenseNo || c.licenseExpiry) {
          seeded.push({
            id: `doc_lic_${personId}`,
            title: isPilot ? "رخصة طيار نقل جوي (ATPL / CPL)" : "رخصة طيران / مرحل جوي",
            category: "license",
            categoryLabel: "رخص الطيران",
            docNo: c.licenseNo || "LIC-AERO",
            issuingAuthority: "الهيئة العامة للطيران المدني (GACA)",
            departmentId: deptId,
            departmentName: deptName,
            personId,
            personName,
            personRole,
            personEmail,
            issueDate: "",
            expiryDate: c.licenseExpiry || "",
            reminderDays: 30,
            fileId: "",
            fileUrl: "",
            viewUrl: "",
            proxyUrl: "",
            fileName: "License_Document.pdf",
            fileType: "application/pdf",
            status: "VALID",
            notes: "رخصة أساسية معتمدة من سلطات الطيران",
            renewalHistory: [],
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          });
        }

        if (c.medicalExpiry) {
          seeded.push({
            id: `doc_med_${personId}`,
            title: isPilot ? "شهادة لياقة طبية من الدرجة الأولى (Class 1 Medical)" : "شهادة فحص طبي (Aviation Medical)",
            category: "medical",
            categoryLabel: "شهادات طبية",
            docNo: `MED-${personId.slice(-4)}`,
            issuingAuthority: "Aviation Medical Center",
            departmentId: deptId,
            departmentName: deptName,
            personId,
            personName,
            personRole,
            personEmail,
            issueDate: "",
            expiryDate: c.medicalExpiry,
            reminderDays: 30,
            fileId: "",
            fileUrl: "",
            viewUrl: "",
            proxyUrl: "",
            fileName: "Medical_Certificate.pdf",
            fileType: "application/pdf",
            status: "VALID",
            notes: "الفحص الدوري لطاقم الطيران",
            renewalHistory: [],
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          });
        }

        if (c.passportNo || c.passportExpiry) {
          seeded.push({
            id: `doc_pass_${personId}`,
            title: "جواز السفر الرسمي (Passport)",
            category: "passport",
            categoryLabel: "جوازات سفر",
            docNo: c.passportNo || "PASS-OFFICIAL",
            issuingAuthority: c.nationality || "Ministry of Interior",
            departmentId: deptId,
            departmentName: deptName,
            personId,
            personName,
            personRole,
            personEmail,
            issueDate: "",
            expiryDate: c.passportExpiry || "",
            reminderDays: 60,
            fileId: "",
            fileUrl: "",
            viewUrl: "",
            proxyUrl: "",
            fileName: "Passport_Scan.jpg",
            fileType: "image/jpeg",
            status: "VALID",
            notes: "وثيقة السفر للرحلات الدولية",
            renewalHistory: [],
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          });
        }

        // Also incorporate any files from c.attachments
        if (Array.isArray(c.attachments) && c.attachments.length > 0) {
          c.attachments.forEach((att, ai) => {
            const fileUrl = att.url || att.fileUrl || "";
            const fileId = extractDriveFileId(fileUrl);
            seeded.push({
              id: `doc_att_${personId}_${ai}`,
              title: att.name || `مرفق معتمد ${ai + 1}`,
              category: "certificate",
              categoryLabel: "شهادات ومرفقات",
              docNo: `ATT-${ai + 1}`,
              issuingAuthority: "Operations Compliance",
              departmentId: deptId,
              departmentName: deptName,
              personId,
              personName,
              personRole,
              personEmail,
              issueDate: "",
              expiryDate: att.expiry || "",
              reminderDays: 30,
              fileId,
              fileUrl: fileUrl,
              viewUrl: fileId ? `https://drive.google.com/file/d/${fileId}/view` : fileUrl,
              proxyUrl: fileId ? `/api/drive-file/${fileId}` : fileUrl,
              fileName: att.name || "Attachment",
              fileType: att.type || (att.name?.endsWith(".pdf") ? "application/pdf" : "image/jpeg"),
              status: "VALID",
              notes: "مستند مستورد من ملف الطاقم",
              renewalHistory: [],
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            });
          });
        }
      });

      rawDocs = seeded;
    }

    const normalized = (rawDocs || []).map((doc) => {
      const fileId = doc.fileId || extractDriveFileId(doc.fileUrl || doc.url || doc.viewUrl || "");
      const fileUrl = doc.fileUrl || doc.url || (fileId ? `https://drive.google.com/uc?export=download&confirm=t&id=${fileId}` : "");
      const viewUrl = doc.viewUrl || (fileId ? `https://drive.google.com/file/d/${fileId}/view` : fileUrl);
      const proxyUrl = fileId ? `/api/drive-file/${fileId}` : fileUrl;

      return {
        ...doc,
        id: safeString(doc.id),
        title: safeString(doc.title, "Untitled Document"),
        category: safeString(doc.category, "license"),
        categoryLabel: safeString(doc.categoryLabel),
        docNo: safeString(doc.docNo),
        issuingAuthority: safeString(doc.issuingAuthority),
        departmentId: safeString(doc.departmentId, "flight_ops"),
        departmentName: safeString(doc.departmentName, "عمليات الطيران"),
        personId: safeString(doc.personId),
        personName: safeString(doc.personName),
        personRole: safeString(doc.personRole),
        personEmail: safeString(doc.personEmail),
        issueDate: safeString(doc.issueDate),
        expiryDate: safeString(doc.expiryDate),
        reminderDays: safeNumber(doc.reminderDays, 30),
        fileId,
        fileUrl,
        viewUrl,
        proxyUrl,
        fileName: safeString(doc.fileName, "file"),
        fileType: safeString(doc.fileType, "application/pdf"),
        fileSize: safeString(doc.fileSize),
        status: safeString(doc.status, "VALID"),
        notes: safeString(doc.notes),
        renewalHistory: safeArray(doc.renewalHistory),
        createdAt: safeString(doc.createdAt, new Date().toISOString()),
        updatedAt: safeString(doc.updatedAt, new Date().toISOString()),
        updatedBy: safeString(doc.updatedBy),
      };
    });

    writeSheetCache("Documents", normalized);
    try {
      localStorage.setItem(STORAGE_KEY_DOCUMENTS, JSON.stringify(normalized));
    } catch {}
    return normalized;
  },

  saveAll: async (docs) => {
    const safe = Array.isArray(docs) ? docs : [];
    writeSheetCache("Documents", safe);
    try {
      localStorage.setItem(STORAGE_KEY_DOCUMENTS, JSON.stringify(safe));
    } catch {}
    try {
      await apiCall("saveAll", "Documents", { data: safe });
    } catch {}
    return safe;
  },

  create: async (doc) => {
    const list = await documentsAPI.list();
    const id = doc.id || `doc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const newDoc = {
      ...doc,
      id,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const nextList = [newDoc, ...list];
    await documentsAPI.saveAll(nextList);
    try {
      await apiCall("create", "Documents", newDoc);
    } catch {}
    return newDoc;
  },

  update: async (id, patch) => {
    const list = await documentsAPI.list();
    const nextList = list.map((d) =>
      String(d.id) === String(id)
        ? { ...d, ...patch, updatedAt: new Date().toISOString() }
        : d
    );
    await documentsAPI.saveAll(nextList);
    try {
      await apiCall("update", "Documents", patch, id);
    } catch {}
    return nextList.find((d) => String(d.id) === String(id));
  },

  renew: async (id, { newIssueDate, newExpiryDate, renewalNotes, updatedBy, fileMeta }) => {
    const list = await documentsAPI.list();
    const target = list.find((d) => String(d.id) === String(id));
    if (!target) throw new Error("المستند غير موجود");

    const renewalEntry = {
      date: new Date().toISOString(),
      previousExpiry: target.expiryDate,
      newExpiry: newExpiryDate,
      previousIssueDate: target.issueDate,
      newIssueDate: newIssueDate || target.issueDate,
      notes: renewalNotes || "تجديد دوري معتمد",
      updatedBy: updatedBy || "Operations",
    };

    const patch = {
      issueDate: newIssueDate || target.issueDate,
      expiryDate: newExpiryDate,
      status: "VALID",
      notes: renewalNotes ? `${target.notes ? `${target.notes} | ` : ""}${renewalNotes}` : target.notes,
      renewalHistory: [...(target.renewalHistory || []), renewalEntry],
      updatedAt: new Date().toISOString(),
      updatedBy: updatedBy || "Operations",
      ...(fileMeta || {}),
    };

    return documentsAPI.update(id, patch);
  },

  remove: async (id) => {
    const list = await documentsAPI.list();
    const nextList = list.filter((d) => String(d.id) !== String(id));
    await documentsAPI.saveAll(nextList);
    try {
      await apiCall("delete", "Documents", {}, id);
    } catch {}
    return { ok: true };
  },
};

/* ═══════════════════════════════════════════════════════════
 * OPERATIONAL FORMS (النماذج التشغيلية المعتمدة)
 * ═══════════════════════════════════════════════════════════ */
const OPERATIONAL_FORMS_CATALOG_KEY = "operational_forms_catalog_v2";
const OP_FORM_EXTRA_KEYS = [
  "formId",
  "docType",
  "countries",
  "permitOperationType",
  "isBuiltInJourneyLog",
  "isBuiltInPermitRqst",
  "createdAt",
  "updatedAt",
];

function normalizeOperationalFormRecord(f = {}) {
  const { docs, meta } = extractMetaAndCleanAttachments(f.attachments, f.extraJson);
  const merged = { ...meta, ...f };
  const resolvedId = safeString(merged.formId || merged.id);
  const rawCountries = Array.isArray(merged.countries)
    ? merged.countries
    : safeArray(merged.countries);

  return {
    ...merged,
    id: resolvedId,
    formId: resolvedId,
    _sheetRowId: safeString(f.id),
    name: safeString(merged.name),
    category: safeString(merged.category, "Operations") || "Operations",
    docType: safeString(merged.docType, "form") || "form",
    countries: rawCountries.map((c) => String(c || "").trim()).filter(Boolean),
    permitOperationType: safeString(merged.permitOperationType, "BOTH") || "BOTH",
    format: safeString(merged.format, "html") || "html",
    htmlContent: safeString(merged.htmlContent),
    fields: safeArray(merged.fields),
    attachments: docs.length > 0 ? docs : normalizeCamoAttachments(f.attachments),
    showInContextMenu:
      merged.showInContextMenu !== false && merged.showInContextMenu !== "false",
    isBuiltInJourneyLog:
      Boolean(merged.isBuiltInJourneyLog) ||
      resolvedId === "form_journey_log_lwafof03",
    isBuiltInPermitRqst:
      Boolean(merged.isBuiltInPermitRqst) ||
      resolvedId === "form_permit_ppr_rqst_eacs",
    notes: safeString(merged.notes),
    createdAt: safeString(merged.createdAt),
    updatedAt: safeString(merged.updatedAt),
  };
}

function serializeOperationalFormForSheet(f = {}) {
  const formId = safeString(f.id || f.formId);
  const countries = Array.isArray(f.countries)
    ? f.countries.map((c) => String(c || "").trim()).filter(Boolean)
    : [];
  const packedAtts = packExtraMetaIntoAttachments(
    f.attachments,
    {
      formId,
      docType: f.docType || "form",
      countries,
      permitOperationType: f.permitOperationType || "BOTH",
      isBuiltInJourneyLog: Boolean(f.isBuiltInJourneyLog),
      isBuiltInPermitRqst: Boolean(f.isBuiltInPermitRqst),
      createdAt: f.createdAt || new Date().toISOString(),
      updatedAt: f.updatedAt || new Date().toISOString(),
    },
    OP_FORM_EXTRA_KEYS
  );
  return {
    formId,
    name: f.name || "",
    category: f.category || "Operations",
    docType: f.docType || "form",
    countries: JSON.stringify(countries),
    permitOperationType: f.permitOperationType || "BOTH",
    format: f.format || "html",
    htmlContent:
      f.htmlContent && f.htmlContent.length > 45000
        ? f.htmlContent.slice(0, 45000)
        : f.htmlContent || "",
    fields:
      typeof f.fields === "string"
        ? f.fields.slice(0, 48000)
        : JSON.stringify(f.fields || []).slice(0, 48000),
    attachments: serializeAttachments(packedAtts),
    showInContextMenu: f.showInContextMenu !== false,
    notes: f.notes || "",
    createdAt: f.createdAt || new Date().toISOString(),
    updatedAt: f.updatedAt || new Date().toISOString(),
  };
}

export async function syncOperationalFormsCatalogSnapshot(list = []) {
  const clean = (Array.isArray(list) ? list : []).map((f) => {
    const norm = normalizeOperationalFormRecord(f);
    return {
      ...norm,
      attachments: preserveAttachmentsForChunkedSnapshot(norm.attachments),
    };
  });
  writeSheetCache("OperationalForms", clean);
  try {
    await appConfigAPI.set(OPERATIONAL_FORMS_CATALOG_KEY, clean);
  } catch (e) {
    console.warn("OperationalForms snapshot save warning:", e?.message || e);
  }
  return clean;
}

const resolveCanonicalFormId = (item = {}) => {
  const id = String(item.formId || item.id || "").trim();
  const name = String(item.name || "").trim();
  if (
    item.isBuiltInJourneyLog ||
    id === "form_journey_log_lwafof03" ||
    /journey\s*log.*lwafof03/i.test(name)
  ) {
    return "form_journey_log_lwafof03";
  }
  if (
    item.isBuiltInPermitRqst ||
    id === "form_permit_ppr_rqst_eacs" ||
    /permit.*ppr.*request/i.test(name)
  ) {
    return "form_permit_ppr_rqst_eacs";
  }
  if (
    item.isBuiltInCrewAllowance ||
    id === "form_crew_allowance_receipt_eacs" ||
    /crew\s*allowance.*receipt/i.test(name)
  ) {
    return "form_crew_allowance_receipt_eacs";
  }
  return id || name.toLowerCase();
};

export const operationalFormsAPI = {
  list: async () => {
    const [sheetRows, cfgSnapshot] = await Promise.all([
      apiRead("OperationalForms").catch(() => null),
      appConfigAPI.get(OPERATIONAL_FORMS_CATALOG_KEY).catch(() => null),
    ]);

    const normalizedSheet = Array.isArray(sheetRows)
      ? sheetRows.map((f) => normalizeOperationalFormRecord(f))
      : [];
    const normalizedCfg = Array.isArray(cfgSnapshot)
      ? cfgSnapshot.map((f) => normalizeOperationalFormRecord(f))
      : [];

    const map = new Map();
    const put = (item) => {
      if (!item || (!item.id && !item.name)) return;
      const canonicalKey = resolveCanonicalFormId(item);
      if (!canonicalKey) return;
      const itemWithId = { ...item, id: canonicalKey, formId: canonicalKey };
      const rowId = safeString(item._sheetRowId);
      const prev = map.get(canonicalKey);
      if (!prev) {
        map.set(canonicalKey, {
          ...itemWithId,
          _duplicateRowIds: rowId ? [rowId] : [],
        });
        return;
      }
      const dupIds = new Set(prev._duplicateRowIds || []);
      if (prev._sheetRowId) dupIds.add(String(prev._sheetRowId));
      if (rowId) dupIds.add(rowId);

      const prevTs = Date.parse(prev.updatedAt || "") || 0;
      const curTs = Date.parse(itemWithId.updatedAt || "") || 0;
      const newer = curTs >= prevTs ? itemWithId : prev;
      const older = curTs >= prevTs ? prev : itemWithId;
      map.set(canonicalKey, {
        ...older,
        ...newer,
        id: canonicalKey,
        formId: canonicalKey,
        _sheetRowId: newer._sheetRowId || older._sheetRowId,
        _duplicateRowIds: Array.from(dupIds),
        htmlContent:
          (newer.htmlContent || "").length >= (older.htmlContent || "").length
            ? newer.htmlContent
            : older.htmlContent,
        fields:
          Array.isArray(newer.fields) && newer.fields.length > 0
            ? newer.fields
            : older.fields,
        attachments:
          Array.isArray(newer.attachments) && newer.attachments.length > 0
            ? newer.attachments
            : older.attachments,
        countries:
          Array.isArray(newer.countries) && newer.countries.length > 0
            ? newer.countries
            : older.countries,
      });
    };

    normalizedSheet.forEach(put);
    normalizedCfg.forEach(put);

    const merged = Array.from(map.values());
    if (merged.length > 0) {
      writeSheetCache("OperationalForms", merged);
      return merged;
    }
    return readSheetCache("OperationalForms", []);
  },
  create: async (f) => {
    const payload = serializeOperationalFormForSheet(f);
    let created = null;
    try {
      created = await apiCall("create", "OperationalForms", payload);
    } catch (e) {
      console.warn("OperationalForms sheet create fallback:", e?.message || e);
    }
    return {
      ...(created || {}),
      id: f.id || created?.id,
      _sheetRowId: created?.id || f._sheetRowId || f.id,
    };
  },
  update: async (id, f) => {
    const cleanId = safeString(id || f.id);
    let cached = readSheetCache("OperationalForms", []);
    let match = cached.find(
      (x) =>
        resolveCanonicalFormId(x) === cleanId ||
        String(x.id) === cleanId ||
        String(x._sheetRowId) === cleanId
    );
    if (!f._sheetRowId && !match?._sheetRowId) {
      try {
        cached = await operationalFormsAPI.list();
        match = cached.find(
          (x) =>
            resolveCanonicalFormId(x) === cleanId ||
            String(x.id) === cleanId ||
            String(x._sheetRowId) === cleanId
        );
      } catch {}
    }
    const sheetRowId = f._sheetRowId || match?._sheetRowId || "";
    const payload = serializeOperationalFormForSheet({ ...f, id: cleanId });
    if (sheetRowId && sheetRowId !== cleanId) {
      try {
        return await apiCall("update", "OperationalForms", payload, sheetRowId);
      } catch (e) {
        const msg = String(e?.message || "").toLowerCase();
        // Only create a new row if the row genuinely does not exist in Sheets; never duplicate on network errors
        if (msg.includes("not found") || msg.includes("404")) {
          try {
            return await apiCall("create", "OperationalForms", payload);
          } catch {}
        }
        console.warn("OperationalForms sheet update warning:", e?.message || e);
        return { id: cleanId, _sheetRowId: sheetRowId };
      }
    }
    try {
      return await apiCall("create", "OperationalForms", payload);
    } catch (e) {
      console.warn("OperationalForms sheet create fallback:", e?.message || e);
      return { id: cleanId };
    }
  },
  remove: async (id, extraDuplicateIds = []) => {
    const cleanId = safeString(id);
    const cached = readSheetCache("OperationalForms", []);
    const match = cached.find(
      (x) =>
        resolveCanonicalFormId(x) === cleanId ||
        String(x.id) === cleanId ||
        String(x._sheetRowId) === cleanId
    );
    const rowIds = new Set(
      [
        ...(Array.isArray(extraDuplicateIds) ? extraDuplicateIds : []),
        ...(Array.isArray(match?._duplicateRowIds) ? match._duplicateRowIds : []),
        match?._sheetRowId,
      ]
        .map((x) => safeString(x))
        .filter((x) => x && x !== cleanId)
    );
    if (rowIds.size === 0) {
      rowIds.add(match?._sheetRowId || cleanId);
    }
    const results = await Promise.allSettled(
      Array.from(rowIds).map((rid) => apiCall("delete", "OperationalForms", {}, rid))
    );
    const okRes = results.find((r) => r.status === "fulfilled");
    return okRes ? okRes.value : { deleted: rowIds.size };
  },
};

/* ═══════════════════════════════════════════════════════════
 * EMAIL
 * ═══════════════════════════════════════════════════════════ */
export async function sendEmail({
  to,
  subject,
  body,
  html,
  accountId,
  account,
  attachments,
}) {
  try {
    return await sendThroughEmailAccount({
      to,
      subject,
      body,
      html,
      accountId,
      account,
      attachments,
    });
  } catch (err) {
    // Fallback to Google Apps Script only if no explicit SMTP account was forced and backend route was unreachable
    const chosen = account || listEmailAccounts().find((a) => a.id === accountId || a.isDefault);
    if (chosen?.mode === "smtp") {
      throw err;
    }
    const data = await apiCall("sendEmail", null, { to, subject, body: body || "" });
    return data ?? { ok: true };
  }
}

export async function sendFlightEmail(flight, crewList = [], accountId = "") {
  const accounts = listEmailAccounts();
  const hasSenderAccount = Boolean(accountId) || accounts.length > 0;

  if (hasSenderAccount && Array.isArray(crewList) && crewList.length > 0) {
    const slots = collectAllFlightCrewSlots(flight);
    const recipients = [];
    const seen = new Set();

    slots.forEach((s) => {
      const member = crewList.find((c) => String(c.id) === String(s.crewId));
      if (member?.email && !seen.has(member.email)) {
        seen.add(member.email);
        recipients.push({ member, position: s.position });
      }
    });

    if (recipients.length === 0) {
      throw new Error("لا يوجد بريد إلكتروني مسجل لأفراد الطاقم المعينين على هذه الرحلة");
    }

    const flightDate = flight?.std ? String(flight.std).slice(0, 10) : "—";
    const stdUtc = flight?.std ? String(flight.std).slice(11, 16) + " UTC" : "—";
    const staUtc = flight?.sta ? String(flight.sta).slice(11, 16) + " UTC" : "—";
    const legsList = safeArray(flight?.legs);
    const routeChain = [
      `${flight?.dep || "—"} → ${flight?.arr || "—"} (${stdUtc} - ${staUtc})`,
      ...legsList.map(
        (l, idx) =>
          `Sector ${idx + 2}: ${l?.dep || "—"} → ${l?.arr || "—"} (${
            l?.std ? String(l.std).slice(11, 16) + "Z" : "—"
          } - ${l?.sta ? String(l.sta).slice(11, 16) + "Z" : "—"})`
      ),
    ].join("\n");

    let sent = 0;
    for (const r of recipients) {
      const subject = `Flight Assignment: ${flight?.flightNo || ""} (${flightDate}) — ${flight?.dep || ""} → ${flight?.arr || ""}`;
      const body = [
        `Dear ${r.member.fullName},`,
        ``,
        `You are assigned as ${String(r.position || "Crew").toUpperCase()} on flight ${flight?.flightNo || "—"}.`,
        ``,
        `Date: ${flightDate}`,
        `Aircraft: ${flight?.acft || "TBA"}`,
        `Sectors:`,
        routeChain,
        flight?.notes ? `\nNotes: ${flight.notes}` : "",
        ``,
        `Please report 60 minutes prior to STD.`,
        `Flight Operations`,
      ]
        .filter(Boolean)
        .join("\n");

      try {
        await sendThroughEmailAccount({
          to: r.member.email,
          subject,
          body,
          accountId,
        });
        sent++;
      } catch (e) {
        console.warn("Failed sending flight email to", r.member.email, e);
      }
    }

    return { ok: sent > 0, sent, total: recipients.length };
  }

  return apiCall("sendFlightEmail", null, { flight });
}

export async function checkExpiryAlerts() {
  return apiCall("checkExpiry", null, {});
}

/* ═══════════════════════════════════════════════════════════
 * DASHBOARD LAYOUTS — Google Sheets Cross-Device Sync
 * Syncs per-user widget order & sizes to "DashboardLayouts"
 * sheet with automatic fallback to Settings.tabPreferences
 * ═══════════════════════════════════════════════════════════ */
let _dashboardLayoutsSheetAvailable = null; // null = unknown, true = sheet ok, false = use Settings fallback

export const dashboardLayoutsAPI = {
  getForUser: async (userKey) => {
    if (!userKey) return null;
    const normalizedKey = String(userKey).trim().toLowerCase();

    if (_dashboardLayoutsSheetAvailable !== false) {
      try {
        const list = await apiRead("DashboardLayouts");
        _dashboardLayoutsSheetAvailable = true;
        const match = (list || []).find(
          (row) =>
            String(row.userKey || row.userId || row.username || "")
              .trim()
              .toLowerCase() === normalizedKey
        );
        if (match) {
          const parsed = safeObject(match.layoutJson) || safeObject(match.layout);
          if (parsed && Array.isArray(parsed.widgets)) {
            return {
              ...parsed,
              rowId: match.id,
              updatedAt: safeString(match.updatedAt || parsed.updatedAt),
            };
          }
        }
      } catch {
        _dashboardLayoutsSheetAvailable = false;
      }
    }

    // Fallback: read from Settings.tabPreferences.__dashboardLayouts
    try {
      const s = await settingsAPI.get();
      const map = s?.tabPreferences?.__dashboardLayouts;
      if (map && typeof map === "object") {
        const found = map[normalizedKey] || map[userKey];
        if (found && Array.isArray(found.widgets)) {
          return found;
        }
      }
    } catch {}

    return null;
  },

  saveForUser: async (userKey, userMeta = {}, layoutPayload = {}) => {
    if (!userKey) return { ok: false };
    const normalizedKey = String(userKey).trim().toLowerCase();
    const updatedAt = layoutPayload.updatedAt || new Date().toISOString();
    const cleanPayload = {
      widgets: Array.isArray(layoutPayload.widgets) ? layoutPayload.widgets : [],
      presetId: layoutPayload.presetId || "custom",
      updatedAt,
    };

    if (_dashboardLayoutsSheetAvailable !== false) {
      try {
        const list = await apiRead("DashboardLayouts");
        _dashboardLayoutsSheetAvailable = true;
        const existing = (list || []).find(
          (row) =>
            String(row.userKey || row.userId || row.username || "")
              .trim()
              .toLowerCase() === normalizedKey
        );
        const sheetRow = {
          userKey: normalizedKey,
          userId: String(userMeta.id || ""),
          username: String(userMeta.username || ""),
          fullName: String(userMeta.fullName || ""),
          role: String(userMeta.role || ""),
          layoutJson: JSON.stringify(cleanPayload),
          updatedAt,
        };
        if (existing && existing.id) {
          await apiCall("update", "DashboardLayouts", sheetRow, existing.id);
        } else {
          await apiCall("create", "DashboardLayouts", sheetRow);
        }
        return { ok: true, via: "DashboardLayouts", updatedAt };
      } catch {
        _dashboardLayoutsSheetAvailable = false;
      }
    }

    // Fallback: persist inside Settings.tabPreferences.__dashboardLayouts
    const currentSettings = (await settingsAPI.get().catch(() => null)) || {};
    const prevTabPrefs =
      currentSettings.tabPreferences &&
      typeof currentSettings.tabPreferences === "object"
        ? currentSettings.tabPreferences
        : {};
    const prevLayouts =
      prevTabPrefs.__dashboardLayouts &&
      typeof prevTabPrefs.__dashboardLayouts === "object"
        ? prevTabPrefs.__dashboardLayouts
        : {};

    await settingsAPI.save({
      tabPreferences: {
        ...prevTabPrefs,
        __dashboardLayouts: {
          ...prevLayouts,
          [normalizedKey]: cleanPayload,
        },
      },
    });
    return { ok: true, via: "Settings", updatedAt };
  },
};

/* ═══════════════════════════════════════════════════════════
 * NOTIFICATIONS — Google Sheets Cross-Device Crew & Ops Sync
 * Persists notifications in "Notifications" sheet so Crew Portal
 * and Operations receive instant updates without Firebase OAuth
 * ═══════════════════════════════════════════════════════════ */
export const notificationsAPI = {
  list: async () => {
    const list = await apiRead("Notifications");
    const normalized = (list || []).map((n) => ({
      id: safeString(n.id),
      crewId: safeString(n.crewId),
      recipientEmail: safeString(n.recipientEmail).trim().toLowerCase(),
      recipientUsername: safeString(n.recipientUsername).trim().toLowerCase(),
      crewName: safeString(n.crewName),
      flightId: safeString(n.flightId),
      flightNo: safeString(n.flightNo),
      dep: safeString(n.dep),
      arr: safeString(n.arr),
      std: safeString(n.std),
      sta: safeString(n.sta),
      acft: safeString(n.acft),
      position: safeString(n.position),
      type: safeString(n.type, "GENERAL"),
      message: safeString(n.message),
      read: safeBool(n.read),
      createdAtIso: safeString(n.createdAtIso || n.createdAt),
      updatedAtIso: safeString(n.updatedAtIso || n.updatedAt),
    }));
    return writeSheetCache("Notifications", normalized);
  },
  create: async (n) => {
    const nowIso = n.createdAtIso || new Date().toISOString();
    const payload = {
      crewId: safeString(n.crewId),
      recipientEmail: safeString(n.recipientEmail).trim().toLowerCase(),
      recipientUsername: safeString(n.recipientUsername).trim().toLowerCase(),
      crewName: safeString(n.crewName),
      flightId: safeString(n.flightId),
      flightNo: safeString(n.flightNo),
      dep: safeString(n.dep),
      arr: safeString(n.arr),
      std: safeString(n.std),
      sta: safeString(n.sta),
      acft: safeString(n.acft),
      position: safeString(n.position),
      type: safeString(n.type, "GENERAL"),
      message: safeString(n.message),
      read: Boolean(n.read),
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };
    const res = await apiCall("create", "Notifications", payload);
    const created = { ...payload, id: safeString(res?.id || `nt_${Date.now()}`) };
    const cached = readSheetCache("Notifications", []);
    writeSheetCache("Notifications", [
      created,
      ...cached.filter((x) => String(x.id) !== String(created.id)),
    ].slice(0, 300));
    return created;
  },
  update: async (id, patch) => {
    const cached = readSheetCache("Notifications", []);
    const existing = cached.find((x) => String(x.id) === String(id)) || {};
    const merged = {
      ...existing,
      ...patch,
      updatedAtIso: new Date().toISOString(),
    };
    const res = await apiCall("update", "Notifications", merged, id);
    writeSheetCache(
      "Notifications",
      cached.map((x) => (String(x.id) === String(id) ? { ...merged, id: safeString(id) } : x))
    );
    return res;
  },
  remove: async (id) => {
    const res = await apiCall("delete", "Notifications", {}, id);
    const cached = readSheetCache("Notifications", []);
    writeSheetCache(
      "Notifications",
      cached.filter((x) => String(x.id) !== String(id))
    );
    return res;
  },
};

/* ═══════════════════════════════════════════════════════════
 * CATERING DRY STORE — Google Sheets Persistence
 * Syncs DryStoreItems & DryStoreLedger across all devices
 * ═══════════════════════════════════════════════════════════ */
export const dryStoreItemsAPI = {
  list: async () => {
    const list = await apiRead("DryStoreItems");
    const normalized = (list || []).map((i) => ({
      id: safeString(i.id),
      itemCode: safeString(i.itemCode || i.id),
      nameAr: safeString(i.nameAr),
      nameEn: safeString(i.nameEn),
      category: safeString(i.category),
      unit: safeString(i.unit, "قطعة / Piece"),
      currentStock: safeNumber(i.currentStock, 0),
      minThreshold: safeNumber(i.minThreshold, 10),
      binLocation: safeString(i.binLocation),
      notes: safeString(i.notes),
      updatedAt: safeString(i.updatedAt),
    }));
    return writeSheetCache("DryStoreItems", normalized);
  },
  create: (item) =>
    apiCall("create", "DryStoreItems", {
      itemCode: safeString(item.itemCode || item.id),
      nameAr: safeString(item.nameAr),
      nameEn: safeString(item.nameEn),
      category: safeString(item.category),
      unit: safeString(item.unit, "قطعة / Piece"),
      currentStock: safeNumber(item.currentStock, 0),
      minThreshold: safeNumber(item.minThreshold, 10),
      binLocation: safeString(item.binLocation),
      notes: safeString(item.notes),
      updatedAt: new Date().toISOString(),
    }),
  update: (id, item) =>
    apiCall(
      "update",
      "DryStoreItems",
      {
        itemCode: safeString(item.itemCode || item.id),
        nameAr: safeString(item.nameAr),
        nameEn: safeString(item.nameEn),
        category: safeString(item.category),
        unit: safeString(item.unit, "قطعة / Piece"),
        currentStock: safeNumber(item.currentStock, 0),
        minThreshold: safeNumber(item.minThreshold, 10),
        binLocation: safeString(item.binLocation),
        notes: safeString(item.notes),
        updatedAt: new Date().toISOString(),
      },
      id
    ),
  remove: (id) => apiCall("delete", "DryStoreItems", {}, id),
};

export const dryStoreLedgerAPI = {
  list: async () => {
    const list = await apiRead("DryStoreLedger");
    const normalized = (list || []).map((entry) => ({
      id: safeString(entry.id),
      type: safeString(entry.type, "IN"),
      itemId: safeString(entry.itemId),
      itemName: safeString(entry.itemName),
      qty: safeNumber(entry.qty, 0),
      ref: safeString(entry.ref),
      flightNo: safeString(entry.flightNo),
      recipient: safeString(entry.recipient),
      date: safeString(entry.date),
      operator: safeString(entry.operator),
      notes: safeString(entry.notes),
    }));
    return writeSheetCache("DryStoreLedger", normalized);
  },
  create: (entry) =>
    apiCall("create", "DryStoreLedger", {
      type: safeString(entry.type, "IN"),
      itemId: safeString(entry.itemId),
      itemName: safeString(entry.itemName),
      qty: safeNumber(entry.qty, 0),
      ref: safeString(entry.ref),
      flightNo: safeString(entry.flightNo),
      recipient: safeString(entry.recipient),
      date: safeString(entry.date || new Date().toISOString()),
      operator: safeString(entry.operator),
      notes: safeString(entry.notes),
    }),
  remove: (id) => apiCall("delete", "DryStoreLedger", {}, id),
};

/* ═══════════════════════════════════════════════════════════
 * APP CONFIG — Google Sheets Key-Value Store ("AppConfig")
 * Syncs WhatsApp, Notification Config, & Email Accounts
 * ═══════════════════════════════════════════════════════════ */
const APP_CONFIG_CHUNK_LIMIT = 34000;
let _appConfigWriteChain = Promise.resolve();

let _lastAppConfigRawRows = null;
let _lastAppConfigNormalized = null;
const _appConfigParsedCache = new Map();

function upsertAppConfigCacheRow(configKey, valueJson, rowId) {
  const cached = readSheetCache("AppConfig", []);
  const arr = (Array.isArray(cached) ? cached : []).filter(
    (r) => String(r.configKey || "").trim() !== configKey
  );
  arr.push({
    id: rowId || "",
    configKey,
    valueJson,
    updatedAt: new Date().toISOString(),
  });
  _lastAppConfigRawRows = null;
  _lastAppConfigNormalized = null;
  const baseKey = String(configKey || "").replace(/__p\d+$/, "");
  _appConfigParsedCache.delete(configKey);
  if (baseKey) _appConfigParsedCache.delete(baseKey);
  writeSheetCache("AppConfig", arr);
}

async function writeSingleAppConfigRow(rows, key, valueJson) {
  const matches = (rows || []).filter(
    (r) => String(r.configKey || "").trim() === key
  );
  const existing = matches[0];
  const payload = {
    configKey: key,
    valueJson,
    updatedAt: new Date().toISOString(),
  };
  let res;
  if (existing && existing.id) {
    res = await apiCall("update", "AppConfig", payload, existing.id);
    upsertAppConfigCacheRow(key, valueJson, existing.id);
    // Clean up any accidental duplicate AppConfig rows for the same key
    if (matches.length > 1) {
      await Promise.allSettled(
        matches
          .slice(1)
          .filter((dup) => dup.id)
          .map((dup) => apiCall("delete", "AppConfig", {}, dup.id))
      );
    }
  } else {
    res = await apiCall("create", "AppConfig", payload);
    upsertAppConfigCacheRow(key, valueJson, res?.id);
  }
  return res;
}

export const appConfigAPI = {
  listAll: async (opts = {}) => {
    const rows = await apiRead("AppConfig", opts);
    if (!opts?.force && rows === _lastAppConfigRawRows && _lastAppConfigNormalized) {
      return _lastAppConfigNormalized;
    }
    const normalized = (rows || []).map((r) => ({
      id: safeString(r.id),
      configKey: safeString(r.configKey),
      valueJson: safeString(r.valueJson),
      updatedAt: safeString(r.updatedAt),
    }));
    _lastAppConfigRawRows = rows;
    _lastAppConfigNormalized = normalized;
    return writeSheetCache("AppConfig", normalized);
  },
  get: async (configKey, opts = {}) => {
    const key = String(configKey).trim();
    const rows = await appConfigAPI.listAll(opts);
    const found = rows.find((r) => String(r.configKey).trim() === key);
    if (!found || !found.valueJson) return null;
    const sig = `${found.id}|${found.updatedAt}|${found.valueJson.length}|${found.valueJson.slice(0, 24)}`;
    if (!opts?.force) {
      const memo = _appConfigParsedCache.get(key);
      if (memo && memo.sig === sig) {
        return memo.value;
      }
    }
    try {
      const parsed = JSON.parse(found.valueJson);
      if (parsed && typeof parsed === "object" && parsed.__aeroChunked === true) {
        const count = Number(parsed.count) || 0;
        let combined = "";
        for (let i = 0; i < count; i++) {
          const partRow = rows.find(
            (r) => String(r.configKey).trim() === `${key}__p${i}`
          );
          if (!partRow || typeof partRow.valueJson !== "string") {
            return null;
          }
          combined += partRow.valueJson;
        }
        const combinedParsed = JSON.parse(combined);
        _appConfigParsedCache.set(key, { sig, value: combinedParsed });
        return combinedParsed;
      }
      _appConfigParsedCache.set(key, { sig, value: parsed });
      return parsed;
    } catch {
      return null;
    }
  },
  set: async (configKey, value) => {
    const key = String(configKey).trim();
    const serialized = JSON.stringify(value ?? null);

    const runWrite = async () => {
      const rows = await apiRead("AppConfig", { force: true }).catch(() =>
        readSheetCache("AppConfig", [])
      );

      if (serialized.length <= APP_CONFIG_CHUNK_LIMIT) {
        const res = await writeSingleAppConfigRow(rows, key, serialized);
        // Clean up any stale chunks from an earlier large payload
        const staleChunks = (rows || []).filter((r) =>
          String(r.configKey || "").trim().startsWith(`${key}__p`)
        );
        for (const ch of staleChunks) {
          if (ch.id) {
            await apiCall("delete", "AppConfig", {}, ch.id).catch(() => {});
          }
        }
        return res;
      }

      // Transparent chunked write for large templates/catalogs (> 34KB)
      const chunks = [];
      for (let i = 0; i < serialized.length; i += APP_CONFIG_CHUNK_LIMIT) {
        chunks.push(serialized.slice(i, i + APP_CONFIG_CHUNK_LIMIT));
      }

      for (let i = 0; i < chunks.length; i++) {
        await writeSingleAppConfigRow(rows, `${key}__p${i}`, chunks[i]);
      }

      const manifest = JSON.stringify({
        __aeroChunked: true,
        count: chunks.length,
        totalLength: serialized.length,
        updatedAt: new Date().toISOString(),
      });
      const manifestRes = await writeSingleAppConfigRow(rows, key, manifest);

      // Remove excess old chunks if the new payload shrank
      const excessChunks = (rows || []).filter((r) => {
        const ck = String(r.configKey || "").trim();
        if (!ck.startsWith(`${key}__p`)) return false;
        const idxNum = Number(ck.slice(`${key}__p`.length));
        return !Number.isNaN(idxNum) && idxNum >= chunks.length;
      });
      for (const ex of excessChunks) {
        if (ex.id) {
          await apiCall("delete", "AppConfig", {}, ex.id).catch(() => {});
        }
      }

      return manifestRes;
    };

    const queued = _appConfigWriteChain.then(runWrite, runWrite);
    _appConfigWriteChain = queued.catch(() => {});
    return queued;
  },
};

/* ═══════════════════════════════════════════════════════════
 * NAMED DASHBOARDS — Multi-Dashboard Storage, Naming & RBAC
 * Syncs multiple named dashboards + per-dashboard role/user
 * permissions to Google Sheets ("NamedDashboards" -> AppConfig
 * -> Settings fallback) + instant localStorage cache.
 * ═══════════════════════════════════════════════════════════ */
let _namedDashboardsSheetAvailable = null;

function normalizeNamedDashboardRecord(d = {}) {
  const widgetsRaw = d.widgetsJson || d.widgets;
  const viewRolesRaw = d.viewRolesJson || d.viewRoles;
  const editRolesRaw = d.editRolesJson || d.editRoles;
  const viewUsersRaw = d.viewUsersJson || d.viewUsers;
  const editUsersRaw = d.editUsersJson || d.editUsers;

  return {
    id: safeString(d.id || d.dashboardId),
    name: safeString(d.name || d.nameAr),
    nameAr: safeString(d.nameAr || d.name),
    description: safeString(d.description),
    scope: ["main", "quality", "camo", "training", "both"].includes(
      safeString(d.scope)
    )
      ? safeString(d.scope)
      : "quality",
    widgets: safeArray(widgetsRaw),
    visibility: safeString(d.visibility, "restricted") === "all" ? "all" : "restricted",
    viewRoles: safeArray(viewRolesRaw).map((x) => safeString(x)).filter(Boolean),
    editRoles: safeArray(editRolesRaw).map((x) => safeString(x)).filter(Boolean),
    viewUsers: safeArray(viewUsersRaw).map((x) => safeString(x)).filter(Boolean),
    editUsers: safeArray(editUsersRaw).map((x) => safeString(x)).filter(Boolean),
    isDefault: safeBool(d.isDefault),
    createdBy: safeString(d.createdBy),
    createdAt: safeString(d.createdAt),
    updatedAt: safeString(d.updatedAt),
  };
}

function serializeNamedDashboardForSheet(d) {
  const norm = normalizeNamedDashboardRecord(d);
  return {
    dashboardId: norm.id,
    name: norm.name,
    nameAr: norm.nameAr,
    description: norm.description,
    scope: norm.scope,
    widgetsJson: JSON.stringify(norm.widgets),
    visibility: norm.visibility,
    viewRolesJson: JSON.stringify(norm.viewRoles),
    editRolesJson: JSON.stringify(norm.editRoles),
    viewUsersJson: JSON.stringify(norm.viewUsers),
    editUsersJson: JSON.stringify(norm.editUsers),
    isDefault: Boolean(norm.isDefault),
    createdBy: norm.createdBy,
    createdAt: norm.createdAt || new Date().toISOString(),
    updatedAt: norm.updatedAt || new Date().toISOString(),
  };
}

async function persistNamedDashboardsFallback(cleanList) {
  try {
    await appConfigAPI.set("named_dashboards_v1", cleanList);
    return { ok: true, via: "AppConfig" };
  } catch {}

  const currentSettings = (await settingsAPI.get().catch(() => null)) || {};
  const prevTabPrefs =
    currentSettings.tabPreferences &&
    typeof currentSettings.tabPreferences === "object"
      ? currentSettings.tabPreferences
      : {};
  await settingsAPI.save({
    tabPreferences: {
      ...prevTabPrefs,
      __namedDashboards: cleanList,
    },
  });
  return { ok: true, via: "Settings" };
}

export const namedDashboardsAPI = {
  list: async () => {
    if (_namedDashboardsSheetAvailable !== false) {
      try {
        const rows = await apiRead("NamedDashboards");
        _namedDashboardsSheetAvailable = true;
        const normalized = (rows || [])
          .map((r) =>
            normalizeNamedDashboardRecord({
              ...r,
              id: safeString(r.dashboardId || r.id),
              _sheetRowId: safeString(r.id),
            })
          )
          .filter((x) => x.id);
        if (normalized.length > 0) {
          return writeSheetCache("NamedDashboards", normalized);
        }
      } catch {
        _namedDashboardsSheetAvailable = false;
      }
    }

    try {
      const cfgList = await appConfigAPI.get("named_dashboards_v1");
      if (Array.isArray(cfgList) && cfgList.length > 0) {
        const normalized = cfgList
          .map((d) => normalizeNamedDashboardRecord(d))
          .filter((x) => x.id);
        return writeSheetCache("NamedDashboards", normalized);
      }
    } catch {}

    try {
      const s = await settingsAPI.get();
      const sList = s?.tabPreferences?.__namedDashboards;
      if (Array.isArray(sList) && sList.length > 0) {
        const normalized = sList
          .map((d) => normalizeNamedDashboardRecord(d))
          .filter((x) => x.id);
        return writeSheetCache("NamedDashboards", normalized);
      }
    } catch {}

    return readSheetCache("NamedDashboards", []);
  },

  saveAll: async (dashboardsList = []) => {
    const cleanList = (Array.isArray(dashboardsList) ? dashboardsList : [])
      .map((d) => normalizeNamedDashboardRecord(d))
      .filter((x) => x.id);

    writeSheetCache("NamedDashboards", cleanList);

    if (_namedDashboardsSheetAvailable !== false) {
      try {
        const existingRows = await apiRead("NamedDashboards");
        _namedDashboardsSheetAvailable = true;
        const rowByDashId = new Map();
        (existingRows || []).forEach((r) => {
          const key = safeString(r.dashboardId || r.id);
          if (key) rowByDashId.set(key, r);
        });

        const nextIds = new Set(cleanList.map((d) => d.id));
        for (const d of cleanList) {
          const rowPayload = serializeNamedDashboardForSheet(d);
          const match = rowByDashId.get(d.id);
          if (match && match.id) {
            await apiCall("update", "NamedDashboards", rowPayload, match.id);
          } else {
            await apiCall("create", "NamedDashboards", rowPayload);
          }
        }
        for (const [dashId, row] of rowByDashId.entries()) {
          if (!nextIds.has(dashId) && row?.id) {
            await apiCall("delete", "NamedDashboards", {}, row.id).catch(() => {});
          }
        }
        return { ok: true, via: "NamedDashboards", items: cleanList };
      } catch {
        _namedDashboardsSheetAvailable = false;
      }
    }

    await persistNamedDashboardsFallback(cleanList);
    return { ok: true, via: "Fallback", items: cleanList };
  },
};

/* ═══════════════════════════════════════════════════════════
 * QUALITY AUDITS & CAPA — Google Sheets Persistence
 * Stores Quality Assurance audits, findings, & corrective actions
 * ═══════════════════════════════════════════════════════════ */
let _qualityAuditsSheetAvailable = null;

function normalizeQualityAudit(a = {}) {
  return {
    id: safeString(a.id),
    refNo: safeString(a.refNo),
    title: safeString(a.title),
    department: safeString(a.department, "Flight Operations"),
    auditType: safeString(a.auditType, "Internal Audit"),
    severity: safeString(a.severity, "LEVEL_2"),
    status: safeString(a.status, "OPEN"),
    auditor: safeString(a.auditor),
    assignee: safeString(a.assignee),
    targetDate: safeString(a.targetDate),
    closedDate: safeString(a.closedDate),
    aircraftReg: safeString(a.aircraftReg),
    flightNo: safeString(a.flightNo),
    rootCause: safeString(a.rootCause),
    correctiveAction: safeString(a.correctiveAction),
    notes: safeString(a.notes),
    createdAt: safeString(a.createdAt || new Date().toISOString()),
    updatedAt: safeString(a.updatedAt || new Date().toISOString()),
  };
}

export const qualityAuditsAPI = {
  list: async () => {
    if (_qualityAuditsSheetAvailable !== false) {
      try {
        const rows = await apiRead("QualityAudits");
        _qualityAuditsSheetAvailable = true;
        const normalized = (rows || [])
          .map((r) => normalizeQualityAudit(r))
          .filter((x) => x.id);
        return writeSheetCache("QualityAudits", normalized);
      } catch {
        _qualityAuditsSheetAvailable = false;
      }
    }

    try {
      const cfg = await appConfigAPI.get("quality_audits_v1");
      if (Array.isArray(cfg)) {
        const normalized = cfg
          .map((r) => normalizeQualityAudit(r))
          .filter((x) => x.id);
        return writeSheetCache("QualityAudits", normalized);
      }
    } catch {}

    return readSheetCache("QualityAudits", []);
  },

  saveAll: async (auditsList = []) => {
    const clean = (Array.isArray(auditsList) ? auditsList : [])
      .map((a) => normalizeQualityAudit(a))
      .filter((x) => x.id);
    writeSheetCache("QualityAudits", clean);

    if (_qualityAuditsSheetAvailable !== false) {
      try {
        const existingRows = await apiRead("QualityAudits");
        _qualityAuditsSheetAvailable = true;
        const existingMap = new Map(
          (existingRows || []).map((r) => [safeString(r.id), r])
        );
        const nextIds = new Set(clean.map((x) => x.id));

        for (const item of clean) {
          const match = existingMap.get(item.id);
          if (match && match.id) {
            await apiCall("update", "QualityAudits", item, match.id);
          } else {
            await apiCall("create", "QualityAudits", item);
          }
        }
        for (const [rowId] of existingMap.entries()) {
          if (!nextIds.has(rowId) && rowId) {
            await apiCall("delete", "QualityAudits", {}, rowId).catch(() => {});
          }
        }
        return { ok: true, via: "QualityAudits", items: clean };
      } catch {
        _qualityAuditsSheetAvailable = false;
      }
    }

    await appConfigAPI.set("quality_audits_v1", clean);
    return { ok: true, via: "AppConfig", items: clean };
  },
};

/* ═══════════════════════════════════════════════════════════
 * ROSTER GROUPS — Multi-Group Roster & Access Control
 * Syncs crew roster groups (Flight Crew, Cabin Crew, Dispatch,
 * Engineering, + custom groups) & per-group permissions to
 * Google Sheets ("RosterGroups" -> AppConfig -> Settings) + cache.
 * ═══════════════════════════════════════════════════════════ */
let _rosterGroupsSheetAvailable = null;

function normalizeRosterGroupRecord(g = {}) {
  const positionsRaw = g.positionsJson || g.positions;
  const crewIdsRaw = g.crewIdsJson || g.crewIds;
  const viewRolesRaw = g.viewRolesJson || g.viewRoles;
  const editRolesRaw = g.editRolesJson || g.editRoles;
  const viewUsersRaw = g.viewUsersJson || g.viewUsers;
  const editUsersRaw = g.editUsersJson || g.editUsers;

  return {
    id: safeString(g.id || g.groupId),
    name: safeString(g.name || g.nameAr),
    nameAr: safeString(g.nameAr || g.name),
    description: safeString(g.description),
    color: safeString(g.color, "sky"),
    positions: safeArray(positionsRaw).map((x) => safeString(x)).filter(Boolean),
    crewIds: safeArray(crewIdsRaw).map((x) => safeString(x)).filter(Boolean),
    visibility:
      safeString(g.visibility, "restricted") === "all" ? "all" : "restricted",
    viewRoles: safeArray(viewRolesRaw).map((x) => safeString(x)).filter(Boolean),
    editRoles: safeArray(editRolesRaw).map((x) => safeString(x)).filter(Boolean),
    viewUsers: safeArray(viewUsersRaw).map((x) => safeString(x)).filter(Boolean),
    editUsers: safeArray(editUsersRaw).map((x) => safeString(x)).filter(Boolean),
    isSystem: safeBool(g.isSystem),
    createdBy: safeString(g.createdBy),
    createdAt: safeString(g.createdAt),
    updatedAt: safeString(g.updatedAt),
  };
}

function serializeRosterGroupForSheet(g) {
  const norm = normalizeRosterGroupRecord(g);
  return {
    groupId: norm.id,
    name: norm.name,
    nameAr: norm.nameAr,
    description: norm.description,
    color: norm.color,
    positionsJson: JSON.stringify(norm.positions),
    crewIdsJson: JSON.stringify(norm.crewIds),
    visibility: norm.visibility,
    viewRolesJson: JSON.stringify(norm.viewRoles),
    editRolesJson: JSON.stringify(norm.editRoles),
    viewUsersJson: JSON.stringify(norm.viewUsers),
    editUsersJson: JSON.stringify(norm.editUsers),
    isSystem: Boolean(norm.isSystem),
    createdBy: norm.createdBy,
    createdAt: norm.createdAt || new Date().toISOString(),
    updatedAt: norm.updatedAt || new Date().toISOString(),
  };
}

async function persistRosterGroupsFallback(cleanList) {
  try {
    await appConfigAPI.set("roster_groups_v1", cleanList);
    return { ok: true, via: "AppConfig" };
  } catch {}

  const currentSettings = (await settingsAPI.get().catch(() => null)) || {};
  const prevTabPrefs =
    currentSettings.tabPreferences &&
    typeof currentSettings.tabPreferences === "object"
      ? currentSettings.tabPreferences
      : {};
  await settingsAPI.save({
    tabPreferences: {
      ...prevTabPrefs,
      __rosterGroups: cleanList,
    },
  });
  return { ok: true, via: "Settings" };
}

export const rosterGroupsAPI = {
  list: async () => {
    if (_rosterGroupsSheetAvailable !== false) {
      try {
        const rows = await apiRead("RosterGroups");
        _rosterGroupsSheetAvailable = true;
        const normalized = (rows || [])
          .map((r) =>
            normalizeRosterGroupRecord({
              ...r,
              id: safeString(r.groupId || r.id),
              _sheetRowId: safeString(r.id),
            })
          )
          .filter((x) => x.id);
        if (normalized.length > 0) {
          return writeSheetCache("RosterGroups", normalized);
        }
      } catch {
        _rosterGroupsSheetAvailable = false;
      }
    }

    try {
      const cfgList = await appConfigAPI.get("roster_groups_v1");
      if (Array.isArray(cfgList) && cfgList.length > 0) {
        const normalized = cfgList
          .map((g) => normalizeRosterGroupRecord(g))
          .filter((x) => x.id);
        return writeSheetCache("RosterGroups", normalized);
      }
    } catch {}

    try {
      const s = await settingsAPI.get();
      const sList = s?.tabPreferences?.__rosterGroups;
      if (Array.isArray(sList) && sList.length > 0) {
        const normalized = sList
          .map((g) => normalizeRosterGroupRecord(g))
          .filter((x) => x.id);
        return writeSheetCache("RosterGroups", normalized);
      }
    } catch {}

    return readSheetCache("RosterGroups", []);
  },

  saveAll: async (groupsList = []) => {
    const cleanList = (Array.isArray(groupsList) ? groupsList : [])
      .map((g) => normalizeRosterGroupRecord(g))
      .filter((x) => x.id);

    writeSheetCache("RosterGroups", cleanList);

    if (_rosterGroupsSheetAvailable !== false) {
      try {
        const existingRows = await apiRead("RosterGroups");
        _rosterGroupsSheetAvailable = true;
        const rowByGroupId = new Map();
        (existingRows || []).forEach((r) => {
          const key = safeString(r.groupId || r.id);
          if (key) rowByGroupId.set(key, r);
        });

        const nextIds = new Set(cleanList.map((g) => g.id));
        for (const g of cleanList) {
          const rowPayload = serializeRosterGroupForSheet(g);
          const match = rowByGroupId.get(g.id);
          if (match && match.id) {
            await apiCall("update", "RosterGroups", rowPayload, match.id);
          } else {
            await apiCall("create", "RosterGroups", rowPayload);
          }
        }
        for (const [grpId, row] of rowByGroupId.entries()) {
          if (!nextIds.has(grpId) && row?.id) {
            await apiCall("delete", "RosterGroups", {}, row.id).catch(() => {});
          }
        }
        return { ok: true, via: "RosterGroups", items: cleanList };
      } catch {
        _rosterGroupsSheetAvailable = false;
      }
    }

    await persistRosterGroupsFallback(cleanList);
    return { ok: true, via: "Fallback", items: cleanList };
  },
};

/* ═══════════════════════════════════════════════════════════
 * COMMERCIAL & SALES API (Charter Flights, Quotes, Clients, CRM)
 * ═══════════════════════════════════════════════════════════ */
const SALES_CONFIG_KEY = "aeroops_sales_data_v1";

const DEFAULT_SALES_DATA = {
  trips: [
    {
      id: "TRIP-2026-001",
      title: "VIP Executive Transport",
      client: "Mediterranean Petroleum Corp",
      clientContact: "+218 21 333 4455 · vip@medpetro.ly",
      category: "VIP Charter",
      dep: "HLLM",
      arr: "HECA",
      date: "2026-11-20",
      std: "09:00",
      sta: "11:30",
      aircraft: "5A-GAB",
      paxCount: 8,
      paxNames: [
        "Eng. Mustafa Al-Drissi (CEO)",
        "Dr. Omar Mansour (CFO)",
        "Tariq Belhaj (Director)",
        "Fawzi Al-Werfali",
        "Kareem Al-Naili",
        "Salim Al-Warfalli",
        "Adel Al-Fitouri",
        "Mahmoud Al-Sharif",
      ],
      price: 28500,
      currency: "USD",
      status: "confirmed",
      dispatched: false,
      handlingNotes: "VIP Lounge Meet & Assist at Mitiga VIP Terminal and Cairo Presidential Lounge. Hot VIP Arabic Cuisine.",
      createdAt: "2026-11-14T10:00:00Z",
    },
    {
      id: "TRIP-2026-002",
      title: "Emergency Air Ambulance (MEDEVAC)",
      client: "SOS International / Tripoli Medical Center",
      clientContact: "+216 71 888 999 · ops@sos-med.org",
      category: "Medevac",
      dep: "HLMS",
      arr: "DTTA",
      date: "2026-11-21",
      std: "14:00",
      sta: "15:15",
      aircraft: "5A-ONE",
      paxCount: 3,
      paxNames: [
        "Ahmed Al-Barasi (ICU Patient)",
        "Dr. Sami Ben Ali (Flight Doctor)",
        "Nurse Fatima Al-Gazzah",
      ],
      price: 16800,
      currency: "USD",
      status: "quoted",
      dispatched: false,
      handlingNotes: "Ramp ambulance access required at HLMS & DTTA. Oxygen bottle clearance approved.",
      createdAt: "2026-11-15T08:30:00Z",
    },
    {
      id: "TRIP-2026-003",
      title: "Corporate Oil Field Crew Rotation",
      client: "Waha Oil Company",
      clientContact: "+218 21 444 8899 · logistics@wahaoil.ly",
      category: "Corporate Shuttle",
      dep: "HLLM",
      arr: "HLDF",
      date: "2026-11-22",
      std: "06:30",
      sta: "08:00",
      aircraft: "5A-AAA",
      paxCount: 120,
      paxNames: ["Waha Field Technicians & Drilling Crew (Shift A)"],
      price: 34000,
      currency: "USD",
      status: "contracted",
      dispatched: false,
      handlingNotes: "Field airstrip safety inspection completed. Standard cold meals & water crates.",
      createdAt: "2026-11-15T12:00:00Z",
    },
    {
      id: "TRIP-2026-004",
      title: "AOG Aircraft Engine & Spare Parts Rush",
      client: "Air France Cargo Logistics",
      clientContact: "+33 1 48 64 22 11 · aog@airfrance.com",
      category: "Cargo Charter",
      dep: "LFPO",
      arr: "HLLM",
      date: "2026-11-23",
      std: "22:00",
      sta: "01:30",
      aircraft: "5A-GAB",
      paxCount: 0,
      paxNames: ["Cargo Only — 3,200 kg CFM56 Turbine Spares"],
      price: 31500,
      currency: "USD",
      status: "inquiry",
      dispatched: false,
      handlingNotes: "Direct ramp loading onto cargo high-loader. Customs expedited clearance pre-filed.",
      createdAt: "2026-11-16T06:00:00Z",
    },
    {
      id: "TRIP-2026-005",
      title: "Diplomatic Delegation — Regional Summit",
      client: "Ministry of Foreign Affairs",
      clientContact: "+218 21 555 1122 · protocol@foreign.gov.ly",
      category: "Government",
      dep: "HLLM",
      arr: "OEJN",
      date: "2026-11-25",
      std: "10:00",
      sta: "13:30",
      aircraft: "5A-GAB",
      paxCount: 12,
      paxNames: [
        "H.E. Minister of State",
        "Ambassador Al-Fitouri",
        "Undersecretary Mansour",
        "Diplomatic Security Team (6 officers)",
        "Protocol Attaché (3 staff)",
      ],
      price: 42000,
      currency: "USD",
      status: "dispatched",
      dispatched: true,
      dispatchedFlightNo: "5S-CH05",
      handlingNotes: "Royal / State Protocol reception at Jeddah International Royal Terminal.",
      createdAt: "2026-11-13T09:00:00Z",
    },
  ],
  quotes: [
    {
      id: "QT-2026-101",
      client: "Mediterranean Petroleum Corp",
      dep: "HLLM",
      arr: "LTFM",
      aircraft: "5A-GAB",
      blockHours: 3.2,
      hourlyRate: 3800,
      baseCost: 12160,
      landingFees: 1800,
      handlingFees: 2100,
      navFees: 1200,
      crewHotel: 800,
      vipCatering: 900,
      subtotal: 18960,
      marginPct: 15,
      totalPrice: 21804,
      currency: "USD",
      expiryDate: "2026-11-28",
      status: "Accepted",
      notes: "Valid for 14 days. Aircraft subject to prior sale.",
      createdAt: "2026-11-14T11:00:00Z",
    },
    {
      id: "QT-2026-102",
      client: "Air Partner UK / EMEA Broker",
      dep: "HLMS",
      arr: "LIRF",
      aircraft: "5A-ONE",
      blockHours: 2.5,
      hourlyRate: 4200,
      baseCost: 10500,
      landingFees: 1500,
      handlingFees: 1800,
      navFees: 900,
      crewHotel: 0,
      vipCatering: 500,
      subtotal: 15200,
      marginPct: 12,
      totalPrice: 17024,
      currency: "USD",
      expiryDate: "2026-11-26",
      status: "Sent",
      notes: "Net 15 payment terms for authorized broker.",
      createdAt: "2026-11-15T09:30:00Z",
    },
    {
      id: "QT-2026-103",
      client: "Jetex Flight Support",
      dep: "HLLB",
      arr: "HBEH",
      aircraft: "5A-GAB",
      blockHours: 1.8,
      hourlyRate: 3600,
      baseCost: 6480,
      landingFees: 1200,
      handlingFees: 1400,
      navFees: 600,
      crewHotel: 0,
      vipCatering: 400,
      subtotal: 10080,
      marginPct: 10,
      totalPrice: 11088,
      currency: "USD",
      expiryDate: "2026-11-24",
      status: "Draft",
      notes: "Awaiting client confirmation of passenger count.",
      createdAt: "2026-11-16T07:15:00Z",
    },
  ],
  clients: [
    {
      id: "CLI-01",
      name: "Mediterranean Petroleum Corp",
      category: "Corporate",
      contactPerson: "Eng. Mustafa Al-Drissi",
      phone: "+218 21 333 4455",
      whatsapp: "+218 91 234 5678",
      email: "vip@medpetro.ly",
      city: "Tripoli, Libya",
      paymentTerms: "50% Deposit / Balance on Flight",
      creditLimit: 150000,
      totalSpend: 420000,
      bookingsCount: 16,
      rating: 5,
      notes: "High priority VIP client. Always requires hot Arabic catering.",
    },
    {
      id: "CLI-02",
      name: "Air Partner UK / EMEA Broker",
      category: "Aviation Broker",
      contactPerson: "Edward Sterling",
      phone: "+44 20 7946 0123",
      whatsapp: "+44 77 0090 0456",
      email: "charter@airpartner.com",
      city: "London, UK",
      paymentTerms: "Prepayment in Full",
      creditLimit: 250000,
      totalSpend: 680000,
      bookingsCount: 24,
      rating: 5,
      notes: "Global charter broker. Prompt wire transfers.",
    },
    {
      id: "CLI-03",
      name: "Waha Oil Logistics",
      category: "Oil & Gas Corporate",
      contactPerson: "Adel Al-Fitouri",
      phone: "+218 21 444 8899",
      whatsapp: "+218 92 555 4321",
      email: "logistics@wahaoil.ly",
      city: "Tripoli / Waha Field",
      paymentTerms: "Net 30 Days",
      creditLimit: 500000,
      totalSpend: 1250000,
      bookingsCount: 48,
      rating: 4,
      notes: "Long-term corporate shuttles for engineering crew.",
    },
    {
      id: "CLI-04",
      name: "Jetex Flight Support FBO",
      category: "Aviation Broker",
      contactPerson: "Karim Haddad",
      phone: "+971 4 212 4000",
      whatsapp: "+971 50 123 4567",
      email: "charter@jetex.com",
      city: "Dubai, UAE",
      paymentTerms: "Net 15 Days",
      creditLimit: 200000,
      totalSpend: 310000,
      bookingsCount: 11,
      rating: 5,
      notes: "VIP FBO and luxury charter operator.",
    },
    {
      id: "CLI-05",
      name: "SOS International Medevac",
      category: "Medical Evacuation",
      contactPerson: "Dr. Marc Dubois",
      phone: "+33 1 55 63 33 00",
      whatsapp: "+33 6 12 34 56 78",
      email: "ops@sos-med.org",
      city: "Paris / Tunis",
      paymentTerms: "Letter of Guarantee (LOG)",
      creditLimit: 100000,
      totalSpend: 240000,
      bookingsCount: 14,
      rating: 5,
      notes: "Urgent medical evacuation flights. Requires immediate dispatch response.",
    },
  ],
  contracts: [
    {
      id: "CNT-2026-001",
      tripId: "TRIP-2026-001",
      invoiceNo: "INV-2026-088",
      client: "Mediterranean Petroleum Corp",
      amount: 28500,
      currency: "USD",
      status: "Paid",
      paymentDate: "2026-11-15",
      dueDate: "2026-11-19",
      terms: "100% Prepayment Received",
    },
    {
      id: "CNT-2026-002",
      tripId: "TRIP-2026-003",
      invoiceNo: "INV-2026-089",
      client: "Waha Oil Company",
      amount: 34000,
      currency: "USD",
      status: "Partial",
      depositAmount: 17000,
      dueDate: "2026-12-15",
      terms: "50% Advance Received, 50% Net 30",
    },
    {
      id: "CNT-2026-003",
      tripId: "TRIP-2026-005",
      invoiceNo: "INV-2026-090",
      client: "Ministry of Foreign Affairs",
      amount: 42000,
      currency: "USD",
      status: "Unpaid",
      dueDate: "2026-11-30",
      terms: "Government PO Order — Net 15",
    },
  ],
  emptyLegs: [
    {
      id: "EL-2026-01",
      dep: "HECA",
      arr: "HLLM",
      date: "2026-11-21",
      windowStart: "12:00",
      windowEnd: "18:00",
      aircraft: "5A-GAB",
      seats: 12,
      standardPrice: 28500,
      emptyLegPrice: 13500,
      currency: "USD",
      discountPct: 53,
      status: "Available",
      originReason: "Return leg after VIP Cairo drop-off",
    },
    {
      id: "EL-2026-02",
      dep: "DTTA",
      arr: "HLMS",
      date: "2026-11-22",
      windowStart: "09:00",
      windowEnd: "15:00",
      aircraft: "5A-ONE",
      seats: 6,
      standardPrice: 16800,
      emptyLegPrice: 8200,
      currency: "USD",
      discountPct: 51,
      status: "Available",
      originReason: "Learjet repositioning after Tunis Medevac",
    },
    {
      id: "EL-2026-03",
      dep: "OEJN",
      arr: "HLLM",
      date: "2026-11-26",
      windowStart: "14:00",
      windowEnd: "20:00",
      aircraft: "5A-GAB",
      seats: 12,
      standardPrice: 42000,
      emptyLegPrice: 19500,
      currency: "USD",
      discountPct: 54,
      status: "Available",
      originReason: "Ferry return from Jeddah Summit",
    },
  ],
};

export const salesAPI = {
  getSalesData: async () => {
    try {
      const cfg = await appConfigAPI.get(SALES_CONFIG_KEY);
      if (cfg && typeof cfg === "object" && Array.isArray(cfg.trips)) {
        writeSheetCache("SalesData", cfg);
        return cfg;
      }
    } catch {}
    const cached = readSheetCache("SalesData", null);
    if (cached && typeof cached === "object" && Array.isArray(cached.trips)) {
      return cached;
    }
    writeSheetCache("SalesData", DEFAULT_SALES_DATA);
    appConfigAPI.set(SALES_CONFIG_KEY, DEFAULT_SALES_DATA).catch(() => {});
    return DEFAULT_SALES_DATA;
  },

  saveSalesData: async (nextData) => {
    if (!nextData || typeof nextData !== "object") return;
    writeSheetCache("SalesData", nextData);
    try {
      await appConfigAPI.set(SALES_CONFIG_KEY, nextData);
    } catch (e) {
      console.warn("Failed to persist sales data to appConfig:", e);
    }
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("aeroops:sales-data-updated", { detail: nextData }));
    }
    return nextData;
  },
};

/* ═══════════════════════════════════════════════════════════
 * TOP MANAGEMENT & GENERAL MANAGER HUB API (appConfig + SheetCache)
 * ═══════════════════════════════════════════════════════════ */
const TOP_MANAGEMENT_CONFIG_KEY = "aeroops_top_management_v1";

const DEFAULT_TOP_MANAGEMENT_DATA = {
  directives: [
    {
      id: "DIR-2026-01",
      title: "Q4 Charter Expansion & Dispatch Punctuality Mandate",
      titleAr: "تعميم المدير العام: التوسع التجاري للربع الرابع والانضباط التشغيلي",
      department: "All Departments",
      priority: "urgent",
      issuedBy: "General Manager",
      issuedAt: "2026-11-15",
      deadline: "2026-12-15",
      status: "Active",
      body: "All dispatch, flight crew, and CAMO teams must maintain >= 96% on-time departure performance and prioritize Medevac & VIP charter readiness ahead of Q4 peak travel.",
      acknowledgedBy: ["Dispatcher", "Chief Pilot"],
    },
    {
      id: "DIR-2026-02",
      title: "MEL Rectification & Zero-Overdue Policy",
      titleAr: "توجيه الإدارة العليا: إغلاق بنود MEL قبل انتهاء المهلة النظامية",
      department: "CAMO & Maintenance",
      priority: "high",
      issuedBy: "Accountable Manager / GM",
      issuedAt: "2026-11-12",
      deadline: "2026-11-30",
      status: "Active",
      body: "Engineering and CAMO must escalate any Category B/C MEL within 48 hours of due expiry directly to Senior Management for proactive slot allocation.",
      acknowledgedBy: ["CAMO Manager"],
    },
  ],
  approvals: [
    {
      id: "APR-2026-01",
      category: "Charter Commercial",
      title: "12% Corporate Volume Discount — Waha Oil Q4 Contract",
      titleAr: "اعتماد خصم تعاقدي 12% لعقد شركة الواحة للنفط للربع الرابع",
      requestedBy: "Commercial Sales Dept",
      department: "Sales & Charter",
      impact: "$34,000 Contract · +4 Rotations/Mo",
      priority: "high",
      status: "Pending",
      createdAt: "2026-11-18",
      decisionNotes: "",
      decidedBy: "",
      decidedAt: "",
    },
    {
      id: "APR-2026-02",
      category: "Fleet & CAMO",
      title: "Approve Deferred Maintenance Check Window — 5A-ONE",
      titleAr: "اعتماد جدول الفحص الهندسي المجدول للطائرة 5A-ONE",
      requestedBy: "CAMO Engineering",
      department: "CAMO",
      impact: "48h Planned Downtime · Zero Charter Conflict",
      priority: "normal",
      status: "Pending",
      createdAt: "2026-11-17",
      decisionNotes: "",
      decidedBy: "",
      decidedAt: "",
    },
    {
      id: "APR-2026-03",
      category: "Crew & Operations",
      title: "External Line Training & LPC Simulator Budget Authorization",
      titleAr: "اعتماد ميزانية التدريب الدوري والمحاكي لأطقم القيادة",
      requestedBy: "Training Manager",
      department: "Training",
      impact: "$18,500 · 6 Cockpit Crew Recertification",
      priority: "normal",
      status: "Approved",
      createdAt: "2026-11-10",
      decisionNotes: "Approved by GM for Q4 compliance.",
      decidedBy: "General Manager",
      decidedAt: "2026-11-11",
    },
  ],
  strategicTargets: [
    {
      id: "TGT-01",
      metricKey: "otp",
      labelEn: "On-Time Departure Performance",
      labelAr: "معدل دقة الإقلاع بالموعد (OTP)",
      department: "Flight Operations",
      targetValue: 95,
      unit: "%",
    },
    {
      id: "TGT-02",
      metricKey: "fleetReady",
      labelEn: "Fleet Serviceability Rate",
      labelAr: "نسبة جاهزية الأسطول للطيران",
      department: "CAMO & Fleet",
      targetValue: 90,
      unit: "%",
    },
    {
      id: "TGT-03",
      metricKey: "revenue",
      labelEn: "Quarterly Charter Sales Revenue",
      labelAr: "مستهدف إيرادات المبيعات والرحلات العارضة",
      department: "Sales & Charter",
      targetValue: 250000,
      unit: "USD",
    },
    {
      id: "TGT-04",
      metricKey: "capaClosure",
      labelEn: "Quality & CAPA Closure Rate",
      labelAr: "نسبة إغلاق ملاحظات الجودة (CAPA)",
      department: "Quality & Safety",
      targetValue: 92,
      unit: "%",
    },
  ],
  boardMemos: [
    {
      id: "MEM-2026-01",
      title: "Monthly Executive Ops & Commercial Review",
      titleAr: "مذكرة مراجعة الأداء التشغيلي والتجاري الشهرية",
      meetingDate: "2026-11-25",
      owner: "General Manager & Dept Heads",
      status: "Scheduled",
      summary: "Review Q4 charter revenue pipeline, fleet check slots, FTL crew utilization, and CAA compliance audit readiness.",
    },
  ],
};

export const topManagementAPI = {
  getData: async () => {
    try {
      const cfg = await appConfigAPI.get(TOP_MANAGEMENT_CONFIG_KEY);
      if (cfg && typeof cfg === "object" && Array.isArray(cfg.directives)) {
        writeSheetCache("TopManagementData", cfg);
        return cfg;
      }
    } catch {}
    const cached = readSheetCache("TopManagementData", null);
    if (cached && typeof cached === "object" && Array.isArray(cached.directives)) {
      return cached;
    }
    writeSheetCache("TopManagementData", DEFAULT_TOP_MANAGEMENT_DATA);
    appConfigAPI.set(TOP_MANAGEMENT_CONFIG_KEY, DEFAULT_TOP_MANAGEMENT_DATA).catch(() => {});
    return DEFAULT_TOP_MANAGEMENT_DATA;
  },

  saveData: async (nextData) => {
    if (!nextData || typeof nextData !== "object") return;
    writeSheetCache("TopManagementData", nextData);
    try {
      await appConfigAPI.set(TOP_MANAGEMENT_CONFIG_KEY, nextData);
    } catch (e) {
      console.warn("Failed to persist top management data to appConfig:", e);
    }
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("aeroops:top-management-updated", { detail: nextData }));
    }
    return nextData;
  },
};

/* ═══════════════════════════════════════════════════════════
 * GROUND SERVICES LOG (Google Sheets AppConfig Persistence)
 * Stores a durable map of flightId -> groundServices record
 * in the AppConfig Google Sheet (with transparent chunking
 * & local cache) so prior entries on past flights always load.
 * ═══════════════════════════════════════════════════════════ */
const GROUND_SERVICES_LOG_KEY = "ground_services_records_v1";

function buildFlightGsKey(flight) {
  if (!flight) return "";
  if (flight.id && !String(flight.id).startsWith("flight_virtual_")) {
    return String(flight.id).trim();
  }
  const fn = safeString(flight.flightNo).replace(/\s+/g, "").toUpperCase();
  const dt = safeString(flight.std || flight.sta).slice(0, 10);
  const dep = safeString(flight.dep).toUpperCase();
  const arr = safeString(flight.arr).toUpperCase();
  return fn || dt ? `virt_${fn}_${dt}_${dep}_${arr}` : "";
}

export const groundServicesLogAPI = {
  getKey: buildFlightGsKey,

  getAll: async (opts = {}) => {
    const cached = readSheetCache("GroundServicesLog", {});
    try {
      const remote = await appConfigAPI.get(GROUND_SERVICES_LOG_KEY, opts);
      if (remote && typeof remote === "object" && !Array.isArray(remote)) {
        const merged = { ...(cached && typeof cached === "object" ? cached : {}), ...remote };
        writeSheetCache("GroundServicesLog", merged);
        return merged;
      }
    } catch {}
    return cached && typeof cached === "object" ? cached : {};
  },

  saveRecord: async (flight, groundServices) => {
    const key = buildFlightGsKey(flight);
    if (!key || !groundServices || typeof groundServices !== "object") return false;
    const compact = {
      ...groundServices,
      __flightMeta: {
        id: safeString(flight?.id),
        flightNo: safeString(flight?.flightNo),
        acft: safeString(flight?.acft),
        dep: safeString(flight?.dep),
        arr: safeString(flight?.arr),
        std: safeString(flight?.std),
        sta: safeString(flight?.sta),
      },
      handoverLog: Array.isArray(groundServices.handoverLog)
        ? groundServices.handoverLog.slice(0, 20)
        : [],
      events: Array.isArray(groundServices.events)
        ? groundServices.events.slice(0, 15)
        : [],
    };
    const cached = readSheetCache("GroundServicesLog", {});
    const nextMap = {
      ...(cached && typeof cached === "object" ? cached : {}),
      [key]: compact,
    };
    writeSheetCache("GroundServicesLog", nextMap);
    try {
      await appConfigAPI.set(GROUND_SERVICES_LOG_KEY, nextMap);
      return true;
    } catch (e) {
      console.warn("Failed to persist Ground Services record to Google Sheets:", e);
      return false;
    }
  },

  mergeIntoFlights: (flightsList = [], recordsMap = {}) => {
    if (!recordsMap || typeof recordsMap !== "object") return flightsList;
    return (flightsList || []).map((f) => {
      if (!f) return f;
      const key = buildFlightGsKey(f);
      const saved = recordsMap[key] || (f.id ? recordsMap[String(f.id)] : null);
      if (!saved || typeof saved !== "object") return f;
      const curTime = String(f.groundServices?.updatedAt || f.groundServices?.claimedAt || "");
      const savedTime = String(saved.updatedAt || saved.claimedAt || "");
      if (!f.groundServices || savedTime >= curTime) {
        return { ...f, groundServices: saved };
      }
      return f;
    });
  },
};

/* ═══════════════════════════════════════════════════════════
 * INTERNAL SYSTEM MESSAGES API — الرسائل الداخلية بين المسؤول والمستخدمين
 * Stored via AppConfig ("AeroOpsSystemMessages") with local cache sync.
 * ═══════════════════════════════════════════════════════════ */
const SYSTEM_MESSAGES_KEY = "AeroOpsSystemMessages";
const SYSTEM_MESSAGES_CACHE = "SystemMessages";
const MESSAGE_GROUPS_KEY = "AeroOpsMessageGroups";
const MESSAGE_GROUPS_CACHE = "MessageGroups";
const MAX_SYSTEM_MESSAGES = 300;

export const getMessageUserKey = (u) =>
  String(u?.id || u?.email || u?.username || u?.crewId || "").trim().toLowerCase();

const getAllUserMessageKeys = (u) => {
  if (!u || typeof u !== "object") return [];
  return Array.from(
    new Set(
      [u.id, u.email, u.username, u.crewId]
        .map((x) => String(x || "").trim().toLowerCase())
        .filter(Boolean)
    )
  );
};

export const canUserSeeMessage = (msg, u, isAdmin = false) => {
  if (!msg || !u) return false;
  const uKeys = getAllUserMessageKeys(u);
  if (uKeys.length === 0) return false;
  const uKeySet = new Set(uKeys);

  const deletedBy = Array.isArray(msg.deletedBy)
    ? msg.deletedBy.map((x) => String(x || "").trim().toLowerCase())
    : [];
  if (uKeys.some((k) => deletedBy.includes(k))) return false;

  const senderKeys = [msg.senderId, msg.senderEmail, msg.senderUsername]
    .map((x) => String(x || "").trim().toLowerCase())
    .filter(Boolean);
  if (senderKeys.some((k) => uKeySet.has(k))) {
    return true;
  }

  const rawType = String(msg.recipientType || "").trim().toLowerCase();
  const hasSingleTarget = Boolean(
    msg.recipientId || msg.recipientEmail || msg.recipientUsername || msg.recipientCrewId
  );
  const hasMultiTarget =
    (Array.isArray(msg.recipientIds) && msg.recipientIds.length > 0) ||
    (Array.isArray(msg.recipientEmails) && msg.recipientEmails.length > 0);
  const rType = rawType || (hasMultiTarget ? "custom" : hasSingleTarget ? "user" : "all");

  if (rType === "all") return true;

  if (rType === "admin") {
    if (!isAdmin) return false;
    if (!hasSingleTarget) return true;
    const targets = [
      msg.recipientId,
      msg.recipientEmail,
      msg.recipientUsername,
      msg.recipientCrewId,
    ]
      .map((x) => String(x || "").trim().toLowerCase())
      .filter(Boolean);
    return targets.some((t) => uKeySet.has(t));
  }

  if (rType === "department") {
    const uDept = String(u?.department || "").trim().toLowerCase();
    const targetDept = String(msg.recipientId || msg.recipientName || "").trim().toLowerCase();
    return Boolean(
      targetDept &&
        uDept &&
        (uDept === targetDept || uDept.includes(targetDept) || targetDept.includes(uDept))
    );
  }

  if (rType === "custom") {
    const targets = [
      ...(Array.isArray(msg.recipientIds) ? msg.recipientIds : []),
      ...(Array.isArray(msg.recipientEmails) ? msg.recipientEmails : []),
      ...(Array.isArray(msg.recipientUsernames) ? msg.recipientUsernames : []),
    ]
      .map((x) => String(x || "").trim().toLowerCase())
      .filter(Boolean);
    return targets.some((t) => uKeySet.has(t));
  }

  if (rType === "user") {
    const targets = [
      msg.recipientId,
      msg.recipientEmail,
      msg.recipientUsername,
      msg.recipientCrewId,
    ]
      .map((x) => String(x || "").trim().toLowerCase())
      .filter(Boolean);
    return targets.some((t) => uKeySet.has(t));
  }

  return false;
};

export const getUnreadMessagesCount = (messages = [], u, isAdmin = false) => {
  const uKeys = getAllUserMessageKeys(u);
  if (uKeys.length === 0 || !Array.isArray(messages)) return 0;
  const uKeySet = new Set(uKeys);
  return messages.filter((m) => {
    if (!canUserSeeMessage(m, u, isAdmin)) return false;
    const senderKeys = [m.senderId, m.senderEmail, m.senderUsername]
      .map((x) => String(x || "").trim().toLowerCase())
      .filter(Boolean);
    if (senderKeys.some((k) => uKeySet.has(k))) return false;
    const readBy = Array.isArray(m.readBy)
      ? m.readBy.map((x) => String(x || "").trim().toLowerCase())
      : [];
    const deletedBy = Array.isArray(m.deletedBy)
      ? m.deletedBy.map((x) => String(x || "").trim().toLowerCase())
      : [];
    if (uKeys.some((k) => deletedBy.includes(k))) return false;
    return !uKeys.some((k) => readBy.includes(k));
  }).length;
};

const emitMessagesUpdated = () => {
  if (typeof window !== "undefined") {
    try {
      window.dispatchEvent(new CustomEvent("aeroops:messagesUpdated"));
    } catch {}
  }
};

export const messagesAPI = {
  getCached: () => {
    const list = readSheetCache(SYSTEM_MESSAGES_CACHE, []);
    return Array.isArray(list) ? list : [];
  },
  list: async (opts = {}) => {
    try {
      const remote = await appConfigAPI.get(SYSTEM_MESSAGES_KEY, opts);
      if (Array.isArray(remote)) {
        const sorted = [...remote].sort((a, b) =>
          String(b.createdAt || "").localeCompare(String(a.createdAt || ""))
        );
        writeSheetCache(SYSTEM_MESSAGES_CACHE, sorted);
        return sorted;
      }
    } catch {
      // fall back to local cache
    }
    const cached = readSheetCache(SYSTEM_MESSAGES_CACHE, []);
    return Array.isArray(cached) ? cached : [];
  },
  send: async (msg) => {
    const nowIso = new Date().toISOString();
    const senderKey = String(msg.senderId || msg.senderEmail || msg.senderUsername || "").trim().toLowerCase();
    const recipientIds = Array.isArray(msg.recipientIds)
      ? Array.from(new Set(msg.recipientIds.map((x) => String(x || "").trim().toLowerCase()).filter(Boolean)))
      : [];
    const recipientEmails = Array.isArray(msg.recipientEmails)
      ? Array.from(new Set(msg.recipientEmails.map((x) => String(x || "").trim().toLowerCase()).filter(Boolean)))
      : [];
    const recipientUsernames = Array.isArray(msg.recipientUsernames)
      ? Array.from(new Set(msg.recipientUsernames.map((x) => String(x || "").trim().toLowerCase()).filter(Boolean)))
      : [];
    const inferredType =
      msg.recipientId || msg.recipientEmail || msg.recipientUsername || msg.recipientCrewId
        ? "user"
        : recipientIds.length > 0 || recipientEmails.length > 0
        ? "custom"
        : "user";
    const resolvedType = ["all", "department", "custom", "user", "admin"].includes(msg.recipientType)
      ? msg.recipientType
      : inferredType;
    const created = {
      id: `msg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      subject: safeString(msg.subject).slice(0, 140),
      body: safeString(msg.body).slice(0, 2000),
      priority: ["normal", "important", "urgent"].includes(msg.priority) ? msg.priority : "normal",
      recipientType: resolvedType,
      recipientId: safeString(msg.recipientId).trim(),
      recipientEmail: safeString(msg.recipientEmail).trim().toLowerCase(),
      recipientUsername: safeString(msg.recipientUsername).trim().toLowerCase(),
      recipientCrewId: safeString(msg.recipientCrewId).trim().toLowerCase(),
      recipientName: safeString(msg.recipientName),
      recipientIds,
      recipientEmails,
      recipientUsernames,
      senderId: senderKey,
      senderName: safeString(msg.senderName, "User"),
      senderEmail: safeString(msg.senderEmail).trim().toLowerCase(),
      senderUsername: safeString(msg.senderUsername).trim().toLowerCase(),
      fromAdmin: Boolean(msg.fromAdmin),
      replyToId: safeString(msg.replyToId),
      deliveredBy: senderKey ? [senderKey] : [],
      readBy: senderKey ? [senderKey] : [],
      savedBy: [],
      deletedBy: [],
      createdAt: nowIso,
    };
    const existing = await messagesAPI.list({ force: true }).catch(() => messagesAPI.getCached());
    const next = [created, ...existing.filter((x) => x && x.id !== created.id)].slice(0, MAX_SYSTEM_MESSAGES);
    writeSheetCache(SYSTEM_MESSAGES_CACHE, next);
    emitMessagesUpdated();
    await syncMessagesRemote(next);
    return created;
  },
  markDeliveredBulk: async (ids = [], userKey) => {
    const uk = String(userKey || "").trim().toLowerCase();
    if (!uk || !Array.isArray(ids) || ids.length === 0) return;
    const idSet = new Set(ids.map(String));
    const existing = messagesAPI.getCached();
    let changed = false;
    const next = existing.map((m) => {
      if (!idSet.has(String(m.id))) return m;
      const senderKey = String(m.senderId || m.senderEmail || "").trim().toLowerCase();
      if (senderKey === uk) return m;
      const deliveredBy = Array.isArray(m.deliveredBy) ? m.deliveredBy : [];
      if (deliveredBy.includes(uk)) return m;
      changed = true;
      return { ...m, deliveredBy: [...deliveredBy, uk] };
    });
    if (!changed) return;
    writeSheetCache(SYSTEM_MESSAGES_CACHE, next);
    emitMessagesUpdated();
    await syncMessagesRemote(next);
  },
  markRead: async (id, userKey) => {
    const uk = String(userKey || "").trim().toLowerCase();
    if (!id || !uk) return;
    const existing = messagesAPI.getCached();
    let changed = false;
    const next = existing.map((m) => {
      if (String(m.id) !== String(id)) return m;
      const readBy = Array.isArray(m.readBy) ? m.readBy : [];
      const deliveredBy = Array.isArray(m.deliveredBy) ? m.deliveredBy : [];
      if (readBy.includes(uk) && deliveredBy.includes(uk)) return m;
      changed = true;
      return {
        ...m,
        readBy: readBy.includes(uk) ? readBy : [...readBy, uk],
        deliveredBy: deliveredBy.includes(uk) ? deliveredBy : [...deliveredBy, uk],
      };
    });
    if (!changed) return;
    writeSheetCache(SYSTEM_MESSAGES_CACHE, next);
    emitMessagesUpdated();
    await syncMessagesRemote(next);
  },
  markAllRead: async (userKey, ids = []) => {
    const uk = String(userKey || "").trim().toLowerCase();
    if (!uk) return;
    const idSet = new Set((ids || []).map(String));
    const existing = messagesAPI.getCached();
    let changed = false;
    const next = existing.map((m) => {
      if (idSet.size > 0 && !idSet.has(String(m.id))) return m;
      const readBy = Array.isArray(m.readBy) ? m.readBy : [];
      const deliveredBy = Array.isArray(m.deliveredBy) ? m.deliveredBy : [];
      if (readBy.includes(uk) && deliveredBy.includes(uk)) return m;
      changed = true;
      return {
        ...m,
        readBy: readBy.includes(uk) ? readBy : [...readBy, uk],
        deliveredBy: deliveredBy.includes(uk) ? deliveredBy : [...deliveredBy, uk],
      };
    });
    if (!changed) return;
    writeSheetCache(SYSTEM_MESSAGES_CACHE, next);
    emitMessagesUpdated();
    await syncMessagesRemote(next);
  },
  toggleSaved: async (id, userKey) => {
    const uk = String(userKey || "").trim().toLowerCase();
    if (!id || !uk) return false;
    const existing = messagesAPI.getCached();
    let isNowSaved = false;
    const next = existing.map((m) => {
      if (String(m.id) !== String(id)) return m;
      const savedBy = Array.isArray(m.savedBy) ? m.savedBy : [];
      if (savedBy.includes(uk)) {
        isNowSaved = false;
        return { ...m, savedBy: savedBy.filter((x) => x !== uk) };
      }
      isNowSaved = true;
      return { ...m, savedBy: [...savedBy, uk] };
    });
    writeSheetCache(SYSTEM_MESSAGES_CACHE, next);
    emitMessagesUpdated();
    await syncMessagesRemote(next);
    return isNowSaved;
  },
  hideForUser: async (id, userKey) => {
    const uk = String(userKey || "").trim().toLowerCase();
    if (!id || !uk) return;
    const existing = messagesAPI.getCached();
    const next = existing.map((m) => {
      if (String(m.id) !== String(id)) return m;
      const deletedBy = Array.isArray(m.deletedBy) ? m.deletedBy : [];
      if (deletedBy.includes(uk)) return m;
      return { ...m, deletedBy: [...deletedBy, uk] };
    });
    writeSheetCache(SYSTEM_MESSAGES_CACHE, next);
    emitMessagesUpdated();
    await syncMessagesRemote(next);
  },
  remove: async (id) => {
    if (!id) return;
    const existing = messagesAPI.getCached();
    const next = existing.filter((m) => String(m.id) !== String(id));
    writeSheetCache(SYSTEM_MESSAGES_CACHE, next);
    emitMessagesUpdated();
    await syncMessagesRemote(next);
  },
};

const OFFLINE_OUTBOX_LS_KEY = "aeroops.offlineOutbox.v1";
const queueOutboxEvent = ({ type, key = "", payload, labelAr = "", labelEn = "" }) => {
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(OFFLINE_OUTBOX_LS_KEY);
    const list = raw ? JSON.parse(raw) : [];
    const current = Array.isArray(list) ? list : [];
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
    const next = key
      ? [...current.filter((x) => !(x && x.type === type && x.key === String(key))), item]
      : [...current, item];
    window.localStorage.setItem(OFFLINE_OUTBOX_LS_KEY, JSON.stringify(next.slice(-60)));
    window.dispatchEvent(new CustomEvent("aeroops:offlineOutboxChanged", { detail: next.slice(-60) }));
  } catch {}
};

const syncMessagesRemote = async (next) => {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    queueOutboxEvent({
      type: "SAVE_SYSTEM_MESSAGES",
      key: SYSTEM_MESSAGES_KEY,
      payload: { messages: next },
      labelAr: "مزامنة الرسائل الداخلية",
      labelEn: "Sync internal messages",
    });
    return;
  }
  try {
    await appConfigAPI.set(SYSTEM_MESSAGES_KEY, next);
  } catch (e) {
    console.warn("Message sync deferred to offline outbox:", e);
    queueOutboxEvent({
      type: "SAVE_SYSTEM_MESSAGES",
      key: SYSTEM_MESSAGES_KEY,
      payload: { messages: next },
      labelAr: "مزامنة الرسائل الداخلية",
      labelEn: "Sync internal messages",
    });
  }
};

const syncMessageGroupsRemote = async (next) => {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    queueOutboxEvent({
      type: "SAVE_MESSAGE_GROUPS",
      key: MESSAGE_GROUPS_KEY,
      payload: { groups: next },
      labelAr: "مزامنة مجموعات الرسائل",
      labelEn: "Sync message groups",
    });
    return;
  }
  try {
    await appConfigAPI.set(MESSAGE_GROUPS_KEY, next);
  } catch {
    queueOutboxEvent({
      type: "SAVE_MESSAGE_GROUPS",
      key: MESSAGE_GROUPS_KEY,
      payload: { groups: next },
      labelAr: "مزامنة مجموعات الرسائل",
      labelEn: "Sync message groups",
    });
  }
};

export const messageGroupsAPI = {
  getCached: () => {
    const list = readSheetCache(MESSAGE_GROUPS_CACHE, []);
    return Array.isArray(list) ? list : [];
  },
  list: async (opts = {}) => {
    try {
      const remote = await appConfigAPI.get(MESSAGE_GROUPS_KEY, opts);
      if (Array.isArray(remote)) {
        writeSheetCache(MESSAGE_GROUPS_CACHE, remote);
        return remote;
      }
    } catch {}
    return messageGroupsAPI.getCached();
  },
  saveGroup: async ({ name, userIds = [], userEmails = [] }) => {
    const cleanName = safeString(name).trim().slice(0, 80);
    if (!cleanName) return null;
    const existing = await messageGroupsAPI.list({ force: true }).catch(() => messageGroupsAPI.getCached());
    const newGroup = {
      id: `grp_${Date.now().toString(36)}`,
      name: cleanName,
      userIds: Array.from(new Set(userIds.map((x) => String(x || "").trim().toLowerCase()).filter(Boolean))),
      userEmails: Array.from(new Set(userEmails.map((x) => String(x || "").trim().toLowerCase()).filter(Boolean))),
      createdAt: new Date().toISOString(),
    };
    const next = [newGroup, ...existing.filter((g) => g && g.name !== cleanName)].slice(0, 40);
    writeSheetCache(MESSAGE_GROUPS_CACHE, next);
    await syncMessageGroupsRemote(next);
    return newGroup;
  },
  removeGroup: async (id) => {
    const existing = messageGroupsAPI.getCached();
    const next = existing.filter((g) => String(g.id) !== String(id));
    writeSheetCache(MESSAGE_GROUPS_CACHE, next);
    await syncMessageGroupsRemote(next);
  },
};

/* ═══════════════════════════════════════════════════════════
 * INCIDENT & GENERAL REPORTS API — التبليغات والبلاغات
 * Stored via AppConfig ("AeroOpsIncidentReports") with local cache sync.
 * Regular users submit; Reports Officers (portal.reports_admin) review.
 * ═══════════════════════════════════════════════════════════ */
const INCIDENT_REPORTS_KEY = "AeroOpsIncidentReports";
const INCIDENT_REPORTS_CACHE = "IncidentReports";
const MAX_INCIDENT_REPORTS = 250;

const emitIncidentReportsUpdated = () => {
  if (typeof window !== "undefined") {
    try {
      window.dispatchEvent(new CustomEvent("aeroops:incidentReportsUpdated"));
    } catch {}
  }
};

export const getNewIncidentReportsCount = (reports = []) => {
  if (!Array.isArray(reports)) return 0;
  return reports.filter((r) => r && r.status === "new").length;
};

export const incidentReportsAPI = {
  getCached: () => {
    const list = readSheetCache(INCIDENT_REPORTS_CACHE, []);
    return Array.isArray(list) ? list : [];
  },
  list: async (opts = {}) => {
    try {
      const remote = await appConfigAPI.get(INCIDENT_REPORTS_KEY, opts);
      if (Array.isArray(remote)) {
        const sorted = [...remote].sort((a, b) =>
          String(b.createdAt || "").localeCompare(String(a.createdAt || ""))
        );
        writeSheetCache(INCIDENT_REPORTS_CACHE, sorted);
        return sorted;
      }
    } catch {}
    return incidentReportsAPI.getCached();
  },
  create: async (payload) => {
    const existing = await incidentReportsAPI.list({ force: true }).catch(() => incidentReportsAPI.getCached());
    const year = new Date().getUTCFullYear();
    const seq = String(existing.length + 1).padStart(3, "0");
    const created = {
      id: `rpt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      refNo: `RPT-${year}-${seq}`,
      category: safeString(payload.category, "safety"),
      priority: ["low", "medium", "high", "critical"].includes(payload.priority) ? payload.priority : "medium",
      status: "new",
      title: safeString(payload.title).slice(0, 160),
      description: safeString(payload.description).slice(0, 3000),
      flightNo: safeString(payload.flightNo),
      aircraftReg: safeString(payload.aircraftReg),
      department: safeString(payload.department),
      location: safeString(payload.location),
      anonymous: Boolean(payload.anonymous),
      reporterId: safeString(payload.reporterId),
      reporterName: safeString(payload.reporterName, "User"),
      reporterEmail: safeString(payload.reporterEmail).trim().toLowerCase(),
      actualReporterId: safeString(payload.actualReporterId || payload.reporterId),
      actualReporterName: safeString(payload.actualReporterName || payload.reporterName, "User"),
      actualReporterEmail: safeString(payload.actualReporterEmail || payload.reporterEmail).trim().toLowerCase(),
      attachments: Array.isArray(payload.attachments) ? payload.attachments.slice(0, 5) : [],
      officerNotes: "",
      reviewedBy: "",
      reviewedAt: "",
      createdAt: new Date().toISOString(),
    };
    const next = [created, ...existing.filter((x) => x && x.id !== created.id)].slice(0, MAX_INCIDENT_REPORTS);
    writeSheetCache(INCIDENT_REPORTS_CACHE, next);
    emitIncidentReportsUpdated();
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      queueOutboxEvent({
        type: "SAVE_INCIDENT_REPORTS",
        key: INCIDENT_REPORTS_KEY,
        payload: { reports: next },
        labelAr: "مزامنة بلاغ جديد ومرفقاته",
        labelEn: "Sync new incident report & attachments",
      });
      return { ...created, pendingSync: true };
    }
    try {
      await appConfigAPI.set(INCIDENT_REPORTS_KEY, next);
    } catch (e) {
      console.warn("Incident report deferred to offline outbox:", e);
      queueOutboxEvent({
        type: "SAVE_INCIDENT_REPORTS",
        key: INCIDENT_REPORTS_KEY,
        payload: { reports: next },
        labelAr: "مزامنة بلاغ جديد ومرفقاته",
        labelEn: "Sync new incident report & attachments",
      });
      return { ...created, pendingSync: true };
    }
    return created;
  },
  update: async (id, patch) => {
    const existing = incidentReportsAPI.getCached();
    const next = existing.map((r) => (String(r.id) === String(id) ? { ...r, ...patch } : r));
    writeSheetCache(INCIDENT_REPORTS_CACHE, next);
    emitIncidentReportsUpdated();
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      queueOutboxEvent({
        type: "SAVE_INCIDENT_REPORTS",
        key: INCIDENT_REPORTS_KEY,
        payload: { reports: next },
        labelAr: "مزامنة تحديث بلاغ",
        labelEn: "Sync report update",
      });
      return next.find((r) => String(r.id) === String(id)) || null;
    }
    try {
      await appConfigAPI.set(INCIDENT_REPORTS_KEY, next);
    } catch {
      queueOutboxEvent({
        type: "SAVE_INCIDENT_REPORTS",
        key: INCIDENT_REPORTS_KEY,
        payload: { reports: next },
        labelAr: "مزامنة تحديث بلاغ",
        labelEn: "Sync report update",
      });
    }
    return next.find((r) => String(r.id) === String(id)) || null;
  },
  remove: async (id) => {
    const existing = incidentReportsAPI.getCached();
    const next = existing.filter((r) => String(r.id) !== String(id));
    writeSheetCache(INCIDENT_REPORTS_CACHE, next);
    emitIncidentReportsUpdated();
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      queueOutboxEvent({
        type: "SAVE_INCIDENT_REPORTS",
        key: INCIDENT_REPORTS_KEY,
        payload: { reports: next },
        labelAr: "مزامنة حذف بلاغ",
        labelEn: "Sync report deletion",
      });
      return;
    }
    try {
      await appConfigAPI.set(INCIDENT_REPORTS_KEY, next);
    } catch {
      queueOutboxEvent({
        type: "SAVE_INCIDENT_REPORTS",
        key: INCIDENT_REPORTS_KEY,
        payload: { reports: next },
        labelAr: "مزامنة حذف بلاغ",
        labelEn: "Sync report deletion",
      });
    }
  },
};








