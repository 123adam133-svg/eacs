/* ═══════════════════════════════════════════════════════════
 * CONSTANTS — AeroOps v3.1
 * - v3.1: FTL calculates based on all assigned flights (scheduled + completed)
 * - v3.2: Dynamic Regulation Engine (EASA / FAA / ICAO / CUSTOM)
 * ═══════════════════════════════════════════════════════════ */
import { getActiveFtlConfig, getCrewFtlManualData } from "../utils/ftlConfig";

/* ═══════ FLIGHT TYPES ═══════ */
export const FLIGHT_TYPES = [
  {
    key: "SCHEDULED",
    en: "Scheduled",
    ar: "مجدولة",
    icon: "📅",
    color: "bg-sky-100 text-sky-700 border-sky-300",
    dot: "#0284c7",
  },
  {
    key: "PAX",
    en: "Passenger",
    ar: "ركاب",
    icon: "👥",
    color: "bg-cyan-100 text-cyan-700 border-cyan-300",
    dot: "#06b6d4",
  },
  {
    key: "CARGO",
    en: "Cargo",
    ar: "شحن",
    icon: "📦",
    color: "bg-amber-100 text-amber-700 border-amber-300",
    dot: "#f59e0b",
  },
  {
    key: "VIP",
    en: "VIP",
    ar: "VIP",
    icon: "👑",
    color: "bg-purple-100 text-purple-700 border-purple-300",
    dot: "#a855f7",
  },
  {
    key: "CHARTER",
    en: "Charter",
    ar: "عارضة",
    icon: "🎫",
    color: "bg-indigo-100 text-indigo-700 border-indigo-300",
    dot: "#6366f1",
  },
  {
    key: "TRAINING",
    en: "Training",
    ar: "تدريب",
    icon: "🎓",
    color: "bg-emerald-100 text-emerald-700 border-emerald-300",
    dot: "#22c55e",
  },
  {
    key: "POSITIONING",
    en: "Positioning",
    ar: "نقل",
    icon: "✈️",
    color: "bg-slate-100 text-slate-700 border-slate-300",
    dot: "#94a3b8",
  },
  {
    key: "MAINTENANCE",
    en: "Maintenance Flight",
    ar: "صيانة",
    icon: "🔧",
    color: "bg-rose-100 text-rose-700 border-rose-300",
    dot: "#dc2626",
  },
  {
    key: "AMBULANCE",
    en: "Ambulance",
    ar: "إسعاف",
    icon: "🚑",
    color: "bg-red-100 text-red-700 border-red-300",
    dot: "#b91c1c",
  },
];

export const getFlightType = (key) => {
  let list = FLIGHT_TYPES;
  if (typeof window !== "undefined") {
    try {
      const raw = localStorage.getItem("aeroops.flightTypes");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) list = parsed;
      }
    } catch {}
  }
  const clean = String(key || "").toUpperCase().trim();
  return list.find((t) => String(t.key).toUpperCase() === clean) || list[0] || FLIGHT_TYPES[0];
};

/* ═══════ FLIGHT STATUSES ═══════ */
export const FLIGHT_STATUSES = [
  {
    key: "SCHEDULED",
    en: "Scheduled",
    ar: "مجدولة",
    color: "bg-sky-100 text-sky-700 border-sky-300",
    dot: "#0284c7",
  },
  {
    key: "CONFIRMED",
    en: "Confirmed",
    ar: "مؤكدة",
    color: "bg-cyan-100 text-cyan-700 border-cyan-300",
    dot: "#0891b2",
  },
  {
    key: "BOARDING",
    en: "Boarding",
    ar: "صعود",
    color: "bg-amber-100 text-amber-700 border-amber-300",
    dot: "#f59e0b",
  },
  {
    key: "DEPARTED",
    en: "Departed",
    ar: "غادرت",
    color: "bg-indigo-100 text-indigo-700 border-indigo-300",
    dot: "#6366f1",
  },
  {
    key: "IN_FLIGHT",
    en: "In Flight",
    ar: "في الجو",
    color: "bg-blue-100 text-blue-700 border-blue-300",
    dot: "#2563eb",
  },
  {
    key: "ARRIVED",
    en: "Arrived",
    ar: "وصلت",
    color: "bg-emerald-100 text-emerald-700 border-emerald-300",
    dot: "#22c55e",
  },
  {
    key: "DELAYED",
    en: "Delayed",
    ar: "متأخرة",
    color: "bg-orange-100 text-orange-700 border-orange-300",
    dot: "#f97316",
  },
  {
    key: "CANCELLED",
    en: "Cancelled",
    ar: "ملغاة",
    color: "bg-rose-100 text-rose-700 border-rose-300",
    dot: "#dc2626",
  },
];

export const getFlightStatus = (key) => {
  let list = FLIGHT_STATUSES;
  if (typeof window !== "undefined") {
    try {
      const raw = localStorage.getItem("aeroops.flightStatuses");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) list = parsed;
      }
    } catch {}
  }
  const clean = String(key || "").toUpperCase().trim();
  return list.find((s) => String(s.key).toUpperCase() === clean) || list[0] || FLIGHT_STATUSES[0];
};

/* ═══════════════════════════════════════════════════════════
 * POSITIONS
 * ═══════════════════════════════════════════════════════════ */

export const DEFAULT_POSITION_OPTIONS = [
  {
    key: "captain",
    en: "Captain (CPT)",
    short: "CPT",
    ar: "كابتن",
    defaultPlace: "PIC",
    allowanceRate: 200,
    locked: true,
  },
  {
    key: "firstOfficer",
    en: "First Officer (FO)",
    short: "FO",
    ar: "ضابط أول",
    defaultPlace: "FO",
    allowanceRate: 200,
    locked: true,
  },
  {
    key: "observer",
    en: "Observer (OBS)",
    short: "OBS",
    ar: "مراقب",
    defaultPlace: "ACM",
    allowanceRate: 150,
    locked: false,
  },
  {
    key: "tri",
    en: "Training Instructor (TRI)",
    short: "TRI",
    ar: "مدرب طيران",
    defaultPlace: "TRI",
    allowanceRate: 200,
    locked: false,
  },
  {
    key: "fa1",
    en: "Flight Attendant 1 (FA1)",
    short: "FA1",
    ar: "مضيف 1",
    defaultPlace: "FA",
    allowanceRate: 150,
    locked: false,
  },
  {
    key: "fa2",
    en: "Flight Attendant 2 (FA2)",
    short: "FA2",
    ar: "مضيف 2",
    defaultPlace: "CC",
    allowanceRate: 150,
    locked: false,
  },
  {
    key: "engineer",
    en: "Engineer (ENG)",
    short: "ENG",
    ar: "مهندس",
    defaultPlace: "ENG1",
    allowanceRate: 200,
    locked: false,
  },
  {
    key: "security",
    en: "Security (SEC)",
    short: "SEC",
    ar: "أمن",
    defaultPlace: "SEC",
    allowanceRate: 150,
    locked: false,
  },
  {
    key: "loadmaster",
    en: "Loadmaster (LTC)",
    short: "LTC",
    ar: "حمولة",
    defaultPlace: "LMC",
    allowanceRate: 150,
    locked: false,
  },
  {
    key: "flightDispatcher",
    en: "Flight Dispatcher (FD)",
    short: "FD",
    ar: "مرسل رحلات",
    defaultPlace: "FD",
    allowanceRate: 150,
    locked: false,
  },
];

export const POSITION_OPTIONS = DEFAULT_POSITION_OPTIONS;

export function getPositionOptions(settings) {
  try {
    let positions = settings?.positions;
    if (typeof positions === "string" && positions.trim()) {
      positions = JSON.parse(positions);
    }
    if (Array.isArray(positions) && positions.length > 0) {
      return positions;
    }
  } catch (e) {
    console.warn("Failed to parse settings.positions:", e);
  }
  return DEFAULT_POSITION_OPTIONS;
}

export function moveArrayItem(arr, index, delta) {
  if (!Array.isArray(arr)) return [];
  const nextIndex = index + delta;
  if (index < 0 || index >= arr.length || nextIndex < 0 || nextIndex >= arr.length) {
    return arr;
  }
  const copy = [...arr];
  const [item] = copy.splice(index, 1);
  copy.splice(nextIndex, 0, item);
  return copy;
}

export function resolveCanonicalPosKey(posRaw, settings) {
  const raw = String(posRaw || "").trim();
  if (!raw) return "";
  const lower = raw.toLowerCase();
  const positions = getPositionOptions(settings);
  const directMatch = positions.find(
    (p) =>
      String(p.key || "").toLowerCase() === lower ||
      String(p.short || "").toLowerCase() === lower ||
      String(p.defaultPlace || "").toLowerCase() === lower ||
      String(p.en || "").toLowerCase() === lower ||
      String(p.ar || "").trim() === raw
  );
  if (directMatch?.key) return String(directMatch.key);

  const aliasMap = {
    cpt: "captain",
    pic: "captain",
    pilot: "captain",
    fo: "firstOfficer",
    sic: "firstOfficer",
    firstofficer: "firstOfficer",
    copilot: "firstOfficer",
    obs: "observer",
    acm: "observer",
    tri: "tri",
    fa: "fa1",
    fa1: "fa1",
    "a/s": "fa1",
    as: "fa1",
    flightattendant: "fa1",
    fa2: "fa2",
    cc: "fa2",
    eng: "engineer",
    eng1: "engineer",
    engineer: "engineer",
    sec: "security",
    security: "security",
    ltc: "loadmaster",
    lmc: "loadmaster",
    loadmaster: "loadmaster",
    fd: "flightDispatcher",
    flightdispatcher: "flightDispatcher",
    dispatcher: "flightDispatcher",
  };
  return aliasMap[lower] || raw;
}

export function normalizeAircraftDefaultPositionsMap(rawMap) {
  let obj = rawMap;
  if (typeof obj === "string" && obj.trim()) {
    try {
      obj = JSON.parse(obj);
    } catch {
      obj = {};
    }
  }
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return {};
  const cleaned = {};
  Object.entries(obj).forEach(([k, list]) => {
    const cleanKey = k === "__default" ? "__default" : String(k || "").trim().toUpperCase();
    if (!cleanKey || !Array.isArray(list)) return;
    const deduped = [];
    list.forEach((item) => {
      const val = String(item || "").trim();
      if (val && !deduped.includes(val)) deduped.push(val);
    });
    if (deduped.length > 0) cleaned[cleanKey] = deduped;
  });
  return cleaned;
}

export function getAircraftDefaultPositions(acftReg, fleet = [], settings = {}) {
  const positions = getPositionOptions(settings);
  const validKeysMap = new Map(
    positions.map((p) => [String(p.key || "").toLowerCase(), String(p.key)])
  );

  let rawMap = normalizeAircraftDefaultPositionsMap(settings?.aircraftDefaultPositions);
  if (Object.keys(rawMap).length === 0 && typeof window !== "undefined") {
    try {
      const cached = window.localStorage.getItem("aeroops.aircraftDefaultPositions");
      if (cached) rawMap = normalizeAircraftDefaultPositionsMap(cached);
    } catch {}
  }

  const regUpper = String(acftReg || "").trim().toUpperCase();
  const acftObj = (fleet || []).find(
    (a) => String(a?.reg || "").trim().toUpperCase() === regUpper
  );
  const typeUpper = String(acftObj?.type || "").trim().toUpperCase();

  let chosenList =
    (regUpper && Array.isArray(rawMap[regUpper]) && rawMap[regUpper]) ||
    (typeUpper && Array.isArray(rawMap[`__TYPE:${typeUpper}`]) && rawMap[`__TYPE:${typeUpper}`]) ||
    (typeUpper && Array.isArray(rawMap[typeUpper]) && rawMap[typeUpper]) ||
    (Array.isArray(rawMap.__default) && rawMap.__default) ||
    ["captain", "firstOfficer"];

  const normalized = [];
  chosenList.forEach((item) => {
    const canon = resolveCanonicalPosKey(item, settings);
    const exactKey = validKeysMap.get(String(canon || "").toLowerCase());
    if (exactKey && !normalized.includes(exactKey)) {
      normalized.push(exactKey);
    }
  });

  if (normalized.length === 0) {
    positions.slice(0, 2).forEach((p) => {
      if (p?.key && !normalized.includes(p.key)) normalized.push(p.key);
    });
  }
  return normalized;
}

export function buildCrewSlotsFromPositions(positionKeys = [], existingSlots = [], settings = {}) {
  const safeExisting = Array.isArray(existingSlots) ? existingSlots : [];
  const usedIndices = new Set();
  const result = [];

  (positionKeys || []).forEach((rawKey) => {
    const canonKey = resolveCanonicalPosKey(rawKey, settings);
    if (!canonKey) return;
    const matchIdx = safeExisting.findIndex(
      (s, idx) =>
        !usedIndices.has(idx) &&
        s &&
        resolveCanonicalPosKey(s.position, settings).toLowerCase() === canonKey.toLowerCase()
    );
    if (matchIdx >= 0) {
      usedIndices.add(matchIdx);
      const m = safeExisting[matchIdx];
      result.push({
        position: canonKey,
        crewId: m.crewId ? String(m.crewId).trim() : "",
        ...(m.email ? { email: String(m.email).trim().toLowerCase() } : {}),
      });
    } else {
      result.push({ position: canonKey, crewId: "" });
    }
  });

  // Preserve any extra assigned slots that weren't in default list
  safeExisting.forEach((s, idx) => {
    if (usedIndices.has(idx) || !s) return;
    const cid = String(s.crewId || "").trim();
    const canonKey = resolveCanonicalPosKey(s.position, settings);
    if (!cid || !canonKey) return;
    if (!result.some((r) => r.position.toLowerCase() === canonKey.toLowerCase())) {
      result.push({
        position: canonKey,
        crewId: cid,
        ...(s.email ? { email: String(s.email).trim().toLowerCase() } : {}),
      });
    }
  });

  return result;
}

export function getCrewAllowanceRateForPosition(posKeyOrName, settings) {
  if (!posKeyOrName) return 150;
  const str = String(posKeyOrName).trim().toLowerCase();

  // 1. Check direct map in settings.crewAllowanceRates
  const rates = settings?.crewAllowanceRates || {};
  if (typeof rates === "object" && rates !== null) {
    for (const [k, v] of Object.entries(rates)) {
      if (k.toLowerCase() === str && Number(v) > 0) return Number(v);
    }
  }

  // 2. Check position list in settings
  const positions = getPositionOptions(settings);
  const matched = positions.find(
    (p) =>
      String(p.key || "").toLowerCase() === str ||
      String(p.short || "").toLowerCase() === str ||
      String(p.en || "").toLowerCase().includes(str) ||
      String(p.ar || "").includes(str)
  );
  if (matched && Number(matched.allowanceRate) > 0) {
    return Number(matched.allowanceRate);
  }

  // 3. Sensible rank-based defaults (matching the official voucher)
  if (str.includes("cpt") || str.includes("captain") || str.includes("كابتن") || str.includes("طيار")) return 200;
  if (str.includes("fo") || str.includes("first") || str.includes("مساعد") || str.includes("ضابط")) return 200;
  if (str.includes("eng") || str.includes("مهندس")) return 200;
  if (str.includes("fa") || str.includes("a/s") || str.includes("cabin") || str.includes("مضيف")) return 150;
  if (str.includes("sec") || str.includes("security") || str.includes("امن") || str.includes("أمن")) return 150;

  return 150;
}

export const POSITION_ROLE_MAP = {
  captain: ["captain"],
  firstOfficer: ["firstOfficer"],
  observer: ["observer", "captain", "firstOfficer"],
  tri: ["tri", "captain", "firstOfficer"],
  fa1: ["flightAttendant", "fa1"],
  fa2: ["flightAttendant", "fa2"],
  engineer: ["engineer"],
  security: ["security"],
  loadmaster: ["loadmaster"],
  flightDispatcher: ["flightDispatcher", "dispatcher"],
};

export function getAllowedRoles(positionKey) {
  if (!positionKey) return [];
  if (POSITION_ROLE_MAP[positionKey]) return POSITION_ROLE_MAP[positionKey];
  const pKey = String(positionKey).toLowerCase();
  for (const [k, roles] of Object.entries(POSITION_ROLE_MAP)) {
    if (k.toLowerCase() === pKey || roles.some((r) => r.toLowerCase() === pKey)) {
      return roles;
    }
  }
  return [positionKey];
}

export function getCrewAssignedAircrafts(member) {
  if (!member) return [];
  const raw = member.assignedAircraft ?? member.assignedAircrafts ?? member.aircraft;
  if (Array.isArray(raw)) return raw.map((s) => String(s).trim()).filter(Boolean);
  if (typeof raw === "string" && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.map((s) => String(s).trim()).filter(Boolean);
    } catch {
      return raw.split(",").map((s) => s.trim()).filter(Boolean);
    }
  }
  return [];
}

export function getMemberAllRoles(member) {
  if (!member) return [];
  const roles = new Set();
  if (member.role) roles.add(member.role);
  let sec = member.secondaryRoles;
  if (Array.isArray(sec)) {
    sec.forEach((r) => r && roles.add(r));
  } else if (typeof sec === "string" && sec.trim()) {
    try {
      const parsed = JSON.parse(sec);
      if (Array.isArray(parsed)) parsed.forEach((r) => r && roles.add(r));
    } catch {
      sec.split(",").forEach((r) => r && roles.add(r.trim()));
    }
  }
  return Array.from(roles);
}

export function isCrewQualifiedForAircraft(member, aircraftReg) {
  if (!member) return false;
  if (!aircraftReg || !String(aircraftReg).trim()) return true;
  const primaryRole = String(member.role || "").toLowerCase().trim();
  if (primaryRole === "flightdispatcher" || primaryRole === "dispatcher" || primaryRole === "security") {
    return true;
  }
  const assigned = getCrewAssignedAircrafts(member).map((a) =>
    String(a).trim().toUpperCase()
  );
  if (assigned.length === 0) return false;
  return assigned.includes(String(aircraftReg).trim().toUpperCase());
}

/* ⭐ CREW_ROLE_ICONS */
export const CREW_ROLE_ICONS = {
  captain: { icon: "👨‍✈️", color: "#0ea5e9", label_en: "CPT", label_ar: "كابتن" },
  firstOfficer: {
    icon: "✈️",
    color: "#22c55e",
    label_en: "FO",
    label_ar: "ضابط أول",
  },
  observer: {
    icon: "👁️",
    color: "#6366f1",
    label_en: "OBS",
    label_ar: "مراقب",
  },
  tri: {
    icon: "🎓",
    color: "#06b6d4",
    label_en: "TRI",
    label_ar: "مدرب طيران",
  },
  flightAttendant: {
    icon: "👩‍✈️",
    color: "#f59e0b",
    label_en: "FA",
    label_ar: "مضيف",
  },
  fa1: { icon: "👩‍✈️", color: "#f59e0b", label_en: "FA1", label_ar: "مضيف 1" },
  fa2: { icon: "👩‍✈️", color: "#f59e0b", label_en: "FA2", label_ar: "مضيف 2" },
  engineer: {
    icon: "🔧",
    color: "#a855f7",
    label_en: "ENG",
    label_ar: "مهندس",
  },
  security: { icon: "🛡️", color: "#ef4444", label_en: "SEC", label_ar: "أمن" },
  loadmaster: {
    icon: "📦",
    color: "#14b8a6",
    label_en: "LTC",
    label_ar: "حمولة",
  },
  flightDispatcher: {
    icon: "📋",
    color: "#8b5cf6",
    label_en: "FD",
    label_ar: "مرسل",
  },
};

export const getCrewIcon = (role) =>
  CREW_ROLE_ICONS[role] || {
    icon: "👤",
    color: "#94a3b8",
    label_en: "—",
    label_ar: "—",
  };

export const ROLE_OPTIONS = [
  "captain",
  "firstOfficer",
  "observer",
  "tri",
  "flightAttendant",
  "engineer",
  "security",
  "loadmaster",
  "flightDispatcher",
];

/* ═══════ NOTE TEMPLATES ═══════ */
export const NOTE_TEMPLATES = [
  { en: "On Time", ar: "في الوقت", icon: "✅", type: "success" },
  { en: "Delayed - Weather", ar: "تأخير - طقس", icon: "🌧️", type: "warning" },
  { en: "Delayed - Technical", ar: "تأخير - فني", icon: "🔧", type: "warning" },
  { en: "Delayed - ATC", ar: "تأخير - المراقبة", icon: "📡", type: "warning" },
  { en: "Cancelled", ar: "ملغاة", icon: "❌", type: "danger" },
  { en: "VIP on Board", ar: "VIP على المتن", icon: "👑", type: "info" },
  { en: "Medical Case", ar: "حالة طبية", icon: "🩺", type: "danger" },
  { en: "Cargo Flight", ar: "رحلة شحن", icon: "📦", type: "info" },
  { en: "Training Flight", ar: "رحلة تدريب", icon: "🎓", type: "info" },
  { en: "Extra Fuel", ar: "وقود إضافي", icon: "⛽", type: "info" },
  { en: "Bird Strike", ar: "اصطدام طير", icon: "🐦", type: "danger" },
  { en: "Turbulence", ar: "اضطراب جوي", icon: "💨", type: "warning" },
  { en: "Aircraft Change", ar: "تغيير الطائرة", icon: "🔄", type: "warning" },
  { en: "Crew Change", ar: "تغيير الطاقم", icon: "👥", type: "warning" },
  { en: "Diverted", ar: "تحويل المسار", icon: "↩️", type: "danger" },
];

export const getNoteTemplate = (note) =>
  NOTE_TEMPLATES.find((nt) => nt.en === note || nt.ar === note) || {
    icon: "📝",
    type: "default",
  };

/* ═══════ AIRCRAFT STATUSES ═══════ */
export const AIRCRAFT_STATUSES = [
  {
    key: "AIRWORTHY",
    en: "Airworthy",
    ar: "صالح",
    color: "bg-emerald-100 text-emerald-700 border-emerald-300",
    dot: "#22c55e",
    icon: "✅",
  },
  {
    key: "MAINTENANCE",
    en: "Maintenance",
    ar: "صيانة",
    color: "bg-amber-100 text-amber-700 border-amber-300",
    dot: "#f59e0b",
    icon: "🔧",
  },
  {
    key: "AOG",
    en: "AOG",
    ar: "AOG",
    color: "bg-rose-100 text-rose-700 border-rose-300",
    dot: "#dc2626",
    icon: "🚨",
  },
  {
    key: "INSPECTION_DUE",
    en: "Inspection Due",
    ar: "فحص مستحق",
    color: "bg-orange-100 text-orange-700 border-orange-300",
    dot: "#fb923c",
    icon: "📅",
  },
  {
    key: "STORED",
    en: "Stored",
    ar: "مخزنة",
    color: "bg-slate-100 text-slate-700 border-slate-300",
    dot: "#94a3b8",
    icon: "📦",
  },
  {
    key: "IN_FLIGHT",
    en: "In Flight",
    ar: "في الجو",
    color: "bg-sky-100 text-sky-700 border-sky-300",
    dot: "#0ea5e9",
    icon: "✈️",
  },
  {
    key: "RESERVED",
    en: "Reserved",
    ar: "محجوزة",
    color: "bg-indigo-100 text-indigo-700 border-indigo-300",
    dot: "#6366f1",
    icon: "🔒",
  },
  {
    key: "RETIRED",
    en: "Retired",
    ar: "خارج الخدمة",
    color: "bg-slate-200 text-slate-700 border-slate-400",
    dot: "#475569",
    icon: "🚫",
  },
  {
    key: "LEASED_OUT",
    en: "Leased Out",
    ar: "مؤجرة",
    color: "bg-purple-100 text-purple-700 border-purple-300",
    dot: "#a855f7",
    icon: "📤",
  },
  {
    key: "GROUNDED",
    en: "Grounded",
    ar: "موقوفة أرضياً",
    color: "bg-red-100 text-red-700 border-red-300",
    dot: "#b91c1c",
    icon: "⛔",
  },
];

export const getAircraftStatus = (key) =>
  AIRCRAFT_STATUSES.find((s) => s.key === key) || AIRCRAFT_STATUSES[0];

/* ═══════ TRAINING TYPES ═══════ */
export const TRAINING_TYPES = {
  SIMULATOR: {
    label_en: "Simulator",
    label_ar: "محاكي",
    icon: "🖥️",
    color: "bg-indigo-100 text-indigo-700 border-indigo-300",
  },
  LINE_CHECK: {
    label_en: "Line Check",
    label_ar: "فحص خط",
    icon: "✈️",
    color: "bg-sky-100 text-sky-700 border-sky-300",
  },
  CRM: {
    label_en: "CRM Training",
    label_ar: "تدريب CRM",
    icon: "👥",
    color: "bg-purple-100 text-purple-700 border-purple-300",
  },
  DG: {
    label_en: "Dangerous Goods",
    label_ar: "المواد الخطرة",
    icon: "☢️",
    color: "bg-amber-100 text-amber-700 border-amber-300",
  },
  SEP: {
    label_en: "Safety Equipment",
    label_ar: "معدات السلامة",
    icon: "🦺",
    color: "bg-orange-100 text-orange-700 border-orange-300",
  },
  FIRST_AID: {
    label_en: "First Aid",
    label_ar: "الإسعافات الأولية",
    icon: "🩺",
    color: "bg-rose-100 text-rose-700 border-rose-300",
  },
  RECURRENT: {
    label_en: "Recurrent Training",
    label_ar: "تدريب دوري",
    icon: "🔄",
    color: "bg-emerald-100 text-emerald-700 border-emerald-300",
  },
  TYPE_RATING: {
    label_en: "Type Rating",
    label_ar: "تصنيف النوع",
    icon: "🎓",
    color: "bg-cyan-100 text-cyan-700 border-cyan-300",
  },
  MEDICAL: {
    label_en: "Medical Check",
    label_ar: "فحص طبي",
    icon: "⚕️",
    color: "bg-red-100 text-red-700 border-red-300",
  },
  LPC: {
    label_en: "License Proficiency Check",
    label_ar: "كفاءة الرخصة (LPC)",
    icon: "📜",
    color: "bg-teal-100 text-teal-700 border-teal-300",
    tracks: ["flight_crew"],
  },
  OPC: {
    label_en: "Operator Proficiency Check",
    label_ar: "كفاءة المشغل (OPC)",
    icon: "✅",
    color: "bg-lime-100 text-lime-700 border-lime-300",
    tracks: ["flight_crew"],
  },
  HUMAN_FACTORS: {
    label_en: "Human Factors (HF)",
    label_ar: "العوامل البشرية (HF)",
    icon: "🧠",
    color: "bg-violet-100 text-violet-700 border-violet-300",
    tracks: ["engineers", "flight_crew", "cabin_crew"],
  },
  EWIS: {
    label_en: "EWIS (Electrical Wiring)",
    label_ar: "أنظمة الأسلاك الكهربائية (EWIS)",
    icon: "⚡",
    color: "bg-yellow-100 text-yellow-800 border-yellow-300",
    tracks: ["engineers"],
  },
  FTS: {
    label_en: "Fuel Tank Safety (FTS)",
    label_ar: "سلامة خزانات الوقود (FTS)",
    icon: "⛽",
    color: "bg-orange-100 text-orange-800 border-orange-300",
    tracks: ["engineers"],
  },
  PART_66: {
    label_en: "Part-66 / B1-B2 Renewal",
    label_ar: "تأهيل وتجديد رخصة المهندس Part-66",
    icon: "🔧",
    color: "bg-purple-100 text-purple-700 border-purple-300",
    tracks: ["engineers"],
  },
  ENG_RUNUP: {
    label_en: "Engine Ground Run-Up",
    label_ar: "تشغيل المحركات الأرضي",
    icon: "⚙️",
    color: "bg-slate-100 text-slate-700 border-slate-300",
    tracks: ["engineers"],
  },
  RVSM_PBN: {
    label_en: "RVSM / PBN / MNPS",
    label_ar: "ملاحة RVSM / PBN",
    icon: "🧭",
    color: "bg-sky-100 text-sky-700 border-sky-300",
    tracks: ["flight_crew"],
  },
  SMS_SECURITY: {
    label_en: "SMS & Aviation Security",
    label_ar: "إدارة السلامة وأمن الطيران",
    icon: "🛡️",
    color: "bg-emerald-100 text-emerald-700 border-emerald-300",
    tracks: ["all", "flight_crew", "cabin_crew", "engineers"],
  },
};

export const getTrainingType = (key) =>
  TRAINING_TYPES[key] || {
    label_en: key || "—",
    label_ar: key || "—",
    icon: "📝",
    color: "bg-slate-100 text-slate-700 border-slate-300",
  };

export const TRAINING_TRACKS = [
  {
    key: "all",
    label_ar: "الكل",
    label_en: "All",
    desc_ar: "تدريب عام يشمل جميع الأقسام والأطقم",
    desc_en: "General training visible to all sections",
    perm: null,
    color: "#0284c7",
  },
  {
    key: "flight_crew",
    label_ar: "طاقم الطائرة",
    label_en: "Flight Crew",
    desc_ar: "الطيارون، الكابتن، الضابط الأول، مدرب الطيران",
    desc_en: "Captains, First Officers, TRI & Observers",
    perm: "training.scope_flight_crew",
    color: "#0ea5e9",
  },
  {
    key: "cabin_crew",
    label_ar: "الضيافة",
    label_en: "Cabin Crew",
    desc_ar: "طاقم الضيافة الجوية ومشرفو المقصورة",
    desc_en: "Cabin Attendants, FA1, FA2 & Pursers",
    perm: "training.scope_cabin_crew",
    color: "#d97706",
  },
  {
    key: "engineers",
    label_ar: "المهندسين",
    label_en: "Engineers",
    desc_ar: "مهندسو الصيانة، الفنيون، وفريق الصلاحية CAMO",
    desc_en: "Aircraft Maintenance Engineers, Technicians & CAMO",
    perm: "training.scope_engineers",
    color: "#7c3aed",
  },
  {
    key: "custom",
    label_ar: "مخصص حسب الصلاحيات",
    label_en: "Custom (RBAC)",
    desc_ar: "تخصيص التدريب لأدوار أو صلاحيات أو بوزشن محدد",
    desc_en: "Restricted to selected roles, permissions or positions",
    perm: "training.scope_custom",
    color: "#059669",
  },
];

export function resolvePositionTrack(posKeyOrRole) {
  const s = String(posKeyOrRole || "").toLowerCase().trim();
  if (!s) return "all";
  if (
    s.includes("eng") ||
    s.includes("mech") ||
    s.includes("camo") ||
    s.includes("b1") ||
    s.includes("b2") ||
    s.includes("lae") ||
    s.includes("tech") ||
    s.includes("maint")
  ) {
    return "engineers";
  }
  if (
    s.includes("fa") ||
    s.includes("cabin") ||
    s.includes("attendant") ||
    s.includes("steward") ||
    s.includes("sccm") ||
    s.includes("purser") ||
    s === "cc"
  ) {
    return "cabin_crew";
  }
  if (
    s.includes("capt") ||
    s.includes("cpt") ||
    s.includes("first") ||
    s === "fo" ||
    s === "sfo" ||
    s === "pic" ||
    s.includes("pilot") ||
    s.includes("tri") ||
    s.includes("tre") ||
    s.includes("observer") ||
    s === "obs"
  ) {
    return "flight_crew";
  }
  return "all";
}

export function resolveCrewTrainingTrack(member) {
  if (!member) return "all";
  const roles = [
    member.position,
    member.role,
    ...(Array.isArray(member.secondaryRoles) ? member.secondaryRoles : []),
  ]
    .filter(Boolean)
    .map((r) => resolvePositionTrack(r));

  if (roles.includes("flight_crew")) return "flight_crew";
  if (roles.includes("cabin_crew")) return "cabin_crew";
  if (roles.includes("engineers")) return "engineers";
  return "all";
}

export function getDefaultTrainingTypesForPosition(posKeyOrRole, trackOverride = "") {
  const track =
    trackOverride && trackOverride !== "all" && trackOverride !== "custom"
      ? trackOverride
      : resolvePositionTrack(posKeyOrRole);
  if (track === "flight_crew") {
    return ["SIMULATOR", "LPC", "OPC", "LINE_CHECK", "CRM", "SEP", "DG", "RVSM_PBN", "MEDICAL"];
  }
  if (track === "cabin_crew") {
    return ["SEP", "FIRST_AID", "CRM", "DG", "RECURRENT", "SMS_SECURITY", "MEDICAL"];
  }
  if (track === "engineers") {
    return ["PART_66", "TYPE_RATING", "HUMAN_FACTORS", "EWIS", "FTS", "ENG_RUNUP", "SMS_SECURITY"];
  }
  return ["RECURRENT", "SMS_SECURITY", "DG", "CRM", "FIRST_AID"];
}

export const TRAINING_RESULT = {
  PASS: {
    label_en: "Pass",
    label_ar: "ناجح",
    icon: "✅",
    color: "bg-emerald-100 text-emerald-700 border-emerald-300",
  },
  FAIL: {
    label_en: "Fail",
    label_ar: "راسب",
    icon: "❌",
    color: "bg-rose-100 text-rose-700 border-rose-300",
  },
  PENDING: {
    label_en: "Pending",
    label_ar: "قيد الانتظار",
    icon: "⏳",
    color: "bg-amber-100 text-amber-700 border-amber-300",
  },
};

/* ═══════ LEAVE TYPES ═══════ */
export const LEAVE_TYPES = {
  ANNUAL: {
    label_en: "Annual Leave",
    label_ar: "إجازة سنوية",
    icon: "🌴",
    color: "bg-emerald-100 text-emerald-700 border-emerald-300",
  },
  SICK: {
    label_en: "Sick Leave",
    label_ar: "إجازة مرضية",
    icon: "🤒",
    color: "bg-rose-100 text-rose-700 border-rose-300",
  },
  MEDICAL: {
    label_en: "Medical Leave",
    label_ar: "إجازة طبية",
    icon: "⚕️",
    color: "bg-red-100 text-red-700 border-red-300",
  },
  MATERNITY: {
    label_en: "Maternity Leave",
    label_ar: "إجازة أمومة",
    icon: "👶",
    color: "bg-pink-100 text-pink-700 border-pink-300",
  },
  PATERNITY: {
    label_en: "Paternity Leave",
    label_ar: "إجازة أبوة",
    icon: "👨‍👶",
    color: "bg-blue-100 text-blue-700 border-blue-300",
  },
  UNPAID: {
    label_en: "Unpaid Leave",
    label_ar: "إجازة بدون راتب",
    icon: "💼",
    color: "bg-slate-100 text-slate-700 border-slate-300",
  },
  COMPASSIONATE: {
    label_en: "Compassionate Leave",
    label_ar: "إجازة تعزية",
    icon: "🖤",
    color: "bg-gray-100 text-gray-700 border-gray-300",
  },
  STUDY: {
    label_en: "Study Leave",
    label_ar: "إجازة دراسية",
    icon: "📚",
    color: "bg-indigo-100 text-indigo-700 border-indigo-300",
  },
  HAJJ: {
    label_en: "Hajj Leave",
    label_ar: "إجازة حج",
    icon: "🕋",
    color: "bg-amber-100 text-amber-700 border-amber-300",
  },
  EMERGENCY: {
    label_en: "Emergency Leave",
    label_ar: "إجازة طارئة",
    icon: "🚨",
    color: "bg-orange-100 text-orange-700 border-orange-300",
  },
};

export const getLeaveType = (key) =>
  LEAVE_TYPES[key] || {
    label_en: key || "—",
    label_ar: key || "—",
    icon: "📝",
    color: "bg-slate-100 text-slate-700 border-slate-300",
  };

export const LEAVE_STATUS = {
  pending: {
    label_en: "Pending",
    label_ar: "قيد الانتظار",
    color: "bg-amber-100 text-amber-700 border-amber-300",
  },
  approved: {
    label_en: "Approved",
    label_ar: "معتمدة",
    color: "bg-emerald-100 text-emerald-700 border-emerald-300",
  },
  rejected: {
    label_en: "Rejected",
    label_ar: "مرفوضة",
    color: "bg-rose-100 text-rose-700 border-rose-300",
  },
  cancelled: {
    label_en: "Cancelled",
    label_ar: "ملغاة",
    color: "bg-slate-100 text-slate-700 border-slate-300",
  },
};

/* ═══════ STANDBY TYPES ═══════ */
export const STANDBY_TYPES = {
  AIRPORT: {
    label_en: "Airport Standby",
    label_ar: "احتياطي مطار",
    icon: "🛫",
    color: "bg-sky-100 text-sky-700 border-sky-300",
    easa: true,
  },
  HOME: {
    label_en: "Home Standby",
    label_ar: "احتياطي منزل",
    icon: "🏠",
    color: "bg-emerald-100 text-emerald-700 border-emerald-300",
    easa: true,
  },
  HOTEL: {
    label_en: "Hotel Standby",
    label_ar: "احتياطي فندق",
    icon: "🏨",
    color: "bg-indigo-100 text-indigo-700 border-indigo-300",
    easa: true,
  },
  RESERVE: {
    label_en: "Reserve",
    label_ar: "احتياط",
    icon: "⏰",
    color: "bg-amber-100 text-amber-700 border-amber-300",
    easa: false,
  },
  CALL_OUT: {
    label_en: "Call-out",
    label_ar: "استدعاء",
    icon: "📞",
    color: "bg-rose-100 text-rose-700 border-rose-300",
    easa: false,
  },
};

export const getStandbyType = (key) =>
  STANDBY_TYPES[key] || {
    label_en: key || "—",
    label_ar: key || "—",
    icon: "📝",
    color: "bg-slate-100 text-slate-700 border-slate-300",
    easa: false,
  };

/* ═══════ ROSTER TYPES ═══════ */
export const ROSTER_TYPES = {
  FLIGHT: {
    label_en: "Flight Duty",
    label_ar: "رحلة",
    icon: "✈️",
    color: "bg-sky-100 text-sky-700 border-sky-300",
    dot: "#0ea5e9",
  },
  STANDBY: {
    label_en: "Standby",
    label_ar: "احتياطي",
    icon: "⏰",
    color: "bg-indigo-100 text-indigo-700 border-indigo-300",
    dot: "#6366f1",
  },
  OFF: {
    label_en: "Day Off",
    label_ar: "راحة",
    icon: "🏖️",
    color: "bg-emerald-100 text-emerald-700 border-emerald-300",
    dot: "#22c55e",
  },
  LEAVE: {
    label_en: "Leave",
    label_ar: "إجازة",
    icon: "🌴",
    color: "bg-amber-100 text-amber-700 border-amber-300",
    dot: "#f59e0b",
  },
  TRAINING: {
    label_en: "Training",
    label_ar: "تدريب",
    icon: "🎓",
    color: "bg-purple-100 text-purple-700 border-purple-300",
    dot: "#a855f7",
  },
  SICK: {
    label_en: "Sick",
    label_ar: "مرضية",
    icon: "🤒",
    color: "bg-rose-100 text-rose-700 border-rose-300",
    dot: "#ef4444",
  },
};

/* ═══════ AUDIT ACTIONS ═══════ */
export const AUDIT_ACTIONS = {
  CREATE: {
    label_en: "Create",
    label_ar: "إنشاء",
    icon: "➕",
    color: "bg-emerald-100 text-emerald-700 border-emerald-300",
  },
  UPDATE: {
    label_en: "Update",
    label_ar: "تحديث",
    icon: "✏️",
    color: "bg-amber-100 text-amber-700 border-amber-300",
  },
  DELETE: {
    label_en: "Delete",
    label_ar: "حذف",
    icon: "🗑️",
    color: "bg-rose-100 text-rose-700 border-rose-300",
  },
  LOGIN: {
    label_en: "Login",
    label_ar: "دخول",
    icon: "🔓",
    color: "bg-sky-100 text-sky-700 border-sky-300",
  },
  LOGOUT: {
    label_en: "Logout",
    label_ar: "خروج",
    icon: "🔒",
    color: "bg-slate-100 text-slate-700 border-slate-300",
  },
  LOGIN_FAILED: {
    label_en: "Login Failed",
    label_ar: "دخول فاشل",
    icon: "⚠️",
    color: "bg-rose-100 text-rose-700 border-rose-300",
  },
};

/* ═══════ DAYS & MONTHS ═══════ */
export const DAYS_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const DAYS_AR = [
  "الأحد",
  "الإثنين",
  "الثلاثاء",
  "الأربعاء",
  "الخميس",
  "الجمعة",
  "السبت",
];

export const MONTHS_EN = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
export const MONTHS_AR = [
  "يناير",
  "فبراير",
  "مارس",
  "أبريل",
  "مايو",
  "يونيو",
  "يوليو",
  "أغسطس",
  "سبتمبر",
  "أكتوبر",
  "نوفمبر",
  "ديسمبر",
];

/* ═══════ FTL HELPERS ═══════ */
export const diffMinutes = (startIso, endIso) => {
  if (!startIso || !endIso) return 0;
  const a = new Date(startIso).getTime();
  const b = new Date(endIso).getTime();
  return Math.max(0, Math.round((b - a) / 60000));
};

export const fmtDuty = (min) => {
  if (!min || min < 0) return "00:00";
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
};

export const fmtDutyHM = (min) => {
  if (!min || min < 0) return "0h";
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
};

export const isNightTime = (iso) => {
  if (!iso) return false;
  const h = new Date(iso).getUTCHours();
  return h >= 2 && h < 6;
};

export const getLocalHour = (iso, tzOffsetHours = 0) => {
  if (!iso) return 0;
  const d = new Date(iso);
  return (d.getUTCHours() + tzOffsetHours + 24) % 24;
};

export const timeToMinutes = (hhmm) => {
  if (!hhmm) return 0;
  const [h, m] = String(hhmm).split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
};

export const minutesToTime = (min) => {
  if (!min || min < 0) return "00:00";
  const h = Math.floor(min / 60) % 24;
  const m = min % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
};

export const calcFlightDuty = (flight) => {
  if (!flight)
    return {
      blockMin: 0,
      flightMin: 0,
      dutyMin: 0,
      nightMin: 0,
      instrumentMin: 0,
      sectors: 0,
    };
  const a = flight.actual || {};
  const std = a.std || flight.std;
  const sta = a.sta || flight.sta;
  const blockMin = diffMinutes(std, sta);
  const flightMin = Math.max(0, blockMin - 30);
  const nightMin = Math.max(0, Number(a.night) || 0);
  const instrumentMin = a.instrument || Math.round(flightMin * 0.3);
  return {
    blockMin,
    flightMin,
    dutyMin: blockMin,
    nightMin,
    instrumentMin,
    sectors: blockMin > 0 ? 1 : 0,
    std,
    sta,
  };
};

export const calcEasaStandby = (durationMin, ftlConfigOverride = null) => {
  const cfg = ftlConfigOverride || getActiveFtlConfig();
  const min = Math.max(0, durationMin);
  const first6h = Math.min(min, 360);
  const after = Math.max(0, min - 360);
  const pct1 = (Number(cfg.standbyCountPctFirst6h) || 25) / 100;
  const pct2 = (Number(cfg.standbyCountPctAfter6h) || 50) / 100;
  const countMin = Math.round(first6h * pct1 + after * pct2);
  let factor = `${Math.round(pct1 * 100)}%`;
  if (min > 360) factor = `${Math.round(pct1 * 100)}% + ${Math.round(pct2 * 100)}%`;
  else if (min <= 0) factor = "0%";
  return {
    durationMin: min,
    countMin,
    factor,
    firstPart: first6h,
    secondPart: after,
  };
};

export const calcFdpLimit = (
  startTimeIso,
  sectorsCount = 1,
  isNightDuty = false,
  ftlConfigOverride = null
) => {
  const cfg = ftlConfigOverride || getActiveFtlConfig();
  const baseHours = Number(cfg.maxFdpBaseHours) || 13;
  const peakHours = Number(cfg.maxFdpPeakHours) || Math.max(baseHours, 14);
  const nightHours = Number(cfg.nightFdpMaxHours) || Math.min(baseHours, 11);
  const penaltyMin = Number(cfg.fdpSectorPenaltyMin ?? 30);
  const floorHours = Number(cfg.fdpMinFloorHours) || 9;

  if (!startTimeIso) {
    const defMin = Math.round(baseHours * 60);
    return {
      maxMin: defMin,
      label: fmtDutyHM(defMin),
      isNightDuty: Boolean(isNightDuty),
      standard: cfg.standard,
    };
  }

  const d = new Date(startTimeIso);
  const hour = isNaN(d.getTime()) ? 8 : d.getUTCHours();
  const nightWindow = hour >= 22 || hour < 6;

  let baseMin;
  if (cfg.useTimeOfDayFdpTable) {
    if (hour >= 6 && hour < 8) baseMin = baseHours * 60;
    else if (hour >= 8 && hour < 13) baseMin = peakHours * 60;
    else if (hour >= 13 && hour < 17) baseMin = baseHours * 60;
    else if (hour >= 17 && hour < 22)
      baseMin = Math.max(nightHours, baseHours - 1) * 60;
    else baseMin = nightHours * 60;
  } else {
    baseMin = nightWindow ? nightHours * 60 : baseHours * 60;
  }

  const deduction = Math.max(0, ((Number(sectorsCount) || 1) - 2) * penaltyMin);
  const maxMin = Math.max(floorHours * 60, Math.round(baseMin - deduction));
  return {
    maxMin,
    label: fmtDutyHM(maxMin),
    isNightDuty: nightWindow,
    standard: cfg.standard,
  };
};

/* ═══════ EASA LIMITS (Fallback Defaults) ═══════ */
export const EASA_LIMITS = {
  DUTY_7D: {
    maxMin: 60 * 60,
    label_en: "Duty / 7 days",
    label_ar: "الخدمة / 7 أيام",
  },
  DUTY_14D: {
    maxMin: 110 * 60,
    label_en: "Duty / 14 days",
    label_ar: "الخدمة / 14 يوم",
  },
  DUTY_28D: {
    maxMin: 190 * 60,
    label_en: "Duty / 28 days",
    label_ar: "الخدمة / 28 يوم",
  },
  DUTY_365D: {
    maxMin: 2000 * 60,
    label_en: "Duty / Year",
    label_ar: "الخدمة / سنة",
  },
  FLIGHT_28D: {
    maxMin: 100 * 60,
    label_en: "Block / 28 days",
    label_ar: "البلوك / 28 يوم",
  },
  FLIGHT_365D: {
    maxMin: 900 * 60,
    label_en: "Block / Year",
    label_ar: "البلوك / سنة",
  },
};

export const limitStatus = (used, max) => {
  if (max <= 0) return "ok";
  if (used > max) return "exceeded";
  if (used === max && used > 0) return "critical";
  const pct = (used / max) * 100;
  if (pct >= 95) return "critical";
  if (pct >= 85) return "warning";
  return "ok";
};

const extractCrewFlightRecords = (crewId, flights = []) => {
  const list = [];
  (flights || []).forEach((f) => {
    if (!f) return;
    const fStd = f.actual?.std || f.std;
    const fSta = f.actual?.sta || f.sta;
    if (fStd && (f.crewSlots || []).some((s) => String(s?.crewId) === String(crewId))) {
      list.push({
        id: `${f.id}_main`,
        flightId: f.id,
        flightNo: f.flightNo || "FLT",
        acft: f.acft || "—",
        dep: f.dep || "DEP",
        arr: f.arr || "ARR",
        std: fStd,
        sta: fSta,
        actual: f.actual || null,
        date: String(f.date || fStd).slice(0, 10),
        rawFlight: f,
      });
    }
    if (Array.isArray(f.legs)) {
      f.legs.forEach((leg, idx) => {
        if (!leg) return;
        const lSlots = Array.isArray(leg.crewSlots) ? leg.crewSlots : f.crewSlots;
        const lStd = leg.std || fStd;
        const lSta = leg.sta || fSta;
        if (lStd && (lSlots || []).some((s) => String(s?.crewId) === String(crewId))) {
          list.push({
            id: `${f.id}_leg_${idx}`,
            flightId: f.id,
            flightNo: leg.flightNo || f.flightNo || "FLT",
            acft: leg.acft || f.acft || "—",
            dep: leg.dep || "DEP",
            arr: leg.arr || "ARR",
            std: lStd,
            sta: lSta,
            actual: f.actual || null,
            date: String(leg.date || f.date || lStd).slice(0, 10),
            rawFlight: f,
          });
        }
      });
    }
  });
  return list.sort((a, b) => String(a.std).localeCompare(String(b.std)));
};

const groupDutiesByDate = (crewFlightRecords, ftlCfg, manualLogs = []) => {
  const reportBefore = Number(ftlCfg?.reportOnBeforeMin ?? 60);
  const reportAfter = Number(ftlCfg?.reportOffAfterMin ?? 30);
  const dutiesMap = {};

  crewFlightRecords.forEach((f) => {
    const std = f.std;
    const sta = f.sta;
    if (!std) return;
    const dateKey = String(f.date || std).slice(0, 10);
    const blockMin = diffMinutes(std, sta);
    const flightMin = Math.max(0, blockMin - 30);
    if (!dutiesMap[dateKey]) {
      dutiesMap[dateKey] = {
        date: dateKey,
        flights: [],
        sectors: 0,
        blockMin: 0,
        flightMin: 0,
        nightMin: 0,
        instrumentMin: 0,
        manualDutyMin: 0,
        firstStd: std,
        lastSta: sta || std,
      };
    }
    const d = dutiesMap[dateKey];
    d.flights.push(f.rawFlight || f);
    d.sectors += 1;
    d.blockMin += blockMin;
    d.flightMin += flightMin;
    d.nightMin += Math.max(0, Number(f.actual?.night) || 0);
    d.instrumentMin += f.actual?.instrument || Math.round(flightMin * 0.3);
    if (std < d.firstStd) d.firstStd = std;
    if (sta && (!d.lastSta || sta > d.lastSta)) d.lastSta = sta;
  });

  // Merge manual FTL log entries
  (manualLogs || []).forEach((log) => {
    const dateKey = String(log?.date || "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return;
    if (!dutiesMap[dateKey]) {
      dutiesMap[dateKey] = {
        date: dateKey,
        flights: [],
        sectors: 0,
        blockMin: 0,
        flightMin: 0,
        nightMin: 0,
        instrumentMin: 0,
        manualDutyMin: 0,
        firstStd: `${dateKey}T08:00:00.000Z`,
        lastSta: `${dateKey}T08:00:00.000Z`,
        isManualOnly: true,
      };
    }
    const d = dutiesMap[dateKey];
    const logBlock = Math.max(0, Number(log.blockMin) || 0);
    const logDuty = Math.max(logBlock, Number(log.dutyMin) || 0);
    d.sectors += Math.max(0, Number(log.sectors) || (logBlock > 0 ? 1 : 0));
    d.blockMin += logBlock;
    d.flightMin += Math.max(0, logBlock - 15);
    d.manualDutyMin += logDuty;
  });

  const maxDailyDutyMin = (Number(ftlCfg?.maxDailyDutyHours) || 14) * 60;

  return Object.values(dutiesMap)
    .map((d) => {
      const spanDutyMin = d.isManualOnly
        ? 0
        : Math.max(d.blockMin, diffMinutes(d.firstStd, d.lastSta) + reportBefore + reportAfter);
      const dutyMin = Math.max(0, spanDutyMin + d.manualDutyMin);
      const fdpMin = d.isManualOnly
        ? Math.max(d.blockMin, d.manualDutyMin)
        : Math.max(d.blockMin + reportBefore, diffMinutes(d.firstStd, d.lastSta) + reportBefore);
      const fdpLimit = calcFdpLimit(d.firstStd, Math.max(1, d.sectors), false, ftlCfg);
      const fdpExceeded = fdpMin > fdpLimit.maxMin || dutyMin > maxDailyDutyMin;
      const startHour = new Date(d.firstStd).getUTCHours();
      const isNightDuty = startHour >= 22 || startHour < 6;
      return {
        date: d.date,
        sectors: d.sectors,
        blockMin: d.blockMin,
        flightMin: d.flightMin,
        dutyMin,
        fdpMin,
        fdpLimit: fdpLimit.label,
        fdpLimitMin: fdpLimit.maxMin,
        fdpExceeded,
        nightMin: d.nightMin,
        instrumentMin: d.instrumentMin,
        isNightDuty,
        usingDiscretion: false,
        flights: d.flights,
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date));
};

const sumInWindow = (duties, days, refDateStr) => {
  const ref = refDateStr
    ? new Date(`${String(refDateStr).slice(0, 10)}T00:00:00Z`)
    : new Date();
  const refStr = ref.toISOString().slice(0, 10);
  const cutoff = new Date(ref.getTime());
  cutoff.setUTCDate(cutoff.getUTCDate() - Math.max(0, days - 1));
  const cutoffStr = cutoff.toISOString().slice(0, 10);
  return duties
    .filter((d) => d.date >= cutoffStr && d.date <= refStr)
    .reduce(
      (acc, d) => {
        acc.dutyMin += d.dutyMin;
        acc.blockMin += d.blockMin;
        acc.flightMin += d.flightMin;
        acc.sectors += d.sectors;
        return acc;
      },
      { dutyMin: 0, blockMin: 0, flightMin: 0, sectors: 0 }
    );
};

export const calcCrewDutyEASA = (
  crewId,
  flights = [],
  fromDate,
  toDate,
  options = {}
) => {
  if (!crewId)
    return {
      duties: [],
      crewFlights: [],
      limits: {},
      totalDutyMin: 0,
      totalFlightMin: 0,
      totalBlockMin: 0,
      totalSectors: 0,
      standard: "EASA",
    };

  const cfg = getActiveFtlConfig(options?.settings);
  const manualData = getCrewFtlManualData(options?.crewMember);

  const allRecords = extractCrewFlightRecords(crewId, flights);
  const filteredRecords = allRecords.filter((f) => {
    const fd = String(f.date || f.std || "").slice(0, 10);
    if (fromDate && fd < fromDate) return false;
    if (toDate && fd > toDate) return false;
    return true;
  });

  // Period duties for display
  const filteredManualLogs = manualData.manualLogs.filter((l) => {
    const fd = String(l?.date || "").slice(0, 10);
    if (!fd) return false;
    if (fromDate && fd < fromDate) return false;
    if (toDate && fd > toDate) return false;
    return true;
  });
  const duties = groupDutiesByDate(filteredRecords, cfg, filteredManualLogs);

  // Full rolling duties up to refDate for cumulative limits
  const allDuties = groupDutiesByDate(allRecords, cfg, manualData.manualLogs);
  const refDate = toDate || new Date().toISOString().slice(0, 10);

  const totals = duties.reduce(
    (acc, d) => {
      acc.dutyMin += d.dutyMin;
      acc.blockMin += d.blockMin;
      acc.flightMin += d.flightMin;
      acc.sectors += d.sectors;
      return acc;
    },
    { dutyMin: 0, blockMin: 0, flightMin: 0, sectors: 0 }
  );

  const w7 = sumInWindow(allDuties, 7, refDate);
  const w14 = sumInWindow(allDuties, 14, refDate);
  const w28 = sumInWindow(allDuties, 28, refDate);
  const w365 = sumInWindow(allDuties, 365, refDate);

  const d7Used = w7.dutyMin + manualData.priorDuty7dMin;
  const d14Used = w14.dutyMin + manualData.priorDuty14dMin;
  const d28Used = w28.dutyMin + manualData.priorDuty28dMin;
  const d365Used = w365.dutyMin + manualData.priorDutyYearMin;
  const b28Used = w28.blockMin + manualData.priorBlock28dMin;
  const b365Used = w365.blockMin + manualData.priorBlockYearMin;

  const buildLimit = (used, maxMin, label_en, label_ar) => {
    const pct = maxMin > 0 ? Math.round((used / maxMin) * 100) : 0;
    return {
      used,
      max: maxMin,
      pct,
      status: limitStatus(used, maxMin),
      label_en,
      label_ar,
    };
  };

  const limits = {
    duty7: buildLimit(
      d7Used,
      (Number(cfg.cumDuty7dHours) || 60) * 60,
      `Duty / 7 days (max ${cfg.cumDuty7dHours}h)`,
      `الخدمة / 7 أيام (حد ${cfg.cumDuty7dHours}س)`
    ),
    duty14: buildLimit(
      d14Used,
      (Number(cfg.cumDuty14dHours) || 110) * 60,
      `Duty / 14 days (max ${cfg.cumDuty14dHours}h)`,
      `الخدمة / 14 يوم (حد ${cfg.cumDuty14dHours}س)`
    ),
    duty28: buildLimit(
      d28Used,
      (Number(cfg.cumDuty28dHours) || 190) * 60,
      `Duty / 28 days (max ${cfg.cumDuty28dHours}h)`,
      `الخدمة / 28 يوم (حد ${cfg.cumDuty28dHours}س)`
    ),
    duty365: buildLimit(
      d365Used,
      (Number(cfg.cumDutyYearHours) || 2000) * 60,
      `Duty / Year (max ${cfg.cumDutyYearHours}h)`,
      `الخدمة / سنة (حد ${cfg.cumDutyYearHours}س)`
    ),
    flight28: buildLimit(
      b28Used,
      (Number(cfg.cumBlock28dHours) || 100) * 60,
      `Block / 28 days (max ${cfg.cumBlock28dHours}h)`,
      `الطيران / 28 يوم (حد ${cfg.cumBlock28dHours}س)`
    ),
    flight365: buildLimit(
      b365Used,
      (Number(cfg.cumBlockYearHours) || 900) * 60,
      `Block / Year (max ${cfg.cumBlockYearHours}h)`,
      `الطيران / سنة (حد ${cfg.cumBlockYearHours}س)`
    ),
  };

  return {
    duties,
    crewFlights: filteredRecords.map((r) => r.rawFlight || r),
    limits,
    totalDutyMin: totals.dutyMin,
    totalFlightMin: totals.blockMin,
    totalBlockMin: totals.blockMin,
    totalSectors: totals.sectors,
    standard: cfg.standard,
  };
};

export const calcCrewDutyByRegulation = calcCrewDutyEASA;

/* ═══════════════════════════════════════════════════════════
 * ⭐ v4.0 — GLOBAL THEMES (أنماط المنظومة وبوابة الطاقم)
 * ═══════════════════════════════════════════════════════════ */
export const GLOBAL_THEMES = {
  modern: {
    id: "modern",
    name: "Modern Indigo",
    nameAr: "إنديغو حديث",
    tagAr: "النمط الافتراضي المتوازن",
    badge: "الافتراضي",
    preview: "#6366f1",
    vars: {
      "--brand-primary": "#6366f1",
      "--brand-primary-hover": "#4f46e5",
      "--brand-secondary": "#8b5cf6",
      "--brand-accent": "#a78bfa",
      "--brand-gradient": "linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)",
      "--bg-app": "#f8fafc",
      "--bg-card": "#ffffff",
      "--bg-header": "rgba(255, 255, 255, 0.88)",
      "--bg-sidebar": "#ffffff",
      "--bg-topbar": "#1b365d",
      "--border-topbar": "#142947",
      "--bg-topbar-active": "#162d4e",
      "--text-primary": "#0f172a",
      "--text-muted": "#64748b",
      "--border-default": "#e2e8f0",
      "--shadow-sm": "0 1px 2px rgba(0, 0, 0, 0.05)",
      "--shadow-md": "0 4px 6px rgba(0, 0, 0, 0.07)",
      "--shadow-lg": "0 10px 25px rgba(99, 102, 241, 0.15)",
      "--radius": "12px",
    },
    darkVars: {
      "--bg-app": "#0f172a",
      "--bg-card": "#1e293b",
      "--bg-header": "rgba(15, 23, 42, 0.88)",
      "--bg-sidebar": "#1e293b",
      "--bg-topbar": "#0f1d36",
      "--border-topbar": "#1e293b",
      "--bg-topbar-active": "#1e293b",
      "--text-primary": "#f1f5f9",
      "--text-muted": "#94a3b8",
      "--border-default": "#334155",
      "--shadow-lg": "0 10px 25px rgba(0, 0, 0, 0.4)",
    },
  },
  obsidianTitanium: {
    id: "obsidianTitanium",
    name: "Obsidian Titanium",
    nameAr: "تيتانيوم داكن أنيق",
    tagAr: "واجهات SaaS فائقة الدقة والتباين",
    badge: "Modern Pro",
    preview: "#0ea5e9",
    vars: {
      "--brand-primary": "#0284c7",
      "--brand-primary-hover": "#0369a1",
      "--brand-secondary": "#334155",
      "--brand-accent": "#38bdf8",
      "--brand-gradient": "linear-gradient(135deg, #0f172a 0%, #0284c7 100%)",
      "--bg-app": "#f4f6f9",
      "--bg-card": "#ffffff",
      "--bg-header": "rgba(255, 255, 255, 0.90)",
      "--bg-sidebar": "#ffffff",
      "--bg-topbar": "#0f172a",
      "--border-topbar": "#1e293b",
      "--bg-topbar-active": "#1e293b",
      "--text-primary": "#0f172a",
      "--text-muted": "#64748b",
      "--border-default": "#e2e8f0",
      "--shadow-sm": "0 1px 2px rgba(15, 23, 42, 0.05)",
      "--shadow-md": "0 4px 10px rgba(15, 23, 42, 0.08)",
      "--shadow-lg": "0 12px 28px rgba(14, 165, 233, 0.16)",
      "--radius": "12px",
    },
    darkVars: {
      "--brand-primary": "#38bdf8",
      "--brand-primary-hover": "#0ea5e9",
      "--brand-secondary": "#0284c7",
      "--brand-accent": "#7dd3fc",
      "--brand-gradient": "linear-gradient(135deg, #0284c7 0%, #38bdf8 100%)",
      "--bg-app": "#090d16",
      "--bg-card": "#111827",
      "--bg-header": "rgba(9, 13, 22, 0.90)",
      "--bg-sidebar": "#111827",
      "--bg-topbar": "#090d16",
      "--border-topbar": "#1f2937",
      "--bg-topbar-active": "#1f2937",
      "--text-primary": "#f8fafc",
      "--text-muted": "#94a3b8",
      "--border-default": "#1f2937",
      "--shadow-lg": "0 12px 28px rgba(0, 0, 0, 0.55)",
    },
  },
  oceanicDeep: {
    id: "oceanicDeep",
    name: "Oceanic Marine",
    nameAr: "محيطي ملاحي عميق",
    tagAr: "عمليات عابرة للبحار والملاحة الدقيقة",
    badge: "Oceanic",
    preview: "#0d9488",
    vars: {
      "--brand-primary": "#0d9488",
      "--brand-primary-hover": "#0f766e",
      "--brand-secondary": "#0284c7",
      "--brand-accent": "#2dd4bf",
      "--brand-gradient": "linear-gradient(135deg, #0f766e 0%, #0284c7 100%)",
      "--bg-app": "#f2fbfb",
      "--bg-card": "#ffffff",
      "--bg-header": "rgba(255, 255, 255, 0.90)",
      "--bg-sidebar": "#ffffff",
      "--bg-topbar": "#0b2c3d",
      "--border-topbar": "#134157",
      "--bg-topbar-active": "#113d53",
      "--text-primary": "#0f2936",
      "--text-muted": "#5c7482",
      "--border-default": "#cce8eb",
      "--shadow-sm": "0 1px 2px rgba(11, 44, 61, 0.05)",
      "--shadow-md": "0 4px 6px rgba(11, 44, 61, 0.08)",
      "--shadow-lg": "0 10px 25px rgba(13, 148, 136, 0.16)",
      "--radius": "12px",
    },
    darkVars: {
      "--brand-primary": "#2dd4bf",
      "--brand-primary-hover": "#14b8a6",
      "--brand-accent": "#5eead4",
      "--bg-app": "#061822",
      "--bg-card": "#0d2635",
      "--bg-header": "rgba(6, 24, 34, 0.90)",
      "--bg-sidebar": "#0d2635",
      "--bg-topbar": "#04121a",
      "--border-topbar": "#14374a",
      "--bg-topbar-active": "#103245",
      "--text-primary": "#ecfeff",
      "--text-muted": "#94b8c7",
      "--border-default": "#183e52",
      "--shadow-lg": "0 10px 25px rgba(0, 0, 0, 0.5)",
    },
  },
  graphiteCarbon: {
    id: "graphiteCarbon",
    name: "Graphite Carbon",
    nameAr: "غرافيت كربون كوبالت",
    tagAr: "غرف العمليات المركزية والقيادة",
    badge: "Cockpit",
    preview: "#3b82f6",
    vars: {
      "--brand-primary": "#2563eb",
      "--brand-primary-hover": "#1d4ed8",
      "--brand-secondary": "#0ea5e9",
      "--brand-accent": "#60a5fa",
      "--brand-gradient": "linear-gradient(135deg, #1e293b 0%, #2563eb 100%)",
      "--bg-app": "#f5f7fa",
      "--bg-card": "#ffffff",
      "--bg-header": "rgba(255, 255, 255, 0.90)",
      "--bg-sidebar": "#ffffff",
      "--bg-topbar": "#111318",
      "--border-topbar": "#232833",
      "--bg-topbar-active": "#1f2430",
      "--text-primary": "#111827",
      "--text-muted": "#6b7280",
      "--border-default": "#e5e7eb",
      "--shadow-sm": "0 1px 2px rgba(0, 0, 0, 0.05)",
      "--shadow-md": "0 4px 6px rgba(0, 0, 0, 0.07)",
      "--shadow-lg": "0 10px 25px rgba(37, 99, 235, 0.16)",
      "--radius": "12px",
    },
    darkVars: {
      "--brand-primary": "#60a5fa",
      "--brand-primary-hover": "#3b82f6",
      "--brand-accent": "#93c5fd",
      "--bg-app": "#0b0d11",
      "--bg-card": "#141820",
      "--bg-header": "rgba(11, 13, 17, 0.90)",
      "--bg-sidebar": "#141820",
      "--bg-topbar": "#08090c",
      "--border-topbar": "#1f2430",
      "--bg-topbar-active": "#1b202b",
      "--text-primary": "#f3f4f6",
      "--text-muted": "#9ca3af",
      "--border-default": "#222733",
      "--shadow-lg": "0 10px 25px rgba(0, 0, 0, 0.6)",
    },
  },
  nordicMint: {
    id: "nordicMint",
    name: "Nordic Sage Mint",
    nameAr: "نعناع نورديك هادئ",
    tagAr: "وضوح بصري مريح للعمل الطويل",
    badge: "Clean Mint",
    preview: "#10b981",
    vars: {
      "--brand-primary": "#10b981",
      "--brand-primary-hover": "#059669",
      "--brand-secondary": "#14b8a6",
      "--brand-accent": "#34d399",
      "--brand-gradient": "linear-gradient(135deg, #059669 0%, #14b8a6 100%)",
      "--bg-app": "#f5faf8",
      "--bg-card": "#ffffff",
      "--bg-header": "rgba(255, 255, 255, 0.90)",
      "--bg-sidebar": "#ffffff",
      "--bg-topbar": "#0b322c",
      "--border-topbar": "#124a42",
      "--bg-topbar-active": "#10453d",
      "--text-primary": "#0d2924",
      "--text-muted": "#5e7570",
      "--border-default": "#d2eae4",
      "--shadow-sm": "0 1px 2px rgba(11, 50, 44, 0.05)",
      "--shadow-md": "0 4px 6px rgba(11, 50, 44, 0.07)",
      "--shadow-lg": "0 10px 25px rgba(16, 185, 129, 0.16)",
      "--radius": "12px",
    },
    darkVars: {
      "--brand-primary": "#34d399",
      "--brand-primary-hover": "#10b981",
      "--brand-accent": "#6ee7b7",
      "--bg-app": "#071916",
      "--bg-card": "#0e2924",
      "--bg-header": "rgba(7, 25, 22, 0.90)",
      "--bg-sidebar": "#0e2924",
      "--bg-topbar": "#051210",
      "--border-topbar": "#163d36",
      "--bg-topbar-active": "#12342e",
      "--text-primary": "#ecfdf5",
      "--text-muted": "#9cd6c6",
      "--border-default": "#183e37",
      "--shadow-lg": "0 10px 25px rgba(0, 0, 0, 0.5)",
    },
  },
  bronzeExecutive: {
    id: "bronzeExecutive",
    name: "Executive Bronze",
    nameAr: "برونز تنفيذي دافئ",
    tagAr: "طيران كبار الشخصيات والضيافة الجوية",
    badge: "Executive",
    preview: "#b45309",
    vars: {
      "--brand-primary": "#b45309",
      "--brand-primary-hover": "#92400e",
      "--brand-secondary": "#d97706",
      "--brand-accent": "#fbbf24",
      "--brand-gradient": "linear-gradient(135deg, #78350f 0%, #d97706 100%)",
      "--bg-app": "#faf8f5",
      "--bg-card": "#ffffff",
      "--bg-header": "rgba(255, 255, 255, 0.92)",
      "--bg-sidebar": "#ffffff",
      "--bg-topbar": "#271c19",
      "--border-topbar": "#3e2c27",
      "--bg-topbar-active": "#382824",
      "--text-primary": "#231917",
      "--text-muted": "#756763",
      "--border-default": "#e6dfd9",
      "--shadow-sm": "0 1px 2px rgba(39, 28, 25, 0.05)",
      "--shadow-md": "0 4px 6px rgba(39, 28, 25, 0.08)",
      "--shadow-lg": "0 10px 25px rgba(180, 83, 9, 0.16)",
      "--radius": "12px",
    },
    darkVars: {
      "--brand-primary": "#f59e0b",
      "--brand-primary-hover": "#d97706",
      "--brand-accent": "#fcd34d",
      "--bg-app": "#16100e",
      "--bg-card": "#231916",
      "--bg-header": "rgba(22, 16, 14, 0.90)",
      "--bg-sidebar": "#231916",
      "--bg-topbar": "#100b0a",
      "--border-topbar": "#382823",
      "--bg-topbar-active": "#2f221e",
      "--text-primary": "#faf5f2",
      "--text-muted": "#c7b6b0",
      "--border-default": "#3d2c27",
      "--shadow-lg": "0 10px 25px rgba(0, 0, 0, 0.55)",
    },
  },
  navyGold: {
    id: "navyGold",
    name: "Executive Royal Navy & Gold",
    nameAr: "الملكي VIP — كحلي وذهب",
    tagAr: "طيران خاص VIP وطائرات رجال الأعمال",
    badge: "VIP Royal",
    preview: "#d4af37",
    vars: {
      "--brand-primary": "#d4af37",
      "--brand-primary-hover": "#b89028",
      "--brand-secondary": "#997328",
      "--brand-accent": "#f4d47c",
      "--brand-gradient": "linear-gradient(135deg, #d4af37 0%, #f4d47c 50%, #b89028 100%)",
      "--bg-app": "#fbfaf6",
      "--bg-card": "#ffffff",
      "--bg-header": "rgba(255, 255, 255, 0.90)",
      "--bg-sidebar": "#ffffff",
      "--bg-topbar": "#0c1930",
      "--border-topbar": "#1b2e52",
      "--bg-topbar-active": "#16294b",
      "--text-primary": "#18181b",
      "--text-muted": "#71717a",
      "--border-default": "#e4dfd3",
      "--shadow-sm": "0 1px 2px rgba(0, 0, 0, 0.05)",
      "--shadow-md": "0 4px 6px rgba(0, 0, 0, 0.07)",
      "--shadow-lg": "0 10px 25px rgba(212, 175, 55, 0.20)",
      "--radius": "12px",
    },
    darkVars: {
      "--brand-primary": "#f4d47c",
      "--brand-primary-hover": "#e6be57",
      "--brand-secondary": "#d4af37",
      "--brand-accent": "#ffe8a3",
      "--brand-gradient": "linear-gradient(135deg, #d4af37 0%, #f4d47c 60%, #b89028 100%)",
      "--bg-app": "#0a1322",
      "--bg-card": "#132137",
      "--bg-header": "rgba(10, 19, 34, 0.88)",
      "--bg-sidebar": "#0f1c30",
      "--bg-topbar": "#070f1d",
      "--border-topbar": "rgba(212, 175, 55, 0.28)",
      "--bg-topbar-active": "#132137",
      "--text-primary": "#f8fafc",
      "--text-muted": "#94a3b8",
      "--border-default": "rgba(212, 175, 55, 0.35)",
      "--shadow-lg": "0 10px 25px rgba(0, 0, 0, 0.5)",
    },
  },
  royalObsidianGold: {
    id: "royalObsidianGold",
    name: "Royal Obsidian & 24K Gold",
    nameAr: "أوبسيديان الملكي مع الذهب الخالص",
    tagAr: "خلفيات داكنة فاخرة مع لمسات ذهبية ملكية",
    badge: "24K Gold",
    preview: "#ffd700",
    vars: {
      "--brand-primary": "#d4af37",
      "--brand-primary-hover": "#e6be57",
      "--brand-secondary": "#b8860b",
      "--brand-accent": "#ffe8a3",
      "--brand-gradient": "linear-gradient(135deg, #09090b 0%, #18181b 50%, #d4af37 100%)",
      "--bg-app": "#09090b",
      "--bg-card": "#121216",
      "--bg-header": "rgba(9, 9, 11, 0.94)",
      "--bg-sidebar": "#121216",
      "--bg-topbar": "#050507",
      "--border-topbar": "rgba(212, 175, 55, 0.3)",
      "--bg-topbar-active": "#18181b",
      "--text-primary": "#fef08a",
      "--text-muted": "#d4d4d8",
      "--border-default": "rgba(212, 175, 55, 0.28)",
      "--shadow-sm": "0 1px 2px rgba(0, 0, 0, 0.5)",
      "--shadow-md": "0 4px 12px rgba(212, 175, 55, 0.15)",
      "--shadow-lg": "0 12px 30px rgba(212, 175, 55, 0.25)",
      "--radius": "14px",
    },
    darkVars: {
      "--brand-primary": "#ffd700",
      "--brand-primary-hover": "#e6be57",
      "--brand-secondary": "#d4af37",
      "--brand-accent": "#fff6cc",
      "--brand-gradient": "linear-gradient(135deg, #050507 0%, #121216 50%, #ffd700 100%)",
      "--bg-app": "#050507",
      "--bg-card": "#121216",
      "--bg-header": "rgba(5, 5, 7, 0.95)",
      "--bg-sidebar": "#121216",
      "--bg-topbar": "#030304",
      "--border-topbar": "rgba(255, 215, 0, 0.35)",
      "--bg-topbar-active": "#16161a",
      "--text-primary": "#fef08a",
      "--text-muted": "#a1a1aa",
      "--border-default": "rgba(255, 215, 0, 0.32)",
      "--shadow-lg": "0 12px 35px rgba(0, 0, 0, 0.7)",
    },
  },
  aeroBlue: {
    id: "aeroBlue",
    name: "Commercial Aero Blue (Leon Classic)",
    nameAr: "أزرق الطيران التجاري (ليون كلاسيك)",
    tagAr: "النمط الملاحي الأزرق المستوحى من كبرى أنظمة الطيران",
    badge: "Aero Classic",
    preview: "#1d467c",
    vars: {
      "--brand-primary": "#0284c7",
      "--brand-primary-hover": "#0369a1",
      "--brand-secondary": "#06b6d4",
      "--brand-accent": "#38bdf8",
      "--brand-gradient": "linear-gradient(135deg, #1b4478 0%, #0284c7 100%)",
      "--bg-app": "#f0f7ff",
      "--bg-card": "#ffffff",
      "--bg-header": "rgba(255, 255, 255, 0.92)",
      "--bg-sidebar": "#ffffff",
      "--bg-topbar": "#143765",
      "--border-topbar": "#1c4478",
      "--bg-topbar-active": "#1b4478",
      "--text-primary": "#0c4a6e",
      "--text-muted": "#64748b",
      "--border-default": "#bae6fd",
      "--shadow-sm": "0 1px 2px rgba(0, 0, 0, 0.05)",
      "--shadow-md": "0 4px 6px rgba(0, 0, 0, 0.07)",
      "--shadow-lg": "0 10px 25px rgba(2, 132, 199, 0.16)",
      "--radius": "14px",
    },
    darkVars: {
      "--brand-primary": "#38bdf8",
      "--brand-primary-hover": "#0ea5e9",
      "--brand-secondary": "#0284c7",
      "--brand-accent": "#7dd3fc",
      "--brand-gradient": "linear-gradient(135deg, #1b4478 0%, #0284c7 100%)",
      "--bg-app": "#13315c",
      "--bg-card": "#1b4478",
      "--bg-header": "rgba(18, 43, 80, 0.94)",
      "--bg-sidebar": "#163a69",
      "--bg-topbar": "#122f56",
      "--border-topbar": "rgba(56, 189, 248, 0.2)",
      "--bg-topbar-active": "#1b4478",
      "--text-primary": "#ffffff",
      "--text-muted": "#93c5fd",
      "--border-default": "rgba(56, 189, 248, 0.22)",
      "--shadow-lg": "0 10px 25px rgba(0, 0, 0, 0.4)",
    },
  },
  emeraldHorizon: {
    id: "emeraldHorizon",
    name: "Emerald Green Horizon",
    nameAr: "أخضر زمردي استراتيجي",
    tagAr: "الطيران البيئي والاستدامة الجوية",
    badge: "Eco Aviation",
    preview: "#059669",
    vars: {
      "--brand-primary": "#059669",
      "--brand-primary-hover": "#047857",
      "--brand-secondary": "#10b981",
      "--brand-accent": "#34d399",
      "--brand-gradient": "linear-gradient(135deg, #059669 0%, #10b981 100%)",
      "--bg-app": "#f0fdf4",
      "--bg-card": "#ffffff",
      "--bg-header": "rgba(255, 255, 255, 0.88)",
      "--bg-sidebar": "#ffffff",
      "--bg-topbar": "#063b2a",
      "--border-topbar": "#0c563f",
      "--bg-topbar-active": "#0a4c37",
      "--text-primary": "#064e3b",
      "--text-muted": "#4b5563",
      "--border-default": "#bbf7d0",
      "--shadow-sm": "0 1px 2px rgba(0, 0, 0, 0.05)",
      "--shadow-md": "0 4px 6px rgba(0, 0, 0, 0.07)",
      "--shadow-lg": "0 10px 25px rgba(5, 150, 105, 0.16)",
      "--radius": "12px",
    },
    darkVars: {
      "--bg-app": "#062319",
      "--bg-card": "#0e392b",
      "--bg-header": "rgba(6, 35, 25, 0.88)",
      "--bg-sidebar": "#0e392b",
      "--bg-topbar": "#041811",
      "--border-topbar": "#164d3b",
      "--bg-topbar-active": "#0e392b",
      "--text-primary": "#ecfdf5",
      "--text-muted": "#a7f3d0",
      "--border-default": "#1c523f",
      "--shadow-lg": "0 10px 25px rgba(0, 0, 0, 0.45)",
    },
  },
  crimsonFlagship: {
    id: "crimsonFlagship",
    name: "Flagship Crimson Red",
    nameAr: "أحمر قرمزي نخبوي",
    tagAr: "الناقل الوطني والخطوط الرمزية",
    badge: "Flagship",
    preview: "#dc2626",
    vars: {
      "--brand-primary": "#dc2626",
      "--brand-primary-hover": "#b91c1c",
      "--brand-secondary": "#be123c",
      "--brand-accent": "#fb7185",
      "--brand-gradient": "linear-gradient(135deg, #dc2626 0%, #be123c 100%)",
      "--bg-app": "#fff5f5",
      "--bg-card": "#ffffff",
      "--bg-header": "rgba(255, 255, 255, 0.88)",
      "--bg-sidebar": "#ffffff",
      "--bg-topbar": "#5c0d14",
      "--border-topbar": "#7f141e",
      "--bg-topbar-active": "#70111a",
      "--text-primary": "#450a0a",
      "--text-muted": "#64748b",
      "--border-default": "#fecaca",
      "--shadow-sm": "0 1px 2px rgba(0, 0, 0, 0.05)",
      "--shadow-md": "0 4px 6px rgba(0, 0, 0, 0.07)",
      "--shadow-lg": "0 10px 25px rgba(220, 38, 38, 0.16)",
      "--radius": "12px",
    },
    darkVars: {
      "--bg-app": "#1f0707",
      "--bg-card": "#341212",
      "--bg-header": "rgba(31, 7, 7, 0.88)",
      "--bg-sidebar": "#341212",
      "--bg-topbar": "#2b070a",
      "--border-topbar": "#52161b",
      "--bg-topbar-active": "#421115",
      "--text-primary": "#fef2f2",
      "--text-muted": "#fca5a5",
      "--border-default": "#5c1d1d",
      "--shadow-lg": "0 10px 25px rgba(0, 0, 0, 0.45)",
    },
  },
  slateStealth: {
    id: "slateStealth",
    name: "Stealth Tactical Slate",
    nameAr: "رمادي تكتيكي احترافي",
    tagAr: "عمليات الشحن والمراقبة التكتيكية",
    badge: "Tactical",
    preview: "#475569",
    vars: {
      "--brand-primary": "#475569",
      "--brand-primary-hover": "#334155",
      "--brand-secondary": "#64748b",
      "--brand-accent": "#94a3b8",
      "--brand-gradient": "linear-gradient(135deg, #334155 0%, #64748b 100%)",
      "--bg-app": "#f1f5f9",
      "--bg-card": "#ffffff",
      "--bg-header": "rgba(255, 255, 255, 0.88)",
      "--bg-sidebar": "#ffffff",
      "--bg-topbar": "#1e293b",
      "--border-topbar": "#334155",
      "--bg-topbar-active": "#293548",
      "--text-primary": "#0f172a",
      "--text-muted": "#64748b",
      "--border-default": "#cbd5e1",
      "--shadow-sm": "0 1px 2px rgba(0, 0, 0, 0.05)",
      "--shadow-md": "0 4px 6px rgba(0, 0, 0, 0.07)",
      "--shadow-lg": "0 10px 25px rgba(71, 85, 105, 0.16)",
      "--radius": "12px",
    },
    darkVars: {
      "--bg-app": "#0b1120",
      "--bg-card": "#151e32",
      "--bg-header": "rgba(11, 17, 32, 0.88)",
      "--bg-sidebar": "#151e32",
      "--bg-topbar": "#090f1c",
      "--border-topbar": "#1f2b42",
      "--bg-topbar-active": "#162034",
      "--text-primary": "#f8fafc",
      "--text-muted": "#94a3b8",
      "--border-default": "#26354f",
      "--shadow-lg": "0 10px 25px rgba(0, 0, 0, 0.45)",
    },
  },
  midnightCyber: {
    id: "midnightCyber",
    name: "Midnight Cyber OLED",
    nameAr: "أسود أوليد مستقبلي",
    tagAr: "العرض الليلي فائق التباين",
    badge: "OLED Night",
    preview: "#06b6d4",
    vars: {
      "--brand-primary": "#0891b2",
      "--brand-primary-hover": "#0e7490",
      "--brand-secondary": "#2563eb",
      "--brand-accent": "#22d3ee",
      "--brand-gradient": "linear-gradient(135deg, #0891b2 0%, #2563eb 100%)",
      "--bg-app": "#f8fafc",
      "--bg-card": "#ffffff",
      "--bg-header": "rgba(255, 255, 255, 0.88)",
      "--bg-sidebar": "#ffffff",
      "--bg-topbar": "#041526",
      "--border-topbar": "#0a2a47",
      "--bg-topbar-active": "#08243d",
      "--text-primary": "#0f172a",
      "--text-muted": "#64748b",
      "--border-default": "#e2e8f0",
      "--shadow-sm": "0 1px 2px rgba(0, 0, 0, 0.05)",
      "--shadow-md": "0 4px 6px rgba(0, 0, 0, 0.07)",
      "--shadow-lg": "0 10px 25px rgba(8, 145, 178, 0.16)",
      "--radius": "12px",
    },
    darkVars: {
      "--brand-primary": "#06b6d4",
      "--brand-primary-hover": "#22d3ee",
      "--brand-secondary": "#3b82f6",
      "--brand-accent": "#67e8f9",
      "--brand-gradient": "linear-gradient(135deg, #06b6d4 0%, #3b82f6 100%)",
      "--bg-app": "#020617",
      "--bg-card": "#0b132b",
      "--bg-header": "rgba(2, 6, 23, 0.88)",
      "--bg-sidebar": "#0b132b",
      "--bg-topbar": "#020617",
      "--border-topbar": "#0f1e3a",
      "--bg-topbar-active": "#0b1630",
      "--text-primary": "#f8fafc",
      "--text-muted": "#94a3b8",
      "--border-default": "#1e293b",
      "--shadow-lg": "0 10px 25px rgba(0, 0, 0, 0.6)",
    },
  },
  desertAmber: {
    id: "desertAmber",
    name: "Gulf Desert Amber",
    nameAr: "عنبر ورمال الخليج",
    tagAr: "طيران الخليج وألوان الشرق",
    badge: "Gulf Amber",
    preview: "#d97706",
    vars: {
      "--brand-primary": "#d97706",
      "--brand-primary-hover": "#b45309",
      "--brand-secondary": "#ea580c",
      "--brand-accent": "#fbbf24",
      "--brand-gradient": "linear-gradient(135deg, #d97706 0%, #ea580c 100%)",
      "--bg-app": "#fffbeb",
      "--bg-card": "#ffffff",
      "--bg-header": "rgba(255, 255, 255, 0.88)",
      "--bg-sidebar": "#ffffff",
      "--bg-topbar": "#451a03",
      "--border-topbar": "#6b2b08",
      "--bg-topbar-active": "#5c2406",
      "--text-primary": "#451a03",
      "--text-muted": "#78716c",
      "--border-default": "#fde68a",
      "--shadow-sm": "0 1px 2px rgba(0, 0, 0, 0.05)",
      "--shadow-md": "0 4px 6px rgba(0, 0, 0, 0.07)",
      "--shadow-lg": "0 10px 25px rgba(217, 119, 6, 0.16)",
      "--radius": "12px",
    },
    darkVars: {
      "--bg-app": "#1a1205",
      "--bg-card": "#2c1d09",
      "--bg-header": "rgba(26, 18, 5, 0.88)",
      "--bg-sidebar": "#2c1d09",
      "--bg-topbar": "#1a1004",
      "--border-topbar": "#452d0c",
      "--bg-topbar-active": "#362309",
      "--text-primary": "#fef3c7",
      "--text-muted": "#fcd34d",
      "--border-default": "#543914",
      "--shadow-lg": "0 10px 25px rgba(0, 0, 0, 0.45)",
    },
  },
  purpleRoyal: {
    id: "purpleRoyal",
    name: "Imperial Royal Violet",
    nameAr: "بنفسجي إمبراطوري فاخر",
    tagAr: "الطيران الدبلوماسي والرئاسي",
    badge: "Diplomatic",
    preview: "#9333ea",
    vars: {
      "--brand-primary": "#9333ea",
      "--brand-primary-hover": "#7e22ce",
      "--brand-secondary": "#c026d3",
      "--brand-accent": "#e879f9",
      "--brand-gradient": "linear-gradient(135deg, #9333ea 0%, #c026d3 100%)",
      "--bg-app": "#faf5ff",
      "--bg-card": "#ffffff",
      "--bg-header": "rgba(255, 255, 255, 0.88)",
      "--bg-sidebar": "#ffffff",
      "--bg-topbar": "#2e1065",
      "--border-topbar": "#4c1d95",
      "--bg-topbar-active": "#3f1780",
      "--text-primary": "#3b0764",
      "--text-muted": "#6b7280",
      "--border-default": "#e9d5ff",
      "--shadow-sm": "0 1px 2px rgba(0, 0, 0, 0.05)",
      "--shadow-md": "0 4px 6px rgba(0, 0, 0, 0.07)",
      "--shadow-lg": "0 10px 25px rgba(147, 51, 234, 0.16)",
      "--radius": "12px",
    },
    darkVars: {
      "--bg-app": "#180828",
      "--bg-card": "#271040",
      "--bg-header": "rgba(24, 8, 40, 0.88)",
      "--bg-sidebar": "#271040",
      "--bg-topbar": "#140622",
      "--border-topbar": "#3b1766",
      "--bg-topbar-active": "#2c114c",
      "--text-primary": "#f5f3ff",
      "--text-muted": "#d8b4fe",
      "--border-default": "#4c1d95",
      "--shadow-lg": "0 10px 25px rgba(0, 0, 0, 0.45)",
    },
  },
  nordicFrosted: {
    id: "nordicFrosted",
    name: "Nordic Polar Silver",
    nameAr: "نورديك فضي قطبي",
    tagAr: "الخطوط العابرة للقارات",
    badge: "Polar Silver",
    preview: "#2563eb",
    vars: {
      "--brand-primary": "#2563eb",
      "--brand-primary-hover": "#1d4ed8",
      "--brand-secondary": "#4f46e5",
      "--brand-accent": "#60a5fa",
      "--brand-gradient": "linear-gradient(135deg, #2563eb 0%, #4f46e5 100%)",
      "--bg-app": "#f8fafc",
      "--bg-card": "#ffffff",
      "--bg-header": "rgba(255, 255, 255, 0.88)",
      "--bg-sidebar": "#ffffff",
      "--bg-topbar": "#0f294a",
      "--border-topbar": "#1b3f6e",
      "--bg-topbar-active": "#16355e",
      "--text-primary": "#1e293b",
      "--text-muted": "#64748b",
      "--border-default": "#e2e8f0",
      "--shadow-sm": "0 1px 2px rgba(0, 0, 0, 0.05)",
      "--shadow-md": "0 4px 6px rgba(0, 0, 0, 0.07)",
      "--shadow-lg": "0 10px 25px rgba(37, 99, 235, 0.16)",
      "--radius": "12px",
    },
    darkVars: {
      "--bg-app": "#0f172a",
      "--bg-card": "#1e293b",
      "--bg-header": "rgba(15, 23, 42, 0.88)",
      "--bg-sidebar": "#1e293b",
      "--bg-topbar": "#0a1526",
      "--border-topbar": "#1e324d",
      "--bg-topbar-active": "#15253b",
      "--text-primary": "#f8fafc",
      "--text-muted": "#94a3b8",
      "--border-default": "#334155",
      "--shadow-lg": "0 10px 25px rgba(0, 0, 0, 0.45)",
    },
  },
};

// Aliases for backward compatibility
GLOBAL_THEMES.lightSky = GLOBAL_THEMES.aeroBlue;
GLOBAL_THEMES.aviationGreen = GLOBAL_THEMES.emeraldHorizon;
GLOBAL_THEMES.crimsonRed = GLOBAL_THEMES.crimsonFlagship;

export const DEFAULT_GLOBAL_THEME = "modern";

/* ⭐ PORTAL_THEMES = GLOBAL_THEMES (للتوافق) */
export const PORTAL_THEMES = GLOBAL_THEMES;

export const DEFAULT_PORTAL_THEME = DEFAULT_GLOBAL_THEME;

export const getGlobalTheme = (themeId) => {
  if (!themeId) return GLOBAL_THEMES[DEFAULT_GLOBAL_THEME];
  const legacyAliases = {
    lightSky: "aeroBlue",
    aviationGreen: "emeraldHorizon",
    crimsonRed: "crimsonFlagship",
  };
  const resolved = legacyAliases[themeId] || themeId;
  return GLOBAL_THEMES[resolved] || GLOBAL_THEMES[DEFAULT_GLOBAL_THEME];
};

export const getPortalTheme = (themeId) => getGlobalTheme(themeId);

