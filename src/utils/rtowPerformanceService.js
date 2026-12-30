/* ═══════════════════════════════════════════════════════════
 * AIRCRAFT PERFORMANCE & RTOW (REGULATED TAKEOFF WEIGHT) ENGINE
 * Calculates Field Length Limit, WAT Climb Limit, Obstacle Limit,
 * Brake Energy / Tire Speed Limit, Structural MTOW, RTOW,
 * Assumed/FLEX Temp, V1/VR/V2/VREF, TODR/ASD/LDR, & Printable Sheet.
 * ═══════════════════════════════════════════════════════════ */
import { toDisplayImageUrl } from "../api";

/* ─── Real Runway Database for Regional & International Aerodromes ─── */
export const KNOWN_AIRPORT_RUNWAYS = {
  HLLM: {
    elevFt: 36,
    runways: [
      { id: "11", hdg: 108, tora: 3376, toda: 3436, asda: 3376, lda: 3376, slope: 0.1, surface: "ASPH" },
      { id: "29", hdg: 288, tora: 3376, toda: 3436, asda: 3376, lda: 3376, slope: -0.1, surface: "ASPH" },
      { id: "05", hdg: 48, tora: 1830, toda: 1830, asda: 1830, lda: 1830, slope: 0.0, surface: "ASPH" },
      { id: "23", hdg: 228, tora: 1830, toda: 1830, asda: 1830, lda: 1830, slope: 0.0, surface: "ASPH" },
    ],
  },
  HLLT: {
    elevFt: 263,
    runways: [
      { id: "09", hdg: 90, tora: 3600, toda: 3660, asda: 3600, lda: 3600, slope: 0.2, surface: "ASPH" },
      { id: "27", hdg: 270, tora: 3600, toda: 3660, asda: 3600, lda: 3600, slope: -0.2, surface: "ASPH" },
      { id: "18", hdg: 180, tora: 2235, toda: 2235, asda: 2235, lda: 2235, slope: 0.1, surface: "ASPH" },
      { id: "36", hdg: 360, tora: 2235, toda: 2235, asda: 2235, lda: 2235, slope: -0.1, surface: "ASPH" },
    ],
  },
  HLLB: {
    elevFt: 433,
    runways: [
      { id: "15L", hdg: 152, tora: 3576, toda: 3636, asda: 3576, lda: 3576, slope: -0.15, surface: "ASPH" },
      { id: "33R", hdg: 332, tora: 3576, toda: 3636, asda: 3576, lda: 3576, slope: 0.15, surface: "ASPH" },
      { id: "15R", hdg: 152, tora: 3576, toda: 3576, asda: 3576, lda: 3576, slope: -0.1, surface: "ASPH" },
      { id: "33L", hdg: 332, tora: 3576, toda: 3576, asda: 3576, lda: 3576, slope: 0.1, surface: "ASPH" },
    ],
  },
  HLLS: {
    elevFt: 1394,
    runways: [
      { id: "13", hdg: 132, tora: 3600, toda: 3660, asda: 3600, lda: 3600, slope: 0.1, surface: "ASPH" },
      { id: "31", hdg: 312, tora: 3600, toda: 3660, asda: 3600, lda: 3600, slope: -0.1, surface: "ASPH" },
    ],
  },
  HLUB: {
    elevFt: 1475,
    runways: [
      { id: "02", hdg: 20, tora: 2500, toda: 2560, asda: 2500, lda: 2500, slope: 0.15, surface: "ASPH" },
      { id: "20", hdg: 200, tora: 2500, toda: 2560, asda: 2500, lda: 2500, slope: -0.15, surface: "ASPH" },
    ],
  },
  HLFE: {
    elevFt: 1680,
    runways: [
      { id: "14", hdg: 140, tora: 2400, toda: 2450, asda: 2400, lda: 2400, slope: 0.2, surface: "ASPH/COMP" },
      { id: "32", hdg: 320, tora: 2400, toda: 2450, asda: 2400, lda: 2400, slope: -0.2, surface: "ASPH/COMP" },
    ],
  },
  HLMB: {
    elevFt: 52,
    runways: [
      { id: "15", hdg: 150, tora: 2201, toda: 2250, asda: 2201, lda: 2201, slope: 0.0, surface: "ASPH" },
      { id: "33", hdg: 330, tora: 2201, toda: 2250, asda: 2201, lda: 2201, slope: 0.0, surface: "ASPH" },
    ],
  },
  HLGD: {
    elevFt: 266,
    runways: [
      { id: "18", hdg: 180, tora: 3600, toda: 3600, asda: 3600, lda: 3600, slope: 0.0, surface: "ASPH" },
      { id: "36", hdg: 360, tora: 3600, toda: 3600, asda: 3600, lda: 3600, slope: 0.0, surface: "ASPH" },
    ],
  },
  HLLQ: {
    elevFt: 2156,
    runways: [
      { id: "10", hdg: 100, tora: 3600, toda: 3660, asda: 3600, lda: 3600, slope: 0.3, surface: "ASPH" },
      { id: "28", hdg: 280, tora: 3600, toda: 3660, asda: 3600, lda: 3600, slope: -0.3, surface: "ASPH" },
    ],
  },
  HLGN: {
    elevFt: 2296,
    runways: [
      { id: "17", hdg: 170, tora: 3600, toda: 3600, asda: 3600, lda: 3600, slope: 0.1, surface: "ASPH" },
      { id: "35", hdg: 350, tora: 3600, toda: 3600, asda: 3600, lda: 3600, slope: -0.1, surface: "ASPH" },
    ],
  },
  DTTA: {
    elevFt: 22,
    runways: [
      { id: "01", hdg: 11, tora: 3200, toda: 3260, asda: 3200, lda: 3200, slope: 0.0, surface: "ASPH" },
      { id: "19", hdg: 191, tora: 3200, toda: 3260, asda: 3200, lda: 3200, slope: 0.0, surface: "ASPH" },
      { id: "11", hdg: 112, tora: 2840, toda: 2900, asda: 2840, lda: 2840, slope: 0.0, surface: "ASPH" },
      { id: "29", hdg: 292, tora: 2840, toda: 2900, asda: 2840, lda: 2840, slope: 0.0, surface: "ASPH" },
    ],
  },
  HECA: {
    elevFt: 382,
    runways: [
      { id: "05L", hdg: 52, tora: 3301, toda: 3361, asda: 3301, lda: 3301, slope: 0.15, surface: "ASPH" },
      { id: "23R", hdg: 232, tora: 3301, toda: 3361, asda: 3301, lda: 3301, slope: -0.15, surface: "ASPH" },
      { id: "05C", hdg: 52, tora: 3999, toda: 4059, asda: 3999, lda: 3999, slope: 0.2, surface: "ASPH" },
      { id: "23C", hdg: 232, tora: 3999, toda: 4059, asda: 3999, lda: 3999, slope: -0.2, surface: "ASPH" },
    ],
  },
  LMML: {
    elevFt: 300,
    runways: [
      { id: "13", hdg: 132, tora: 3544, toda: 3604, asda: 3544, lda: 3544, slope: -0.35, surface: "ASPH" },
      { id: "31", hdg: 312, tora: 3544, toda: 3604, asda: 3544, lda: 3544, slope: 0.35, surface: "ASPH" },
      { id: "05", hdg: 53, tora: 2377, toda: 2377, asda: 2377, lda: 2377, slope: 0.1, surface: "ASPH" },
      { id: "23", hdg: 233, tora: 2377, toda: 2377, asda: 2377, lda: 2377, slope: -0.1, surface: "ASPH" },
    ],
  },
  LTFM: {
    elevFt: 325,
    runways: [
      { id: "16L", hdg: 165, tora: 3750, toda: 3810, asda: 3750, lda: 3750, slope: 0.05, surface: "ASPH" },
      { id: "34R", hdg: 345, tora: 3750, toda: 3810, asda: 3750, lda: 3750, slope: -0.05, surface: "ASPH" },
      { id: "17L", hdg: 173, tora: 4100, toda: 4160, asda: 4100, lda: 4100, slope: 0.0, surface: "ASPH" },
      { id: "35R", hdg: 353, tora: 4100, toda: 4160, asda: 4100, lda: 4100, slope: 0.0, surface: "ASPH" },
    ],
  },
  OEJN: {
    elevFt: 48,
    runways: [
      { id: "16L", hdg: 158, tora: 3800, toda: 3860, asda: 3800, lda: 3800, slope: 0.0, surface: "ASPH" },
      { id: "34R", hdg: 338, tora: 3800, toda: 3860, asda: 3800, lda: 3800, slope: 0.0, surface: "ASPH" },
    ],
  },
  OMDB: {
    elevFt: 62,
    runways: [
      { id: "12L", hdg: 120, tora: 4000, toda: 4060, asda: 4000, lda: 4000, slope: 0.0, surface: "ASPH" },
      { id: "30R", hdg: 300, tora: 4000, toda: 4060, asda: 4000, lda: 4000, slope: 0.0, surface: "ASPH" },
    ],
  },
};

export function getAirportRunways(icao = "") {
  const code = String(icao || "").toUpperCase().trim();
  if (KNOWN_AIRPORT_RUNWAYS[code]) {
    return KNOWN_AIRPORT_RUNWAYS[code];
  }
  return {
    elevFt: 150,
    runways: [
      { id: "09", hdg: 90, tora: 3000, toda: 3060, asda: 3000, lda: 3000, slope: 0.0, surface: "ASPH" },
      { id: "27", hdg: 270, tora: 3000, toda: 3060, asda: 3000, lda: 3000, slope: 0.0, surface: "ASPH" },
    ],
  };
}

/* ─── Per-Aircraft RTOW Baseline Presets ─── */
export const AIRCRAFT_RTOW_PRESETS = {
  E145: {
    presetKey: "E145",
    refToraM: 2270,
    refTodrSlM: 2050,
    refLdrSlM: 1410,
    flapsOptions: ["FLAPS 9", "FLAPS 18", "FLAPS 22"],
    defaultFlaps: "FLAPS 9",
    v1BaseKt: 132,
    vrBaseKt: 136,
    v2BaseKt: 142,
    vrefBaseKt: 126,
    tempPenaltyKgPerC: 95,
    altPenaltyKgPer1000ft: 420,
    bleedsOffBonusKg: 480,
    antiIcePenaltyKg: 560,
    wetRunwayPenaltyKg: 650,
    contamPenaltyKg: 1850,
    maxTailwindKt: 10,
    maxCrosswindKt: 30,
    climbGradOeiPct: 2.4,
    tireLimitKg: 22600,
    brakeEnergyLimitKg: 22600,
  },
  CRJ9: {
    presetKey: "CRJ9",
    refToraM: 2150,
    refTodrSlM: 1940,
    refLdrSlM: 1620,
    flapsOptions: ["FLAPS 8", "FLAPS 20"],
    defaultFlaps: "FLAPS 8",
    v1BaseKt: 136,
    vrBaseKt: 140,
    v2BaseKt: 147,
    vrefBaseKt: 133,
    tempPenaltyKgPerC: 145,
    altPenaltyKgPer1000ft: 620,
    bleedsOffBonusKg: 720,
    antiIcePenaltyKg: 820,
    wetRunwayPenaltyKg: 900,
    contamPenaltyKg: 2600,
    maxTailwindKt: 10,
    maxCrosswindKt: 32,
    climbGradOeiPct: 2.4,
    tireLimitKg: 38329,
    brakeEnergyLimitKg: 38000,
  },
  B738: {
    presetKey: "B738",
    refToraM: 2450,
    refTodrSlM: 2300,
    refLdrSlM: 1750,
    flapsOptions: ["FLAPS 1", "FLAPS 5", "FLAPS 10", "FLAPS 15", "FLAPS 25"],
    defaultFlaps: "FLAPS 5",
    v1BaseKt: 144,
    vrBaseKt: 149,
    v2BaseKt: 155,
    vrefBaseKt: 141,
    tempPenaltyKgPerC: 260,
    altPenaltyKgPer1000ft: 1050,
    bleedsOffBonusKg: 1350,
    antiIcePenaltyKg: 1200,
    wetRunwayPenaltyKg: 1550,
    contamPenaltyKg: 4800,
    maxTailwindKt: 15,
    maxCrosswindKt: 36,
    climbGradOeiPct: 2.4,
    tireLimitKg: 79016,
    brakeEnergyLimitKg: 78200,
  },
  A320: {
    presetKey: "A320",
    refToraM: 2350,
    refTodrSlM: 2180,
    refLdrSlM: 1680,
    flapsOptions: ["CONF 1+F", "CONF 2", "CONF 3"],
    defaultFlaps: "CONF 1+F",
    v1BaseKt: 141,
    vrBaseKt: 146,
    v2BaseKt: 151,
    vrefBaseKt: 137,
    tempPenaltyKgPerC: 240,
    altPenaltyKgPer1000ft: 980,
    bleedsOffBonusKg: 1250,
    antiIcePenaltyKg: 1100,
    wetRunwayPenaltyKg: 1400,
    contamPenaltyKg: 4400,
    maxTailwindKt: 15,
    maxCrosswindKt: 38,
    climbGradOeiPct: 2.4,
    tireLimitKg: 78000,
    brakeEnergyLimitKg: 77400,
  },
  CL60: {
    presetKey: "CL60",
    refToraM: 1950,
    refTodrSlM: 1780,
    refLdrSlM: 1100,
    flapsOptions: ["FLAPS 20", "FLAPS 0"],
    defaultFlaps: "FLAPS 20",
    v1BaseKt: 126,
    vrBaseKt: 131,
    v2BaseKt: 139,
    vrefBaseKt: 120,
    tempPenaltyKgPerC: 85,
    altPenaltyKgPer1000ft: 360,
    bleedsOffBonusKg: 400,
    antiIcePenaltyKg: 490,
    wetRunwayPenaltyKg: 580,
    contamPenaltyKg: 1650,
    maxTailwindKt: 10,
    maxCrosswindKt: 28,
    climbGradOeiPct: 2.4,
    tireLimitKg: 21863,
    brakeEnergyLimitKg: 21863,
  },
  GENERIC: {
    presetKey: "GENERIC",
    refToraM: 2250,
    refTodrSlM: 2050,
    refLdrSlM: 1550,
    flapsOptions: ["FLAPS 5", "FLAPS 15", "FLAPS 20"],
    defaultFlaps: "FLAPS 15",
    v1BaseKt: 135,
    vrBaseKt: 140,
    v2BaseKt: 146,
    vrefBaseKt: 130,
    tempPenaltyKgPerC: 140,
    altPenaltyKgPer1000ft: 560,
    bleedsOffBonusKg: 650,
    antiIcePenaltyKg: 750,
    wetRunwayPenaltyKg: 850,
    contamPenaltyKg: 2400,
    maxTailwindKt: 10,
    maxCrosswindKt: 30,
    climbGradOeiPct: 2.4,
    tireLimitKg: 34000,
    brakeEnergyLimitKg: 34000,
  },
};

export function detectRtowPresetKey(aircraft) {
  const hay = `${aircraft?.icaoCode || ""} ${aircraft?.type || ""}`.toUpperCase();
  if (/E145|ERJ|145|E135|E170|E190/.test(hay)) return "E145";
  if (/CRJ|CL65/.test(hay)) return "CRJ9";
  if (/B73|737/.test(hay)) return "B738";
  if (/A318|A319|A320|A321|320/.test(hay)) return "A320";
  if (/CL60|CHALLENGER|G550|G650|G450|FALCON|F900|H25|LEAR/.test(hay)) return "CL60";
  return "GENERIC";
}

export function getAircraftRtowSpec(aircraft = {}, fpProfile = {}, wbConfig = {}) {
  const key = detectRtowPresetKey(aircraft);
  const base = AIRCRAFT_RTOW_PRESETS[key] || AIRCRAFT_RTOW_PRESETS.GENERIC;
  const saved = fpProfile?.rtow || {};
  const mtow = Number(wbConfig?.mtow) || Number(aircraft?.mtowKg) || base.tireLimitKg;

  return {
    ...base,
    ...saved,
    flapsOptions:
      Array.isArray(saved.flapsOptions) && saved.flapsOptions.length > 0
        ? saved.flapsOptions
        : base.flapsOptions,
    tireLimitKg: Number(saved.tireLimitKg) || mtow,
    brakeEnergyLimitKg: Number(saved.brakeEnergyLimitKg) || mtow,
    mtow,
    mlw: Number(wbConfig?.mlw) || Math.round(mtow * 0.88),
  };
}

/* ─── Live METAR Weather Parser for RTOW ─── */
export function parseMetarForRtow(metarStr = "") {
  const raw = String(metarStr || "").toUpperCase();
  const res = { windDir: 290, windSpd: 10, oatC: 24, qnhHpa: 1015, wetSuggested: false };
  const windMatch = raw.match(/\b(VRB|\d{3})(\d{2,3})(?:G\d{2,3})?KT\b/);
  if (windMatch) {
    res.windDir = windMatch[1] === "VRB" ? 0 : Number(windMatch[1]) || 0;
    res.windSpd = Number(windMatch[2]) || 0;
  }
  const tempMatch = raw.match(/\b(M?\d{2})\/(M?\d{2})\b/);
  if (tempMatch) {
    const tStr = tempMatch[1];
    res.oatC = tStr.startsWith("M") ? -Number(tStr.slice(1)) : Number(tStr);
  }
  const qnhMatch = raw.match(/\bQ(\d{4})\b/);
  if (qnhMatch) {
    res.qnhHpa = Number(qnhMatch[1]) || 1013;
  }
  if (/\b(RA|TSRA|SHRA|\+RA|-RA|DZ|SN|GR)\b/.test(raw)) {
    res.wetSuggested = true;
  }
  return res;
}

/* ─── Core RTOW Calculation Engine ─── */
export function calculateRtowPerformance({
  aircraft = {},
  fpProfile = {},
  wbConfig = {},
  actualTowKg = 0,
  actualLwKg = 0,
  runway = {},
  elevFt = 0,
  oatC = 24,
  qnhHpa = 1013,
  windDir = 290,
  windSpd = 10,
  surfaceCondition = "DRY", // DRY | WET | SLUSH | SNOW
  flapsSetting = "",
  bleeds = "ON", // ON | OFF | APU
  antiIce = "OFF", // OFF | ENG | ENG_WING
  thrustMode = "TOGA", // TOGA | FLEX
  antiSkid = "OPERATIVE", // OPERATIVE | INOP
  obstacleClearancePenaltyKg = 0,
}) {
  const spec = getAircraftRtowSpec(aircraft, fpProfile, wbConfig);
  const mtow = spec.mtow;
  const mlw = spec.mlw;

  const rwyHdg = Number(runway?.hdg) || 110;
  const tora = Math.max(800, Number(runway?.tora) || 3000);
  const toda = Math.max(tora, Number(runway?.toda) || tora);
  const asda = Math.max(tora, Number(runway?.asda) || tora);
  const lda = Math.max(800, Number(runway?.lda) || tora);
  const slope = Number(runway?.slope) || 0;

  // Pressure Altitude & ISA
  const pressureAltFt = Math.round(Number(elevFt) + (1013.25 - Number(qnhHpa || 1013)) * 27);
  const isaTempC = 15 - (pressureAltFt / 1000) * 1.98;
  const isaDevC = Math.round(Number(oatC) - isaTempC);

  // Wind Components relative to runway heading
  const relRad = ((Number(windDir) - rwyHdg) * Math.PI) / 180;
  const headwindKt = Math.round(Number(windSpd) * Math.cos(relRad)); // negative = tailwind
  const crosswindKt = Math.round(Math.abs(Number(windSpd) * Math.sin(relRad)));

  // Flap adjustment (higher flap helps field length slightly, penalizes climb slightly)
  const flapIdx = Math.max(0, spec.flapsOptions.indexOf(flapsSetting || spec.defaultFlaps));
  const fieldFlapBonusKg = flapIdx * Math.round(mtow * 0.012);
  const climbFlapPenaltyKg = flapIdx * Math.round(mtow * 0.016);

  // Field Length Limit Weight
  const rwyDeltaM = tora - spec.refToraM;
  const lengthAdjustmentKg = rwyDeltaM >= 0
    ? Math.round(rwyDeltaM * (mtow / 10000) * 1.45)
    : Math.round(rwyDeltaM * (mtow / 10000) * 2.35);

  const windAdjustmentKg =
    headwindKt >= 0
      ? Math.round(headwindKt * (mtow * 0.0022))
      : Math.round(headwindKt * (mtow * 0.0085)); // tailwind penalty ~4x stronger

  const slopeAdjustmentKg = Math.round(-slope * (mtow * 0.014));
  const tempOverIsaField = Math.max(0, Number(oatC) - 15);
  const tempFieldPenaltyKg = Math.round(tempOverIsaField * spec.tempPenaltyKgPerC * 0.65);
  const altFieldPenaltyKg = Math.round(Math.max(0, pressureAltFt / 1000) * spec.altPenaltyKgPer1000ft * 0.72);

  const bleedDeltaKg = bleeds === "OFF" || bleeds === "APU" ? spec.bleedsOffBonusKg : 0;
  const antiIceDeltaKg =
    antiIce === "ENG_WING"
      ? -Math.round(spec.antiIcePenaltyKg * 1.45)
      : antiIce === "ENG"
      ? -spec.antiIcePenaltyKg
      : 0;

  const surfacePenaltyKg =
    surfaceCondition === "WET"
      ? spec.wetRunwayPenaltyKg
      : surfaceCondition === "SLUSH"
      ? spec.contamPenaltyKg
      : surfaceCondition === "SNOW"
      ? Math.round(spec.contamPenaltyKg * 0.78)
      : 0;

  const antiSkidPenaltyKg = antiSkid === "INOP" ? Math.round(mtow * 0.085) : 0;

  const fieldLimitKg = Math.max(
    Math.round(mtow * 0.55),
    Math.round(
      mtow +
        Math.min(Math.round(mtow * 0.06), lengthAdjustmentKg) +
        fieldFlapBonusKg +
        windAdjustmentKg +
        slopeAdjustmentKg -
        tempFieldPenaltyKg -
        altFieldPenaltyKg +
        bleedDeltaKg +
        antiIceDeltaKg -
        surfacePenaltyKg -
        antiSkidPenaltyKg
    )
  );

  // WAT Climb Limit Weight (Second-Segment OEI)
  const tempExcessClimb = Math.max(0, Number(oatC) - 22);
  const climbLimitKg = Math.max(
    Math.round(mtow * 0.58),
    Math.round(
      mtow * 1.03 -
        tempExcessClimb * spec.tempPenaltyKgPerC -
        Math.max(0, pressureAltFt / 1000) * spec.altPenaltyKgPer1000ft -
        climbFlapPenaltyKg +
        bleedDeltaKg +
        antiIceDeltaKg
    )
  );

  // Obstacle Limit Weight
  const obstacleLimitKg = Math.max(
    Math.round(mtow * 0.55),
    Math.round(mtow * 1.04 - Number(obstacleClearancePenaltyKg || 0) - tempExcessClimb * spec.tempPenaltyKgPerC * 0.5)
  );

  // Tire Speed & Brake Energy Limit
  const tailwindTirePenaltyKg = headwindKt < 0 ? Math.abs(headwindKt) * Math.round(mtow * 0.004) : 0;
  const tireBrakeLimitKg = Math.round(
    Math.min(spec.tireLimitKg, spec.brakeEnergyLimitKg) -
      Math.max(0, Number(oatC) - 32) * (spec.tempPenaltyKgPerC * 0.5) -
      tailwindTirePenaltyKg -
      (surfaceCondition === "WET" ? Math.round(spec.wetRunwayPenaltyKg * 0.25) : 0)
  );

  const limitsBreakdown = [
    { code: "FIELD", labelAr: "حد طول المدرج", labelEn: "Field Length", wtKg: fieldLimitKg },
    { code: "CLIMB", labelAr: "حد التسلق (WAT)", labelEn: "WAT Climb (OEI)", wtKg: climbLimitKg },
    { code: "OBSTACLE", labelAr: "حد العوائق", labelEn: "Obstacle Clear", wtKg: obstacleLimitKg },
    { code: "TIRE_BRAKE", labelAr: "الإطارات والمكابح", labelEn: "Tire / Brake", wtKg: tireBrakeLimitKg },
    { code: "STRUCTURAL", labelAr: "الوزن الهيكلي MTOW", labelEn: "Structural MTOW", wtKg: mtow },
  ];

  const sortedLimits = [...limitsBreakdown].sort((a, b) => a.wtKg - b.wtKg);
  const limiting = sortedLimits[0];
  const rtowKg = limiting.wtKg;
  const towKg = Number(actualTowKg) || Math.round(rtowKg * 0.86);
  const marginKg = rtowKg - towKg;
  const withinRtow = marginKg >= 0 && headwindKt >= -spec.maxTailwindKt && crosswindKt <= spec.maxCrosswindKt;

  // Assumed / FLEX Temperature when actual TOW < RTOW
  const weightHeadroomKg = Math.max(0, rtowKg - towKg);
  const maxFlexCapC = Math.max(Number(oatC), 52);
  const flexTempC =
    thrustMode === "FLEX" && weightHeadroomKg > 0
      ? Math.min(maxFlexCapC, Math.round(Number(oatC) + weightHeadroomKg / Math.max(55, spec.tempPenaltyKgPerC)))
      : Number(oatC);

  // Dynamic V-Speeds scaled by actual TOW ratio
  const wtRatio = Math.max(0.65, Math.min(1.05, towKg / Math.max(1000, mtow)));
  const wetV1Adj = surfaceCondition !== "DRY" ? -5 : 0;
  const flapSpdAdj = -flapIdx * 3;
  const v1Kt = Math.max(95, Math.round(spec.v1BaseKt * Math.sqrt(wtRatio) + wetV1Adj + flapSpdAdj));
  const vrKt = Math.max(v1Kt + 3, Math.round(spec.vrBaseKt * Math.sqrt(wtRatio) + flapSpdAdj));
  const v2Kt = Math.max(vrKt + 5, Math.round(spec.v2BaseKt * Math.sqrt(wtRatio) + flapSpdAdj));
  const lwRatio = Math.max(0.65, Math.min(1.05, (Number(actualLwKg) || towKg * 0.9) / Math.max(1000, mlw)));
  const vrefKt = Math.max(98, Math.round(spec.vrefBaseKt * Math.sqrt(lwRatio)));

  // Takeoff Distance Required (TODR), Accelerate-Stop (ASD), Landing Distance (LDR)
  const densityFactor = 1 + Math.max(0, pressureAltFt / 1000) * 0.045 + Math.max(0, Number(oatC) - 15) * 0.008;
  const windDistFactor = headwindKt >= 0 ? Math.max(0.82, 1 - headwindKt * 0.007) : 1 + Math.abs(headwindKt) * 0.022;
  const surfDistFactor =
    surfaceCondition === "WET" ? 1.15 : surfaceCondition === "SLUSH" ? 1.32 : surfaceCondition === "SNOW" ? 1.24 : 1.0;
  const flexDistFactor = thrustMode === "FLEX" && flexTempC > oatC ? 1 + (flexTempC - oatC) * 0.005 : 1.0;

  const todrM = Math.min(
    toda + 450,
    Math.round(spec.refTodrSlM * Math.pow(wtRatio, 1.35) * densityFactor * windDistFactor * surfDistFactor * flexDistFactor)
  );
  const asdM = Math.round(todrM * (surfaceCondition !== "DRY" ? 1.06 : 0.96) * (antiSkid === "INOP" ? 1.22 : 1));
  const ldrM = Math.round(spec.refLdrSlM * Math.pow(lwRatio, 1.1) * densityFactor * (surfaceCondition !== "DRY" ? 1.15 : 1));

  // Regulatory alerts
  const alerts = [];
  if (marginKg < 0) {
    alerts.push({
      ar: `وزن الإقلاع الفعلي (${towKg.toLocaleString()} kg) يتجاوز RTOW (${rtowKg.toLocaleString()} kg) بفارق ${Math.abs(marginKg).toLocaleString()} kg`,
      en: `Actual TOW (${towKg.toLocaleString()} kg) exceeds RTOW (${rtowKg.toLocaleString()} kg) by ${Math.abs(marginKg).toLocaleString()} kg`,
    });
  }
  if (headwindKt < -spec.maxTailwindKt) {
    alerts.push({
      ar: `الرياح الخلفية (${Math.abs(headwindKt)} kt) تتجاوز الحد المسموح (${spec.maxTailwindKt} kt)`,
      en: `Tailwind (${Math.abs(headwindKt)} kt) exceeds aircraft limit (${spec.maxTailwindKt} kt)`,
    });
  }
  if (crosswindKt > spec.maxCrosswindKt) {
    alerts.push({
      ar: `الرياح الجانبية (${crosswindKt} kt) تتجاوز الحد المسموح (${spec.maxCrosswindKt} kt)`,
      en: `Crosswind (${crosswindKt} kt) exceeds limit (${spec.maxCrosswindKt} kt)`,
    });
  }
  if (todrM > toda) {
    alerts.push({
      ar: `مسافة الإقلاع المطلوبة TODR (${todrM}m) تتجاوز المساحة المتاحة TODA (${toda}m)`,
      en: `TODR (${todrM}m) exceeds available TODA (${toda}m)`,
    });
  }
  if (asdM > asda) {
    alerts.push({
      ar: `مسافة التوقف الطارئ ASD (${asdM}m) تتجاوز ASDA (${asda}m)`,
      en: `Accelerate-Stop Distance (${asdM}m) exceeds ASDA (${asda}m)`,
    });
  }

  return {
    spec,
    pressureAltFt,
    isaTempC: Math.round(isaTempC),
    isaDevC,
    headwindKt,
    crosswindKt,
    flapsUsed: flapsSetting || spec.defaultFlaps,
    rtowKg,
    towKg,
    marginKg,
    withinRtow: withinRtow && alerts.length === 0,
    limiting,
    limitsBreakdown,
    flexTempC,
    v1Kt,
    vrKt,
    v2Kt,
    vrefKt,
    todrM,
    asdM,
    ldrM,
    tora,
    toda,
    asda,
    lda,
    alerts,
  };
}

/* ─── Printable RTOW Takeoff Performance Analysis HTML ─── */
export function buildRtowPrintableHtml({
  aircraft = {},
  flightNo = "",
  depIcao = "",
  runway = {},
  env = {},
  perfResult,
  settings = {},
  langMode = "bi",
  withStamp = false,
}) {
  const isArOnly = langMode === "ar";
  const isEnOnly = langMode === "en";
  const dir = isEnOnly ? "ltr" : "rtl";
  const L = (ar, en) => (isArOnly ? ar : isEnOnly ? en : `${ar} / ${en}`);
  const logoSrc = settings?.logo ? toDisplayImageUrl(settings.logo) : "";
  const stampSrc = withStamp && settings?.companyStamp ? toDisplayImageUrl(settings.companyStamp) : "";
  const r = perfResult;

  return `<!DOCTYPE html>
<html dir="${dir}" lang="${isEnOnly ? "en" : "ar"}">
<head>
  <meta charset="utf-8" />
  <title>RTOW PERFORMANCE - ${aircraft?.reg || ""} - ${depIcao} RWY ${runway?.id || ""}</title>
  <style>
    @page { size: A4 portrait; margin: 12mm; }
    * { box-sizing: border-box; font-family: Arial, Tahoma, sans-serif; }
    body { margin: 0; color: #0f172a; font-size: 11px; line-height: 1.4; }
    .hdr { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #16325c; padding-bottom: 8px; margin-bottom: 10px; }
    .hdr-title { font-size: 16px; font-weight: 800; color: #16325c; }
    .banner { padding: 8px 12px; border-radius: 6px; font-weight: 800; text-align: center; margin-bottom: 10px; }
    .banner.ok { background: #d1fae5; color: #065f46; border: 1px solid #34d399; }
    .banner.bad { background: #ffe4e6; color: #9f1239; border: 1px solid #fb7185; }
    .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 10px; }
    .box { border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px; background: #f8fafc; }
    .box h4 { margin: 0 0 6px 0; font-size: 11px; border-bottom: 1px solid #cbd5e1; padding-bottom: 3px; color: #16325c; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
    th, td { border: 1px solid #cbd5e1; padding: 5px 8px; font-size: 10.5px; text-align: start; }
    th { background: #e2e8f0; }
    .mono { font-family: "Courier New", monospace; font-weight: 700; }
    .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 10px; }
    .kpi { border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px; text-align: center; background: #fff; }
    .kpi-lbl { font-size: 9.5px; color: #64748b; font-weight: 700; }
    .kpi-val { font-size: 15px; font-weight: 800; font-family: "Courier New", monospace; color: #16325c; margin-top: 2px; }
  </style>
</head>
<body>
  <div class="hdr">
    <div style="display:flex;align-items:center;gap:10px;">
      ${logoSrc ? `<img src="${logoSrc}" style="height:40px;object-fit:contain;" />` : ""}
      <div>
        <div class="hdr-title">${L("حسابات أداء الطائرة والوزن المسموح للإقلاع RTOW", "AIRCRAFT TAKEOFF PERFORMANCE (RTOW ANALYSIS)")}</div>
        <div style="font-size:10.5px;color:#475569;">${aircraft?.reg || "—"} (${aircraft?.type || ""}) · ${flightNo || "FLT"} · ${depIcao} RWY ${runway?.id || ""}</div>
      </div>
    </div>
    <div class="mono" style="text-align:end;font-size:11px;">
      ${new Date().toISOString().slice(0, 16).replace("T", " ")}Z
    </div>
  </div>

  <div class="banner ${r.withinRtow ? "ok" : "bad"}">
    ${r.withinRtow
      ? L(`مقبول للإقلاع — الهامش المتاح +${r.marginKg.toLocaleString()} kg`, `TAKEOFF PERFORMANCE WITHIN LIMITS — MARGIN +${r.marginKg.toLocaleString()} kg`)
      : L(`تنبيه أداء — الوزن أو المسافة خارج الحد المسموح (${r.marginKg.toLocaleString()} kg)`, `PERFORMANCE LIMIT ALERT (${r.marginKg.toLocaleString()} kg)`)}
  </div>

  <div class="kpi-grid">
    <div class="kpi"><div class="kpi-lbl">RTOW</div><div class="kpi-val">${r.rtowKg.toLocaleString()} kg</div></div>
    <div class="kpi"><div class="kpi-lbl">ACTUAL TOW</div><div class="kpi-val">${r.towKg.toLocaleString()} kg</div></div>
    <div class="kpi"><div class="kpi-lbl">V1 / VR / V2</div><div class="kpi-val">${r.v1Kt} / ${r.vrKt} / ${r.v2Kt} kt</div></div>
    <div class="kpi"><div class="kpi-lbl">FLEX / THRUST</div><div class="kpi-val">${env.thrustMode === "FLEX" ? `FLX ${r.flexTempC}°C` : "TOGA MAX"}</div></div>
  </div>

  <div class="grid2">
    <div class="box">
      <h4>${L("ظروف المدرج والطقس", "RUNWAY & WEATHER CONDITIONS")}</h4>
      <table>
        <tr><td>${L("المطار / المدرج", "Airport / Runway")}</td><td class="mono">${depIcao} · RWY ${runway?.id} (HDG ${runway?.hdg}°)</td></tr>
        <tr><td>TORA / TODA / ASDA</td><td class="mono">${r.tora} / ${r.toda} / ${r.asda} m</td></tr>
        <tr><td>${L("الارتفاع / الميل", "Elevation / Slope")}</td><td class="mono">${env.elevFt} ft (PA ${r.pressureAltFt} ft) / ${runway?.slope}%</td></tr>
        <tr><td>${L("الرياح / المكون", "Wind / Component")}</td><td class="mono">${String(env.windDir).padStart(3, "0")}/${env.windSpd} kt (${r.headwindKt >= 0 ? `HW +${r.headwindKt}` : `TW ${r.headwindKt}`} kt, XW ${r.crosswindKt} kt)</td></tr>
        <tr><td>OAT / QNH / ${L("السطح", "Surface")}</td><td class="mono">${env.oatC}°C (ISA${r.isaDevC >= 0 ? `+${r.isaDevC}` : r.isaDevC}) / ${env.qnhHpa} hPa / ${env.surfaceCondition}</td></tr>
      </table>
    </div>
    <div class="box">
      <h4>${L("تجهيزات الإقلاع والمسافات", "CONFIGURATION & DISTANCES")}</h4>
      <table>
        <tr><td>Flaps / Bleeds / Anti-Ice</td><td class="mono">${r.flapsUsed} · ${env.bleeds} · ${env.antiIce}</td></tr>
        <tr><td>${L("المحدد الرئيسي (Limiting Factor)", "Limiting Factor")}</td><td class="mono">${L(r.limiting.labelAr, r.limiting.labelEn)} (${r.limiting.wtKg.toLocaleString()} kg)</td></tr>
        <tr><td>TODR / TODA</td><td class="mono">${r.todrM} m / ${r.toda} m</td></tr>
        <tr><td>ASD / ASDA</td><td class="mono">${r.asdM} m / ${r.asda} m</td></tr>
        <tr><td>LDR / LDA (VREF)</td><td class="mono">${r.ldrM} m / ${r.lda} m (${r.vrefKt} kt)</td></tr>
      </table>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th>${L("معيار الحد", "Limiting Criterion")}</th>
        <th>${L("الوزن المسموح", "Max Allowed Weight")}</th>
        <th>${L("الفرق عن TOW الفعلي", "Margin vs Actual TOW")}</th>
      </tr>
    </thead>
    <tbody>
      ${r.limitsBreakdown
        .map(
          (row) =>
            `<tr style="${row.code === r.limiting.code ? "background:#fef3c7;font-weight:700;" : ""}">
              <td>${L(row.labelAr, row.labelEn)}${row.code === r.limiting.code ? " ★ LIMITING" : ""}</td>
              <td class="mono">${row.wtKg.toLocaleString()} kg</td>
              <td class="mono">${row.wtKg - r.towKg >= 0 ? `+${(row.wtKg - r.towKg).toLocaleString()}` : (row.wtKg - r.towKg).toLocaleString()} kg</td>
            </tr>`
        )
        .join("")}
    </tbody>
  </table>

  ${stampSrc ? `<div style="text-align:end;margin-top:12px;"><img src="${stampSrc}" style="height:52px;object-fit:contain;" /></div>` : ""}
</body>
</html>`;
}
