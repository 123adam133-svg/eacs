/* ═══════════════════════════════════════════════════════════
 * UPDATE HISTORY ENGINE — Field-level Diff & Actor Tracking
 * Used for Crew & Aircraft (Fleet / CAMO / Settings) data updates
 * Replaces blind edits with structured, traceable data updates
 * ═══════════════════════════════════════════════════════════ */

export const MAX_HISTORY_ENTRIES = 40;

export const CREW_FIELD_LABELS = {
  fullName: { ar: "الاسم الكامل", en: "Full Name" },
  empNo: { ar: "الرقم الوظيفي", en: "Emp No." },
  eNumber: { ar: "الرقم الآلي", en: "E-NUMBER" },
  role: { ar: "الدور الأساسي", en: "Primary Role" },
  secondaryRoles: { ar: "الأدوار الثانوية", en: "Secondary Roles" },
  status: { ar: "الحالة", en: "Status" },
  dob: { ar: "تاريخ الميلاد", en: "Date of Birth" },
  gender: { ar: "الجنس", en: "Gender" },
  nationality: { ar: "الجنسية", en: "Nationality" },
  base: { ar: "القاعدة", en: "Base" },
  assignedAircraft: { ar: "الطائرات المؤهلة", en: "Assigned Aircraft" },
  licenseNo: { ar: "رقم الرخصة", en: "License No." },
  licenseType: { ar: "نوع الرخصة", en: "License Type" },
  licenseExpiry: { ar: "انتهاء الرخصة", en: "License Expiry" },
  medicalClass: { ar: "الفئة الطبية", en: "Medical Class" },
  medicalExpiry: { ar: "انتهاء الفحص الطبي", en: "Medical Expiry" },
  passportNo: { ar: "رقم الجواز", en: "Passport No." },
  passportExpiry: { ar: "انتهاء الجواز", en: "Passport Expiry" },
  hireDate: { ar: "تاريخ التعيين", en: "Hire Date" },
  contractType: { ar: "نوع العقد", en: "Contract Type" },
  ftl28: { ar: "ساعات 28 يوم FTL", en: "FTL 28d (hrs)" },
  email: { ar: "البريد الإلكتروني", en: "Email" },
  phone: { ar: "الهاتف", en: "Phone" },
  address: { ar: "العنوان", en: "Address" },
  emergencyContact: { ar: "جهة اتصال الطوارئ", en: "Emergency Contact" },
  emergencyPhone: { ar: "هاتف الطوارئ", en: "Emergency Phone" },
  notes: { ar: "ملاحظات", en: "Notes" },
  avatar: { ar: "الصورة الشخصية", en: "Photo" },
  attachments: { ar: "المستندات والمرفقات", en: "Attachments" },
};

export const AIRCRAFT_FIELD_LABELS = {
  reg: { ar: "رقم التسجيل", en: "Registration" },
  type: { ar: "طراز الطائرة", en: "Aircraft Type" },
  icaoCode: { ar: "رمز الإيكاو ICAO", en: "ICAO Code" },
  manufacturer: { ar: "الشركة المصنعة", en: "Manufacturer" },
  msn: { ar: "الرقم التسلسلي MSN", en: "MSN" },
  yearBuilt: { ar: "سنة الصنع", en: "Year Built" },
  homeBase: { ar: "القاعدة الرئيسية", en: "Home Base" },
  operatorName: { ar: "المشغل", en: "Operator" },
  maxPax: { ar: "أقصى سعة ركاب", en: "Max PAX" },
  rangeNm: { ar: "المدى (NM)", en: "Range (NM)" },
  mtowKg: { ar: "وزن الإقلاع MTOW (kg)", en: "MTOW (kg)" },
  fuelCapacity: { ar: "سعة الوقود", en: "Fuel Capacity" },
  cruiseSpeed: { ar: "السرعة (KTAS)", en: "Cruise Speed" },
  status: { ar: "حالة الطائرة", en: "Status" },
  tah: { ar: "ساعات الطائرة TAH", en: "TAH (hrs)" },
  tac: { ar: "دورات الطائرة TAC", en: "TAC (cycles)" },
  lastCheck: { ar: "آخر فحص", en: "Last Check" },
  lastCheckDate: { ar: "تاريخ آخر فحص", en: "Last Check Date" },
  lastCheckType: { ar: "نوع آخر فحص", en: "Last Check Type" },
  nextCheck: { ar: "الفحص القادم", en: "Next Check" },
  nextCheckDate: { ar: "تاريخ الفحص القادم", en: "Next Check Date" },
  nextCheckType: { ar: "نوع الفحص القادم", en: "Next Check Type" },
  coaExpiry: { ar: "انتهاء شهادة الصلاحية COA", en: "COA Expiry" },
  insuranceExpiry: { ar: "انتهاء التأمين", en: "Insurance Expiry" },
  noiseCertExpiry: { ar: "انتهاء شهادة الضوضاء", en: "Noise Cert Expiry" },
  arcExpiry: { ar: "انتهاء مراجعة الصلاحية ARC", en: "ARC Expiry" },
  radioLicenseExpiry: { ar: "انتهاء رخصة اللاسلكي", en: "Radio License Expiry" },
  engine1Hours: { ar: "ساعات المحرك 1", en: "Engine 1 Hours" },
  engine1Cycles: { ar: "دورات المحرك 1", en: "Engine 1 Cycles" },
  engine2Hours: { ar: "ساعات المحرك 2", en: "Engine 2 Hours" },
  engine2Cycles: { ar: "دورات المحرك 2", en: "Engine 2 Cycles" },
  apuHours: { ar: "ساعات APU", en: "APU Hours" },
  apuCycles: { ar: "دورات APU", en: "APU Cycles" },
  llpHours: { ar: "ساعات LLP", en: "LLP Hours" },
  llpCycles: { ar: "دورات LLP", en: "LLP Cycles" },
  notes: { ar: "ملاحظات", en: "Notes" },
  attachments: { ar: "المستندات والمرفقات", en: "Documents & Attachments" },
};

export const USER_FIELD_LABELS = {
  fullName: { ar: "الاسم الكامل", en: "Full Name" },
  username: { ar: "اسم المستخدم", en: "Username" },
  email: { ar: "البريد الإلكتروني", en: "Email" },
  phone: { ar: "الهاتف", en: "Phone" },
  whatsapp: { ar: "واتساب", en: "WhatsApp" },
  altPhone: { ar: "هاتف بديل", en: "Alt Phone" },
  role: { ar: "الدور", en: "Role" },
  accountType: { ar: "نوع الحساب", en: "Account Type" },
  crewId: { ar: "ربط الطاقم", en: "Linked Crew" },
  empNo: { ar: "الرقم الوظيفي", en: "Emp No." },
  eNumber: { ar: "الرقم الآلي", en: "E-NUMBER" },
  jobTitle: { ar: "المسمى الوظيفي", en: "Job Title" },
  department: { ar: "القسم / الإدارة", en: "Department" },
  unit: { ar: "الوحدة التشغيلية", en: "Unit" },
  base: { ar: "القاعدة", en: "Base" },
  preferredLang: { ar: "لغة النظام", en: "Language" },
  portalAccessMode: { ar: "واجهة الدخول", en: "Access Mode" },
  active: { ar: "حالة الحساب", en: "Account Status" },
  nationality: { ar: "الجنسية", en: "Nationality" },
  dob: { ar: "تاريخ الميلاد", en: "Date of Birth" },
  gender: { ar: "الجنس", en: "Gender" },
  nationalId: { ar: "الرقم الوطني", en: "National ID" },
  passportNo: { ar: "رقم الجواز", en: "Passport No." },
  passportExpiry: { ar: "انتهاء الجواز", en: "Passport Expiry" },
  hireDate: { ar: "تاريخ التعيين", en: "Hire Date" },
  contractType: { ar: "نوع العقد", en: "Contract Type" },
  bloodType: { ar: "فصيلة الدم", en: "Blood Type" },
  address: { ar: "العنوان", en: "Address" },
  emergencyContact: { ar: "جهة اتصال الطوارئ", en: "Emergency Contact" },
  emergencyPhone: { ar: "هاتف الطوارئ", en: "Emergency Phone" },
  emergencyRelation: { ar: "صلة القرابة", en: "Emergency Relation" },
  notes: { ar: "ملاحظات", en: "Notes" },
  avatar: { ar: "الصورة الشخصية", en: "Photo" },
  attachments: { ar: "المستندات والمرفقات", en: "Documents & Attachments" },
  perms: { ar: "الصلاحيات المخصصة", en: "Custom Permissions" },
  password: { ar: "كلمة المرور", en: "Password" },
};

export const MANUAL_FIELD_LABELS = {
  code: { ar: "رمز الدليل", en: "Manual Code" },
  title_en: { ar: "العنوان بالإنجليزية", en: "Title (EN)" },
  title_ar: { ar: "العنوان بالعربية", en: "Title (AR)" },
  category: { ar: "التصنيف", en: "Category" },
  rev: { ar: "رقم المراجعة", en: "Revision" },
  effectiveDate: { ar: "تاريخ السريان", en: "Effective Date" },
  approval: { ar: "الاعتماد", en: "Approval" },
  status: { ar: "الحالة", en: "Status" },
  pages: { ar: "عدد الصفحات", en: "Pages" },
  fileSize: { ar: "حجم الملف", en: "File Size" },
  pdfName: { ar: "اسم ملف PDF", en: "PDF File Name" },
  pdfData: { ar: "ملف PDF المرفق", en: "Attached PDF" },
  visibleTo: { ar: "صلاحية الظهور", en: "Visibility" },
  summary: { ar: "الملخص", en: "Summary" },
  chapters: { ar: "الفهرس والأقسام", en: "Chapters" },
};

const DATE_LIKE_KEYS = new Set([
  "dob",
  "hireDate",
  "licenseExpiry",
  "medicalExpiry",
  "passportExpiry",
  "effectiveDate",
  "lastCheck",
  "lastCheckDate",
  "nextCheck",
  "nextCheckDate",
  "coaExpiry",
  "insuranceExpiry",
  "noiseCertExpiry",
  "arcExpiry",
  "radioLicenseExpiry",
]);

function normalizeComparable(key, val) {
  if (val === undefined || val === null) return "";
  if (key === "avatar") {
    return val ? "__HAS_AVATAR__" : "";
  }
  if (key === "pdfData") {
    return val ? String(val).trim() : "";
  }
  if (key === "active") {
    return val === false || val === "false" ? "inactive" : "active";
  }
  if (key === "password") {
    return String(val || "");
  }
  if (key === "attachments") {
    const arr = Array.isArray(val) ? val.filter((d) => d && !d.__aeroMeta) : [];
    return arr
      .map((d) => `${d.name || d.fileName || "file"}:${d.expiry || ""}:${d.url || ""}`)
      .sort()
      .join(" | ");
  }
  if (key === "chapters") {
    const arr = Array.isArray(val) ? val.filter(Boolean) : [];
    return arr
      .map((c) => `${c.num || ""}:${c.title || ""}:${c.pages || ""}`)
      .join(" | ");
  }
  if (key === "perms") {
    const arr = Array.isArray(val)
      ? val.filter((p) => typeof p === "string" && !p.startsWith("__"))
      : [];
    return [...arr].sort().join(", ");
  }
  if (Array.isArray(val)) {
    return val.map((v) => String(v || "").trim()).filter(Boolean).join(", ");
  }
  if (DATE_LIKE_KEYS.has(key)) {
    const s = String(val).trim();
    return s.length >= 10 && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : s;
  }
  if (typeof val === "number") {
    return Number.isNaN(val) ? "" : String(val);
  }
  return String(val).trim();
}

function formatDisplayValue(key, rawVal, comparableVal) {
  if (key === "avatar") {
    return rawVal ? "[صورة / Photo]" : "—";
  }
  if (key === "password") {
    return comparableVal ? "••••••" : "—";
  }
  if (key === "pdfData") {
    return rawVal ? "[ملف PDF / PDF Attached]" : "—";
  }
  if (key === "active") {
    return comparableVal === "active" ? "نشط / Active" : "معطل / Inactive";
  }
  if (key === "chapters") {
    const arr = Array.isArray(rawVal) ? rawVal.filter(Boolean) : [];
    if (arr.length === 0) return "0";
    const titles = arr.slice(0, 3).map((c) => `${c.num || ""} ${c.title || ""}`.trim()).join(", ");
    return `${arr.length} (${titles}${arr.length > 3 ? "…" : ""})`.slice(0, 120);
  }
  if (key === "perms") {
    const arr = Array.isArray(rawVal)
      ? rawVal.filter((p) => typeof p === "string" && !p.startsWith("__"))
      : [];
    return arr.length > 0 ? `${arr.length} صلاحية / perms` : "Role Default";
  }
  if (key === "attachments") {
    const arr = Array.isArray(rawVal)
      ? rawVal.filter((d) => d && !d.__aeroMeta)
      : [];
    if (arr.length === 0) return "0";
    const names = arr
      .slice(0, 4)
      .map((d) => d.name || d.fileName || "Doc")
      .join(", ");
    return `${arr.length} (${names}${arr.length > 4 ? "…" : ""})`.slice(0, 120);
  }
  if (!comparableVal) return "—";
  return String(comparableVal).slice(0, 120);
}

/**
 * Computes field-level changes between beforeObj and afterObj.
 */
export function computeRecordDiff(beforeObj = {}, afterObj = {}, fieldMap = {}) {
  const changes = [];
  const keys = Object.keys(fieldMap);
  for (const key of keys) {
    // Only compare attachments / password / pdfData if explicitly provided in afterObj
    if (key === "attachments" && afterObj.attachments === undefined) continue;
    if (key === "password" && (afterObj.password === undefined || afterObj.password === "")) continue;
    const prevRaw = beforeObj ? beforeObj[key] : undefined;
    const nextRaw = afterObj ? afterObj[key] : undefined;
    const prevNorm = normalizeComparable(key, prevRaw);
    const nextNorm = normalizeComparable(key, nextRaw);
    if (prevNorm !== nextNorm) {
      const meta = fieldMap[key] || { ar: key, en: key };
      changes.push({
        key,
        labelAr: meta.ar || key,
        labelEn: meta.en || key,
        oldVal: formatDisplayValue(key, prevRaw, prevNorm),
        newVal:
          key === "password"
            ? "•••••• (تم التغيير / Changed)"
            : formatDisplayValue(key, nextRaw, nextNorm),
      });
    }
  }
  return changes;
}

/**
 * Safely normalizes updateHistory array from JSON string or array.
 */
export function normalizeUpdateHistory(val) {
  let list = [];
  if (Array.isArray(val)) {
    list = val;
  } else if (typeof val === "string" && val.trim()) {
    try {
      const parsed = JSON.parse(val);
      if (Array.isArray(parsed)) list = parsed;
    } catch {
      list = [];
    }
  }
  return list
    .filter((item) => item && typeof item === "object" && (item.timestamp || item.id))
    .slice(0, MAX_HISTORY_ENTRIES);
}

/**
 * Deduplicates and merges two updateHistory lists (e.g. Fleet + CAMO), newest first.
 */
export function mergeUpdateHistories(histA, histB) {
  const a = normalizeUpdateHistory(histA);
  const b = normalizeUpdateHistory(histB);
  const byId = new Map();
  for (const item of [...a, ...b]) {
    const id = item.id || `${item.timestamp || ""}_${item.updatedByUsername || item.updatedByName || ""}`;
    if (!byId.has(id)) {
      byId.set(id, item);
    } else {
      const existing = byId.get(id);
      if ((item.changes?.length || 0) > (existing.changes?.length || 0)) {
        byId.set(id, item);
      }
    }
  }
  return Array.from(byId.values())
    .sort((x, y) => String(y.timestamp || "").localeCompare(String(x.timestamp || "")))
    .slice(0, MAX_HISTORY_ENTRIES);
}

/**
 * Builds a structured updateHistory entry and returns { entry, nextHistory, metaFields }.
 */
export function appendUpdateHistory({
  existingHistory = [],
  user = null,
  sourceModule = "System",
  reason = "",
  changes = [],
  actionType = "UPDATE",
  noteAr = "",
  noteEn = "",
}) {
  const now = new Date().toISOString();
  const actorName =
    String(user?.fullName || user?.username || "System").trim() || "System";
  const actorUsername = String(user?.username || "").trim();
  const actorRole = String(user?.role || "").trim();
  const actorId = String(user?.id || "").trim();

  const entry = {
    id: `upd_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp: now,
    actionType,
    updatedById: actorId,
    updatedByName: actorName,
    updatedByUsername: actorUsername,
    updatedByRole: actorRole,
    sourceModule,
    reason: String(reason || "").trim().slice(0, 200),
    noteAr: noteAr || "",
    noteEn: noteEn || "",
    changes: Array.isArray(changes) ? changes.slice(0, 25) : [],
  };

  const prev = normalizeUpdateHistory(existingHistory);
  const nextHistory = [entry, ...prev].slice(0, MAX_HISTORY_ENTRIES);

  return {
    entry,
    nextHistory,
    metaFields: {
      updateHistory: nextHistory,
      lastUpdatedAt: now,
      lastUpdatedBy: actorName,
      lastUpdatedByUsername: actorUsername,
    },
  };
}
