/* ═══════════════════════════════════════════════════════════
 * MULTI-SECTOR FTL ENGINE (EASA / FAA / ICAO / CUSTOM)
 * Computes daily & cumulative duty periods across ALL sectors
 * (main flights + legs + manual pilot FTL logs & prior baselines).
 * Highlights ANY exceeded maximum or unmet minimum rest.
 * ═══════════════════════════════════════════════════════════ */
import { calcFdpLimit } from "../config/constants";
import {
  getActiveFtlConfig,
  getCrewFtlManualData,
  normalizeFtlConfig,
  FTL_REGULATION_PRESETS,
} from "./ftlConfig";
import { calculateMaxFdp } from "./ftlCalculator";
import { readSheetCache } from "../api";

export function fmtMinutesToHM(min) {
  if (min == null || isNaN(min)) return "0h 00m";
  const m = Math.max(0, Math.round(min));
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return `${h}h ${String(rem).padStart(2, "0")}m`;
}

export function fmtEobtZ(dateObj) {
  if (!dateObj || isNaN(dateObj.getTime())) return "—";
  const months = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];
  const m = months[dateObj.getUTCMonth()];
  const d = dateObj.getUTCDate();
  let suffix = "th";
  if (d === 1 || d === 21 || d === 31) suffix = "st";
  else if (d === 2 || d === 22) suffix = "nd";
  else if (d === 3 || d === 23) suffix = "rd";

  const hh = String(dateObj.getUTCHours()).padStart(2, "0");
  const mm = String(dateObj.getUTCMinutes()).padStart(2, "0");

  return `${m} ${d}${suffix}, ${hh}:${mm} Z`;
}

export function parseDateOrTime(timeStr, baseDateStr) {
  if (!timeStr) return null;
  const s = String(timeStr).trim();
  if (s.includes("T")) {
    const d = new Date(s);
    return isNaN(d.getTime()) ? null : d;
  }
  const match = s.match(/(\d{1,2}):(\d{2})/);
  if (!match) return null;
  const base = baseDateStr
    ? String(baseDateStr).slice(0, 10)
    : new Date().toISOString().slice(0, 10);
  const iso = `${base}T${String(match[1]).padStart(2, "0")}:${match[2]}:00.000Z`;
  const d = new Date(iso);
  return isNaN(d.getTime()) ? null : d;
}

function resolveCrewMember(crewId, options = {}) {
  if (options?.crewMember && String(options.crewMember.id) === String(crewId)) {
    return options.crewMember;
  }
  if (Array.isArray(options?.crewList)) {
    const found = options.crewList.find((c) => String(c?.id) === String(crewId));
    if (found) return found;
  }
  try {
    const cached = readSheetCache?.("Crew");
    if (Array.isArray(cached)) {
      const found = cached.find((c) => String(c?.id) === String(crewId));
      if (found) return found;
    }
  } catch {}
  return null;
}

/**
 * Extract ALL sectors operated by crewId on targetDate across flights & legs
 */
export function extractCrewDailySectors(
  crewId,
  targetDate,
  allFlights = [],
  ftlConfigOverride = null
) {
  if (!crewId || !targetDate || !Array.isArray(allFlights)) return [];
  const cfg = ftlConfigOverride || getActiveFtlConfig();
  const repOnOffsetMin = Number(cfg.reportOnBeforeMin ?? 60);
  const repOffOffsetMin = Number(cfg.reportOffAfterMin ?? 30);

  const targetDateStr = String(targetDate).slice(0, 10);
  const sectors = [];

  const cockpitRoles = [
    "cpt", "captain", "fo", "firstofficer", "ins", "tri", "sp",
    "safetypilot", "utr", "eng1", "eng2", "engineer",
  ];
  const cabinRoles = ["fa1", "fa2", "fa3", "fa4", "ifa", "flightattendant"];

  const getCounts = (slots = []) => {
    let cockpit = 0;
    let cabin = 0;
    slots.forEach((s) => {
      if (!s || !s.crewId) return;
      const pos = String(s.position || "").toLowerCase();
      if (cockpitRoles.includes(pos)) cockpit++;
      else if (cabinRoles.includes(pos)) cabin++;
    });
    return { cockpit: Math.max(1, cockpit), cabin: Math.max(0, cabin) };
  };

  allFlights.forEach((f) => {
    if (!f) return;
    const fStd = f.actual?.std || f.std;
    const fSta = f.actual?.sta || f.sta;
    const fDate = f.date || (fStd ? String(fStd).slice(0, 10) : "");

    const isAssignedMain = (f.crewSlots || []).some(
      (s) => String(s?.crewId) === String(crewId)
    );
    const mainCounts = getCounts(f.crewSlots || []);

    if (isAssignedMain && fDate === targetDateStr) {
      const dStd = parseDateOrTime(fStd, targetDateStr);
      let dSta = parseDateOrTime(fSta, targetDateStr);
      if (dStd && dSta && dSta.getTime() < dStd.getTime()) {
        dSta = new Date(dSta.getTime() + 86400000);
      }
      const blockMin =
        dStd && dSta
          ? Math.max(15, Math.round((dSta.getTime() - dStd.getTime()) / 60000))
          : 60;

      sectors.push({
        id: `${f.id}_main`,
        flightId: f.id,
        isLeg: false,
        legIdx: -1,
        flightNo: f.flightNo || "FLT",
        acft: f.acft || "—",
        dep: f.dep || "DEP",
        arr: f.arr || "ARR",
        std: fStd,
        sta: fSta,
        stdDate: dStd,
        staDate: dSta,
        blockMin,
        cockpitCount: mainCounts.cockpit,
        cabinCount: mainCounts.cabin,
        flightNature: f.flightNature || "PAX",
        pax: f.pax,
        acftStatus: f.acftStatus || "IN_SERVICE",
      });
    }

    if (Array.isArray(f.legs) && f.legs.length > 0) {
      f.legs.forEach((leg, lIdx) => {
        if (!leg) return;
        const lSlots = Array.isArray(leg.crewSlots) ? leg.crewSlots : f.crewSlots;
        const isAssignedLeg = (lSlots || []).some(
          (s) => String(s?.crewId) === String(crewId)
        );
        const lStd = leg.std;
        const lSta = leg.sta;
        const lDate = leg.date || fDate || (lStd ? String(lStd).slice(0, 10) : "");

        if (isAssignedLeg && lDate === targetDateStr) {
          const legCounts = getCounts(lSlots || []);
          const dStd = parseDateOrTime(lStd, targetDateStr);
          let dSta = parseDateOrTime(lSta, targetDateStr);
          if (dStd && dSta && dSta.getTime() < dStd.getTime()) {
            dSta = new Date(dSta.getTime() + 86400000);
          }
          const blockMin =
            dStd && dSta
              ? Math.max(15, Math.round((dSta.getTime() - dStd.getTime()) / 60000))
              : 60;

          sectors.push({
            id: `${f.id}_leg_${lIdx}`,
            flightId: f.id,
            isLeg: true,
            legIdx: lIdx,
            flightNo: leg.flightNo || f.flightNo || "FLT",
            acft: leg.acft || f.acft || "—",
            dep: leg.dep || "DEP",
            arr: leg.arr || "ARR",
            std: lStd,
            sta: lSta,
            stdDate: dStd,
            staDate: dSta,
            blockMin,
            cockpitCount: legCounts.cockpit,
            cabinCount: legCounts.cabin,
            flightNature: leg.flightNature || f.flightNature || "PAX",
            pax: leg.pax !== undefined ? leg.pax : f.pax,
            acftStatus: leg.acftStatus || f.acftStatus || "IN_SERVICE",
          });
        }
      });
    }
  });

  sectors.sort((a, b) => {
    const tA = a.stdDate ? a.stdDate.getTime() : 0;
    const tB = b.stdDate ? b.stdDate.getTime() : 0;
    return tA - tB;
  });

  for (let i = 0; i < sectors.length; i++) {
    const sec = sectors[i];
    if (sec.stdDate) {
      const repOn = new Date(sec.stdDate.getTime() - repOnOffsetMin * 60000);
      sec.reportOnDate = repOn;
      sec.reportOnHhmm = `${String(repOn.getUTCHours()).padStart(2, "0")}:${String(repOn.getUTCMinutes()).padStart(2, "0")}z`;
    } else {
      sec.reportOnHhmm = "—";
    }

    if (sec.staDate) {
      const repOff = new Date(sec.staDate.getTime() + repOffOffsetMin * 60000);
      sec.reportOffDate = repOff;
      sec.reportOffHhmm = `${String(repOff.getUTCHours()).padStart(2, "0")}:${String(repOff.getUTCMinutes()).padStart(2, "0")}z`;
    } else {
      sec.reportOffHhmm = "—";
    }

    if (i < sectors.length - 1) {
      const nextSec = sectors[i + 1];
      if (sec.staDate && nextSec.stdDate) {
        const gapMin = Math.round(
          (nextSec.stdDate.getTime() - sec.staDate.getTime()) / 60000
        );
        sec.turnaroundMin = gapMin;
        sec.hasBreak = gapMin >= 20;
      }
    }
  }

  return sectors;
}

/**
 * Collect all duty/block events by date for cumulative & rest calculations
 */
function collectAllCrewDayEntries(crewId, allFlights = [], manualData, cfg) {
  const repOnOffsetMin = Number(cfg.reportOnBeforeMin ?? 60);
  const repOffOffsetMin = Number(cfg.reportOffAfterMin ?? 30);
  const map = new Map();

  const ensureDay = (dateKey) => {
    if (!map.has(dateKey)) {
      map.set(dateKey, {
        date: dateKey,
        sectors: [],
        manualDutyMin: 0,
        manualBlockMin: 0,
        manualSectors: 0,
      });
    }
    return map.get(dateKey);
  };

  (allFlights || []).forEach((f) => {
    if (!f) return;
    const fStd = f.actual?.std || f.std;
    const fSta = f.actual?.sta || f.sta;
    const fDate = String(f.date || (fStd ? fStd.slice(0, 10) : "")).slice(0, 10);

    const addSectorIfAssigned = (slots, std, sta, dateKey) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return;
      if (!(slots || []).some((s) => String(s?.crewId) === String(crewId))) return;
      const dStd = parseDateOrTime(std, dateKey);
      let dSta = parseDateOrTime(sta, dateKey);
      if (dStd && dSta && dSta.getTime() < dStd.getTime()) {
        dSta = new Date(dSta.getTime() + 86400000);
      }
      const blockMin =
        dStd && dSta
          ? Math.max(15, Math.round((dSta.getTime() - dStd.getTime()) / 60000))
          : 60;
      ensureDay(dateKey).sectors.push({ dStd, dSta, blockMin });
    };

    addSectorIfAssigned(f.crewSlots, fStd, fSta, fDate);
    if (Array.isArray(f.legs)) {
      f.legs.forEach((leg) => {
        if (!leg) return;
        const lSlots = Array.isArray(leg.crewSlots) ? leg.crewSlots : f.crewSlots;
        const lDate = String(leg.date || fDate || (leg.std ? leg.std.slice(0, 10) : "")).slice(0, 10);
        addSectorIfAssigned(lSlots, leg.std || fStd, leg.sta || fSta, lDate);
      });
    }
  });

  (manualData?.manualLogs || []).forEach((log) => {
    const dKey = String(log?.date || "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dKey)) return;
    const entry = ensureDay(dKey);
    const bMin = Math.max(0, Number(log.blockMin) || 0);
    const dMin = Math.max(bMin, Number(log.dutyMin) || 0);
    entry.manualBlockMin += bMin;
    entry.manualDutyMin += dMin;
    entry.manualSectors += Math.max(0, Number(log.sectors) || (bMin > 0 ? 1 : 0));
  });

  const dayList = [];
  map.forEach((v, dateKey) => {
    let totalBlockMin = v.manualBlockMin;
    let dutyStart = null;
    let dutyEnd = null;
    let spanDutyMin = 0;

    if (v.sectors.length > 0) {
      v.sectors.sort((a, b) => (a.dStd?.getTime() || 0) - (b.dStd?.getTime() || 0));
      v.sectors.forEach((s) => {
        totalBlockMin += s.blockMin;
      });
      const firstStd = v.sectors[0].dStd || new Date(`${dateKey}T08:00:00Z`);
      const lastSta =
        v.sectors[v.sectors.length - 1].dSta ||
        new Date(firstStd.getTime() + totalBlockMin * 60000);
      dutyStart = new Date(firstStd.getTime() - repOnOffsetMin * 60000);
      dutyEnd = new Date(lastSta.getTime() + repOffOffsetMin * 60000);
      spanDutyMin = Math.max(
        totalBlockMin + repOnOffsetMin + repOffOffsetMin,
        Math.round((dutyEnd.getTime() - dutyStart.getTime()) / 60000)
      );
    }
    const dutyMin = spanDutyMin + v.manualDutyMin;
    dayList.push({
      date: dateKey,
      blockMin: totalBlockMin,
      dutyMin,
      sectorsCount: v.sectors.length + v.manualSectors,
      dutyStart,
      dutyEnd,
    });
  });

  dayList.sort((a, b) => a.date.localeCompare(b.date));
  return dayList;
}

/**
 * Full FTL Calculation Summary for any pilot (with or without flights on targetDate)
 */
export function getCrewCumulativeSummary(
  crewId,
  targetDate,
  allFlights = [],
  options = {}
) {
  if (!crewId || !targetDate) return null;
  const targetDateStr = String(targetDate).slice(0, 10);
  const baseCfg = getActiveFtlConfig(options.settings);
  const overrideStd = options.standardOverride
    ? String(options.standardOverride).toUpperCase()
    : "";
  const cfg =
    overrideStd && ["EASA", "FAA", "ICAO", "CUSTOM"].includes(overrideStd)
      ? overrideStd === "CUSTOM"
        ? normalizeFtlConfig({
            ...baseCfg,
            standard: "CUSTOM",
          })
        : normalizeFtlConfig({
            ...(FTL_REGULATION_PRESETS[overrideStd] || FTL_REGULATION_PRESETS.EASA),
            standard: overrideStd,
            acclimatisationOffset: baseCfg.acclimatisationOffset,
          })
      : baseCfg;
  const crewMember = resolveCrewMember(crewId, options);
  const manualData = getCrewFtlManualData(crewMember);

  const repOnOffsetMin = Number(cfg.reportOnBeforeMin ?? 60);
  const repOffOffsetMin = Number(cfg.reportOffAfterMin ?? 30);

  const sectors = extractCrewDailySectors(crewId, targetDateStr, allFlights, cfg);
  const manualTodayLogs = manualData.manualLogs.filter(
    (l) => String(l?.date || "").slice(0, 10) === targetDateStr
  );

  const dayEntries = collectAllCrewDayEntries(crewId, allFlights, manualData, cfg);
  const todayEntry = dayEntries.find((d) => d.date === targetDateStr) || null;

  let totalBlockMin = 0;
  sectors.forEach((s) => {
    totalBlockMin += s.blockMin;
  });
  manualTodayLogs.forEach((l) => {
    totalBlockMin += Math.max(0, Number(l.blockMin) || 0);
  });

  const sectorsCount =
    sectors.length +
    manualTodayLogs.reduce(
      (acc, l) => acc + Math.max(0, Number(l.sectors) || (Number(l.blockMin) > 0 ? 1 : 0)),
      0
    );

  const firstStdDate = sectors[0]?.stdDate || new Date(`${targetDateStr}T08:00:00Z`);
  const lastStaDate =
    sectors[sectors.length - 1]?.staDate ||
    new Date(firstStdDate.getTime() + totalBlockMin * 60000);

  const dutyStart = new Date(firstStdDate.getTime() - repOnOffsetMin * 60000);
  const dutyEnd = new Date(lastStaDate.getTime() + repOffOffsetMin * 60000);

  let dutyMin = 0;
  let fdpMin = 0;
  if (sectors.length > 0) {
    dutyMin = Math.max(
      totalBlockMin + repOnOffsetMin + repOffOffsetMin,
      Math.round((dutyEnd.getTime() - dutyStart.getTime()) / 60000)
    );
    fdpMin = Math.max(
      totalBlockMin + repOnOffsetMin,
      Math.round((lastStaDate.getTime() - dutyStart.getTime()) / 60000)
    );
  }
  manualTodayLogs.forEach((l) => {
    const lBlock = Math.max(0, Number(l.blockMin) || 0);
    const lDuty = Math.max(lBlock, Number(l.dutyMin) || 0);
    const lFdp = Number(l.fdpMin) > 0 ? Number(l.fdpMin) : lDuty;
    dutyMin += lDuty;
    fdpMin += lFdp;
  });

  const legacyFdpLimit = calcFdpLimit(
    dutyStart.toISOString(),
    Math.max(1, sectorsCount),
    false,
    cfg
  );

  // Convert report-on UTC time into reference local minutes (0..1439) using acclimatisation offset
  const acclimStr = String(manualData.acclimatisationOffset || cfg.acclimatisationOffset || "+00:00");
  const acclimMatch = acclimStr.match(/^([+-]?)(\d{1,2}):?(\d{2})?$/);
  const acclimOffsetMin = acclimMatch
    ? (acclimMatch[1] === "-" ? -1 : 1) *
      (Number(acclimMatch[2] || 0) * 60 + Number(acclimMatch[3] || 0))
    : 0;
  const reportTimeMinutes =
    ((dutyStart.getUTCHours() * 60 + dutyStart.getUTCMinutes() + acclimOffsetMin) % 1440 + 1440) %
    1440;

  // Detect longest ground break between sectors on this day for optional Split Duty info
  let longestSectorBreakMin = 0;
  for (let i = 0; i < sectors.length - 1; i++) {
    const gap = Number(sectors[i]?.turnaroundMin || 0);
    if (gap > longestSectorBreakMin) longestSectorBreakMin = gap;
  }

  const effectiveStandbyType =
    options.standby?.type || manualData.standbyType || "NONE";
  const effectiveStandbyDur =
    options.standby?.durationMinutes ?? manualData.standbyDurationMin ?? 0;

  const effectiveSplitBreak =
    options.splitDuty?.breakMinutes ??
    (manualData.splitBreakMin > 0
      ? manualData.splitBreakMin
      : 0);

  const effectivePlannedExt =
    options.plannedExtensionMinutes ?? manualData.plannedExtensionMin ?? 0;

  const effectiveAcclimatised =
    options.acclimatised ?? manualData.acclimatised ?? true;

  const advFdp = calculateMaxFdp({
    reportTimeMinutes,
    sectors: Math.max(1, sectorsCount),
    acclimatised: effectiveAcclimatised,
    plannedExtensionMinutes: effectivePlannedExt,
    standby:
      effectiveStandbyType !== "NONE" && effectiveStandbyDur > 0
        ? {
            type: effectiveStandbyType,
            durationMinutes: effectiveStandbyDur,
            homeReductionThresholdMinutes: cfg.homeStandbyThresholdMin,
          }
        : undefined,
    splitDuty:
      effectiveSplitBreak > 0
        ? {
            breakMinutes: effectiveSplitBreak,
            hasAccommodation:
              options.splitDuty?.hasAccommodation ?? manualData.splitHasAccommodation ?? false,
            nonCreditableMinutes:
              options.splitDuty?.nonCreditableMinutes ?? manualData.splitNonCreditableMin ?? 0,
          }
        : undefined,
    absoluteMaxFdpMinutes: (Number(cfg.absoluteMaxFdpHours) || 16) * 60,
    profile: ["EASA", "FAA", "ICAO", "CUSTOM"].includes(cfg.standard) ? cfg.standard : "EASA",
    customOverrides: cfg,
  });

  const hasAdvancedAdjustment =
    effectiveStandbyType !== "NONE" ||
    effectiveSplitBreak > 0 ||
    effectivePlannedExt > 0 ||
    !effectiveAcclimatised ||
    cfg.standard === "FAA" ||
    cfg.standard === "CUSTOM";

  const finalMaxFdpMin = hasAdvancedAdjustment
    ? advFdp.effectiveMaxFdpMinutes
    : Math.min(legacyFdpLimit.maxMin, advFdp.effectiveMaxFdpMinutes || legacyFdpLimit.maxMin);

  const fdpLimit = {
    ...legacyFdpLimit,
    maxMin: finalMaxFdpMin,
    label: fmtMinutesToHM(finalMaxFdpMin),
  };

  const maxDailyDutyMin = (Number(cfg.maxDailyDutyHours) || 14) * 60;
  const fdpOk = fdpMin <= fdpLimit.maxMin;
  const dailyDutyOk = dutyMin <= maxDailyDutyMin;

  // Rest before duty
  let restBeforeMin = null;
  if (manualData.manualRestBeforeMin !== null) {
    restBeforeMin = manualData.manualRestBeforeMin;
  } else {
    const prevDays = dayEntries.filter((d) => d.date < targetDateStr && d.dutyEnd);
    if (prevDays.length > 0) {
      const prev = prevDays[prevDays.length - 1];
      const refStart = sectors.length > 0 ? dutyStart : new Date(`${targetDateStr}T08:00:00Z`);
      const gap = Math.round((refStart.getTime() - prev.dutyEnd.getTime()) / 60000);
      if (gap >= 0) restBeforeMin = gap;
    }
  }
  const minRestBeforeMin = (Number(cfg.minRestBeforeHours) || 12) * 60;
  const restBeforeOk = restBeforeMin === null || restBeforeMin >= minRestBeforeMin;

  // Rest after duty
  let restAfterMin = null;
  if (manualData.manualRestAfterMin !== null) {
    restAfterMin = manualData.manualRestAfterMin;
  } else {
    const nextDays = dayEntries.filter((d) => d.date > targetDateStr && d.dutyStart);
    if (nextDays.length > 0) {
      const next = nextDays[0];
      const refEnd = sectors.length > 0 ? dutyEnd : new Date(`${targetDateStr}T17:00:00Z`);
      const gap = Math.round((next.dutyStart.getTime() - refEnd.getTime()) / 60000);
      if (gap >= 0) restAfterMin = gap;
    }
  }
  const minRestAfterMin = (Number(cfg.minRestAfterHours) || 12) * 60;
  const restAfterOk = restAfterMin === null || restAfterMin >= minRestAfterMin;

  // Next EOBT & Next EOBT with compensation
  let nextEobtStr = "—";
  let nextEobtCompStr = "—";
  if (sectors.length > 0 || dutyMin > 0) {
    const requiredRestMin = Math.max(minRestAfterMin, dutyMin);
    const nextEobtDate = new Date(
      dutyEnd.getTime() + requiredRestMin * 60000 + repOnOffsetMin * 60000
    );
    nextEobtStr = fmtEobtZ(nextEobtDate);

    const compThresholdMin = (Number(cfg.compensationThresholdHours) || 13) * 60;
    if (fdpMin > compThresholdMin) {
      const extraCompMin = Math.round(
        (fdpMin - compThresholdMin) * ((Number(cfg.compensationFactorPct) || 50) / 100)
      );
      if (extraCompMin > 0) {
        const compDate = new Date(nextEobtDate.getTime() + extraCompMin * 60000);
        nextEobtCompStr = fmtEobtZ(compDate);
      }
    }
  }

  // Real rolling cumulative sums ending targetDateStr
  const refMs = new Date(`${targetDateStr}T00:00:00Z`).getTime();
  const dateNDaysAgo = (days) =>
    new Date(refMs - Math.max(0, days - 1) * 86400000).toISOString().slice(0, 10);
  const yearStart = `${targetDateStr.slice(0, 4)}-01-01`;

  const sumRange = (startStr) =>
    dayEntries
      .filter((d) => d.date >= startStr && d.date <= targetDateStr)
      .reduce(
        (acc, d) => {
          acc.dutyMin += d.dutyMin;
          acc.blockMin += d.blockMin;
          acc.activeDays += d.dutyMin > 0 || d.blockMin > 0 || d.sectorsCount > 0 ? 1 : 0;
          return acc;
        },
        { dutyMin: 0, blockMin: 0, activeDays: 0 }
      );

  const r7 = sumRange(dateNDaysAgo(7));
  const r14 = sumRange(dateNDaysAgo(14));
  const r28 = sumRange(dateNDaysAgo(28));
  const rYear = sumRange(yearStart);
  const r12m = sumRange(dateNDaysAgo(365));

  const cum7DutyMin = r7.dutyMin + manualData.priorDuty7dMin;
  const cum14DutyMin = r14.dutyMin + manualData.priorDuty14dMin;
  const cum28DutyMin = r28.dutyMin + manualData.priorDuty28dMin;
  const cum28BlockMin = r28.blockMin + manualData.priorBlock28dMin;
  const cumYearBlockMin = rYear.blockMin + manualData.priorBlockYearMin;
  const cum12mBlockMin = r12m.blockMin + manualData.priorBlock12mMin;

  const limDuty7dMin = (Number(cfg.cumDuty7dHours) || 60) * 60;
  const limDuty14dMin = (Number(cfg.cumDuty14dHours) || 110) * 60;
  const limDuty28dMin = (Number(cfg.cumDuty28dHours) || 190) * 60;
  const limBlock28dMin = (Number(cfg.cumBlock28dHours) || 100) * 60;
  const limBlockYrMin = (Number(cfg.cumBlockYearHours) || 900) * 60;
  const limBlock12mMin = (Number(cfg.cumBlock12MonthsHours) || 1000) * 60;

  // Days off in 7 days
  const daysOff7d =
    manualData.manualDaysOff7d !== null
      ? manualData.manualDaysOff7d
      : Math.max(0, 7 - r7.activeDays);
  const minDaysOff = Number(cfg.minDaysOffIn7Days ?? 1);
  const daysOffOk = daysOff7d >= minDaysOff;

  // Recovery rest (max interval between weekly recovery rest)
  const recoveryMaxMin = (Number(cfg.recoveryRestMaxHours) || 168) * 60;
  let recoveryRestMin = dutyMin;
  if (manualData.manualRecoveryRestMin !== null) {
    recoveryRestMin = manualData.manualRecoveryRestMin;
  } else if (dayEntries.length > 0) {
    // Accumulate span since last gap >= 36h
    const priorEntries = dayEntries.filter((d) => d.date <= targetDateStr && d.dutyEnd);
    let blockStart = priorEntries[0]?.dutyStart || dutyStart;
    for (let i = 1; i < priorEntries.length; i++) {
      const prevEnd = priorEntries[i - 1].dutyEnd;
      const curStart = priorEntries[i].dutyStart;
      if (prevEnd && curStart && (curStart.getTime() - prevEnd.getTime()) >= 36 * 3600000) {
        blockStart = curStart;
      }
    }
    const latestEnd = priorEntries[priorEntries.length - 1]?.dutyEnd || dutyEnd;
    if (blockStart && latestEnd && latestEnd > blockStart) {
      recoveryRestMin = Math.max(
        dutyMin,
        Math.round((latestEnd.getTime() - blockStart.getTime()) / 60000)
      );
    }
  }
  const recoveryOk = recoveryRestMin <= recoveryMaxMin;

  const d7DutyOk = cum7DutyMin <= limDuty7dMin;
  const d14DutyOk = cum14DutyMin <= limDuty14dMin;
  const d28DutyOk = cum28DutyMin <= limDuty28dMin;
  const d28BlockOk = cum28BlockMin <= limBlock28dMin;
  const yearBlockOk = cumYearBlockMin <= limBlockYrMin;
  const m12BlockOk = cum12mBlockMin <= limBlock12mMin;

  const violations = [];
  if (!restBeforeOk) violations.push(`Rest before < ${cfg.minRestBeforeHours}h`);
  if (!fdpOk) violations.push(`FDP > ${fdpLimit.label}`);
  if (!dailyDutyOk) violations.push(`Duty > ${cfg.maxDailyDutyHours}h`);
  if (!restAfterOk) violations.push(`Rest after < ${cfg.minRestAfterHours}h`);
  if (!d7DutyOk) violations.push(`Duty 7d > ${cfg.cumDuty7dHours}h`);
  if (!d14DutyOk) violations.push(`Duty 14d > ${cfg.cumDuty14dHours}h`);
  if (!d28DutyOk) violations.push(`Duty 28d > ${cfg.cumDuty28dHours}h`);
  if (!d28BlockOk) violations.push(`Block 28d > ${cfg.cumBlock28dHours}h`);
  if (!yearBlockOk) violations.push(`Block Year > ${cfg.cumBlockYearHours}h`);
  if (!m12BlockOk) violations.push(`Block 12M > ${cfg.cumBlock12MonthsHours}h`);
  if (!daysOffOk) violations.push(`Days off 7d < ${minDaysOff}`);
  if (!recoveryOk) violations.push(`Recovery rest > ${cfg.recoveryRestMaxHours}h`);

  const hasAnyViolation = violations.length > 0;
  const isExceeded = !fdpOk || hasAnyViolation;

  return {
    targetDate: targetDateStr,
    standard: cfg.standard,
    hasActivityOnDate: sectors.length > 0 || manualTodayLogs.length > 0 || Boolean(todayEntry),
    sectors,
    sectorsCount,
    totalBlockMin,
    totalBlockStr: fmtMinutesToHM(totalBlockMin),
    fdpMin,
    fdpStr: fmtMinutesToHM(fdpMin),
    dutyMin,
    dutyStr: fmtMinutesToHM(dutyMin),
    maxFdpMin: fdpLimit.maxMin,
    maxFdpStr: fdpLimit.label,
    maxDailyDutyHours: cfg.maxDailyDutyHours,
    fdpOk,
    dailyDutyOk,
    isExceeded,
    hasAnyViolation,
    violations,
    pct: fdpLimit.maxMin > 0 ? Math.round((fdpMin / fdpLimit.maxMin) * 100) : 0,

    fdpBreakdown: {
      ...advFdp,
      longestSectorBreakMin,
      standbyType: effectiveStandbyType,
      standbyDurationMin: effectiveStandbyDur,
      splitBreakMinutes: effectiveSplitBreak,
      acclimatised: effectiveAcclimatised,
      hasAdvancedAdjustment:
        advFdp.standbyAdjustmentMinutes !== 0 ||
        advFdp.splitDutyExtensionMinutes !== 0 ||
        advFdp.plannedExtensionMinutes !== 0 ||
        advFdp.warnings.length > 0,
    },

    minRestBeforeHours: cfg.minRestBeforeHours,
    minRestAfterHours: cfg.minRestAfterHours,
    restBeforeMin,
    restBeforeStr: restBeforeMin === null ? "∞" : fmtMinutesToHM(restBeforeMin),
    restBeforeOk,

    restAfterMin,
    restAfterStr: restAfterMin === null ? "∞" : fmtMinutesToHM(restAfterMin),
    restAfterOk,

    nextEobtStr,
    nextEobtCompStr,
    acclimatisation: manualData.acclimatisationOffset || cfg.acclimatisationOffset || "+02:00",

    cumulativeDuty: {
      d7: {
        limit: `max ${cfg.cumDuty7dHours}h`,
        limitHours: cfg.cumDuty7dHours,
        actual: fmtMinutesToHM(cum7DutyMin),
        actualMin: cum7DutyMin,
        ok: d7DutyOk,
      },
      d14: {
        limit: `max ${cfg.cumDuty14dHours}h`,
        limitHours: cfg.cumDuty14dHours,
        actual: fmtMinutesToHM(cum14DutyMin),
        actualMin: cum14DutyMin,
        ok: d14DutyOk,
      },
      d28: {
        limit: `max ${cfg.cumDuty28dHours}h`,
        limitHours: cfg.cumDuty28dHours,
        actual: fmtMinutesToHM(cum28DutyMin),
        actualMin: cum28DutyMin,
        ok: d28DutyOk,
      },
    },
    cumulativeBlock: {
      d28: {
        limit: `max ${cfg.cumBlock28dHours}h`,
        limitHours: cfg.cumBlock28dHours,
        actual: fmtMinutesToHM(cum28BlockMin),
        actualMin: cum28BlockMin,
        ok: d28BlockOk,
      },
      year: {
        limit: `max ${cfg.cumBlockYearHours}h`,
        limitHours: cfg.cumBlockYearHours,
        actual: fmtMinutesToHM(cumYearBlockMin),
        actualMin: cumYearBlockMin,
        ok: yearBlockOk,
      },
      m12: {
        limit: `max ${cfg.cumBlock12MonthsHours}h`,
        limitHours: cfg.cumBlock12MonthsHours,
        actual: fmtMinutesToHM(cum12mBlockMin),
        actualMin: cum12mBlockMin,
        ok: m12BlockOk,
      },
    },
    cumulativeDaysOff: {
      d7: {
        limit: `min ${minDaysOff}`,
        minRequired: minDaysOff,
        actual: String(daysOff7d),
        actualNum: daysOff7d,
        ok: daysOffOk,
      },
    },
    recoveryRest: {
      limit: `max ${cfg.recoveryRestMaxHours}h`,
      limitHours: cfg.recoveryRestMaxHours,
      actual: fmtMinutesToHM(recoveryRestMin),
      actualMin: recoveryRestMin,
      ok: recoveryOk,
    },
  };
}

/**
 * Calculates complete multi-sector FTL statistics matching FTL Calculation Summary panel.
 * Returns null if the crew member has no sectors / manual duties on targetDate.
 */
export function getCrewDailyFtlDetailed(
  crewId,
  targetDate,
  allFlights = [],
  options = {}
) {
  const summary = getCrewCumulativeSummary(crewId, targetDate, allFlights, options);
  if (!summary || !summary.hasActivityOnDate) return null;
  return summary;
}

/**
 * Computes FTL summary metrics for an executed flight (for Reports -> FTL Executed Flights)
 */
export function getExecutedFlightFtlSummary(
  flight,
  { crewList = [], allFlights = [], settings = null } = {}
) {
  if (!flight) return null;
  const cfg = getActiveFtlConfig(settings);
  const fStd = flight.actual?.std || flight.std;
  const fSta = flight.actual?.sta || flight.sta;
  const fDate = String(flight.date || fStd || "").slice(0, 10);
  const dStd = parseDateOrTime(fStd, fDate);
  let dSta = parseDateOrTime(fSta, fDate);
  if (dStd && dSta && dSta.getTime() < dStd.getTime()) {
    dSta = new Date(dSta.getTime() + 86400000);
  }
  const blockMin =
    dStd && dSta
      ? Math.max(0, Math.round((dSta.getTime() - dStd.getTime()) / 60000))
      : 0;
  const repOn = Number(cfg.reportOnBeforeMin ?? 60);
  const repOff = Number(cfg.reportOffAfterMin ?? 30);
  const fdpMin = blockMin > 0 ? blockMin + repOn : 0;
  const dutyMin = blockMin > 0 ? blockMin + repOn + repOff : 0;
  const sectorsCount = 1 + (Array.isArray(flight.legs) ? flight.legs.length : 0);
  const fdpLimit = calcFdpLimit(
    dStd ? new Date(dStd.getTime() - repOn * 60000).toISOString() : fStd,
    sectorsCount,
    false,
    cfg
  );
  const fdpOk = fdpMin <= fdpLimit.maxMin;
  const dutyOk = dutyMin <= (Number(cfg.maxDailyDutyHours) || 14) * 60;

  const assignedCrewIds = Array.from(
    new Set((flight.crewSlots || []).map((s) => s?.crewId).filter(Boolean))
  );
  const crewDetails = assignedCrewIds
    .map((cid) => {
      const m = (crewList || []).find((c) => String(c.id) === String(cid));
      const summary = fDate
        ? getCrewCumulativeSummary(cid, fDate, allFlights, {
            crewMember: m,
            crewList,
            settings,
          })
        : null;
      return {
        crewId: cid,
        name: m?.fullName || String(cid),
        summary,
      };
    })
    .filter((x) => x.name);

  const anyCrewViolation = crewDetails.some((c) => c.summary?.hasAnyViolation);
  const isExceeded = !fdpOk || !dutyOk || anyCrewViolation;
  const violations = [];
  if (!fdpOk) violations.push(`FDP > ${fdpLimit.label}`);
  if (!dutyOk) violations.push(`Duty > ${cfg.maxDailyDutyHours}h`);
  crewDetails.forEach((c) => {
    if (c.summary?.violations?.length) {
      violations.push(`${c.name}: ${c.summary.violations.join(", ")}`);
    }
  });

  return {
    flightId: flight.id,
    flightNo: flight.flightNo || "—",
    date: fDate || "—",
    acft: flight.acft || "—",
    dep: flight.dep || "—",
    arr: flight.arr || "—",
    std: fStd || "—",
    sta: fSta || "—",
    standard: cfg.standard,
    blockMin,
    blockStr: fmtMinutesToHM(blockMin),
    fdpMin,
    fdpStr: fmtMinutesToHM(fdpMin),
    maxFdpMin: fdpLimit.maxMin,
    maxFdpStr: fdpLimit.label,
    fdpOk,
    dutyMin,
    dutyStr: fmtMinutesToHM(dutyMin),
    dutyOk,
    crewNames: crewDetails.map((c) => c.name).join(", ") || "—",
    crewDetails,
    isExceeded,
    violations,
  };
}
