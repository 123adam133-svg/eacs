/* ═══════════════════════════════════════════════════════════
 * FTL REGULATION PRESETS & LIVE CONFIGURATION ENGINE
 * Supports: EASA (ORO.FTL), FAA (Part 117), ICAO (Annex 6), CUSTOM
 * Plus Crew Manual FTL Baseline & Log Entry Helpers
 * ═══════════════════════════════════════════════════════════ */
import { readSheetCache } from "../api";

export const FTL_CONFIG_STORAGE_KEY = "aeroops.ftlConfig";
export const FTL_CONFIG_CHANGED_EVENT = "aeroops:ftlConfigChanged";

export const FTL_STANDARD_OPTIONS = [
  {
    id: "EASA",
    labelAr: "EASA (ORO.FTL الأوروبي)",
    labelEn: "EASA (ORO.FTL)",
    shortDescAr: "حدود هيئة سلامة الطيران الأوروبية (60h/7d · 110h/14d · 190h/28d · 900h/سنة)",
    shortDescEn: "European ORO.FTL rules (60h/7d · 110h/14d · 190h/28d · 900h/yr)",
  },
  {
    id: "FAA",
    labelAr: "FAA (Part 117 الأمريكي)",
    labelEn: "FAA (Part 117)",
    shortDescAr: "إدارة الطيران الفيدرالية الأمريكية (راحة 10 ساعات · 100h/28d · 1000h/سنة)",
    shortDescEn: "US FAR Part 117 rules (10h rest · 100h/28d · 1000h/yr)",
  },
  {
    id: "ICAO",
    labelAr: "ICAO (Annex 6 الدولي)",
    labelEn: "ICAO (Annex 6)",
    shortDescAr: "معايير منظمة الطيران المدني الدولي القياسية",
    shortDescEn: "International Civil Aviation Organization Annex 6 baseline",
  },
  {
    id: "CUSTOM",
    labelAr: "مخصص (CUSTOM)",
    labelEn: "Custom Rules (CUSTOM)",
    shortDescAr: "إدخال وتخصيص جميع حدود الساعات والراحة والتعويض يدوياً",
    shortDescEn: "Define all custom FTL duty, block, rest & compensation limits",
  },
];

export const FTL_REGULATION_PRESETS = {
  EASA: {
    standard: "EASA",
    minRestBeforeHours: 12,
    minRestAfterHours: 12,
    recoveryRestMaxHours: 168,
    maxFdpBaseHours: 13,
    maxFdpPeakHours: 14,
    fdpSectorPenaltyMin: 30,
    fdpMinFloorHours: 9,
    nightFdpMaxHours: 11,
    useTimeOfDayFdpTable: true,
    reportOnBeforeMin: 60,
    reportOffAfterMin: 30,
    maxDailyDutyHours: 14,
    acclimatisationOffset: "+02:00",
    compensationFactorPct: 50,
    compensationThresholdHours: 13,
    cumDuty7dHours: 60,
    cumDuty14dHours: 110,
    cumDuty28dHours: 190,
    cumDutyYearHours: 2000,
    cumBlock28dHours: 100,
    cumBlockYearHours: 900,
    cumBlock12MonthsHours: 1000,
    minDaysOffIn7Days: 1,
    standbyCountPctFirst6h: 25,
    standbyCountPctAfter6h: 50,
    airportStandbyThresholdMin: 240,
    homeStandbyThresholdMin: 360,
    homeStandbyReductionPct: 50,
    splitDutyMinBreakMin: 180,
    splitDutyAccommThresholdMin: 360,
    splitDutyCreditPct: 50,
    splitDutyMaxExtensionMin: 120,
    plannedExtensionMaxMin: 60,
    absoluteMaxFdpHours: 16,
  },
  FAA: {
    standard: "FAA",
    minRestBeforeHours: 10,
    minRestAfterHours: 10,
    recoveryRestMaxHours: 168,
    maxFdpBaseHours: 13,
    maxFdpPeakHours: 14,
    fdpSectorPenaltyMin: 30,
    fdpMinFloorHours: 9,
    nightFdpMaxHours: 10,
    useTimeOfDayFdpTable: true,
    reportOnBeforeMin: 45,
    reportOffAfterMin: 15,
    maxDailyDutyHours: 14,
    acclimatisationOffset: "+00:00",
    compensationFactorPct: 50,
    compensationThresholdHours: 12,
    cumDuty7dHours: 60,
    cumDuty14dHours: 110,
    cumDuty28dHours: 190,
    cumDutyYearHours: 2000,
    cumBlock28dHours: 100,
    cumBlockYearHours: 1000,
    cumBlock12MonthsHours: 1000,
    minDaysOffIn7Days: 1,
    standbyCountPctFirst6h: 100,
    standbyCountPctAfter6h: 100,
    airportStandbyThresholdMin: 0,
    homeStandbyThresholdMin: 360,
    homeStandbyReductionPct: 0,
    splitDutyMinBreakMin: 180,
    splitDutyAccommThresholdMin: 360,
    splitDutyCreditPct: 0,
    splitDutyMaxExtensionMin: 0,
    plannedExtensionMaxMin: 0,
    absoluteMaxFdpHours: 14,
  },
  ICAO: {
    standard: "ICAO",
    minRestBeforeHours: 12,
    minRestAfterHours: 12,
    recoveryRestMaxHours: 168,
    maxFdpBaseHours: 13,
    maxFdpPeakHours: 13,
    fdpSectorPenaltyMin: 30,
    fdpMinFloorHours: 9,
    nightFdpMaxHours: 11,
    useTimeOfDayFdpTable: false,
    reportOnBeforeMin: 60,
    reportOffAfterMin: 30,
    maxDailyDutyHours: 14,
    acclimatisationOffset: "+02:00",
    compensationFactorPct: 50,
    compensationThresholdHours: 13,
    cumDuty7dHours: 60,
    cumDuty14dHours: 110,
    cumDuty28dHours: 190,
    cumDutyYearHours: 2000,
    cumBlock28dHours: 100,
    cumBlockYearHours: 900,
    cumBlock12MonthsHours: 1000,
    minDaysOffIn7Days: 1,
    standbyCountPctFirst6h: 25,
    standbyCountPctAfter6h: 50,
    airportStandbyThresholdMin: 240,
    homeStandbyThresholdMin: 360,
    homeStandbyReductionPct: 50,
    splitDutyMinBreakMin: 180,
    splitDutyAccommThresholdMin: 360,
    splitDutyCreditPct: 50,
    splitDutyMaxExtensionMin: 120,
    plannedExtensionMaxMin: 60,
    absoluteMaxFdpHours: 16,
  },
};

export function normalizeFtlConfig(rawCfg) {
  const stdRaw = String(rawCfg?.standard || "EASA").toUpperCase();
  const standard = ["EASA", "FAA", "ICAO", "CUSTOM"].includes(stdRaw)
    ? stdRaw
    : "EASA";
  const basePreset =
    FTL_REGULATION_PRESETS[standard] || FTL_REGULATION_PRESETS.EASA;

  // If using a strict preset (EASA / FAA / ICAO), preset defaults win unless CUSTOM
  if (standard !== "CUSTOM") {
    return {
      ...basePreset,
      standard,
      acclimatisationOffset:
        rawCfg?.acclimatisationOffset || basePreset.acclimatisationOffset,
    };
  }

  const num = (val, fallback, min = 0) => {
    if (val === undefined || val === null || val === "") return fallback;
    const n = Number(val);
    return Number.isFinite(n) && n >= min ? n : fallback;
  };

  return {
    standard: "CUSTOM",
    minRestBeforeHours: num(rawCfg?.minRestBeforeHours, basePreset.minRestBeforeHours, 1),
    minRestAfterHours: num(rawCfg?.minRestAfterHours, basePreset.minRestAfterHours, 1),
    recoveryRestMaxHours: num(rawCfg?.recoveryRestMaxHours, basePreset.recoveryRestMaxHours, 24),
    maxFdpBaseHours: num(rawCfg?.maxFdpBaseHours, basePreset.maxFdpBaseHours, 1),
    maxFdpPeakHours: num(rawCfg?.maxFdpPeakHours, basePreset.maxFdpPeakHours, 1),
    fdpSectorPenaltyMin: num(rawCfg?.fdpSectorPenaltyMin, basePreset.fdpSectorPenaltyMin, 0),
    fdpMinFloorHours: num(rawCfg?.fdpMinFloorHours, basePreset.fdpMinFloorHours, 1),
    nightFdpMaxHours: num(rawCfg?.nightFdpMaxHours, basePreset.nightFdpMaxHours, 1),
    useTimeOfDayFdpTable:
      rawCfg?.useTimeOfDayFdpTable !== undefined
        ? Boolean(rawCfg.useTimeOfDayFdpTable)
        : basePreset.useTimeOfDayFdpTable,
    reportOnBeforeMin: num(rawCfg?.reportOnBeforeMin, basePreset.reportOnBeforeMin, 0),
    reportOffAfterMin: num(rawCfg?.reportOffAfterMin, basePreset.reportOffAfterMin, 0),
    maxDailyDutyHours: num(rawCfg?.maxDailyDutyHours, basePreset.maxDailyDutyHours, 1),
    acclimatisationOffset: String(rawCfg?.acclimatisationOffset || basePreset.acclimatisationOffset || "+02:00"),
    compensationFactorPct: num(rawCfg?.compensationFactorPct, basePreset.compensationFactorPct, 0),
    compensationThresholdHours: num(rawCfg?.compensationThresholdHours, basePreset.compensationThresholdHours, 1),
    cumDuty7dHours: num(rawCfg?.cumDuty7dHours, basePreset.cumDuty7dHours, 1),
    cumDuty14dHours: num(rawCfg?.cumDuty14dHours, basePreset.cumDuty14dHours, 1),
    cumDuty28dHours: num(rawCfg?.cumDuty28dHours, basePreset.cumDuty28dHours, 1),
    cumDutyYearHours: num(rawCfg?.cumDutyYearHours, basePreset.cumDutyYearHours, 1),
    cumBlock28dHours: num(rawCfg?.cumBlock28dHours, basePreset.cumBlock28dHours, 1),
    cumBlockYearHours: num(rawCfg?.cumBlockYearHours, basePreset.cumBlockYearHours, 1),
    cumBlock12MonthsHours: num(rawCfg?.cumBlock12MonthsHours, basePreset.cumBlock12MonthsHours, 1),
    minDaysOffIn7Days: num(rawCfg?.minDaysOffIn7Days, basePreset.minDaysOffIn7Days, 0),
    standbyCountPctFirst6h: num(rawCfg?.standbyCountPctFirst6h, basePreset.standbyCountPctFirst6h, 0),
    standbyCountPctAfter6h: num(rawCfg?.standbyCountPctAfter6h, basePreset.standbyCountPctAfter6h, 0),
    airportStandbyThresholdMin: num(rawCfg?.airportStandbyThresholdMin, basePreset.airportStandbyThresholdMin, 0),
    homeStandbyThresholdMin: num(rawCfg?.homeStandbyThresholdMin, basePreset.homeStandbyThresholdMin, 0),
    homeStandbyReductionPct: num(rawCfg?.homeStandbyReductionPct, basePreset.homeStandbyReductionPct, 0),
    splitDutyMinBreakMin: num(rawCfg?.splitDutyMinBreakMin, basePreset.splitDutyMinBreakMin, 0),
    splitDutyAccommThresholdMin: num(rawCfg?.splitDutyAccommThresholdMin, basePreset.splitDutyAccommThresholdMin, 0),
    splitDutyCreditPct: num(rawCfg?.splitDutyCreditPct, basePreset.splitDutyCreditPct, 0),
    splitDutyMaxExtensionMin: num(rawCfg?.splitDutyMaxExtensionMin, basePreset.splitDutyMaxExtensionMin, 0),
    plannedExtensionMaxMin: num(rawCfg?.plannedExtensionMaxMin, basePreset.plannedExtensionMaxMin, 0),
    absoluteMaxFdpHours: num(rawCfg?.absoluteMaxFdpHours, basePreset.absoluteMaxFdpHours, 8),
  };
}

export function getActiveFtlConfig(settingsOverride = null) {
  let candidate =
    settingsOverride?.ftlConfig ||
    settingsOverride?.tabPreferences?.__ftlConfig ||
    null;

  if (!candidate && typeof window !== "undefined") {
    if (window.__AEROOPS_FTL_CONFIG) {
      candidate = window.__AEROOPS_FTL_CONFIG;
    } else {
      try {
        const raw = window.localStorage.getItem(FTL_CONFIG_STORAGE_KEY);
        if (raw) candidate = JSON.parse(raw);
      } catch {}
    }
  }

  if (!candidate) {
    try {
      const cached = readSheetCache?.("Settings");
      candidate = cached?.ftlConfig || cached?.tabPreferences?.__ftlConfig || null;
    } catch {}
  }

  return normalizeFtlConfig(candidate);
}

export function saveFtlConfigLocal(cfg) {
  const normalized = normalizeFtlConfig(cfg);
  if (typeof window !== "undefined") {
    window.__AEROOPS_FTL_CONFIG = normalized;
    try {
      window.localStorage.setItem(FTL_CONFIG_STORAGE_KEY, JSON.stringify(normalized));
    } catch {}
    try {
      window.dispatchEvent(
        new CustomEvent(FTL_CONFIG_CHANGED_EVENT, { detail: normalized })
      );
    } catch {}
  }
  return normalized;
}

export function getCrewFtlManualData(member) {
  const raw = member?.ftlManualData;
  let parsed = {};
  if (raw && typeof raw === "object") {
    parsed = raw;
  } else if (typeof raw === "string" && raw.trim()) {
    try {
      const j = JSON.parse(raw);
      if (j && typeof j === "object") parsed = j;
    } catch {}
  }

  const cleanNum = (v) => {
    if (v === undefined || v === null || v === "") return 0;
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  };

  return {
    priorDuty7dMin: cleanNum(parsed.priorDuty7dMin),
    priorDuty14dMin: cleanNum(parsed.priorDuty14dMin),
    priorDuty28dMin: cleanNum(parsed.priorDuty28dMin),
    priorDutyYearMin: cleanNum(parsed.priorDutyYearMin),
    priorBlock28dMin: cleanNum(parsed.priorBlock28dMin),
    priorBlockYearMin: cleanNum(parsed.priorBlockYearMin),
    priorBlock12mMin: cleanNum(parsed.priorBlock12mMin),
    acclimatisationOffset: parsed.acclimatisationOffset
      ? String(parsed.acclimatisationOffset)
      : "",
    manualRestBeforeMin:
      parsed.manualRestBeforeMin !== undefined &&
      parsed.manualRestBeforeMin !== null &&
      parsed.manualRestBeforeMin !== ""
        ? cleanNum(parsed.manualRestBeforeMin)
        : null,
    manualRestAfterMin:
      parsed.manualRestAfterMin !== undefined &&
      parsed.manualRestAfterMin !== null &&
      parsed.manualRestAfterMin !== ""
        ? cleanNum(parsed.manualRestAfterMin)
        : null,
    manualRecoveryRestMin:
      parsed.manualRecoveryRestMin !== undefined &&
      parsed.manualRecoveryRestMin !== null &&
      parsed.manualRecoveryRestMin !== ""
        ? cleanNum(parsed.manualRecoveryRestMin)
        : null,
    manualDaysOff7d:
      parsed.manualDaysOff7d !== undefined &&
      parsed.manualDaysOff7d !== null &&
      parsed.manualDaysOff7d !== ""
        ? cleanNum(parsed.manualDaysOff7d)
        : null,
    manualLogs: Array.isArray(parsed.manualLogs) ? parsed.manualLogs : [],
    acclimatised:
      parsed.acclimatised !== undefined ? Boolean(parsed.acclimatised) : true,
    standbyType: ["NONE", "AIRPORT", "HOME"].includes(
      String(parsed.standbyType || "NONE").toUpperCase()
    )
      ? String(parsed.standbyType).toUpperCase()
      : "NONE",
    standbyDurationMin: cleanNum(parsed.standbyDurationMin),
    splitBreakMin: cleanNum(parsed.splitBreakMin),
    splitHasAccommodation: Boolean(parsed.splitHasAccommodation),
    splitNonCreditableMin: cleanNum(parsed.splitNonCreditableMin),
    plannedExtensionMin: cleanNum(parsed.plannedExtensionMin),
    notes: parsed.notes ? String(parsed.notes) : "",
    updatedAt: parsed.updatedAt || "",
    updatedBy: parsed.updatedBy || "",
  };
}
