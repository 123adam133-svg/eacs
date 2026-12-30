/* ═══════════════════════════════════════════════════════════
 * SHARED OPERATIONAL UNITS CONFIG & SYNC HELPERS
 * Used by Settings (UnitsSettingsTab), UsersModule, Crew,
 * and PhoneDirectoryModal across the entire system.
 * ═══════════════════════════════════════════════════════════ */

export const UNITS_CHANGED_EVENT = "aeroops:unitsChanged";
const UNITS_STORAGE_KEY = "aeroops_units_v1";

export const DEFAULT_UNITS = [
  { id: "dispatch_unit", code: "DSP", ar: "وحدة الترحيل الجوي", en: "Flight Dispatch Unit", phone: "", departmentId: "flight_dispatch", active: true },
  { id: "cabin_unit", code: "CAB", ar: "وحدة الضيافة الجوية", en: "Cabin Services Unit", phone: "", departmentId: "cabin_crew", active: true },
  { id: "technical_unit", code: "TEC", ar: "الوحدة الفنية والصيانة", en: "Technical & Maintenance Unit", phone: "", departmentId: "camo_maintenance", active: true },
  { id: "flight_ops_unit", code: "FOP", ar: "وحدة العمليات الجوية", en: "Flight Operations Unit", phone: "", departmentId: "flight_ops", active: true },
  { id: "flight_crew_unit", code: "FCR", ar: "وحدة أطقم القيادة", en: "Flight Crew Unit", phone: "", departmentId: "flight_crew", active: true },
  { id: "flight_services_unit", code: "FSV", ar: "وحدة خدمات الطيران", en: "Flight Services Unit", phone: "", departmentId: "flight_services", active: true },
  { id: "pax_unit", code: "PAX", ar: "وحدة خدمات الركاب", en: "Passenger Services Unit", phone: "", departmentId: "passenger_services", active: true },
  { id: "ground_unit", code: "GND", ar: "وحدة الخدمات الأرضية", en: "Ground Handling Unit", phone: "", departmentId: "ground_ops", active: true },
  { id: "catering_unit", code: "CAT", ar: "وحدة التموين", en: "Catering Unit", phone: "", departmentId: "flight_services", active: true },
  { id: "crew_control_unit", code: "CRC", ar: "وحدة تنسيق الأطقم", en: "Crew Control Unit", phone: "", departmentId: "flight_ops", active: true },
  { id: "safety_unit", code: "SMS", ar: "وحدة السلامة والجودة", en: "Safety & Quality Unit", phone: "", departmentId: "safety_quality", active: true },
  { id: "security_unit", code: "SEC", ar: "وحدة الأمن والسلامة", en: "Aviation Security Unit", phone: "", departmentId: "aviation_security", active: true },
  { id: "admin_unit", code: "ADM", ar: "وحدة الإدارة والمالية", en: "Admin & Finance Unit", phone: "", departmentId: "admin_finance", active: true },
];

export function makeUnitId(label) {
  const base = String(label || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return base || `unit_${Date.now()}`;
}

export function normalizeUnits(raw) {
  let list = raw;
  if (typeof list === "string") {
    try {
      list = JSON.parse(list);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(list)) return [];

  const seen = new Set();
  const out = [];
  list.forEach((item, idx) => {
    if (!item) return;
    if (typeof item === "string") {
      const name = item.trim();
      if (!name) return;
      const id = makeUnitId(name);
      if (seen.has(id)) return;
      seen.add(id);
      out.push({ id, code: "", ar: name, en: name, phone: "", departmentId: "", active: true });
      return;
    }
    const ar = String(item.ar || item.nameAr || item.name_ar || item.label || item.en || item.name || "").trim();
    const en = String(item.en || item.nameEn || item.name_en || item.label || item.ar || item.name || "").trim();
    if (!ar && !en) return;
    let id = String(item.id || item.key || makeUnitId(en || ar)).trim();
    if (!id || seen.has(id)) id = `${makeUnitId(en || ar)}_${idx}`;
    seen.add(id);
    out.push({
      id,
      code: String(item.code || "").trim().toUpperCase(),
      ar: ar || en,
      en: en || ar,
      phone: String(item.phone || item.ext || "").trim(),
      departmentId: String(item.departmentId || "").trim(),
      active: item.active !== false,
    });
  });
  return out;
}

export function getUnits(settings) {
  const fromSettings = normalizeUnits(settings?.units);
  if (fromSettings.length > 0) return fromSettings;

  try {
    const raw = localStorage.getItem(UNITS_STORAGE_KEY);
    if (raw) {
      const fromStorage = normalizeUnits(raw);
      if (fromStorage.length > 0) return fromStorage;
    }
  } catch {
    // ignore storage access issues
  }

  return DEFAULT_UNITS.map((u) => ({ ...u }));
}

export function syncUnitsCache(units) {
  const normalized = normalizeUnits(units);
  try {
    localStorage.setItem(UNITS_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // ignore storage access issues
  }
  try {
    window.dispatchEvent(
      new CustomEvent(UNITS_CHANGED_EVENT, { detail: normalized })
    );
  } catch {
    // ignore event issues
  }
  return normalized;
}

export function getUnitLabel(unit, langMode = "en") {
  if (!unit) return "";
  if (typeof unit === "string") return unit;
  const ar = String(unit.ar || unit.en || "").trim();
  const en = String(unit.en || unit.ar || "").trim();
  if (langMode === "ar") return ar;
  if (langMode === "en") return en;
  if (langMode === "bi") return ar && en && ar !== en ? `${ar} / ${en}` : ar || en;
  return en || ar;
}

export function findUnitMatch(rawValue, configuredUnits = []) {
  const key = String(rawValue || "").trim().toLowerCase();
  if (!key) return null;
  return (configuredUnits || []).find((u) => {
    const values = [u.id, u.ar, u.en, u.code]
      .map((v) => String(v || "").trim().toLowerCase())
      .filter(Boolean);
    return values.includes(key);
  }) || null;
}

export function unitMatchesUser(userUnit, filterValue, configuredUnits = []) {
  if (!filterValue) return true;
  const u = String(userUnit || "").trim().toLowerCase();
  if (!u) return false;
  const f = String(filterValue || "").trim().toLowerCase();
  if (u === f) return true;

  const matched = findUnitMatch(f, configuredUnits);
  if (!matched) return false;

  const aliases = [matched.id, matched.ar, matched.en, matched.code]
    .map((v) => String(v || "").trim().toLowerCase())
    .filter(Boolean);
  return aliases.includes(u);
}

export function resolveUnitDisplay(rawValue, configuredUnits = [], langMode = "en") {
  if (!rawValue) return "";
  const match = findUnitMatch(rawValue, configuredUnits);
  if (match) return getUnitLabel(match, langMode);
  return String(rawValue);
}

/** Fallback inference for legacy contacts without an explicit unit field */
export function inferLegacyUnitId(entry, configuredUnits = []) {
  const explicit = findUnitMatch(entry?.unit, configuredUnits);
  if (explicit) return explicit.id;

  const rawRole = String(entry?.role || entry?.jobTitle || entry?.rank || entry?.position || "").toLowerCase();
  const rawDept = String(entry?.department || "").toLowerCase();
  const hay = `${rawRole} ${rawDept}`;

  if (hay.includes("dispatch") || hay.includes("ترحيل") || hay.includes("occ") || hay.includes("مرحل")) {
    return "dispatch_unit";
  }
  if (hay.includes("fa") || hay.includes("cabin") || hay.includes("purser") || hay.includes("attendant") || hay.includes("ضيافة") || hay.includes("مضيف")) {
    return "cabin_unit";
  }
  if (hay.includes("maint") || hay.includes("camo") || hay.includes("eng") || hay.includes("فني") || hay.includes("صيانة") || hay.includes("مهندس")) {
    return "technical_unit";
  }
  if (hay.includes("catering") || hay.includes("تموين")) {
    return "catering_unit";
  }
  if (hay.includes("ground") || hay.includes("أرضي") || hay.includes("ارضي") || hay.includes("handling")) {
    return "ground_unit";
  }
  if (hay.includes("safety") || hay.includes("quality") || hay.includes("سلامة") || hay.includes("جودة") || hay.includes("sms")) {
    return "safety_unit";
  }
  if (hay.includes("security") || hay.includes("أمن") || hay.includes("امن")) {
    return "security_unit";
  }
  if (hay.includes("flight service") || hay.includes("خدمات الطيران")) {
    return "flight_services_unit";
  }
  if (hay.includes("passenger") || hay.includes("ركاب")) {
    return "pax_unit";
  }
  if (hay.includes("captain") || hay.includes("pilot") || hay.includes("firstofficer") || hay.includes("first officer") || hay.includes("fo") || hay.includes("كابتن") || hay.includes("طيار")) {
    return "flight_crew_unit";
  }
  if (hay.includes("ops") || hay.includes("عمليات")) {
    return "flight_ops_unit";
  }
  return "admin_unit";
}

export function getUserUnitOptions(settings, users = [], crew = [], langMode = "en") {
  const configured = getUnits(settings);
  const options = [];
  const seenKeys = new Set();

  configured
    .filter((u) => u.active !== false)
    .forEach((u) => {
      [u.id, u.ar, u.en, u.code].forEach((k) => {
        const norm = String(k || "").trim().toLowerCase();
        if (norm) seenKeys.add(norm);
      });
      options.push({
        id: u.id,
        value: u.id,
        label: getUnitLabel(u, langMode),
        ar: u.ar,
        en: u.en,
        code: u.code || "",
        phone: u.phone || "",
        isConfigured: true,
      });
    });

  [...(users || []), ...(crew || [])].forEach((rec) => {
    const raw = String(rec?.unit || "").trim();
    if (!raw) return;
    const norm = raw.toLowerCase();
    if (seenKeys.has(norm)) return;
    seenKeys.add(norm);
    options.push({
      id: makeUnitId(raw),
      value: raw,
      label: raw,
      ar: raw,
      en: raw,
      code: "",
      phone: "",
      isConfigured: false,
    });
  });

  return options;
}
