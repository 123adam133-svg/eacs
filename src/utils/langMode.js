/* ═══════════════════════════════════════════════════════════
 * UNIFIED SYSTEM LANGUAGE MODE UTILITY
 * Supports 3 system-wide modes controlled ONLY from Settings:
 * - "ar" : Arabic Only (عربي فقط — RTL)
 * - "bi" : Bilingual Arabic + English Together (عربي وإنجليزي معاً — RTL)
 * - "en" : English Only (إنجليزي فقط — LTR)
 * ═══════════════════════════════════════════════════════════ */

export const VALID_LANG_MODES = ["ar", "bi", "en"];

export const LANG_MODE_OPTIONS = [
  {
    id: "ar",
    label_ar: "عربي فقط",
    label_en: "Arabic Only",
    short: "AR",
    dir: "rtl",
    desc_ar: "توحيد واجهات وقوائم المنظومة باللغة العربية فقط",
    desc_en: "Pure Arabic interface across all system screens",
  },
  {
    id: "bi",
    label_ar: "عربي وإنجليزي معاً",
    label_en: "Arabic + English",
    short: "AR/EN",
    dir: "rtl",
    desc_ar: "عرض العناوين والتبويبات والقوائم باللغتين العربية والإنجليزية معاً",
    desc_en: "Unified bilingual Arabic & English labels across the system",
  },
  {
    id: "en",
    label_ar: "إنجليزي فقط",
    label_en: "English Only",
    short: "EN",
    dir: "ltr",
    desc_ar: "توحيد واجهات وقوائم المنظومة باللغة الإنجليزية فقط",
    desc_en: "Pure English interface across all system screens",
  },
];

export function normalizeLangMode(val) {
  if (!val) return "en";
  let cleaned = String(val).trim();
  if (cleaned.startsWith('"') && cleaned.endsWith('"')) {
    try {
      cleaned = JSON.parse(cleaned);
    } catch {}
  }
  const lower = String(cleaned).toLowerCase();
  if (lower === "ar" || lower === "bi" || lower === "en") return lower;
  if (lower === "ar_en" || lower === "both" || lower === "bilingual") return "bi";
  return "en";
}

export function getSystemLangMode() {
  if (typeof window !== "undefined") {
    if (window.__AEROOPS_LANG_MODE) {
      return normalizeLangMode(window.__AEROOPS_LANG_MODE);
    }
    try {
      const ds = document.documentElement?.dataset?.langMode;
      if (ds) return normalizeLangMode(ds);
    } catch {}
    try {
      const raw = window.localStorage.getItem("aeroops.lang");
      if (raw) return normalizeLangMode(raw);
    } catch {}
    try {
      const dl = document.documentElement?.lang;
      if (dl) return normalizeLangMode(dl);
    } catch {}
  }
  return "en";
}

export function isRtlLangMode(mode) {
  return normalizeLangMode(mode) !== "en";
}

/**
 * Formats text strictly according to unified system mode:
 * - "ar": pure Arabic string
 * - "en": pure English string
 * - "bi": combined "Arabic / English" (avoids duplicating if equal or already combined)
 */
export function biText(mode, arText, enText) {
  const m = normalizeLangMode(mode);
  const ar = arText != null ? String(arText).trim() : "";
  const en = enText != null ? String(enText).trim() : "";

  if (m === "en") return en || ar;
  if (m === "ar") return ar || en;

  // m === "bi"
  if (!ar) return en;
  if (!en) return ar;
  if (ar.toLowerCase() === en.toLowerCase()) return ar;
  if (ar.toLowerCase().includes(en.toLowerCase())) return ar;
  return `${ar} / ${en}`;
}

/**
 * Resolves mixed bilingual strings (e.g. "A/C Type / طراز الطائرة" or "العربية / English")
 * strictly according to active system language mode ("ar" | "bi" | "en").
 */
export function localizeBiLabel(rawText, mode) {
  const txt = rawText != null ? String(rawText).trim() : "";
  if (!txt) return "";
  const m = normalizeLangMode(mode);

  const slashParts = txt.split(/\s+\/\s+/);
  if (slashParts.length === 2) {
    const [p1, p2] = slashParts.map((s) => s.trim());
    const hasAr1 = /[\u0600-\u06FF]/.test(p1);
    const hasAr2 = /[\u0600-\u06FF]/.test(p2);
    if (hasAr1 && !hasAr2) return biText(m, p1, p2);
    if (hasAr2 && !hasAr1) return biText(m, p2, p1);
  }

  return txt;
}
