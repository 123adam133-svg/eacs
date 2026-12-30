/* ═══════════════════════════════════════════════════════════
 * FTL FDP CALCULATOR ENGINE (TypeScript)
 * Supports: CUSTOM (OM-A) | EASA (ORO.FTL) | FAA (Part 117) | ICAO
 * Handles: Base FDP table, Sector reduction, Acclimatisation,
 *          Standby (NONE / AIRPORT / HOME), Split Duty,
 *          Planned Extension, and Absolute Max FDP cap.
 * ═══════════════════════════════════════════════════════════ */

export type StandbyType = "NONE" | "AIRPORT" | "HOME";
export type FtlRegulationProfile = "CUSTOM" | "EASA" | "FAA" | "ICAO";

export interface SplitDutyInput {
  /** مدة التوقف الفعلي بين القطاعات بالدقائق */
  breakMinutes: number;
  /** هل تم توفير سكن/إقامة مناسبة (مطلوب غالباً إذا كان التوقف >= 360 دقيقة) */
  hasAccommodation: boolean;
  /** دقائق غير محتسبة (مثل التنقل الإجباري أو WOCL إن طبقها OM-A) */
  nonCreditableMinutes?: number;
}

export interface StandbyInput {
  type: StandbyType;
  /** مدة الانتظار قبل الاستدعاء بالدقائق */
  durationMinutes: number;
  /** عتبة بدء تخفيض FDP في Home Standby (الافتراضي 360 دقيقة = 6 ساعات) */
  homeReductionThresholdMinutes?: number;
}

export interface FtlProfileOverrides {
  maxFdpBaseHours?: number;
  maxFdpPeakHours?: number;
  nightFdpMaxHours?: number;
  fdpSectorPenaltyMin?: number;
  fdpMinFloorHours?: number;
  airportStandbyThresholdMin?: number;
  homeStandbyThresholdMin?: number;
  homeStandbyReductionPct?: number;
  splitDutyMinBreakMin?: number;
  splitDutyAccommThresholdMin?: number;
  splitDutyCreditPct?: number;
  splitDutyMaxExtensionMin?: number;
  plannedExtensionMaxMin?: number;
  absoluteMaxFdpHours?: number;
  useTimeOfDayFdpTable?: boolean;
}

export interface FtlCalculationInput {
  /** وقت تسجيل الحضور بالدقائق من منتصف الليل (0..1439) بالتوقيت المحلي المرجعي */
  reportTimeMinutes: number;
  /** عدد القطاعات المخططة */
  sectors: number;
  /** هل الطاقم متأقلم (Acclimatised) */
  acclimatised?: boolean;
  /** تمديد مخطط مسبقاً بالدقائق (إن وُجد ضمن OM-A) */
  plannedExtensionMinutes?: number;
  /** بيانات العمل المتقطع (إن وُجد) */
  splitDuty?: SplitDutyInput;
  /** بيانات الانتظار قبل الاستدعاء (إن وُجد) */
  standby?: StandbyInput;
  /** سقف أقصى مطلق بعد التمديدات بالدقائق (افتراضي 960 = 16 ساعة) */
  absoluteMaxFdpMinutes?: number;
  /** المعيار التنظيمي المستخدم للحساب (CUSTOM / EASA / FAA / ICAO) */
  profile?: FtlRegulationProfile;
  /** تخصيصات إضافية من إعدادات CUSTOM (OM-A) */
  customOverrides?: FtlProfileOverrides;
}

export interface FtlCalculationResult {
  profile: FtlRegulationProfile;
  baseMaxFdpMinutes: number;
  standbyAdjustmentMinutes: number;
  splitDutyExtensionMinutes: number;
  plannedExtensionMinutes: number;
  effectiveMaxFdpMinutes: number;
  /** وقت بدء FDP الفعلي المرجعي (بالدقائق من منتصف الليل، قد يتجاوز 1440 لليوم التالي) */
  fdpStartOffsetMinutes: number;
  warnings: string[];
  warningsEn: string[];
}

export function formatMinutesAsHHMM(totalMinutes: number): string {
  const safe = Math.round(totalMinutes);
  const sign = safe < 0 ? "-" : "";
  const abs = Math.abs(safe);
  const hh = Math.floor(abs / 60);
  const mm = abs % 60;
  return `${sign}${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

export function normalizeClockMinutes(minutes: number): number {
  return ((Math.round(minutes) % 1440) + 1440) % 1440;
}

/**
 * جدول الحد الأقصى الأساسي للـ FDP (بالدقائق) للطاقم المتأقلم
 * يعتمد على ساعة الحضور (0..23) وعدد القطاعات ونوع اللائحة (EASA / FAA / ICAO / CUSTOM)
 */
export function getBaseMaxFdpMinutes(
  reportTimeMinutes: number,
  sectors: number,
  profile: FtlRegulationProfile = "EASA",
  customOverrides?: FtlProfileOverrides
): number {
  const hour = Math.floor(normalizeClockMinutes(reportTimeMinutes) / 60);
  const safeSectors = Math.max(1, Math.round(sectors || 1));

  // FAA 14 CFR Part 117 — Table B (Unaugmented Flightcrew) simplified envelope
  if (profile === "FAA") {
    let baseForOneTwo: number;
    if (hour >= 7 && hour <= 11) {
      baseForOneTwo = 14 * 60; // 840 (14:00 peak morning)
    } else if (hour === 6 || (hour >= 12 && hour <= 16)) {
      baseForOneTwo = 13 * 60; // 780 (13:00)
    } else if (hour === 5 || (hour >= 17 && hour <= 21)) {
      baseForOneTwo = 12 * 60; // 720 (12:00)
    } else if (hour === 4 || (hour >= 22 && hour <= 23)) {
      baseForOneTwo = 10 * 60; // 600 (10:00)
    } else {
      baseForOneTwo = 9 * 60; // 540 (09:00 WOCL 00:00-03:59)
    }
    const extraSectors = Math.max(0, safeSectors - 2);
    return Math.max(9 * 60, baseForOneTwo - extraSectors * 30);
  }

  // ICAO Annex 6 — baseline (constant or day/night)
  if (profile === "ICAO") {
    const isNight = hour >= 22 || hour < 6;
    const baseForTwo = isNight ? 11 * 60 : 13 * 60;
    const extraSectors = Math.max(0, safeSectors - 2);
    return Math.max(9 * 60, baseForTwo - extraSectors * 30);
  }

  // CUSTOM mode respecting OM-A custom parameters if provided
  if (profile === "CUSTOM" && customOverrides) {
    const baseH = Number(customOverrides.maxFdpBaseHours ?? 13);
    const peakH = Number(customOverrides.maxFdpPeakHours ?? baseH);
    const nightH = Number(customOverrides.nightFdpMaxHours ?? 11);
    const penaltyMin = Math.max(0, Number(customOverrides.fdpSectorPenaltyMin ?? 30));
    const floorMin = Math.max(60, Math.round(Number(customOverrides.fdpMinFloorHours ?? 9) * 60));
    const useTod = customOverrides.useTimeOfDayFdpTable !== false;

    let baseForTwoSectors: number;
    if (!useTod) {
      baseForTwoSectors = (hour >= 22 || hour < 6 ? nightH : baseH) * 60;
    } else if (hour >= 6 && hour <= 13) {
      baseForTwoSectors = Math.max(baseH, peakH) * 60;
    } else if (hour >= 14 && hour <= 16) {
      baseForTwoSectors = Math.max(nightH, baseH - 0.5) * 60;
    } else if (hour >= 17 && hour <= 21) {
      baseForTwoSectors = Math.max(nightH, baseH - 1.5) * 60;
    } else {
      baseForTwoSectors = nightH * 60;
    }

    const extraSectors = Math.max(0, safeSectors - 2);
    return Math.max(floorMin, Math.round(baseForTwoSectors - extraSectors * penaltyMin));
  }

  // Default EASA / exact reference baseline
  let baseForTwoSectors: number;
  if (hour >= 6 && hour <= 13) {
    baseForTwoSectors = 13 * 60; // 780 (13:00)
  } else if (hour >= 14 && hour <= 16) {
    baseForTwoSectors = 12 * 60 + 30; // 750 (12:30)
  } else if (hour >= 17 && hour <= 21) {
    baseForTwoSectors = 11 * 60 + 30; // 690 (11:30)
  } else {
    baseForTwoSectors = 11 * 60; // 660 (11:00) - يشمل WOCL/الليل
  }

  const extraSectors = Math.max(0, safeSectors - 2);
  const sectorReduction = extraSectors * 30;
  return Math.max(9 * 60, baseForTwoSectors - sectorReduction);
}

/**
 * المحرك الموحد لحساب أقصى FDP فعلي (EASA / FAA / ICAO / CUSTOM)
 */
export function calculateMaxFdp(input: FtlCalculationInput): FtlCalculationResult {
  const profile: FtlRegulationProfile = input.profile || "EASA";
  const ov = input.customOverrides || {};
  const warnings: string[] = [];
  const warningsEn: string[] = [];
  const pushWarn = (ar: string, en: string) => {
    warnings.push(ar);
    warningsEn.push(en);
  };

  const acclimatised = input.acclimatised ?? true;
  const defaultAbsMax =
    profile === "CUSTOM" && ov.absoluteMaxFdpHours
      ? Math.round(Number(ov.absoluteMaxFdpHours) * 60)
      : profile === "FAA"
      ? 14 * 60
      : 16 * 60;
  const absoluteMaxFdpMinutes = Math.max(
    60,
    input.absoluteMaxFdpMinutes ?? defaultAbsMax
  );

  if (!acclimatised) {
    pushWarn(
      "الطاقم غير متأقلم (Not Acclimatised): راجع جداول حالة التأقلم في OM-A.",
      "Crew is Not Acclimatised: verify acclimatisation tables in OM-A."
    );
  }

  const baseMaxFdpMinutes = getBaseMaxFdpMinutes(
    input.reportTimeMinutes,
    input.sectors,
    profile,
    ov
  );

  // 1) حساب تأثير Standby
  let standbyAdjustmentMinutes = 0;
  let fdpStartOffsetMinutes = input.reportTimeMinutes;
  const standby = input.standby ?? { type: "NONE", durationMinutes: 0 };
  const sbDuration = Math.max(0, Number(standby.durationMinutes) || 0);

  if (standby.type === "AIRPORT" && sbDuration > 0) {
    // في Airport Standby يبدأ احتساب FDP من بداية الانتظار
    fdpStartOffsetMinutes = input.reportTimeMinutes - sbDuration;
    const airportThreshold =
      profile === "CUSTOM" && ov.airportStandbyThresholdMin != null
        ? Math.max(0, Number(ov.airportStandbyThresholdMin))
        : profile === "FAA"
        ? 0
        : 4 * 60;
    const excessAirport = Math.max(0, sbDuration - airportThreshold);
    if (excessAirport > 0) {
      standbyAdjustmentMinutes = -excessAirport;
      if (profile === "FAA") {
        pushWarn(
          `تحت FAA Part 117: يُحسب كامل Airport Standby (${excessAirport} دقيقة) من زمن الـ FDP.`,
          `Under FAA Part 117: full Airport Standby (${excessAirport} min) counts against FDP.`
        );
      } else {
        pushWarn(
          `تم خصم ${excessAirport} دقيقة بسبب تجاوز Airport Standby لعتبة ${Math.round(airportThreshold / 60)} ساعات (تحقق من OM-A).`,
          `Deducted ${excessAirport} min: Airport Standby exceeded ${Math.round(airportThreshold / 60)}h threshold (verify OM-A).`
        );
      }
    }
  } else if (standby.type === "HOME" && sbDuration > 0) {
    const threshold =
      standby.homeReductionThresholdMinutes ??
      (profile === "CUSTOM" && ov.homeStandbyThresholdMin != null
        ? Number(ov.homeStandbyThresholdMin)
        : 6 * 60);
    const reductionPct =
      profile === "CUSTOM" && ov.homeStandbyReductionPct != null
        ? Math.max(0, Math.min(100, Number(ov.homeStandbyReductionPct))) / 100
        : profile === "FAA"
        ? 0
        : 0.5;
    if (sbDuration > threshold) {
      const excessHome = sbDuration - threshold;
      if (reductionPct > 0) {
        standbyAdjustmentMinutes = -Math.round(excessHome * reductionPct);
        pushWarn(
          `تم خصم ${Math.abs(standbyAdjustmentMinutes)} دقيقة بسبب تجاوز Home Standby للعتبة (${threshold} د) بنسبة ${Math.round(reductionPct * 100)}%.`,
          `Deducted ${Math.abs(standbyAdjustmentMinutes)} min: Home Standby exceeded ${threshold}m threshold (${Math.round(reductionPct * 100)}%).`
        );
      } else if (profile === "FAA") {
        pushWarn(
          `تحت FAA Part 117: Home Standby (${sbDuration} د) يُصنّف كـ Short-Call Reserve عند وجود إخطار استدعاء؛ تحقق من نافذة RAP.`,
          `Under FAA Part 117: Home Standby (${sbDuration}m) maps to Short-Call Reserve; verify RAP window.`
        );
      }
    }
  }

  // 2) حساب تأثير Split Duty
  let splitDutyExtensionMinutes = 0;
  if (input.splitDuty && input.splitDuty.breakMinutes > 0) {
    const {
      breakMinutes,
      hasAccommodation,
      nonCreditableMinutes = 0,
    } = input.splitDuty;
    const minBreak =
      profile === "CUSTOM" && ov.splitDutyMinBreakMin != null
        ? Number(ov.splitDutyMinBreakMin)
        : 3 * 60;
    const accommThreshold =
      profile === "CUSTOM" && ov.splitDutyAccommThresholdMin != null
        ? Number(ov.splitDutyAccommThresholdMin)
        : 6 * 60;
    const creditPct =
      profile === "CUSTOM" && ov.splitDutyCreditPct != null
        ? Math.max(0, Math.min(100, Number(ov.splitDutyCreditPct))) / 100
        : 0.5;
    const maxExtMin =
      profile === "CUSTOM" && ov.splitDutyMaxExtensionMin != null
        ? Math.max(0, Number(ov.splitDutyMaxExtensionMin))
        : 2 * 60;

    const creditableBreak = Math.max(0, breakMinutes - nonCreditableMinutes);
    if (profile === "FAA") {
      pushWarn(
        "تحت FAA Part 117: لا يُسمح بتمديد Split Duty العادي إلا ضمن برنامج FRMS أو Augmented Crew.",
        "Under FAA Part 117: Split Duty extension is only permitted under approved FRMS / Split-Duty Rest."
      );
    } else if (creditableBreak < minBreak) {
      pushWarn(
        `مدة التوقف المؤهل (${creditableBreak} د) أقل من الحد الأدنى (${minBreak} د)؛ لا يُمنح تمديد Split Duty.`,
        `Creditable break (${creditableBreak}m) is below minimum (${minBreak}m); no Split Duty extension granted.`
      );
    } else {
      if (creditableBreak >= accommThreshold && !hasAccommodation) {
        pushWarn(
          `التوقف ${Math.round(accommThreshold / 60)} ساعات أو أكثر يتطلب توفير سكن/إقامة مناسبة (Accommodation).`,
          `Break of ${Math.round(accommThreshold / 60)}h+ requires suitable accommodation.`
        );
      }
      splitDutyExtensionMinutes = Math.min(
        maxExtMin,
        Math.floor(creditableBreak * creditPct)
      );
    }
  }

  // 3) التمديد المخطط (إن وُجد)
  const plannedCap =
    profile === "CUSTOM" && ov.plannedExtensionMaxMin != null
      ? Math.max(0, Number(ov.plannedExtensionMaxMin))
      : profile === "FAA"
      ? 0
      : 60;
  const rawPlanned = Math.max(0, Number(input.plannedExtensionMinutes ?? 0));
  const plannedExtensionMinutes = Math.min(plannedCap, rawPlanned);

  if (profile === "FAA" && rawPlanned > 0) {
    pushWarn(
      "تحت FAA Part 117: لا يُطبق التمديد المخطط المسبق (Planned Extension) — فقط ظروف غير متوقعة تصل إلى +2h.",
      "Under FAA Part 117: Planned Extension does not apply — unforeseen operational extensions only (up to +2h)."
    );
  }
  if (plannedExtensionMinutes > 0 && splitDutyExtensionMinutes > 0) {
    pushWarn(
      "تم الجمع بين Planned Extension وSplit Duty؛ تأكد من سماحية ذلك في OM-A.",
      "Both Planned Extension and Split Duty applied; verify allowance in OM-A."
    );
  }

  // 4) التجميع وتطبيق السقف الأقصى المطلق
  const rawTotal =
    baseMaxFdpMinutes +
    standbyAdjustmentMinutes +
    splitDutyExtensionMinutes +
    plannedExtensionMinutes;
  const effectiveMaxFdpMinutes = Math.max(
    0,
    Math.min(absoluteMaxFdpMinutes, rawTotal)
  );

  if (rawTotal > absoluteMaxFdpMinutes) {
    pushWarn(
      `تم تقييد FDP بالسقف الأقصى المسموح (${absoluteMaxFdpMinutes} دقيقة).`,
      `FDP capped at absolute maximum limit (${absoluteMaxFdpMinutes} min).`
    );
  }

  return {
    profile,
    baseMaxFdpMinutes,
    standbyAdjustmentMinutes,
    splitDutyExtensionMinutes,
    plannedExtensionMinutes,
    effectiveMaxFdpMinutes,
    fdpStartOffsetMinutes,
    warnings,
    warningsEn,
  };
}

/**
 * مقارنة فورية لنفس المدخلات عبر المعايير الثلاثة: EASA / FAA / CUSTOM
 */
export function compareFdpAcrossProfiles(
  baseInput: Omit<FtlCalculationInput, "profile" | "customOverrides">,
  customOverrides?: FtlProfileOverrides
): Record<"EASA" | "FAA" | "CUSTOM", FtlCalculationResult> {
  return {
    EASA: calculateMaxFdp({ ...baseInput, profile: "EASA" }),
    FAA: calculateMaxFdp({ ...baseInput, profile: "FAA" }),
    CUSTOM: calculateMaxFdp({
      ...baseInput,
      profile: "CUSTOM",
      customOverrides,
    }),
  };
}
