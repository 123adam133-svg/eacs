/* ═══════════════════════════════════════════════════════════
 * LANG CONTEXT
 * Language context provider + useT + useLangMode + useBiText hooks
 * Supports 3 unified system modes: "ar" | "bi" | "en"
 * ═══════════════════════════════════════════════════════════ */
import React, { createContext, useContext, useCallback } from "react";
import { TRANSLATIONS } from "../config/translations";
import { normalizeLangMode, biText, getSystemLangMode } from "../utils/langMode";

const SKIP_BI_KEYS = new Set(["dir", "code", "locale", "version"]);

function buildBilingualTranslations() {
  const arDict = TRANSLATIONS.ar || {};
  const enDict = TRANSLATIONS.en || {};
  const allKeys = new Set([...Object.keys(enDict), ...Object.keys(arDict)]);
  const bi = {
    dir: "rtl",
    code: "bi",
    locale: "ar",
    version: enDict.version || arDict.version || "v2.0",
  };
  for (const key of allKeys) {
    if (SKIP_BI_KEYS.has(key)) continue;
    const arVal = arDict[key];
    const enVal = enDict[key];
    if (typeof arVal === "string" || typeof enVal === "string") {
      bi[key] = biText("bi", arVal || enVal || key, enVal || arVal || key);
    } else {
      bi[key] = arVal ?? enVal;
    }
  }
  return bi;
}

const BI_TRANSLATIONS = buildBilingualTranslations();

export function getTranslationsForMode(modeRaw) {
  const mode = normalizeLangMode(modeRaw);
  if (mode === "bi") return BI_TRANSLATIONS;
  if (mode === "ar") {
    return { locale: "ar", ...(TRANSLATIONS.ar || {}) };
  }
  return { locale: "en", ...(TRANSLATIONS.en || {}) };
}

/* ⭐ Context */
export const LangCtx = createContext(getTranslationsForMode("en"));
export const LangModeCtx = createContext("en");

/* ⭐ Provider */
export function LangProvider({ lang = "en", children }) {
  const mode = normalizeLangMode(lang);
  const t = getTranslationsForMode(mode);

  return (
    <LangModeCtx.Provider value={mode}>
      <LangCtx.Provider value={t}>{children}</LangCtx.Provider>
    </LangModeCtx.Provider>
  );
}

/* ⭐ Hook */
export const useT = () => {
  const ctx = useContext(LangCtx);
  return ctx || getTranslationsForMode("en");
};

/* ⭐ Hook للحصول على وضع اللغة الموحد: "ar" | "bi" | "en" */
export const useLangMode = () => {
  const mode = useContext(LangModeCtx);
  return mode || getSystemLangMode();
};

/* ⭐ Hook للحصول على اللغة الحالية (ar لكل من ar و bi، و en للوضع الإنجليزي) */
export const useLang = () => {
  const mode = useLangMode();
  return mode === "en" ? "en" : "ar";
};

/* ⭐ Hook لصياغة النصوص حسب اللغة الموحدة (عربي فقط / عربي+إنجليزي / إنجليزي فقط) */
export const useBiText = () => {
  const mode = useLangMode();
  return useCallback((ar, en) => biText(mode, ar, en), [mode]);
};

/* ⭐ Export للـ Direct use */
export { TRANSLATIONS, BI_TRANSLATIONS };
