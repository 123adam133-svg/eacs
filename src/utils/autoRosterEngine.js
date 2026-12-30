/* ═══════════════════════════════════════════════════════════
 * EASA ORO.FTL AUTOMATIC ROSTER DISTRIBUTION ENGINE
 * محرك التوزيع الأوتوماتيكي لطاقم الطيران وفق لوائح EASA ORO.FTL
 * ═══════════════════════════════════════════════════════════ */
import {
  EASA_LIMITS,
  calcEasaStandby,
  calcFdpLimit,
  calcFlightDuty,
  diffMinutes,
  isCrewQualifiedForAircraft,
  timeToMinutes,
} from "../config/constants";

/**
 * Generate inclusive array of ISO date strings (YYYY-MM-DD) from dateFrom to dateTo.
 */
export function buildDateRange(dateFrom, dateTo) {
  if (!dateFrom || !dateTo) return [];
  const start = new Date(dateFrom + "T00:00:00Z");
  const end = new Date(dateTo + "T00:00:00Z");
  if (isNaN(start.getTime()) || isNaN(end.getTime()) || start > end) return [];
  const out = [];
  const cur = new Date(start);
  let guard = 0;
  while (cur <= end && guard < 93) {
    out.push(cur.toISOString().slice(0, 10));
    cur.setUTCDate(cur.getUTCDate() + 1);
    guard += 1;
  }
  return out;
}

const shiftIsoDate = (dateIso, deltaDays) => {
  const d = new Date(dateIso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
};

const toUtcMs = (dateIso, hhmm = "00:00") => {
  if (!dateIso) return 0;
  const cleanTime = /^\d{1,2}:\d{2}/.test(String(hhmm || ""))
    ? String(hhmm).slice(0, 5).padStart(5, "0")
    : "00:00";
  const ms = new Date(`${dateIso}T${cleanTime}:00Z`).getTime();
  return Number.isFinite(ms) ? ms : 0;
};

const calcShiftEndMs = (dateIso, startTime = "08:00", endTime = "16:00") => {
  const sMin = timeToMinutes(startTime || "08:00");
  const eMin = timeToMinutes(endTime || "16:00");
  let endMs = toUtcMs(dateIso, endTime || "16:00");
  if (eMin <= sMin) {
    // Overnight duty finishes next UTC date
    endMs = toUtcMs(shiftIsoDate(dateIso, 1), endTime || "16:00");
  }
  return endMs;
};

const calcShiftDurationMin = (startTime = "08:00", endTime = "16:00") => {
  const sMin = timeToMinutes(startTime);
  const eMin = timeToMinutes(endTime);
  if (!startTime || !endTime) return 8 * 60;
  if (eMin > sMin) return eMin - sMin;
  if (eMin < sMin) return 24 * 60 - sMin + eMin;
  return 8 * 60;
};

const isWorkingType = (type) =>
  type === "FLIGHT" || type === "STANDBY" || type === "TRAINING";

const isLeaveCoveringDate = (lv, dateIso) => {
  if (!lv) return false;
  const status = String(lv.status || "approved").toLowerCase();
  if (status === "rejected" || status === "cancelled") return false;
  const start = String(lv.startDate || lv.fromDate || "").slice(0, 10);
  const end = String(lv.endDate || lv.toDate || start).slice(0, 10);
  if (!start) return false;
  return dateIso >= start && dateIso <= end;
};

const extractFlightCrewIds = (flight) => {
  const ids = new Set();
  if (Array.isArray(flight?.crewSlots)) {
    flight.crewSlots.forEach((s) => {
      if (s?.crewId) ids.add(String(s.crewId));
    });
  }
  return ids;
};

/**
 * Compute FTL compliant automatic roster distribution across date range.
 */
export function generateEasaAutoRoster({
  dateFrom,
  dateTo,
  crewList = [],
  existingRoster = [],
  existingFlights = [],
  existingStandby = [],
  existingLeave = [],
  activeGroupId = "",
  options = {},
}) {
  const dates = buildDateRange(dateFrom, dateTo);
  if (dates.length === 0 || !Array.isArray(crewList) || crewList.length === 0) {
    return {
      dates,
      entries: [],
      crewSummaries: [],
      stats: {
        totalCells: 0,
        toCreate: 0,
        toUpdate: 0,
        kept: 0,
        flightShifts: 0,
        standbyShifts: 0,
        offDays: 0,
        leaveDays: 0,
        violationsCount: 0,
      },
    };
  }

  const {
    overwriteExisting = false,
    minRestHours = 12,
    maxConsecutiveWorkDays = 5,
    minOffDaysPer7Days = 2,
    maxDuty7DaysHours = Math.round((EASA_LIMITS.DUTY_7D?.maxMin || 3600) / 60),
    maxDuty14DaysHours = Math.round((EASA_LIMITS.DUTY_14D?.maxMin || 6600) / 60),
    maxDuty28DaysHours = Math.round((EASA_LIMITS.DUTY_28D?.maxMin || 11400) / 60),
    maxFlight28DaysHours = Math.round((EASA_LIMITS.FLIGHT_28D?.maxMin || 6000) / 60),
    dailyStandbyTarget = 1,
    standbyStartTime = "06:00",
    standbyEndTime = "14:00",
    defaultDutyStartTime = "08:00",
    defaultDutyEndTime = "16:00",
    distributionStrategy = "flights_standby_rest", // "flights_standby_rest" | "rotation_5_2" | "flights_and_off_only"
    balanceMode = "fair_hours", // "fair_hours" | "round_robin"
    isAr = false,
  } = options;

  const maxDuty7Min = maxDuty7DaysHours * 60;
  const maxDuty14Min = maxDuty14DaysHours * 60;
  const maxDuty28Min = maxDuty28DaysHours * 60;
  const maxFlight28Min = maxFlight28DaysHours * 60;
  const minRestMs = Math.max(8, Number(minRestHours) || 12) * 3600 * 1000;

  const historyStart = shiftIsoDate(dateFrom, -28);

  // Index existing roster by (crewId|date)
  const existingRosterMap = new Map();
  existingRoster.forEach((r) => {
    if (r?.crewId && r?.date) {
      existingRosterMap.set(`${r.crewId}|${r.date}`, r);
    }
  });

  // Index scheduled flights by date
  const flightsByDate = new Map();
  existingFlights.forEach((f) => {
    const a = f?.actual || {};
    const std = a.std || f?.std;
    if (!std) return;
    const d = String(std).slice(0, 10);
    if (d < historyStart || d > dateTo) return;
    if (!flightsByDate.has(d)) flightsByDate.set(d, []);
    flightsByDate.get(d).push(f);
  });

  // Per-crew ledger tracking daily history (28 days prior + generated range)
  // Ledger record: { type, dutyMin, flightMin, startMs, endMs, standbyCount }
  const crewLedger = new Map();

  crewList.forEach((member) => {
    const cid = String(member.id);
    const dayRecords = new Map();

    // Seed pre-range history (historyStart .. day before dateFrom)
    for (let offset = -28; offset < 0; offset += 1) {
      const d = shiftIsoDate(dateFrom, offset);
      const dayFlights = (flightsByDate.get(d) || []).filter((f) =>
        extractFlightCrewIds(f).has(cid)
      );
      const rEntry = existingRosterMap.get(`${cid}|${d}`);
      const sbEntry = existingStandby.find(
        (s) => String(s.crewId) === cid && s.date === d
      );

      if (dayFlights.length > 0) {
        let blockMin = 0;
        let flightMin = 0;
        let firstStartMs = Infinity;
        let lastEndMs = 0;
        dayFlights.forEach((f) => {
          const calc = calcFlightDuty(f);
          blockMin += calc.blockMin;
          flightMin += calc.flightMin;
          const sMs = new Date(calc.std).getTime();
          const eMs = new Date(calc.sta || calc.std).getTime();
          if (sMs < firstStartMs) firstStartMs = sMs;
          if (eMs > lastEndMs) lastEndMs = eMs;
        });
        const spanDuty =
          firstStartMs < Infinity && lastEndMs > firstStartMs
            ? Math.round((lastEndMs - firstStartMs) / 60000) + 60
            : blockMin;
        dayRecords.set(d, {
          type: "FLIGHT",
          dutyMin: Math.max(blockMin, spanDuty),
          flightMin,
          startMs: firstStartMs < Infinity ? firstStartMs : toUtcMs(d, "08:00"),
          endMs: lastEndMs > 0 ? lastEndMs + 30 * 60000 : toUtcMs(d, "16:00"),
          standbyCount: 0,
        });
      } else if (sbEntry) {
        const dur =
          sbEntry.durationMin ||
          calcShiftDurationMin(sbEntry.startTime, sbEntry.endTime);
        const easa = calcEasaStandby(dur);
        dayRecords.set(d, {
          type: "STANDBY",
          dutyMin: easa.countMin,
          flightMin: 0,
          startMs: toUtcMs(d, sbEntry.startTime || standbyStartTime),
          endMs: calcShiftEndMs(
            d,
            sbEntry.startTime || standbyStartTime,
            sbEntry.endTime || standbyEndTime
          ),
          standbyCount: 1,
        });
      } else if (rEntry) {
        const dur = isWorkingType(rEntry.type)
          ? calcShiftDurationMin(rEntry.startTime, rEntry.endTime)
          : 0;
        const dutyMin =
          rEntry.type === "STANDBY"
            ? calcEasaStandby(dur).countMin
            : rEntry.type === "FLIGHT" || rEntry.type === "TRAINING"
            ? dur
            : 0;
        dayRecords.set(d, {
          type: rEntry.type,
          dutyMin,
          flightMin: rEntry.type === "FLIGHT" ? Math.round(dutyMin * 0.75) : 0,
          startMs: toUtcMs(d, rEntry.startTime || "08:00"),
          endMs: calcShiftEndMs(
            d,
            rEntry.startTime || "08:00",
            rEntry.endTime || "16:00"
          ),
          standbyCount: rEntry.type === "STANDBY" ? 1 : 0,
        });
      }
    }

    crewLedger.set(cid, dayRecords);
  });

  // Helper: compute rolling windows up to day D (exclusive of D, plus optional candidate on D)
  const getRollingStats = (cid, dateIso) => {
    const records = crewLedger.get(cid);
    let duty6 = 0;
    let duty13 = 0;
    let duty27 = 0;
    let flight27 = 0;
    let standby27 = 0;
    let totalRangeWork = 0;
    let offInLast6 = 0;
    let consecutiveWork = 0;
    let lastDutyEndMs = 0;

    for (let offset = -27; offset <= -1; offset += 1) {
      const d = shiftIsoDate(dateIso, offset);
      const rec = records.get(d);
      if (rec) {
        duty27 += rec.dutyMin || 0;
        flight27 += rec.flightMin || 0;
        standby27 += rec.standbyCount || 0;
        if (offset >= -13) duty13 += rec.dutyMin || 0;
        if (offset >= -6) {
          duty6 += rec.dutyMin || 0;
          if (!isWorkingType(rec.type)) offInLast6 += 1;
        }
        if (isWorkingType(rec.type) && rec.endMs > lastDutyEndMs) {
          lastDutyEndMs = rec.endMs;
        }
        if (d >= dateFrom && isWorkingType(rec.type)) {
          totalRangeWork += 1;
        }
      } else if (offset >= -6) {
        // Unassigned history day counts as non-working day
        offInLast6 += 1;
      }
    }

    // Count consecutive working days ending yesterday
    for (let offset = -1; offset >= -14; offset -= 1) {
      const d = shiftIsoDate(dateIso, offset);
      const rec = records.get(d);
      if (rec && isWorkingType(rec.type)) {
        consecutiveWork += 1;
      } else {
        break;
      }
    }

    return {
      duty6,
      duty13,
      duty27,
      flight27,
      standby27,
      totalRangeWork,
      offInLast6,
      consecutiveWork,
      lastDutyEndMs,
    };
  };

  const canAssignDuty = (cid, dateIso, startTime, endTime, addedDutyMin, addedFlightMin = 0) => {
    const stats = getRollingStats(cid, dateIso);
    const startMs = toUtcMs(dateIso, startTime);
    const reasons = [];

    if (stats.consecutiveWork >= maxConsecutiveWorkDays) {
      reasons.push(
        isAr
          ? `تجاوز ${maxConsecutiveWorkDays} أيام عمل متتالية`
          : `Max ${maxConsecutiveWorkDays} consecutive work days`
      );
    }
    if (stats.offInLast6 < minOffDaysPer7Days) {
      reasons.push(
        isAr
          ? `يحتاج ${minOffDaysPer7Days} أيام راحة خلال 7 أيام (EASA)`
          : `Requires ${minOffDaysPer7Days} OFF days in 7d window`
      );
    }
    if (stats.lastDutyEndMs > 0 && startMs - stats.lastDutyEndMs < minRestMs) {
      const actualRestH = Math.max(
        0,
        Math.round(((startMs - stats.lastDutyEndMs) / 3600000) * 10) / 10
      );
      reasons.push(
        isAr
          ? `فترة الراحة ${actualRestH}س أقل من ${minRestHours}س`
          : `Rest ${actualRestH}h < ${minRestHours}h min`
      );
    }
    if (stats.duty6 + addedDutyMin > maxDuty7Min) {
      reasons.push(
        isAr ? `سقف 7 أيام (${maxDuty7DaysHours}س)` : `7d limit (${maxDuty7DaysHours}h)`
      );
    }
    if (stats.duty13 + addedDutyMin > maxDuty14Min) {
      reasons.push(
        isAr ? `سقف 14 يوم (${maxDuty14DaysHours}س)` : `14d limit (${maxDuty14DaysHours}h)`
      );
    }
    if (stats.duty27 + addedDutyMin > maxDuty28Min) {
      reasons.push(
        isAr ? `سقف 28 يوم (${maxDuty28DaysHours}س)` : `28d limit (${maxDuty28DaysHours}h)`
      );
    }
    if (stats.flight27 + addedFlightMin > maxFlight28Min) {
      reasons.push(
        isAr
          ? `سقف الطيران 28 يوم (${maxFlight28DaysHours}س)`
          : `28d flight limit (${maxFlight28DaysHours}h)`
      );
    }

    return {
      ok: reasons.length === 0,
      reasons,
      stats,
    };
  };

  const proposalsByCell = new Map(); // key `${cid}|${d}` -> proposal object

  // Chronological day-by-day allocation
  dates.forEach((dateIso, dayIdx) => {
    const dayFlights = flightsByDate.get(dateIso) || [];
    const assignedToday = new Set();

    // PASS 1: Honor Leave records (hard regulatory lock — cannot be overwritten)
    crewList.forEach((member) => {
      const cid = String(member.id);
      const activeLeave = existingLeave.find(
        (lv) =>
          (String(lv.crewId || "") === cid ||
            (lv.crewName &&
              String(lv.crewName).trim().toLowerCase() ===
                String(member.fullName || "").trim().toLowerCase())) &&
          isLeaveCoveringDate(lv, dateIso)
      );
      if (activeLeave) {
        const existing = existingRosterMap.get(`${cid}|${dateIso}`);
        const leaveNote = activeLeave.type
          ? `${activeLeave.type}${activeLeave.reason ? ` — ${activeLeave.reason}` : ""}`
          : "Approved Leave";
        proposalsByCell.set(`${cid}|${dateIso}`, {
          crewId: cid,
          crewName: member.fullName || "",
          groupId: activeGroupId && activeGroupId !== "all" ? activeGroupId : existing?.groupId || "",
          date: dateIso,
          type: "LEAVE",
          flightIds: [],
          startTime: "",
          endTime: "",
          notes: leaveNote,
          status: "published",
          action: existing ? (existing.type === "LEAVE" ? "keep" : "update") : "create",
          existingId: existing?.id || null,
          ftlNote: isAr ? "إجازة معتمدة/مجدولة" : "Leave Lock",
          warnings: [],
        });
        crewLedger.get(cid).set(dateIso, {
          type: "LEAVE",
          dutyMin: 0,
          flightMin: 0,
          startMs: 0,
          endMs: 0,
          standbyCount: 0,
        });
        assignedToday.add(cid);
      }
    });

    // PASS 2: Preserve manual existing entries if overwriteExisting is false
    if (!overwriteExisting) {
      crewList.forEach((member) => {
        const cid = String(member.id);
        if (assignedToday.has(cid)) return;
        const existing = existingRosterMap.get(`${cid}|${dateIso}`);
        if (existing) {
          const dur = isWorkingType(existing.type)
            ? calcShiftDurationMin(existing.startTime, existing.endTime)
            : 0;
          const dutyMin =
            existing.type === "STANDBY"
              ? calcEasaStandby(dur).countMin
              : existing.type === "FLIGHT" || existing.type === "TRAINING"
              ? dur
              : 0;
          proposalsByCell.set(`${cid}|${dateIso}`, {
            ...existing,
            action: "keep",
            existingId: existing.id,
            ftlNote: isAr ? "إدخال محفوظ مسبقاً" : "Preserved existing",
            warnings: [],
          });
          crewLedger.get(cid).set(dateIso, {
            type: existing.type,
            dutyMin,
            flightMin: existing.type === "FLIGHT" ? Math.round(dutyMin * 0.75) : 0,
            startMs: toUtcMs(dateIso, existing.startTime || "08:00"),
            endMs: calcShiftEndMs(
              dateIso,
              existing.startTime || "08:00",
              existing.endTime || "16:00"
            ),
            standbyCount: existing.type === "STANDBY" ? 1 : 0,
          });
          assignedToday.add(cid);
        }
      });
    }

    // PASS 3: Map Scheduled Flights on this date (explicitly assigned crewSlots)
    crewList.forEach((member) => {
      const cid = String(member.id);
      if (assignedToday.has(cid)) return;
      const memberFlights = dayFlights.filter((f) =>
        extractFlightCrewIds(f).has(cid)
      );
      if (memberFlights.length === 0) return;

      let totalBlock = 0;
      let totalFlight = 0;
      let earliestStd = "";
      let latestSta = "";
      const fNos = [];
      const fIds = [];
      const flightWarnings = [];

      memberFlights.forEach((f) => {
        const calc = calcFlightDuty(f);
        totalBlock += calc.blockMin;
        totalFlight += calc.flightMin;
        fIds.push(f.id);
        fNos.push(`${f.flightNo || "FLT"} (${f.dep || ""}-${f.arr || ""})`);
        if (f.acft && !isCrewQualifiedForAircraft(member, f.acft)) {
          flightWarnings.push(
            isAr ? `غير مؤهل على طراز ${f.acft}` : `Not type-qualified on ${f.acft}`
          );
        }
        const sTime = String(calc.std || "").slice(11, 16);
        const eTime = String(calc.sta || "").slice(11, 16);
        if (!earliestStd || (sTime && sTime < earliestStd)) earliestStd = sTime;
        if (!latestSta || (eTime && eTime > latestSta)) latestSta = eTime;
      });

      const fdpCheck = calcFdpLimit(
        memberFlights[0]?.actual?.std || memberFlights[0]?.std,
        memberFlights.length
      );
      const startTime = earliestStd || "08:00";
      const endTime = latestSta || "16:00";
      const dutyMin = Math.max(totalBlock, calcShiftDurationMin(startTime, endTime) + 60);
      if (dutyMin > fdpCheck.maxMin) {
        flightWarnings.push(
          isAr
            ? `تجاوز حد FDP (${fdpCheck.label})`
            : `FDP exceeded (${fdpCheck.label})`
        );
      }
      const compliance = canAssignDuty(
        cid,
        dateIso,
        startTime,
        endTime,
        dutyMin,
        totalFlight
      );
      if (!compliance.ok) {
        flightWarnings.push(...compliance.reasons);
      }

      const existing = existingRosterMap.get(`${cid}|${dateIso}`);
      proposalsByCell.set(`${cid}|${dateIso}`, {
        crewId: cid,
        crewName: member.fullName || "",
        groupId: activeGroupId && activeGroupId !== "all" ? activeGroupId : existing?.groupId || "",
        date: dateIso,
        type: "FLIGHT",
        flightIds: fIds,
        startTime,
        endTime,
        notes: fNos.join(" · "),
        status: "published",
        action: existing ? "update" : "create",
        existingId: existing?.id || null,
        ftlNote: isAr ? "مرتبط برحلات مجدولة" : "Scheduled Flight Link",
        warnings: flightWarnings,
      });
      crewLedger.get(cid).set(dateIso, {
        type: "FLIGHT",
        dutyMin,
        flightMin: totalFlight,
        startMs: toUtcMs(dateIso, startTime),
        endMs: calcShiftEndMs(dateIso, startTime, endTime),
        standbyCount: 0,
      });
      assignedToday.add(cid);
    });

    // PASS 4: Enforce Mandatory Weekly/Daily Rest (OFF) before Standby/Pool
    crewList.forEach((member) => {
      const cid = String(member.id);
      if (assignedToday.has(cid)) return;
      const stats = getRollingStats(cid, dateIso);
      const needsMandatoryOff =
        stats.consecutiveWork >= maxConsecutiveWorkDays ||
        stats.offInLast6 < minOffDaysPer7Days ||
        stats.duty6 >= maxDuty7Min - 240 ||
        stats.duty13 >= maxDuty14Min - 240 ||
        stats.duty27 >= maxDuty28Min - 240;

      if (needsMandatoryOff) {
        const existing = existingRosterMap.get(`${cid}|${dateIso}`);
        const reason =
          stats.consecutiveWork >= maxConsecutiveWorkDays
            ? isAr
              ? `راحة إلزامية بعد ${stats.consecutiveWork} أيام عمل`
              : `Mandatory OFF after ${stats.consecutiveWork} work days`
            : isAr
            ? `راحة أسبوعية / حدود EASA (${minOffDaysPer7Days} أيام بالـ7 أيام)`
            : `EASA Weekly Rest (${minOffDaysPer7Days}d/7d)`;

        proposalsByCell.set(`${cid}|${dateIso}`, {
          crewId: cid,
          crewName: member.fullName || "",
          groupId: activeGroupId && activeGroupId !== "all" ? activeGroupId : existing?.groupId || "",
          date: dateIso,
          type: "OFF",
          flightIds: [],
          startTime: "",
          endTime: "",
          notes: reason,
          status: "published",
          action: existing ? (existing.type === "OFF" ? "keep" : "update") : "create",
          existingId: existing?.id || null,
          ftlNote: reason,
          warnings: [],
        });
        crewLedger.get(cid).set(dateIso, {
          type: "OFF",
          dutyMin: 0,
          flightMin: 0,
          startMs: 0,
          endMs: 0,
          standbyCount: 0,
        });
        assignedToday.add(cid);
      }
    });

    // PASS 5: Allocate Standby Quota using FTL-compliant least-loaded crew
    const standbyDurMin = calcShiftDurationMin(standbyStartTime, standbyEndTime);
    const standbyEasaDutyMin = calcEasaStandby(standbyDurMin).countMin;
    let currentStandbyCount = 0;
    proposalsByCell.forEach((val, key) => {
      if (key.endsWith(`|${dateIso}`) && val.type === "STANDBY") {
        currentStandbyCount += 1;
      }
    });

    if (dailyStandbyTarget > currentStandbyCount) {
      const candidates = crewList
        .map((member, idx) => {
          const cid = String(member.id);
          if (assignedToday.has(cid)) return null;
          const check = canAssignDuty(
            cid,
            dateIso,
            standbyStartTime,
            standbyEndTime,
            standbyEasaDutyMin,
            0
          );
          if (!check.ok) return null;
          return { member, cid, idx, stats: check.stats };
        })
        .filter(Boolean)
        .sort((a, b) => {
          if (balanceMode === "round_robin") {
            return (
              ((a.idx + dayIdx) % crewList.length) -
              ((b.idx + dayIdx) % crewList.length)
            );
          }
          // Fair hours: prioritize lowest standby count, then lowest 28d duty, then lowest 7d duty
          if (a.stats.standby27 !== b.stats.standby27) {
            return a.stats.standby27 - b.stats.standby27;
          }
          if (a.stats.duty27 !== b.stats.duty27) {
            return a.stats.duty27 - b.stats.duty27;
          }
          return a.stats.duty6 - b.stats.duty6;
        });

      const needed = dailyStandbyTarget - currentStandbyCount;
      candidates.slice(0, needed).forEach(({ member, cid }) => {
        const existing = existingRosterMap.get(`${cid}|${dateIso}`);
        proposalsByCell.set(`${cid}|${dateIso}`, {
          crewId: cid,
          crewName: member.fullName || "",
          groupId: activeGroupId && activeGroupId !== "all" ? activeGroupId : existing?.groupId || "",
          date: dateIso,
          type: "STANDBY",
          flightIds: [],
          startTime: standbyStartTime,
          endTime: standbyEndTime,
          notes: isAr
            ? "احتياطي EASA (توزيع أوتوماتيكي)"
            : "EASA Standby (Auto-Roster)",
          status: "published",
          action: existing ? "update" : "create",
          existingId: existing?.id || null,
          ftlNote: isAr
            ? `احتساب EASA: ${Math.round((standbyEasaDutyMin / 60) * 10) / 10}س`
            : `EASA Factor: ${Math.round((standbyEasaDutyMin / 60) * 10) / 10}h`,
          warnings: [],
        });
        crewLedger.get(cid).set(dateIso, {
          type: "STANDBY",
          dutyMin: standbyEasaDutyMin,
          flightMin: 0,
          startMs: toUtcMs(dateIso, standbyStartTime),
          endMs: calcShiftEndMs(dateIso, standbyStartTime, standbyEndTime),
          standbyCount: 1,
        });
        assignedToday.add(cid);
      });
    }

    // PASS 6: Remaining Unassigned Eligible Crew
    const poolDutyMin = calcShiftDurationMin(
      defaultDutyStartTime,
      defaultDutyEndTime
    );
    const poolFlightMin = Math.round(poolDutyMin * 0.65);

    crewList.forEach((member, idx) => {
      const cid = String(member.id);
      if (assignedToday.has(cid)) return;
      const existing = existingRosterMap.get(`${cid}|${dateIso}`);

      if (distributionStrategy === "flights_and_off_only") {
        // Assign OFF to remaining non-flight/non-standby days for clean rest distribution
        proposalsByCell.set(`${cid}|${dateIso}`, {
          crewId: cid,
          crewName: member.fullName || "",
          groupId: activeGroupId && activeGroupId !== "all" ? activeGroupId : existing?.groupId || "",
          date: dateIso,
          type: "OFF",
          flightIds: [],
          startTime: "",
          endTime: "",
          notes: isAr ? "راحة مجدولة (FTL OFF)" : "Scheduled Day Off (FTL)",
          status: "published",
          action: existing ? (existing.type === "OFF" ? "keep" : "update") : "create",
          existingId: existing?.id || null,
          ftlNote: isAr ? "يوم راحة" : "Scheduled Rest",
          warnings: [],
        });
        crewLedger.get(cid).set(dateIso, {
          type: "OFF",
          dutyMin: 0,
          flightMin: 0,
          startMs: 0,
          endMs: 0,
          standbyCount: 0,
        });
        assignedToday.add(cid);
        return;
      }

      // Staggered 5-ON / 2-OFF (or custom work/off ratio) check + FTL compliance check
      const cyclePos = (idx * 2 + dayIdx) % 7;
      const isStaggeredOffDay = cyclePos >= 7 - minOffDaysPer7Days;
      const check = canAssignDuty(
        cid,
        dateIso,
        defaultDutyStartTime,
        defaultDutyEndTime,
        poolDutyMin,
        poolFlightMin
      );

      if (isStaggeredOffDay || !check.ok) {
        const note = isStaggeredOffDay
          ? isAr
            ? "راحة دورية متوازنة (5/2 FTL)"
            : "Balanced Weekly Rest (5/2 FTL)"
          : check.reasons[0];
        proposalsByCell.set(`${cid}|${dateIso}`, {
          crewId: cid,
          crewName: member.fullName || "",
          groupId: activeGroupId && activeGroupId !== "all" ? activeGroupId : existing?.groupId || "",
          date: dateIso,
          type: "OFF",
          flightIds: [],
          startTime: "",
          endTime: "",
          notes: note,
          status: "published",
          action: existing ? (existing.type === "OFF" ? "keep" : "update") : "create",
          existingId: existing?.id || null,
          ftlNote: note,
          warnings: [],
        });
        crewLedger.get(cid).set(dateIso, {
          type: "OFF",
          dutyMin: 0,
          flightMin: 0,
          startMs: 0,
          endMs: 0,
          standbyCount: 0,
        });
      } else {
        proposalsByCell.set(`${cid}|${dateIso}`, {
          crewId: cid,
          crewName: member.fullName || "",
          groupId: activeGroupId && activeGroupId !== "all" ? activeGroupId : existing?.groupId || "",
          date: dateIso,
          type: "FLIGHT",
          flightIds: [],
          startTime: defaultDutyStartTime,
          endTime: defaultDutyEndTime,
          notes: isAr
            ? "واجب طيران مجدول (توزيع EASA)"
            : "Scheduled Flight Duty (EASA Pool)",
          status: "published",
          action: existing ? "update" : "create",
          existingId: existing?.id || null,
          ftlNote: isAr ? "مناوبة طيران متوافقة" : "FTL Compliant Duty",
          warnings: [],
        });
        crewLedger.get(cid).set(dateIso, {
          type: "FLIGHT",
          dutyMin: poolDutyMin,
          flightMin: poolFlightMin,
          startMs: toUtcMs(dateIso, defaultDutyStartTime),
          endMs: calcShiftEndMs(dateIso, defaultDutyStartTime, defaultDutyEndTime),
          standbyCount: 0,
        });
      }
      assignedToday.add(cid);
    });
  });

  // Build Crew Summaries & Stats
  const entries = Array.from(proposalsByCell.values());
  const crewSummaries = crewList.map((member) => {
    const cid = String(member.id);
    const records = crewLedger.get(cid);

    let afterDuty7Min = 0;
    let afterDuty14Min = 0;
    let afterDuty28Min = 0;
    let afterFlight28Min = 0;

    for (let offset = -27; offset <= 0; offset += 1) {
      const d = shiftIsoDate(dateTo, offset);
      const rec = records.get(d);
      if (rec) {
        afterDuty28Min += rec.dutyMin || 0;
        afterFlight28Min += rec.flightMin || 0;
        if (offset >= -13) afterDuty14Min += rec.dutyMin || 0;
        if (offset >= -6) afterDuty7Min += rec.dutyMin || 0;
      }
    }

    const myEntries = entries.filter((e) => e.crewId === cid);
    const warnings = [];
    myEntries.forEach((e) => {
      if (Array.isArray(e.warnings)) warnings.push(...e.warnings);
    });
    if (afterDuty7Min > maxDuty7Min) {
      warnings.push(isAr ? "تجاوز سقف 7 أيام" : "7D ceiling exceeded");
    }
    if (afterDuty14Min > maxDuty14Min) {
      warnings.push(isAr ? "تجاوز سقف 14 يوم" : "14D ceiling exceeded");
    }
    if (afterDuty28Min > maxDuty28Min) {
      warnings.push(isAr ? "تجاوز سقف 28 يوم" : "28D ceiling exceeded");
    }
    if (afterFlight28Min > maxFlight28Min) {
      warnings.push(isAr ? "تجاوز سقف الطيران 28 يوم" : "28D flight ceiling exceeded");
    }

    return {
      crewId: cid,
      fullName: member.fullName || "",
      empNo: member.empNo || "",
      role: member.role || member.position || "Crew",
      flightDays: myEntries.filter((e) => e.type === "FLIGHT").length,
      standbyDays: myEntries.filter((e) => e.type === "STANDBY").length,
      offDays: myEntries.filter((e) => e.type === "OFF").length,
      leaveDays: myEntries.filter((e) => e.type === "LEAVE").length,
      keptDays: myEntries.filter((e) => e.action === "keep").length,
      afterDuty7h: Math.round((afterDuty7Min / 60) * 10) / 10,
      afterDuty14h: Math.round((afterDuty14Min / 60) * 10) / 10,
      afterDuty28h: Math.round((afterDuty28Min / 60) * 10) / 10,
      afterFlight28h: Math.round((afterFlight28Min / 60) * 10) / 10,
      complianceOk: warnings.length === 0,
      warnings: Array.from(new Set(warnings)),
    };
  });

  const stats = {
    totalCells: entries.length,
    toCreate: entries.filter((e) => e.action === "create").length,
    toUpdate: entries.filter((e) => e.action === "update").length,
    kept: entries.filter((e) => e.action === "keep").length,
    flightShifts: entries.filter((e) => e.type === "FLIGHT").length,
    standbyShifts: entries.filter((e) => e.type === "STANDBY").length,
    offDays: entries.filter((e) => e.type === "OFF").length,
    leaveDays: entries.filter((e) => e.type === "LEAVE").length,
    violationsCount: crewSummaries.filter((s) => !s.complianceOk).length,
  };

  return {
    dates,
    entries,
    crewSummaries,
    stats,
  };
}
