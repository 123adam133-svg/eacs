/* ═══════════════════════════════════════════════════════════
 * FLIGHT SETTINGS & AIRCRAFT STATUSES UTILITIES
 * Customizable:
 *   1. Flight Types (نوع الرحلة)
 *   2. Flight Statuses (حالة الرحلة)
 *   3. Aircraft Statuses (أوضاع الطائرة)
 * Persisted in localStorage + instant window events + cloud sync via appConfigAPI.
 * ═══════════════════════════════════════════════════════════ */
import { useState, useEffect } from "react";
import { appConfigAPI } from "../api";

export const FLIGHT_COLOR_PRESETS = [
  { id: "sky", labelAr: "سماوي", labelEn: "Sky", badge: "bg-sky-100 text-sky-700 border-sky-300 dark:bg-sky-500/20 dark:text-sky-300 dark:border-sky-500/40", dot: "#0284c7" },
  { id: "cyan", labelAr: "تركوازي سماوي", labelEn: "Cyan", badge: "bg-cyan-100 text-cyan-700 border-cyan-300 dark:bg-cyan-500/20 dark:text-cyan-300 dark:border-cyan-500/40", dot: "#0891b2" },
  { id: "blue", labelAr: "أزرق", labelEn: "Blue", badge: "bg-blue-100 text-blue-700 border-blue-300 dark:bg-blue-500/20 dark:text-blue-300 dark:border-blue-500/40", dot: "#2563eb" },
  { id: "indigo", labelAr: "نيلي", labelEn: "Indigo", badge: "bg-indigo-100 text-indigo-700 border-indigo-300 dark:bg-indigo-500/20 dark:text-indigo-300 dark:border-indigo-500/40", dot: "#6366f1" },
  { id: "purple", labelAr: "بنفسجي", labelEn: "Purple", badge: "bg-purple-100 text-purple-700 border-purple-300 dark:bg-purple-500/20 dark:text-purple-300 dark:border-purple-500/40", dot: "#a855f7" },
  { id: "emerald", labelAr: "أخضر زمردي", labelEn: "Emerald", badge: "bg-emerald-100 text-emerald-700 border-emerald-300 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/40", dot: "#10b981" },
  { id: "teal", labelAr: "تركوازي", labelEn: "Teal", badge: "bg-teal-100 text-teal-700 border-teal-300 dark:bg-teal-500/20 dark:text-teal-300 dark:border-teal-500/40", dot: "#0d9488" },
  { id: "amber", labelAr: "كهرماني", labelEn: "Amber", badge: "bg-amber-100 text-amber-700 border-amber-300 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/40", dot: "#f59e0b" },
  { id: "orange", labelAr: "برتقالي", labelEn: "Orange", badge: "bg-orange-100 text-orange-700 border-orange-300 dark:bg-orange-500/20 dark:text-orange-300 dark:border-orange-500/40", dot: "#f97316" },
  { id: "rose", labelAr: "أحمر وردي", labelEn: "Rose", badge: "bg-rose-100 text-rose-700 border-rose-300 dark:bg-rose-500/20 dark:text-rose-300 dark:border-rose-500/40", dot: "#dc2626" },
  { id: "slate", labelAr: "رمادي", labelEn: "Slate", badge: "bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-500/20 dark:text-slate-300 dark:border-slate-500/40", dot: "#64748b" },
];

export const DEFAULT_FLIGHT_TYPES = [
  { key: "SCHEDULED", en: "Scheduled", ar: "مجدولة", colorName: "sky", color: "bg-sky-100 text-sky-700 border-sky-300", dot: "#0284c7", isDefault: true },
  { key: "PAX", en: "Passenger", ar: "ركاب", colorName: "cyan", color: "bg-cyan-100 text-cyan-700 border-cyan-300", dot: "#06b6d4", isDefault: true },
  { key: "CARGO", en: "Cargo", ar: "شحن", colorName: "amber", color: "bg-amber-100 text-amber-700 border-amber-300", dot: "#f59e0b", isDefault: true },
  { key: "VIP", en: "VIP", ar: "VIP", colorName: "purple", color: "bg-purple-100 text-purple-700 border-purple-300", dot: "#a855f7", isDefault: true },
  { key: "CHARTER", en: "Charter", ar: "عارضة", colorName: "indigo", color: "bg-indigo-100 text-indigo-700 border-indigo-300", dot: "#6366f1", isDefault: true },
  { key: "TRAINING", en: "Training", ar: "تدريب", colorName: "emerald", color: "bg-emerald-100 text-emerald-700 border-emerald-300", dot: "#22c55e", isDefault: true },
  { key: "POSITIONING", en: "Positioning", ar: "نقل", colorName: "slate", color: "bg-slate-100 text-slate-700 border-slate-300", dot: "#94a3b8", isDefault: true },
  { key: "MAINTENANCE", en: "Maintenance Flight", ar: "صيانة", colorName: "rose", color: "bg-rose-100 text-rose-700 border-rose-300", dot: "#dc2626", isDefault: true },
  { key: "AMBULANCE", en: "Ambulance", ar: "إسعاف", colorName: "rose", color: "bg-red-100 text-red-700 border-red-300", dot: "#b91c1c", isDefault: true },
];

export const DEFAULT_FLIGHT_STATUSES = [
  { key: "SCHEDULED", en: "Scheduled", ar: "مجدولة", colorName: "sky", color: "bg-sky-100 text-sky-700 border-sky-300", dot: "#0284c7", isDefault: true },
  { key: "CONFIRMED", en: "Confirmed", ar: "مؤكدة", colorName: "cyan", color: "bg-cyan-100 text-cyan-700 border-cyan-300", dot: "#0891b2", isDefault: true },
  { key: "BOARDING", en: "Boarding", ar: "صعود", colorName: "amber", color: "bg-amber-100 text-amber-700 border-amber-300", dot: "#f59e0b", isDefault: true },
  { key: "DEPARTED", en: "Departed", ar: "غادرت", colorName: "indigo", color: "bg-indigo-100 text-indigo-700 border-indigo-300", dot: "#6366f1", isDefault: true },
  { key: "IN_FLIGHT", en: "In Flight", ar: "في الجو", colorName: "blue", color: "bg-blue-100 text-blue-700 border-blue-300", dot: "#2563eb", isDefault: true },
  { key: "ARRIVED", en: "Arrived", ar: "وصلت", colorName: "emerald", color: "bg-emerald-100 text-emerald-700 border-emerald-300", dot: "#22c55e", isDefault: true },
  { key: "DELAYED", en: "Delayed", ar: "متأخرة", colorName: "orange", color: "bg-orange-100 text-orange-700 border-orange-300", dot: "#f97316", isDefault: true },
  { key: "CANCELLED", en: "Cancelled", ar: "ملغاة", colorName: "rose", color: "bg-rose-100 text-rose-700 border-rose-300", dot: "#dc2626", isDefault: true },
];

export const DEFAULT_AIRCRAFT_STATUSES = [
  { id: "IN_SERVICE", code: "INS", labelAr: "في الخدمة", labelEn: "In Service", color: "emerald", badgeBg: "bg-emerald-500/20", badgeBorder: "border-emerald-500/40", badgeText: "text-emerald-700 dark:text-emerald-300", isDefault: true },
  { id: "READY", code: "RDY", labelAr: "جاهزة للإقلاع", labelEn: "Ready", color: "blue", badgeBg: "bg-blue-500/20", badgeBorder: "border-blue-500/40", badgeText: "text-blue-700 dark:text-blue-300", isDefault: true },
  { id: "AIRBORNE", code: "AIR", labelAr: "في الجو", labelEn: "Airborne", color: "sky", badgeBg: "bg-sky-500/20", badgeBorder: "border-sky-500/40", badgeText: "text-sky-700 dark:text-sky-300", isDefault: true },
  { id: "BOARDING", code: "BRD", labelAr: "صعود الركاب", labelEn: "Boarding", color: "indigo", badgeBg: "bg-indigo-500/20", badgeBorder: "border-indigo-500/40", badgeText: "text-indigo-700 dark:text-indigo-300", isDefault: true },
  { id: "DELAYED", code: "DLY", labelAr: "متأخرة", labelEn: "Delayed", color: "amber", badgeBg: "bg-amber-500/20", badgeBorder: "border-amber-500/40", badgeText: "text-amber-700 dark:text-amber-300", isDefault: true },
  { id: "MAINTENANCE", code: "MNT", labelAr: "صيانة", labelEn: "Maintenance", color: "orange", badgeBg: "bg-orange-500/20", badgeBorder: "border-orange-500/40", badgeText: "text-orange-700 dark:text-orange-300", isDefault: true },
  { id: "AOG", code: "AOG", labelAr: "متوقفة / AOG", labelEn: "AOG", color: "rose", badgeBg: "bg-rose-500/20", badgeBorder: "border-rose-500/40", badgeText: "text-rose-700 dark:text-rose-300", isDefault: true },
  { id: "COMPLETED", code: "CMP", labelAr: "مكتملة", labelEn: "Completed", color: "teal", badgeBg: "bg-teal-500/20", badgeBorder: "border-teal-500/40", badgeText: "text-teal-700 dark:text-teal-300", isDefault: true },
  { id: "STANDBY", code: "STB", labelAr: "احتياط", labelEn: "Standby", color: "slate", badgeBg: "bg-slate-500/20", badgeBorder: "border-slate-500/40", badgeText: "text-slate-700 dark:text-slate-300", isDefault: true },
];

export const FLIGHT_TYPES_KEY = "aeroops.flightTypes";
export const FLIGHT_TYPES_EVENT = "aeroops:flightTypesChanged";
export const FLIGHT_STATUSES_KEY = "aeroops.flightStatuses";
export const FLIGHT_STATUSES_EVENT = "aeroops:flightStatusesChanged";
const AIRCRAFT_STATUSES_KEY = "aeroops.aircraftStatuses";

function readList(key, fallback) {
  if (typeof window === "undefined") return [...fallback];
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [...fallback];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch (err) {
    console.warn(`Failed reading ${key}:`, err);
  }
  return [...fallback];
}

function writeList(storageKey, eventName, configKey, list) {
  if (typeof window === "undefined") return;
  localStorage.setItem(storageKey, JSON.stringify(list));
  window.dispatchEvent(new Event(eventName));
  appConfigAPI.set(configKey, list).catch(() => {});
}

function normalizeEntry(item, fallbackColor = "sky", isNew = false) {
  const cleanKey = String(item?.key || item?.id || "")
    .toUpperCase()
    .trim()
    .replace(/\s+/g, "_")
    .replace(/[^A-Z0-9_-]/g, "");
  const preset =
    FLIGHT_COLOR_PRESETS.find((p) => p.id === (item?.colorName || fallbackColor)) ||
    FLIGHT_COLOR_PRESETS.find((p) => p.dot === item?.dot) ||
    FLIGHT_COLOR_PRESETS[0];
  return {
    key: cleanKey,
    ar: String(item?.ar || item?.labelAr || item?.en || cleanKey).trim(),
    en: String(item?.en || item?.labelEn || item?.ar || cleanKey).trim(),
    colorName: preset.id,
    color: item?.color || preset.badge,
    dot: item?.dot || preset.dot,
    isDefault: isNew ? false : Boolean(item?.isDefault),
  };
}

/* ═══ FLIGHT TYPES CRUD ═══ */
export function getFlightTypes() {
  return readList(FLIGHT_TYPES_KEY, DEFAULT_FLIGHT_TYPES);
}

export function saveFlightType(item, originalKey = null) {
  if (typeof window === "undefined") return false;
  const current = getFlightTypes();
  const normalized = normalizeEntry(item, "sky", !originalKey);
  if (!normalized.key) return false;

  const lookupKey = originalKey
    ? String(originalKey).toUpperCase().trim()
    : normalized.key;
  const idx = current.findIndex((t) => String(t.key).toUpperCase() === lookupKey);

  if (idx >= 0) {
    current[idx] = {
      ...current[idx],
      ...normalized,
      isCustom: current[idx].isDefault ? current[idx].isCustom : true,
    };
  } else {
    current.push({ ...normalized, isDefault: false, isCustom: true });
  }
  writeList(FLIGHT_TYPES_KEY, FLIGHT_TYPES_EVENT, "flightTypes", current);
  return true;
}

export function deleteFlightType(key) {
  if (typeof window === "undefined" || !key) return false;
  const current = getFlightTypes();
  if (current.length <= 1) return false;
  const target = String(key).toUpperCase().trim();
  const next = current.filter((t) => String(t.key).toUpperCase() !== target);
  writeList(FLIGHT_TYPES_KEY, FLIGHT_TYPES_EVENT, "flightTypes", next);
  return true;
}

export function resetFlightTypes() {
  writeList(FLIGHT_TYPES_KEY, FLIGHT_TYPES_EVENT, "flightTypes", DEFAULT_FLIGHT_TYPES);
}

export function getFlightTypeObj(key) {
  const list = getFlightTypes();
  const clean = String(key || "").toUpperCase().trim();
  return list.find((t) => String(t.key).toUpperCase() === clean) || list[0] || DEFAULT_FLIGHT_TYPES[0];
}

export function useFlightTypes() {
  const [types, setTypes] = useState(() => getFlightTypes());
  useEffect(() => {
    const sync = () => setTypes(getFlightTypes());
    window.addEventListener(FLIGHT_TYPES_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(FLIGHT_TYPES_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return types;
}

/* ═══ FLIGHT STATUSES CRUD ═══ */
export function getFlightStatuses() {
  return readList(FLIGHT_STATUSES_KEY, DEFAULT_FLIGHT_STATUSES);
}

export function saveFlightStatus(item, originalKey = null) {
  if (typeof window === "undefined") return false;
  const current = getFlightStatuses();
  const normalized = normalizeEntry(item, "sky", !originalKey);
  if (!normalized.key) return false;

  const lookupKey = originalKey
    ? String(originalKey).toUpperCase().trim()
    : normalized.key;
  const idx = current.findIndex((s) => String(s.key).toUpperCase() === lookupKey);

  if (idx >= 0) {
    current[idx] = {
      ...current[idx],
      ...normalized,
      isCustom: current[idx].isDefault ? current[idx].isCustom : true,
    };
  } else {
    current.push({ ...normalized, isDefault: false, isCustom: true });
  }
  writeList(FLIGHT_STATUSES_KEY, FLIGHT_STATUSES_EVENT, "flightStatuses", current);
  return true;
}

export function deleteFlightStatus(key) {
  if (typeof window === "undefined" || !key) return false;
  const current = getFlightStatuses();
  if (current.length <= 1) return false;
  const target = String(key).toUpperCase().trim();
  const next = current.filter((s) => String(s.key).toUpperCase() !== target);
  writeList(FLIGHT_STATUSES_KEY, FLIGHT_STATUSES_EVENT, "flightStatuses", next);
  return true;
}

export function resetFlightStatuses() {
  writeList(FLIGHT_STATUSES_KEY, FLIGHT_STATUSES_EVENT, "flightStatuses", DEFAULT_FLIGHT_STATUSES);
}

export function getFlightStatusObj(key) {
  const list = getFlightStatuses();
  const clean = String(key || "").toUpperCase().trim();
  return list.find((s) => String(s.key).toUpperCase() === clean) || list[0] || DEFAULT_FLIGHT_STATUSES[0];
}

export function useFlightStatuses() {
  const [statuses, setStatuses] = useState(() => getFlightStatuses());
  useEffect(() => {
    const sync = () => setStatuses(getFlightStatuses());
    window.addEventListener(FLIGHT_STATUSES_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(FLIGHT_STATUSES_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return statuses;
}

/* ═══ AIRCRAFT STATUSES CRUD ═══ */
export function getAircraftStatuses() {
  return readList(AIRCRAFT_STATUSES_KEY, DEFAULT_AIRCRAFT_STATUSES);
}

export function saveAircraftStatus(status) {
  if (typeof window === "undefined" || !status?.id) return false;
  try {
    const current = getAircraftStatuses();
    const id = String(status.id).toUpperCase().trim();
    const existingIdx = current.findIndex((s) => s.id === id);

    const enriched = {
      ...status,
      id,
      code: (status.code || id.slice(0, 3)).toUpperCase(),
      labelAr: status.labelAr || status.labelEn || id,
      labelEn: status.labelEn || status.labelAr || id,
      color: status.color || "emerald",
      badgeBg: status.badgeBg || `bg-${status.color || "emerald"}-500/20`,
      badgeBorder: status.badgeBorder || `border-${status.color || "emerald"}-500/40`,
      badgeText: status.badgeText || `text-${status.color || "emerald"}-700 dark:text-${status.color || "emerald"}-300`,
      isCustom: existingIdx < 0 ? true : current[existingIdx].isCustom,
    };

    if (existingIdx >= 0) {
      current[existingIdx] = enriched;
    } else {
      current.push(enriched);
    }

    writeList(AIRCRAFT_STATUSES_KEY, "aeroops:aircraftStatusesChanged", "aircraftStatuses", current);
    return true;
  } catch (err) {
    console.error("Failed saving aircraft status:", err);
    return false;
  }
}

export function deleteAircraftStatus(id) {
  if (typeof window === "undefined" || !id) return false;
  try {
    const current = getAircraftStatuses();
    const filtered = current.filter((s) => s.id !== id);
    writeList(AIRCRAFT_STATUSES_KEY, "aeroops:aircraftStatusesChanged", "aircraftStatuses", filtered);
    return true;
  } catch (err) {
    console.error("Failed deleting aircraft status:", err);
    return false;
  }
}

export function resetAircraftStatuses() {
  writeList(AIRCRAFT_STATUSES_KEY, "aeroops:aircraftStatusesChanged", "aircraftStatuses", DEFAULT_AIRCRAFT_STATUSES);
}

export async function hydrateFlightSettingsFromSheet() {
  if (typeof window === "undefined") return null;
  try {
    const [acCloud, typesCloud, statusesCloud] = await Promise.all([
      appConfigAPI.get("aircraftStatuses").catch(() => null),
      appConfigAPI.get("flightTypes").catch(() => null),
      appConfigAPI.get("flightStatuses").catch(() => null),
    ]);
    if (Array.isArray(acCloud) && acCloud.length > 0) {
      localStorage.setItem(AIRCRAFT_STATUSES_KEY, JSON.stringify(acCloud));
      window.dispatchEvent(new Event("aeroops:aircraftStatusesChanged"));
    }
    if (Array.isArray(typesCloud) && typesCloud.length > 0) {
      localStorage.setItem(FLIGHT_TYPES_KEY, JSON.stringify(typesCloud));
      window.dispatchEvent(new Event(FLIGHT_TYPES_EVENT));
    }
    if (Array.isArray(statusesCloud) && statusesCloud.length > 0) {
      localStorage.setItem(FLIGHT_STATUSES_KEY, JSON.stringify(statusesCloud));
      window.dispatchEvent(new Event(FLIGHT_STATUSES_EVENT));
    }
    return { acCloud, typesCloud, statusesCloud };
  } catch {}
  return null;
}

export function getAircraftStatusObj(idOrStatus) {
  if (!idOrStatus) return DEFAULT_AIRCRAFT_STATUSES[0];
  const list = getAircraftStatuses();
  const search = String(idOrStatus).toUpperCase().trim();
  const found = list.find(
    (s) =>
      s.id === search ||
      s.code === search ||
      (s.labelEn || "").toUpperCase() === search ||
      s.labelAr === idOrStatus
  );
  if (found) return found;

  return {
    id: search,
    code: search.slice(0, 3),
    labelAr: idOrStatus,
    labelEn: idOrStatus,
    color: "sky",
    badgeBg: "bg-sky-500/20",
    badgeBorder: "border-sky-500/40",
    badgeText: "text-sky-700 dark:text-sky-300",
  };
}
