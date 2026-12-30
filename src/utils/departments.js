/* ═══════════════════════════════════════════════════════════
 * SHARED DEPARTMENTS CONFIG & SYNC HELPERS
 * Used by Settings (DepartmentsSettingsTab) and UsersModule
 * ═══════════════════════════════════════════════════════════ */

export const DEPARTMENTS_CHANGED_EVENT = "aeroops:departmentsChanged";
const DEPARTMENTS_STORAGE_KEY = "aeroops_departments_v1";

export const DEFAULT_DEPARTMENTS = [
  { id: "passenger_services", code: "PAX", ar: "قسم خدمات ركاب", en: "Passenger Services", active: true },
  { id: "flight_services", code: "FSV", ar: "قسم خدمات الطيران", en: "Flight Services", active: true },
  { id: "flight_ops", code: "OPS", ar: "العمليات الجوية", en: "Flight Operations", active: true },
  { id: "flight_dispatch", code: "DSP", ar: "الترحيل الجوي", en: "Flight Dispatch", active: true },
  { id: "flight_crew", code: "FCR", ar: "أطقم القيادة", en: "Flight Crew", active: true },
  { id: "cabin_crew", code: "CCR", ar: "أطقم الضيافة", en: "Cabin Crew", active: true },
  { id: "camo_maintenance", code: "MNT", ar: "الصيانة والهندسة (CAMO)", en: "CAMO & Maintenance", active: true },
  { id: "safety_quality", code: "SMS", ar: "السلامة والجودة", en: "Safety & Quality", active: true },
  { id: "ground_ops", code: "GND", ar: "الخدمات الأرضية", en: "Ground Operations", active: true },
  { id: "admin_finance", code: "FIN", ar: "الشؤون الإدارية والمالية", en: "Admin & Finance", active: true },
  { id: "it_systems", code: "ITS", ar: "تقنية المعلومات", en: "IT & Systems", active: true },
  { id: "aviation_security", code: "SEC", ar: "الأمن والسلامة", en: "Aviation Security", active: true },
];

export function makeDepartmentId(label) {
  const base = String(label || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return base || `dept_${Date.now()}`;
}

export function normalizeDepartments(raw) {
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
      const id = makeDepartmentId(name);
      if (seen.has(id)) return;
      seen.add(id);
      out.push({ id, code: "", ar: name, en: name, active: true });
      return;
    }
    const ar = String(item.ar || item.nameAr || item.name_ar || item.label || item.en || item.name || "").trim();
    const en = String(item.en || item.nameEn || item.name_en || item.label || item.ar || item.name || "").trim();
    if (!ar && !en) return;
    let id = String(item.id || item.key || makeDepartmentId(en || ar)).trim();
    if (!id || seen.has(id)) id = `${makeDepartmentId(en || ar)}_${idx}`;
    seen.add(id);
    out.push({
      id,
      code: String(item.code || "").trim().toUpperCase(),
      ar: ar || en,
      en: en || ar,
      active: item.active !== false,
    });
  });
  return out;
}

export function getDepartments(settings) {
  const fromSettings = normalizeDepartments(settings?.departments);
  if (fromSettings.length > 0) return fromSettings;

  try {
    const raw = localStorage.getItem(DEPARTMENTS_STORAGE_KEY);
    if (raw) {
      const fromStorage = normalizeDepartments(raw);
      if (fromStorage.length > 0) return fromStorage;
    }
  } catch {
    // ignore storage access issues
  }

  return DEFAULT_DEPARTMENTS.map((d) => ({ ...d }));
}

export function syncDepartmentsCache(departments) {
  const normalized = normalizeDepartments(departments);
  try {
    localStorage.setItem(DEPARTMENTS_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // ignore storage access issues
  }
  try {
    window.dispatchEvent(
      new CustomEvent(DEPARTMENTS_CHANGED_EVENT, { detail: normalized })
    );
  } catch {
    // ignore event issues
  }
  return normalized;
}

export function getDepartmentLabel(dept, langMode = "en") {
  if (!dept) return "";
  if (typeof dept === "string") return dept;
  const ar = String(dept.ar || dept.en || "").trim();
  const en = String(dept.en || dept.ar || "").trim();
  if (langMode === "ar") return ar;
  if (langMode === "en") return en;
  if (langMode === "bi") return ar && en && ar !== en ? `${ar} / ${en}` : ar || en;
  return en || ar;
}

export function departmentMatchesUser(userDept, filterValue, configuredDepts = []) {
  if (!filterValue) return true;
  const u = String(userDept || "").trim().toLowerCase();
  if (!u) return false;
  const f = String(filterValue || "").trim().toLowerCase();
  if (u === f) return true;

  const matched = (configuredDepts || []).find((d) => {
    const values = [d.id, d.ar, d.en, d.code].map((v) => String(v || "").trim().toLowerCase()).filter(Boolean);
    return values.includes(f);
  });
  if (!matched) return false;

  const aliases = [matched.id, matched.ar, matched.en, matched.code]
    .map((v) => String(v || "").trim().toLowerCase())
    .filter(Boolean);
  return aliases.includes(u);
}

export function getUserDepartmentOptions(settings, users = [], lang = "en") {
  const configured = getDepartments(settings);
  const options = [];
  const seenKeys = new Set();

  configured
    .filter((d) => d.active !== false)
    .forEach((d) => {
      const label = getDepartmentLabel(d, lang);
      const value = label;
      [d.id, d.ar, d.en, d.code].forEach((k) => {
        const norm = String(k || "").trim().toLowerCase();
        if (norm) seenKeys.add(norm);
      });
      options.push({
        id: d.id,
        value,
        label,
        ar: d.ar,
        en: d.en,
        code: d.code || "",
        isConfigured: true,
      });
    });

  // Include any legacy/custom department string already assigned to a user
  (users || []).forEach((u) => {
    const raw = String(u?.department || "").trim();
    if (!raw) return;
    const norm = raw.toLowerCase();
    if (seenKeys.has(norm)) return;
    seenKeys.add(norm);
    options.push({
      id: makeDepartmentId(raw),
      value: raw,
      label: raw,
      ar: raw,
      en: raw,
      code: "",
      isConfigured: false,
    });
  });

  return options;
}
