/* ═══════════════════════════════════════════════════════════
 * FLIGHT TIMING & AUTOMATIC NIGHT TIME CALCULATOR
 * Calculates airborne night minutes from sunset in flight (T/O → LDG)
 * with smooth departure→arrival solar window interpolation and block fallback.
 * ═══════════════════════════════════════════════════════════ */
import { findAirportDetails, calcAirportSunTimes, parseUtcOffsetHours } from "./airportDatabase";

export function calcDuration24(startHHMM, endHHMM) {
  if (!startHHMM || !endHHMM) return { hhmm: "00:00", minutes: 0 };
  const [sh, sm] = String(startHHMM).split(":").map(Number);
  const [eh, em] = String(endHHMM).split(":").map(Number);
  if ([sh, sm, eh, em].some((n) => Number.isNaN(n))) {
    return { hhmm: "00:00", minutes: 0 };
  }
  let min = eh * 60 + em - (sh * 60 + sm);
  if (min < 0) min += 24 * 60;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return {
    hhmm: `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`,
    minutes: min,
  };
}

export function minutesToHHMM(totalMinutes) {
  const m = Math.max(0, Math.round(Number(totalMinutes) || 0));
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return `${String(h).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

export function hhmmToMinutes(hhmm) {
  if (!hhmm || !String(hhmm).includes(":")) return 0;
  const [h, m] = String(hhmm).split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return Math.max(0, h * 60 + m);
}

/**
 * Resolve sunset/sunrise UTC minute-of-day bounds for night window at an airport.
 */
function getAirportNightWindowUtc(code, dateStr) {
  const details = code ? findAirportDetails(code) : null;
  if (details && details.lat != null && details.lon != null && (Number(details.lat) !== 0 || Number(details.lon) !== 0)) {
    const sun = calcAirportSunTimes(details.lat, details.lon, dateStr, details.timezone);
    if (sun) {
      if (sun.polarNight) return { polarNight: true, source: "solar" };
      if (sun.polarDay) return { polarDay: true, source: "solar" };
      if (sun.sunriseUtc && sun.sunriseUtc !== "—" && sun.sunsetUtc && sun.sunsetUtc !== "—") {
        return {
          sunriseMin: hhmmToMinutes(sun.sunriseUtc),
          sunsetMin: hhmmToMinutes(sun.sunsetUtc),
          source: "solar",
          sunriseUtc: sun.sunriseUtc,
          sunsetUtc: sun.sunsetUtc,
        };
      }
    }
  }
  const offsetMin = Math.round(parseUtcOffsetHours(details?.timezone || "UTC") * 60);
  const sunriseMin = ((360 - offsetMin) % 1440 + 1440) % 1440;
  const sunsetMin = ((1080 - offsetMin) % 1440 + 1440) % 1440;
  return {
    sunriseMin,
    sunsetMin,
    source: details?.timezone && details.timezone !== "UTC" ? "timezone" : "utc",
    sunriseUtc: minutesToHHMM(sunriseMin),
    sunsetUtc: minutesToHHMM(sunsetMin),
  };
}

function isMinuteInNightWindow(utcMinOfDay, win) {
  if (!win) return false;
  if (win.polarNight) return true;
  if (win.polarDay) return false;
  const sr = win.sunriseMin;
  const ss = win.sunsetMin;
  if (sr <= ss) {
    return utcMinOfDay < sr || utcMinOfDay >= ss;
  }
  return utcMinOfDay >= ss && utcMinOfDay < sr;
}

/**
 * Computes Night Time from Sunset while Airborne (T/O → LDG).
 * If T/O or LDG are not yet filled, falls back to BLOFF → BLON so a live estimate is still shown.
 */
export function calcAirborneNightMinutes({
  depCode,
  arrCode,
  dateStr,
  toHHMM,
  ldgHHMM,
  bloffHHMM,
  blonHHMM,
}) {
  const hasAirTimes = Boolean(toHHMM && ldgHHMM);
  const spanStart = hasAirTimes ? toHHMM : bloffHHMM;
  const spanEnd = hasAirTimes ? ldgHHMM : blonHHMM;
  const dur = calcDuration24(spanStart, spanEnd);

  if (dur.minutes <= 0) {
    return {
      minutes: 0,
      hhmm: "00:00",
      spanMinutes: 0,
      basis: hasAirTimes ? "air" : "block",
      source: "none",
    };
  }

  const startMin = hhmmToMinutes(spanStart);
  const depWin = getAirportNightWindowUtc(depCode, dateStr);
  const arrWin = getAirportNightWindowUtc(arrCode, dateStr);

  let nightMinutes = 0;
  for (let i = 0; i < dur.minutes; i++) {
    const progress = dur.minutes > 1 ? i / (dur.minutes - 1) : 0;
    const utcMin = (startMin + i) % 1440;
    const win = progress < 0.5 ? (depWin || arrWin) : (arrWin || depWin);
    if (isMinuteInNightWindow(utcMin, win)) {
      nightMinutes++;
    }
  }

  return {
    minutes: nightMinutes,
    hhmm: minutesToHHMM(nightMinutes),
    spanMinutes: dur.minutes,
    basis: hasAirTimes ? "air" : "block",
    source: depWin.source === "solar" || arrWin.source === "solar" ? "solar" : "fallback",
    depSun: depWin,
    arrSun: arrWin,
  };
}

/**
 * Legacy helper: computes night time across BLOFF → BLON.
 */
export function calcBlockNightMinutes({
  depCode,
  arrCode,
  dateStr,
  bloffHHMM,
  blonHHMM,
}) {
  return calcAirborneNightMinutes({
    depCode,
    arrCode,
    dateStr,
    toHHMM: "",
    ldgHHMM: "",
    bloffHHMM,
    blonHHMM,
  });
}

const VALID_HHMM_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

function parseValidHHMM(val) {
  if (!val) return null;
  const s = String(val).trim();
  if (!VALID_HHMM_RE.test(s)) return null;
  const [h, m] = s.split(":").map(Number);
  return h * 60 + m;
}

/** Forward delta modulo 24h (0..1439). Values > 960 (>16h) generally indicate reversed order. */
function wrapDeltaMin(fromMin, toMin) {
  let d = toMin - fromMin;
  if (d < 0) d += 1440;
  return d;
}

function fmtMin(min) {
  const m = Math.max(0, Math.round(min));
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/**
 * Validates Journey Log actual timings (BLOFF, T/O, LDG, BLON) for logical order
 * and compatibility with scheduled block duration (STD -> STA).
 */
export function validateJourneyLogTimings({
  bloffHHMM = "",
  toHHMM = "",
  ldgHHMM = "",
  blonHHMM = "",
  schedStdHHMM = "",
  schedStaHHMM = "",
}) {
  const bloff = parseValidHHMM(bloffHHMM);
  const to = parseValidHHMM(toHHMM);
  const ldg = parseValidHHMM(ldgHHMM);
  const blon = parseValidHHMM(blonHHMM);

  const schedStd = parseValidHHMM(schedStdHHMM);
  const schedSta = parseValidHHMM(schedStaHHMM);
  const schedMin =
    schedStd !== null && schedSta !== null && schedStd !== schedSta
      ? wrapDeltaMin(schedStd, schedSta)
      : 0;

  const invalidFields = { bloff: false, to: false, ldg: false, blon: false };
  const issues = [];
  const addIssue = (code, fields, ar, en, severity = "error") => {
    fields.forEach((f) => {
      invalidFields[f] = true;
    });
    issues.push({ code, fields, ar, en, severity });
  };

  // 1. Equal / zero-duration pairs
  if (bloff !== null && blon !== null && bloff === blon) {
    addIssue(
      "block_zero",
      ["bloff", "blon"],
      "وقت الخروج (BLOFF) مساوٍ لوقت الوصول (BLON) — زمن الرحلة صفر.",
      "BLOFF equals BLON — block duration is zero."
    );
  }
  if (to !== null && ldg !== null && to === ldg) {
    addIssue(
      "air_zero",
      ["to", "ldg"],
      "وقت الإقلاع (T/O) مساوٍ لوقت الهبوط (LDG) — زمن الطيران صفر.",
      "T/O equals LDG — flight duration is zero."
    );
  }

  // 2. Sequential order checks (wrap-safe, >16h delta flags reversed time)
  const MAX_TAXI_MIN = 180; // 3h taxi sanity limit
  const MAX_ORDER_DELTA = 960; // 16h — beyond this treat as entered backwards

  if (bloff !== null && to !== null) {
    const taxiOut = wrapDeltaMin(bloff, to);
    if (taxiOut > MAX_ORDER_DELTA) {
      addIssue(
        "to_before_bloff",
        ["bloff", "to"],
        "وقت الإقلاع (T/O) يسبق وقت الخروج (BLOFF).",
        "Takeoff (T/O) is before Off-Blocks (BLOFF)."
      );
    } else if (taxiOut > MAX_TAXI_MIN) {
      addIssue(
        "taxi_out_long",
        ["bloff", "to"],
        `مدة الدحرجة للإقلاع غير منطقية (${fmtMin(taxiOut)}) بين BLOFF و T/O.`,
        `Unrealistic taxi-out duration (${fmtMin(taxiOut)}) between BLOFF and T/O.`
      );
    }
  }

  if (to !== null && ldg !== null && to !== ldg) {
    const airMin = wrapDeltaMin(to, ldg);
    if (airMin > 1080) {
      addIssue(
        "ldg_before_to",
        ["to", "ldg"],
        "وقت الهبوط (LDG) يسبق وقت الإقلاع (T/O) أو تتجاوز مدة الطيران 18 ساعة.",
        "Landing (LDG) is before Takeoff (T/O) or flight time exceeds 18h."
      );
    }
  }

  if (ldg !== null && blon !== null) {
    const taxiIn = wrapDeltaMin(ldg, blon);
    if (taxiIn > MAX_ORDER_DELTA) {
      addIssue(
        "blon_before_ldg",
        ["ldg", "blon"],
        "وقت الوصول (BLON) يسبق وقت الهبوط (LDG).",
        "On-Blocks (BLON) is before Landing (LDG)."
      );
    } else if (taxiIn > MAX_TAXI_MIN) {
      addIssue(
        "taxi_in_long",
        ["ldg", "blon"],
        `مدة الدحرجة للوصول غير منطقية (${fmtMin(taxiIn)}) بين LDG و BLON.`,
        `Unrealistic taxi-in duration (${fmtMin(taxiIn)}) between LDG and BLON.`
      );
    }
  }

  // Cross-pair sequence checks when intermediate times may be missing or swapped
  if (bloff !== null && blon !== null && bloff !== blon) {
    const blockMin = wrapDeltaMin(bloff, blon);
    if (blockMin > 1080) {
      addIssue(
        "blon_before_bloff",
        ["bloff", "blon"],
        "وقت الوصول (BLON) يسبق وقت الخروج (BLOFF) أو يتجاوز الزمن 18 ساعة.",
        "BLON is before BLOFF or block time exceeds 18h."
      );
    }

    // Check airborne exceeds block when all 4 entered
    if (to !== null && ldg !== null && to !== ldg) {
      const airMin = wrapDeltaMin(to, ldg);
      const offsetTo = wrapDeltaMin(bloff, to);
      const offsetLdg = wrapDeltaMin(bloff, ldg);
      if (blockMin <= 1080 && airMin <= 1080 && (airMin > blockMin || offsetTo > blockMin || offsetLdg > blockMin)) {
        const alreadySeqFlagged = issues.some((i) =>
          ["to_before_bloff", "blon_before_ldg", "ldg_before_to"].includes(i.code)
        );
        if (!alreadySeqFlagged) {
          addIssue(
            "air_exceeds_block",
            ["bloff", "to", "ldg", "blon"],
            `زمن الطيران (${fmtMin(airMin)}) أكبر من زمن الرحلة الكلي (${fmtMin(blockMin)}).`,
            `Airborne time (${fmtMin(airMin)}) exceeds block time (${fmtMin(blockMin)}).`
          );
        }
      }
    }
  }

  // 3. Compare actual duration against scheduled duration
  if (schedMin > 0) {
    const maxAllowed = schedMin + Math.max(45, Math.round(schedMin * 0.45));
    const minAllowed = Math.max(15, Math.round(schedMin * 0.35));

    if (bloff !== null && blon !== null && bloff !== blon) {
      const blockMin = wrapDeltaMin(bloff, blon);
      if (blockMin <= 1080 && (blockMin > maxAllowed || blockMin < minAllowed)) {
        addIssue(
          "block_vs_sched",
          ["bloff", "blon"],
          `زمن الرحلة الفعلي (${fmtMin(blockMin)}) لا يتناسب مع الزمن المجدول (${fmtMin(schedMin)}).`,
          `Actual block time (${fmtMin(blockMin)}) does not match scheduled (${fmtMin(schedMin)}).`
        );
      }
    }

    if (to !== null && ldg !== null && to !== ldg) {
      const airMin = wrapDeltaMin(to, ldg);
      const minAirAllowed = Math.max(10, Math.round(schedMin * 0.25));
      if (airMin <= 1080 && (airMin > maxAllowed || airMin < minAirAllowed)) {
        addIssue(
          "air_vs_sched",
          ["to", "ldg"],
          `زمن الطيران الفعلي (${fmtMin(airMin)}) لا يتناسب مع زمن الرحلة المجدول (${fmtMin(schedMin)}).`,
          `Actual flight time (${fmtMin(airMin)}) does not match scheduled (${fmtMin(schedMin)}).`
        );
      }
    }
  }

  const hasError = issues.length > 0;
  const signature = hasError
    ? issues.map((i) => `${i.code}:${i.fields.join(",")}`).join("|") +
      `@${bloffHHMM}-${toHHMM}-${ldgHHMM}-${blonHHMM}`
    : "";

  return {
    hasError,
    invalidFields,
    issues,
    schedMinutes: schedMin,
    signature,
  };
}

