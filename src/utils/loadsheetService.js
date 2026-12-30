/* ═══════════════════════════════════════════════════════════
 * LOADSHEET SERVICE — Weight & Balance Engine + Per-Aircraft Configs
 * Tier 2 Storage: localStorage + Google Sheets AppConfig
 * Supports %MAC and CG Arm modes, PAX Cabin Zones, Cargo Holds,
 * Fuel Density/Burn, Structural Weight Limits & Envelope Polygon Checks
 * ═══════════════════════════════════════════════════════════ */
import { appConfigAPI, toDisplayImageUrl } from "../api";
import { enqueueOfflineAction, isNavigatorOnline } from "./offlineSyncService";

export const LOADSHEET_CONFIGS_KEY = "aeroops_loadsheet_configs";
export const LOADSHEET_RECORDS_KEY = "aeroops_loadsheet_records";
const LS_CONFIGS_STORAGE = "aeroops.loadsheetConfigs";
const LS_RECORDS_STORAGE = "aeroops.loadsheetRecords";
export const LOADSHEET_UPDATED_EVENT = "aeroops:loadsheetUpdated";

export const AIRCRAFT_WB_PRESETS = {
  CRJ9: {
    id: "CRJ9",
    name: "Bombardier CRJ-900",
    cgUnit: "%MAC",
    weightUnit: "kg",
    bew: 21500,
    bewArm: 18.45,
    lemac: 16.95,
    macLength: 3.12,
    mzfw: 31751,
    mtow: 38329,
    mlw: 34019,
    mrw: 38555,
    maxFuelKg: 8888,
    fuelArm: 18.3,
    fuelDensity: 0.8,
    cockpitCrewStdWt: 85,
    cabinCrewStdWt: 75,
    stdPaxWt: 84,
    crewArm: 6.2,
    pantryWt: 180,
    pantryArm: 9.8,
    zones: [
      { id: "OA", name: "Zone A (Fwd)", maxPax: 30, arm: 11.8 },
      { id: "OB", name: "Zone B (Mid)", maxPax: 30, arm: 17.6 },
      { id: "OC", name: "Zone C (Aft)", maxPax: 30, arm: 23.4 },
    ],
    holds: [
      { id: "C1", name: "Fwd Cargo", maxKg: 1200, arm: 13.5 },
      { id: "C2", name: "Aft Cargo", maxKg: 1650, arm: 26.8 },
    ],
    envelope: [
      { weight: 21000, fwd: 10.0, aft: 33.5 },
      { weight: 24500, fwd: 10.5, aft: 35.0 },
      { weight: 31751, fwd: 12.0, aft: 35.2 },
      { weight: 35800, fwd: 13.8, aft: 34.4 },
      { weight: 38555, fwd: 15.5, aft: 32.8 },
    ],
  },
  B738: {
    id: "B738",
    name: "Boeing 737-800",
    cgUnit: "%MAC",
    weightUnit: "kg",
    bew: 41413,
    bewArm: 16.45,
    lemac: 15.9,
    macLength: 3.96,
    mzfw: 62732,
    mtow: 79016,
    mlw: 66361,
    mrw: 79242,
    maxFuelKg: 20894,
    fuelArm: 16.85,
    fuelDensity: 0.8,
    cockpitCrewStdWt: 85,
    cabinCrewStdWt: 75,
    stdPaxWt: 84,
    crewArm: 4.5,
    pantryWt: 450,
    pantryArm: 12.2,
    zones: [
      { id: "OA", name: "Zone A (Rows 1-10)", maxPax: 60, arm: 10.6 },
      { id: "OB", name: "Zone B (Rows 11-21)", maxPax: 66, arm: 17.1 },
      { id: "OC", name: "Zone C (Rows 22-32)", maxPax: 63, arm: 24.0 },
    ],
    holds: [
      { id: "C1", name: "Hold 1 (Fwd)", maxKg: 3400, arm: 11.2 },
      { id: "C2", name: "Hold 2 (Aft)", maxKg: 4200, arm: 23.4 },
    ],
    envelope: [
      { weight: 41000, fwd: 8.5, aft: 30.5 },
      { weight: 52000, fwd: 9.4, aft: 32.8 },
      { weight: 62732, fwd: 11.0, aft: 33.2 },
      { weight: 71500, fwd: 12.6, aft: 32.0 },
      { weight: 79242, fwd: 14.5, aft: 29.8 },
    ],
  },
  A320: {
    id: "A320",
    name: "Airbus A320",
    cgUnit: "%MAC",
    weightUnit: "kg",
    bew: 42400,
    bewArm: 18.7,
    lemac: 17.8,
    macLength: 4.19,
    mzfw: 62500,
    mtow: 78000,
    mlw: 66000,
    mrw: 78400,
    maxFuelKg: 19000,
    fuelArm: 18.85,
    fuelDensity: 0.8,
    cockpitCrewStdWt: 85,
    cabinCrewStdWt: 75,
    stdPaxWt: 84,
    crewArm: 5.1,
    pantryWt: 420,
    pantryArm: 13.0,
    zones: [
      { id: "OA", name: "Zone A (Fwd)", maxPax: 60, arm: 12.1 },
      { id: "OB", name: "Zone B (Mid)", maxPax: 60, arm: 18.9 },
      { id: "OC", name: "Zone C (Aft)", maxPax: 60, arm: 25.4 },
    ],
    holds: [
      { id: "C1", name: "Hold 1 (Fwd)", maxKg: 3402, arm: 13.2 },
      { id: "C2", name: "Hold 3/4 (Aft)", maxKg: 4536, arm: 25.6 },
      { id: "C5", name: "Hold 5 (Bulk)", maxKg: 1497, arm: 29.8 },
    ],
    envelope: [
      { weight: 42000, fwd: 17.0, aft: 37.5 },
      { weight: 52500, fwd: 17.4, aft: 39.6 },
      { weight: 62500, fwd: 18.2, aft: 40.2 },
      { weight: 71000, fwd: 19.3, aft: 38.8 },
      { weight: 78400, fwd: 20.5, aft: 37.0 },
    ],
  },
  CL60: {
    id: "CL60",
    name: "Challenger 605 / Business Jet",
    cgUnit: "%MAC",
    weightUnit: "kg",
    bew: 12200,
    bewArm: 10.72,
    lemac: 10.1,
    macLength: 2.38,
    mzfw: 14515,
    mtow: 21863,
    mlw: 17237,
    mrw: 21954,
    maxFuelKg: 9072,
    fuelArm: 10.68,
    fuelDensity: 0.8,
    cockpitCrewStdWt: 85,
    cabinCrewStdWt: 75,
    stdPaxWt: 86,
    crewArm: 5.2,
    pantryWt: 120,
    pantryArm: 6.4,
    zones: [
      { id: "OA", name: "Fwd Club", maxPax: 6, arm: 8.6 },
      { id: "OB", name: "Aft Conference", maxPax: 6, arm: 11.4 },
    ],
    holds: [{ id: "C1", name: "Aft Baggage", maxKg: 680, arm: 13.9 }],
    envelope: [
      { weight: 12000, fwd: 16.0, aft: 33.8 },
      { weight: 14515, fwd: 16.8, aft: 35.0 },
      { weight: 17237, fwd: 17.5, aft: 34.8 },
      { weight: 19800, fwd: 18.3, aft: 34.0 },
      { weight: 21954, fwd: 19.2, aft: 33.0 },
    ],
  },
  E145: {
    id: "E145",
    name: "Embraer ERJ-145LR (50 Pax)",
    cgUnit: "%MAC",
    weightUnit: "kg",
    bew: 12800,
    bewArm: 14.1,
    lemac: 13.45,
    macLength: 2.65,
    mzfw: 18400,
    mtow: 22600,
    mlw: 19800,
    mrw: 22740,
    maxFuelKg: 5187,
    fuelArm: 14.3,
    fuelDensity: 0.8,
    cockpitCrewStdWt: 85,
    cabinCrewStdWt: 75,
    stdPaxWt: 84,
    crewArm: 5.2,
    pantryWt: 120,
    pantryArm: 7.4,
    zones: [
      { id: "OA", name: "Zone A (Rows 1-6)", maxPax: 18, arm: 9.8 },
      { id: "OB", name: "Zone B (Rows 7-12)", maxPax: 18, arm: 13.9 },
      { id: "OC", name: "Zone C (Rows 13-17)", maxPax: 14, arm: 17.8 },
    ],
    holds: [
      { id: "C1", name: "Aft Baggage Compartment", maxKg: 1200, arm: 20.6 },
    ],
    envelope: [
      { weight: 12500, fwd: 14.0, aft: 37.5 },
      { weight: 15800, fwd: 14.5, aft: 38.8 },
      { weight: 18400, fwd: 15.2, aft: 39.2 },
      { weight: 20800, fwd: 16.3, aft: 38.2 },
      { weight: 22740, fwd: 17.5, aft: 36.8 },
    ],
  },
  GENERIC: {
    id: "GENERIC",
    name: "Standard Commercial / Charter",
    cgUnit: "%MAC",
    weightUnit: "kg",
    bew: 18000,
    bewArm: 15.2,
    lemac: 14.3,
    macLength: 3.0,
    mzfw: 26000,
    mtow: 34000,
    mlw: 30000,
    mrw: 34200,
    maxFuelKg: 9500,
    fuelArm: 15.1,
    fuelDensity: 0.8,
    cockpitCrewStdWt: 85,
    cabinCrewStdWt: 75,
    stdPaxWt: 84,
    crewArm: 5.8,
    pantryWt: 160,
    pantryArm: 9.0,
    zones: [
      { id: "OA", name: "Zone A (Fwd)", maxPax: 20, arm: 10.5 },
      { id: "OB", name: "Zone B (Mid)", maxPax: 20, arm: 15.3 },
      { id: "OC", name: "Zone C (Aft)", maxPax: 20, arm: 20.1 },
    ],
    holds: [
      { id: "C1", name: "Fwd Baggage", maxKg: 1000, arm: 11.0 },
      { id: "C2", name: "Aft Baggage", maxKg: 1400, arm: 21.5 },
    ],
    envelope: [
      { weight: 18000, fwd: 12.0, aft: 33.8 },
      { weight: 22000, fwd: 12.8, aft: 35.4 },
      { weight: 26000, fwd: 14.0, aft: 36.0 },
      { weight: 30500, fwd: 15.1, aft: 34.8 },
      { weight: 34200, fwd: 16.5, aft: 33.0 },
    ],
  },
};

export function detectPresetKey(aircraft) {
  const hay = `${aircraft?.icaoCode || ""} ${aircraft?.type || ""}`.toUpperCase();
  if (/E145|ERJ|145|E135|E170|E190/.test(hay)) return "E145";
  if (/CRJ|CL65/.test(hay)) return "CRJ9";
  if (/B73|737/.test(hay)) return "B738";
  if (/A318|A319|A320|A321|320/.test(hay)) return "A320";
  if (/CL60|CHALLENGER|G550|G650|G450|FALCON|F900|H25|LEAR/.test(hay)) return "CL60";
  return "GENERIC";
}

export function buildDefaultAircraftLoadsheetConfig(aircraft, presetOverrideKey) {
  const presetKey = presetOverrideKey || detectPresetKey(aircraft);
  const p = AIRCRAFT_WB_PRESETS[presetKey] || AIRCRAFT_WB_PRESETS.GENERIC;
  const reg = String(aircraft?.reg || "").toUpperCase().trim();
  const customMtow = Number(aircraft?.mtowKg) || 0;
  const customPax = Number(aircraft?.maxPax) || 0;

  return {
    reg,
    presetKey,
    cgUnit: p.cgUnit || "%MAC",
    weightUnit: p.weightUnit || "kg",
    bew: p.bew,
    bewArm: p.bewArm,
    lemac: p.lemac,
    macLength: p.macLength,
    mzfw: p.mzfw,
    mtow: customMtow > 0 ? customMtow : p.mtow,
    mlw: customMtow > 0 ? Math.round(customMtow * 0.89) : p.mlw,
    mrw: customMtow > 0 ? Math.round(customMtow * 1.006) : p.mrw,
    maxFuelKg: p.maxFuelKg,
    fuelArm: p.fuelArm,
    fuelDensity: p.fuelDensity || 0.8,
    cockpitCrewStdWt: p.cockpitCrewStdWt || 85,
    cabinCrewStdWt: p.cabinCrewStdWt || 75,
    stdPaxWt: p.stdPaxWt || 84,
    crewArm: p.crewArm,
    pantryWt: p.pantryWt,
    pantryArm: p.pantryArm,
    zones: p.zones.map((z, idx) => ({
      ...z,
      maxPax:
        customPax > 0 && idx === 0 && p.zones.length === 1
          ? customPax
          : z.maxPax,
    })),
    holds: p.holds.map((h) => ({ ...h })),
    envelope: p.envelope.map((e) => ({ ...e })),
    notes: "",
    updatedAt: new Date().toISOString(),
  };
}

export function readLoadsheetConfigs() {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(LS_CONFIGS_STORAGE);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function saveLoadsheetConfigs(configsMap) {
  const clean = configsMap && typeof configsMap === "object" ? configsMap : {};
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(LS_CONFIGS_STORAGE, JSON.stringify(clean));
    } catch {}
  }
  appConfigAPI.set(LOADSHEET_CONFIGS_KEY, clean).catch(() => {});
  return clean;
}

export function readLoadsheetRecords() {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LS_RECORDS_STORAGE);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLoadsheetRecords(records, queuedRecord = null) {
  const clean = (Array.isArray(records) ? records : []).slice(0, 80);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(LS_RECORDS_STORAGE, JSON.stringify(clean));
    } catch {}
    try {
      window.dispatchEvent(new CustomEvent(LOADSHEET_UPDATED_EVENT, { detail: clean }));
    } catch {}
  }

  const targetRec = queuedRecord || clean[0] || null;
  if (!isNavigatorOnline()) {
    enqueueOfflineAction({
      type: "SAVE_LOADSHEET",
      key: targetRec?.id ? String(targetRec.id) : "loadsheet_sync",
      payload: { record: targetRec },
      labelAr: `حفظ لودشيت ${targetRec?.flightNo || targetRec?.reg || ""}`.trim(),
      labelEn: `Save Loadsheet ${targetRec?.flightNo || targetRec?.reg || ""}`.trim(),
    });
    return clean;
  }

  appConfigAPI.set(LOADSHEET_RECORDS_KEY, clean).catch(() => {
    enqueueOfflineAction({
      type: "SAVE_LOADSHEET",
      key: targetRec?.id ? String(targetRec.id) : "loadsheet_sync",
      payload: { record: targetRec },
      labelAr: `حفظ لودشيت ${targetRec?.flightNo || targetRec?.reg || ""}`.trim(),
      labelEn: `Save Loadsheet ${targetRec?.flightNo || targetRec?.reg || ""}`.trim(),
    });
  });
  return clean;
}

export async function hydrateLoadsheetFromSheet() {
  try {
    const [remoteConfigs, remoteRecords] = await Promise.all([
      appConfigAPI.get(LOADSHEET_CONFIGS_KEY).catch(() => null),
      appConfigAPI.get(LOADSHEET_RECORDS_KEY).catch(() => null),
    ]);
    if (
      remoteConfigs &&
      typeof remoteConfigs === "object" &&
      !Array.isArray(remoteConfigs) &&
      Object.keys(remoteConfigs).length > 0 &&
      typeof window !== "undefined"
    ) {
      window.localStorage.setItem(LS_CONFIGS_STORAGE, JSON.stringify(remoteConfigs));
    }
    if (
      Array.isArray(remoteRecords) &&
      remoteRecords.length > 0 &&
      typeof window !== "undefined"
    ) {
      window.localStorage.setItem(LS_RECORDS_STORAGE, JSON.stringify(remoteRecords));
    }
    return {
      configs: remoteConfigs || readLoadsheetConfigs(),
      records: remoteRecords || readLoadsheetRecords(),
    };
  } catch {
    return {
      configs: readLoadsheetConfigs(),
      records: readLoadsheetRecords(),
    };
  }
}

/* ═══ Interpolate Forward / Aft CG Envelope Limits at Any Weight ═══ */
export function getEnvelopeBoundsAtWeight(envelope = [], weight = 0) {
  const pts = (Array.isArray(envelope) ? envelope : [])
    .map((p) => ({
      weight: Number(p.weight) || 0,
      fwd: Number(p.fwd) || 0,
      aft: Number(p.aft) || 0,
    }))
    .filter((p) => p.weight > 0)
    .sort((a, b) => a.weight - b.weight);

  if (pts.length === 0) return { fwd: null, aft: null };
  if (pts.length === 1 || weight <= pts[0].weight) {
    return { fwd: pts[0].fwd, aft: pts[0].aft };
  }
  if (weight >= pts[pts.length - 1].weight) {
    const last = pts[pts.length - 1];
    return { fwd: last.fwd, aft: last.aft };
  }
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (weight >= a.weight && weight <= b.weight) {
      const span = b.weight - a.weight || 1;
      const ratio = (weight - a.weight) / span;
      return {
        fwd: a.fwd + (b.fwd - a.fwd) * ratio,
        aft: a.aft + (b.aft - a.aft) * ratio,
      };
    }
  }
  return { fwd: pts[0].fwd, aft: pts[0].aft };
}

export function armToMacPercent(arm, config) {
  const macLen = Number(config?.macLength) || 0;
  const lemac = Number(config?.lemac) || 0;
  if (!macLen) return arm;
  return ((arm - lemac) / macLen) * 100;
}

export function macPercentToArm(macPct, config) {
  const macLen = Number(config?.macLength) || 0;
  const lemac = Number(config?.lemac) || 0;
  if (!macLen) return macPct;
  return lemac + (macPct / 100) * macLen;
}

/* Compute realistic operational curtailment inset (cabin movement / catering tolerance buffer) */
export function buildCurtailedEnvelope(envelope = [], marginPct = 1.6) {
  const pts = (Array.isArray(envelope) ? envelope : [])
    .map((p) => ({
      weight: Number(p.weight) || 0,
      fwd: Number(p.fwd) || 0,
      aft: Number(p.aft) || 0,
    }))
    .filter((p) => p.weight > 0)
    .sort((a, b) => a.weight - b.weight);
  if (pts.length < 2) return [];
  return pts.map((p) => {
    const span = Math.max(0, p.aft - p.fwd);
    const pad = Math.min(marginPct, span * 0.14);
    return {
      weight: p.weight,
      fwd: Number((p.fwd + pad).toFixed(2)),
      aft: Number((p.aft - pad).toFixed(2)),
    };
  });
}

/* ═══ Core Weight & Balance Calculation ═══ */
export function calculateLoadsheet(config, input) {
  const cfg = config || buildDefaultAircraftLoadsheetConfig({ reg: "" });
  const zones = Array.isArray(cfg.zones) ? cfg.zones : [];
  const holds = Array.isArray(cfg.holds) ? cfg.holds : [];

  const cockpitCrewCount = Math.max(0, Number(input?.cockpitCrewCount ?? 2) || 0);
  const cabinCrewCount = Math.max(0, Number(input?.cabinCrewCount ?? 1) || 0);
  const paxWeightUnit =
    Number(input?.paxAvgWeight) > 0
      ? Number(input.paxAvgWeight)
      : Number(cfg.stdPaxWt) || 84;

  const bew = Math.max(0, Number(cfg.bew) || 0);
  const bewArm = Number(cfg.bewArm) || 0;
  const crewWeight =
    cockpitCrewCount * (Number(cfg.cockpitCrewStdWt) || 85) +
    cabinCrewCount * (Number(cfg.cabinCrewStdWt) || 75);
  const crewArm = Number(cfg.crewArm ?? bewArm) || 0;
  const pantryWt = Math.max(0, Number(input?.pantryWt ?? cfg.pantryWt) || 0);
  const pantryArm = Number(cfg.pantryArm ?? bewArm) || 0;

  const dow = bew + crewWeight + pantryWt;
  const dowMoment = bew * bewArm + crewWeight * crewArm + pantryWt * pantryArm;
  const dowArm = dow > 0 ? dowMoment / dow : 0;

  // Cabin PAX by Zone
  const zonePaxMap = input?.zonePax || {};
  let totalPax = 0;
  let totalPaxWeight = 0;
  let paxMoment = 0;
  const zoneBreakdown = zones.map((z) => {
    const count = Math.max(0, Number(zonePaxMap[z.id] ?? 0) || 0);
    const wt = count * paxWeightUnit;
    const arm = Number(z.arm) || bewArm;
    totalPax += count;
    totalPaxWeight += wt;
    paxMoment += wt * arm;
    return {
      ...z,
      count,
      weight: Math.round(wt),
      overCapacity: Number(z.maxPax) > 0 && count > Number(z.maxPax),
    };
  });

  // Cargo / Baggage Holds
  const holdWeightMap = input?.holdWeights || {};
  let totalCargoWeight = 0;
  let cargoMoment = 0;
  const holdBreakdown = holds.map((h) => {
    const wt = Math.max(0, Number(holdWeightMap[h.id] ?? 0) || 0);
    const arm = Number(h.arm) || bewArm;
    totalCargoWeight += wt;
    cargoMoment += wt * arm;
    return {
      ...h,
      weight: Math.round(wt),
      overCapacity: Number(h.maxKg) > 0 && wt > Number(h.maxKg),
    };
  });

  const payload = totalPaxWeight + totalCargoWeight;
  const zfw = dow + payload;
  const zfwMoment = dowMoment + paxMoment + cargoMoment;
  const zfwArm = zfw > 0 ? zfwMoment / zfw : 0;

  // Fuel
  const fuelArm = Number(cfg.fuelArm ?? bewArm) || 0;
  const blockFuel = Math.max(0, Number(input?.blockFuelKg ?? 0) || 0);
  const taxiFuel = Math.max(0, Number(input?.taxiFuelKg ?? 0) || 0);
  const tripFuel = Math.max(0, Number(input?.tripFuelKg ?? 0) || 0);
  const takeoffFuel = Math.max(0, blockFuel - taxiFuel);
  const landingFuel = Math.max(0, takeoffFuel - tripFuel);

  const rw = zfw + blockFuel;
  const tow = zfw + takeoffFuel;
  const lw = zfw + landingFuel;

  const towMoment = zfwMoment + takeoffFuel * fuelArm;
  const lwMoment = zfwMoment + landingFuel * fuelArm;
  const towArm = tow > 0 ? towMoment / tow : 0;
  const lwArm = lw > 0 ? lwMoment / lw : 0;

  const useMac = cfg.cgUnit !== "ARM";
  const zfwCg = useMac ? armToMacPercent(zfwArm, cfg) : zfwArm;
  const towCg = useMac ? armToMacPercent(towArm, cfg) : towArm;
  const lwCg = useMac ? armToMacPercent(lwArm, cfg) : lwArm;
  const dowCg = useMac ? armToMacPercent(dowArm, cfg) : dowArm;

  // Limits Check
  const mzfw = Number(cfg.mzfw) || 0;
  const mtow = Number(cfg.mtow) || 0;
  const mlw = Number(cfg.mlw) || 0;
  const mrw = Number(cfg.mrw) || mtow;
  const maxFuelKg = Number(cfg.maxFuelKg) || 0;

  const allowedZfw = mzfw > 0 ? mzfw - dow : Infinity;
  const allowedTow = mtow > 0 ? mtow - dow - takeoffFuel : Infinity;
  const allowedLw = mlw > 0 ? mlw - dow - landingFuel : Infinity;
  const maxAllowedTrafficLoad = Math.max(
    0,
    Math.round(Math.min(allowedZfw, allowedTow, allowedLw))
  );
  const underload = Math.round(maxAllowedTrafficLoad - payload);

  // CG Envelope Checks
  const zfwBounds = getEnvelopeBoundsAtWeight(cfg.envelope, zfw);
  const towBounds = getEnvelopeBoundsAtWeight(cfg.envelope, tow);
  const lwBounds = getEnvelopeBoundsAtWeight(cfg.envelope, lw);

  const inBounds = (cgVal, b) =>
    b.fwd === null || b.aft === null
      ? true
      : cgVal >= b.fwd - 0.05 && cgVal <= b.aft + 0.05;

  const zfwCgOk = inBounds(zfwCg, zfwBounds);
  const towCgOk = inBounds(towCg, towBounds);
  const lwCgOk = inBounds(lwCg, lwBounds);

  const alerts = [];
  if (mzfw > 0 && zfw > mzfw) {
    alerts.push({
      code: "ZFW_OVER",
      ar: `الوزن بدون وقود (ZFW) يتجاوز الحد الأقصى (${Math.round(zfw)} > ${mzfw})`,
      en: `ZFW exceeds MZFW (${Math.round(zfw)} > ${mzfw})`,
    });
  }
  if (mtow > 0 && tow > mtow) {
    alerts.push({
      code: "TOW_OVER",
      ar: `وزن الإقلاع (TOW) يتجاوز الحد الأقصى (${Math.round(tow)} > ${mtow})`,
      en: `TOW exceeds MTOW (${Math.round(tow)} > ${mtow})`,
    });
  }
  if (mlw > 0 && lw > mlw) {
    alerts.push({
      code: "LW_OVER",
      ar: `وزن الهبوط (LW) يتجاوز الحد الأقصى (${Math.round(lw)} > ${mlw})`,
      en: `LW exceeds MLW (${Math.round(lw)} > ${mlw})`,
    });
  }
  if (mrw > 0 && rw > mrw) {
    alerts.push({
      code: "RW_OVER",
      ar: `وزن التاكسي (RW) يتجاوز الحد الأقصى (${Math.round(rw)} > ${mrw})`,
      en: `Ramp Weight exceeds MRW (${Math.round(rw)} > ${mrw})`,
    });
  }
  if (maxFuelKg > 0 && blockFuel > maxFuelKg) {
    alerts.push({
      code: "FUEL_OVER",
      ar: `الوقود يتجاوز سعة الخزانات (${Math.round(blockFuel)} > ${maxFuelKg})`,
      en: `Block Fuel exceeds tank capacity (${Math.round(blockFuel)} > ${maxFuelKg})`,
    });
  }
  if (!zfwCgOk) {
    alerts.push({
      code: "ZFW_CG",
      ar: `مركز الثقل ZFW (${zfwCg.toFixed(1)}) خارج حدود التوازن (${zfwBounds.fwd?.toFixed(1)}–${zfwBounds.aft?.toFixed(1)})`,
      en: `ZFW CG (${zfwCg.toFixed(1)}) outside envelope (${zfwBounds.fwd?.toFixed(1)}–${zfwBounds.aft?.toFixed(1)})`,
    });
  }
  if (!towCgOk) {
    alerts.push({
      code: "TOW_CG",
      ar: `مركز الثقل TOW (${towCg.toFixed(1)}) خارج حدود التوازن (${towBounds.fwd?.toFixed(1)}–${towBounds.aft?.toFixed(1)})`,
      en: `TOW CG (${towCg.toFixed(1)}) outside envelope (${towBounds.fwd?.toFixed(1)}–${towBounds.aft?.toFixed(1)})`,
    });
  }
  if (!lwCgOk) {
    alerts.push({
      code: "LW_CG",
      ar: `مركز الثقل LW (${lwCg.toFixed(1)}) خارج حدود التوازن (${lwBounds.fwd?.toFixed(1)}–${lwBounds.aft?.toFixed(1)})`,
      en: `LW CG (${lwCg.toFixed(1)}) outside envelope (${lwBounds.fwd?.toFixed(1)}–${lwBounds.aft?.toFixed(1)})`,
    });
  }
  zoneBreakdown.forEach((z) => {
    if (z.overCapacity) {
      alerts.push({
        code: `ZONE_${z.id}`,
        ar: `عدد الركاب في ${z.name} (${z.count}) يتجاوز السعة (${z.maxPax})`,
        en: `${z.name} PAX (${z.count}) exceeds capacity (${z.maxPax})`,
      });
    }
  });
  holdBreakdown.forEach((h) => {
    if (h.overCapacity) {
      alerts.push({
        code: `HOLD_${h.id}`,
        ar: `وزن مخزن ${h.name} (${h.weight}) يتجاوز الحد (${h.maxKg})`,
        en: `${h.name} weight (${h.weight}) exceeds max (${h.maxKg})`,
      });
    }
  });

  return {
    bew: Math.round(bew),
    crewWeight: Math.round(crewWeight),
    pantryWt: Math.round(pantryWt),
    dow: Math.round(dow),
    dowArm: Number(dowArm.toFixed(3)),
    dowCg: Number(dowCg.toFixed(2)),
    totalPax,
    totalPaxWeight: Math.round(totalPaxWeight),
    totalCargoWeight: Math.round(totalCargoWeight),
    payload: Math.round(payload),
    zfw: Math.round(zfw),
    zfwArm: Number(zfwArm.toFixed(3)),
    zfwCg: Number(zfwCg.toFixed(2)),
    zfwCgOk,
    zfwBounds,
    blockFuel: Math.round(blockFuel),
    taxiFuel: Math.round(taxiFuel),
    takeoffFuel: Math.round(takeoffFuel),
    tripFuel: Math.round(tripFuel),
    landingFuel: Math.round(landingFuel),
    rw: Math.round(rw),
    tow: Math.round(tow),
    towArm: Number(towArm.toFixed(3)),
    towCg: Number(towCg.toFixed(2)),
    towCgOk,
    towBounds,
    lw: Math.round(lw),
    lwArm: Number(lwArm.toFixed(3)),
    lwCg: Number(lwCg.toFixed(2)),
    lwCgOk,
    lwBounds,
    underload: Number.isFinite(underload) ? underload : 0,
    maxAllowedTrafficLoad: Number.isFinite(maxAllowedTrafficLoad) ? maxAllowedTrafficLoad : 0,
    zoneBreakdown,
    holdBreakdown,
    cgUnit: useMac ? "%MAC" : "m",
    weightUnit: cfg.weightUnit || "kg",
    withinLimits: alerts.length === 0,
    alerts,
  };
}

/* ═══ Shared Printable / Inline SVG Limit CG Envelope Builder ═══ */
function buildSvgNiceTicks(minVal, maxVal, targetCount = 5) {
  const span = Math.max(1e-6, maxVal - minVal);
  const rawStep = span / Math.max(1, targetCount);
  const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const norm = rawStep / mag;
  const niceNorm = norm <= 1.2 ? 1 : norm <= 2.2 ? 2 : norm <= 5 ? 5 : 10;
  const step = niceNorm * mag;
  const start = Math.ceil(minVal / step) * step;
  const ticks = [];
  for (let v = start; v <= maxVal + step * 1e-6; v += step) {
    ticks.push(Number(v.toFixed(4)));
  }
  return { ticks, step };
}

export function buildLoadsheetEnvelopeSvg(config, result) {
  const pts = (Array.isArray(config?.envelope) ? config.envelope : [])
    .map((p) => ({
      weight: Number(p.weight) || 0,
      fwd: Number(p.fwd) || 0,
      aft: Number(p.aft) || 0,
    }))
    .filter((p) => p.weight > 0)
    .sort((a, b) => a.weight - b.weight);

  const curtailedPts = buildCurtailedEnvelope(pts, config?.cgUnit === "ARM" ? 0.08 : 1.6);

  const W = 680;
  const H = 370;
  const PAD = { top: 26, right: 94, bottom: 42, left: 66 };
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;

  const allCgs = [
    ...pts.flatMap((p) => [p.fwd, p.aft]),
    result?.dowCg,
    result?.zfwCg,
    result?.towCg,
    result?.lwCg,
  ].filter((n) => Number.isFinite(n));
  const rawMinCg = Math.min(...allCgs, 10);
  const rawMaxCg = Math.max(...allCgs, 38);
  const cgPad = Math.max(3, (rawMaxCg - rawMinCg) * 0.15);
  const minCg = Math.floor((rawMinCg - cgPad) / 2) * 2;
  const maxCg = Math.ceil((rawMaxCg + cgPad) / 2) * 2;

  const allWts = [
    ...pts.map((p) => p.weight),
    result?.dow,
    result?.zfw,
    result?.tow,
    result?.lw,
    config?.bew,
    config?.mrw,
    config?.mtow,
    config?.mlw,
    config?.mzfw,
  ].filter((n) => Number.isFinite(n) && n > 0);
  const rawMinWt = Math.min(...allWts, 12000);
  const rawMaxWt = Math.max(...allWts, 42000);
  const wtSpan = Math.max(4000, rawMaxWt - rawMinWt);
  const minWt = Math.max(0, Math.floor((rawMinWt - wtSpan * 0.1) / 500) * 500);
  const maxWt = Math.ceil((rawMaxWt + wtSpan * 0.12) / 500) * 500;

  const xScale = (cg) => PAD.left + ((cg - minCg) / Math.max(1, maxCg - minCg)) * plotW;
  const yScale = (wt) => PAD.top + plotH - ((wt - minWt) / Math.max(1, maxWt - minWt)) * plotH;

  const { ticks: yMajor, step: yStep } = buildSvgNiceTicks(minWt, maxWt, 6);
  const { ticks: xMajor, step: xStep } = buildSvgNiceTicks(minCg, maxCg, 7);

  let minorGridSvg = "";
  const ySub = yStep / 2;
  if (ySub > 0) {
    for (let v = Math.ceil(minWt / ySub) * ySub; v <= maxWt; v += ySub) {
      if (!yMajor.some((m) => Math.abs(m - v) < 1e-3)) {
        const yy = yScale(v).toFixed(1);
        minorGridSvg += `<line x1="${PAD.left}" y1="${yy}" x2="${W - PAD.right}" y2="${yy}" stroke="#cbd5e1" stroke-opacity="0.48" stroke-width="0.6"/>`;
      }
    }
  }
  const xSub = xStep >= 4 ? xStep / 4 : xStep / 2;
  if (xSub > 0) {
    for (let v = Math.ceil(minCg / xSub) * xSub; v <= maxCg; v += xSub) {
      if (!xMajor.some((m) => Math.abs(m - v) < 1e-3)) {
        const xx = xScale(v).toFixed(1);
        minorGridSvg += `<line x1="${xx}" y1="${PAD.top}" x2="${xx}" y2="${H - PAD.bottom}" stroke="#cbd5e1" stroke-opacity="0.48" stroke-width="0.6"/>`;
      }
    }
  }

  const yTicksSvg = yMajor
    .map((wt) => {
      const yy = yScale(wt).toFixed(1);
      return (
        `<line x1="${PAD.left}" y1="${yy}" x2="${W - PAD.right}" y2="${yy}" stroke="#94a3b8" stroke-opacity="0.58" stroke-width="0.85"/>` +
        `<line x1="${PAD.left - 4}" y1="${yy}" x2="${PAD.left}" y2="${yy}" stroke="#475569" stroke-width="1"/>` +
        `<text x="${PAD.left - 7}" y="${(Number(yy) + 3).toFixed(1)}" text-anchor="end" font-size="9" font-family="monospace" fill="#334155">${Math.round(wt).toLocaleString()}</text>`
      );
    })
    .join("");

  const xTicksSvg = xMajor
    .map((cg) => {
      const xx = xScale(cg).toFixed(1);
      const label = Number.isInteger(cg) ? cg : cg.toFixed(1);
      return (
        `<line x1="${xx}" y1="${PAD.top}" x2="${xx}" y2="${H - PAD.bottom}" stroke="#94a3b8" stroke-opacity="0.58" stroke-width="0.85"/>` +
        `<line x1="${xx}" y1="${H - PAD.bottom}" x2="${xx}" y2="${H - PAD.bottom + 4}" stroke="#475569" stroke-width="1"/>` +
        `<text x="${xx}" y="${H - PAD.bottom + 15}" text-anchor="middle" font-size="9" font-family="monospace" fill="#334155">${label}</text>`
      );
    })
    .join("");

  let envelopeSvg = "";
  if (pts.length >= 2) {
    const fwdPts = pts.map((p) => ({ x: xScale(p.fwd), y: yScale(p.weight) }));
    const aftPts = pts.map((p) => ({ x: xScale(p.aft), y: yScale(p.weight) }));
    const polyPoints = [
      ...fwdPts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`),
      ...[...aftPts].reverse().map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`),
    ].join(" ");
    const fwdLine = fwdPts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
    const aftLine = aftPts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
    const topCap = `<line x1="${fwdPts[pts.length - 1].x.toFixed(1)}" y1="${fwdPts[pts.length - 1].y.toFixed(1)}" x2="${aftPts[pts.length - 1].x.toFixed(1)}" y2="${aftPts[pts.length - 1].y.toFixed(1)}" stroke="#0369a1" stroke-width="2"/>`;
    const botCap = `<line x1="${fwdPts[0].x.toFixed(1)}" y1="${fwdPts[0].y.toFixed(1)}" x2="${aftPts[0].x.toFixed(1)}" y2="${aftPts[0].y.toFixed(1)}" stroke="#0f766e" stroke-width="2"/>`;

    let curtailedSvg = "";
    if (curtailedPts.length >= 2) {
      const cFwd = curtailedPts.map((p) => `${xScale(p.fwd).toFixed(1)},${yScale(p.weight).toFixed(1)}`);
      const cAft = [...curtailedPts].reverse().map((p) => `${xScale(p.aft).toFixed(1)},${yScale(p.weight).toFixed(1)}`);
      curtailedSvg = `<polygon points="${[...cFwd, ...cAft].join(" ")}" fill="#10b981" fill-opacity="0.06" stroke="#0d9488" stroke-width="1.2" stroke-dasharray="4 3"/>`;
    }

    const pins = [
      ...fwdPts.map((p) => `<rect x="${(p.x - 2).toFixed(1)}" y="${(p.y - 2).toFixed(1)}" width="4" height="4" fill="#0f766e" stroke="#ffffff" stroke-width="0.8"/>`),
      ...aftPts.map((p) => `<rect x="${(p.x - 2).toFixed(1)}" y="${(p.y - 2).toFixed(1)}" width="4" height="4" fill="#0369a1" stroke="#ffffff" stroke-width="0.8"/>`),
    ].join("");
    const midY = yScale((pts[0].weight + pts[pts.length - 1].weight) / 2);
    const midB = getEnvelopeBoundsAtWeight(pts, (pts[0].weight + pts[pts.length - 1].weight) / 2);
    const fwdLblX = Math.max(PAD.left + 8, (midB?.fwd != null ? xScale(midB.fwd) : fwdPts[0].x) + 8);
    const aftLblX = Math.min(W - PAD.right - 8, (midB?.aft != null ? xScale(midB.aft) : aftPts[0].x) - 8);
    envelopeSvg =
      `<polygon points="${polyPoints}" fill="#ffffff" fill-opacity="0.96"/>` +
      `<polygon points="${polyPoints}" fill="url(#printEnvFill)"/>` +
      curtailedSvg +
      topCap +
      botCap +
      `<polyline points="${fwdLine}" fill="none" stroke="#0f766e" stroke-width="2.3" stroke-linejoin="round"/>` +
      `<polyline points="${aftLine}" fill="none" stroke="#0369a1" stroke-width="2.3" stroke-linejoin="round"/>` +
      pins +
      `<text x="${fwdLblX.toFixed(1)}" y="${midY.toFixed(1)}" font-size="8" font-weight="800" font-family="Arial,sans-serif" fill="#0f766e">FWD LIMIT</text>` +
      `<text x="${aftLblX.toFixed(1)}" y="${midY.toFixed(1)}" text-anchor="end" font-size="8" font-weight="800" font-family="Arial,sans-serif" fill="#0369a1">AFT LIMIT</text>`;
  }

  // Structural horizontal reference lines with collision avoidance
  const rawLimits = [
    { key: "MRW", wt: Number(config?.mrw) || 0, color: "#6366f1" },
    { key: "MTOW", wt: Number(config?.mtow) || 0, color: "#0284c7" },
    { key: "MLW", wt: Number(config?.mlw) || 0, color: "#059669" },
    { key: "MZFW", wt: Number(config?.mzfw) || 0, color: "#d97706" },
  ]
    .filter((l) => l.wt > 0 && l.wt >= minWt && l.wt <= maxWt)
    .sort((a, b) => b.wt - a.wt);

  const dedupedLimits = [];
  for (const item of rawLimits) {
    const same = dedupedLimits.find((d) => Math.abs(d.wt - item.wt) < 1 && d.key !== item.key);
    if (same && ((same.key === "MRW" && item.key === "MTOW") || (same.key === "MTOW" && item.key === "MRW"))) {
      same.key = "MRW/MTOW";
    } else {
      dedupedLimits.push({ ...item, rawY: yScale(item.wt), labelY: yScale(item.wt) });
    }
  }
  for (let i = 1; i < dedupedLimits.length; i++) {
    if (dedupedLimits[i].labelY - dedupedLimits[i - 1].labelY < 12) {
      dedupedLimits[i].labelY = dedupedLimits[i - 1].labelY + 12;
    }
  }
  const limitLinesSvg = dedupedLimits
    .map(
      (l) =>
        `<line x1="${PAD.left}" y1="${l.rawY.toFixed(1)}" x2="${W - PAD.right}" y2="${l.rawY.toFixed(1)}" stroke="${l.color}" stroke-width="1.15" stroke-dasharray="6 3" stroke-opacity="0.78"/>` +
        `<line x1="${W - PAD.right}" y1="${l.rawY.toFixed(1)}" x2="${W - PAD.right + 4}" y2="${l.labelY.toFixed(1)}" stroke="${l.color}" stroke-width="1"/>` +
        `<text x="${W - PAD.right + 6}" y="${(l.labelY + 3).toFixed(1)}" font-size="8" font-weight="800" font-family="monospace" fill="${l.color}">${l.key} ${Math.round(l.wt).toLocaleString()}</text>`
    )
    .join("");

  // Condition points & trajectory arrows
  const nodes = [];
  if (result && Number.isFinite(result.dow) && Number.isFinite(result.dowCg) && result.dow >= minWt) {
    nodes.push({ id: "DOW", shape: "diamond", wt: result.dow, cg: result.dowCg, color: "#64748b", ok: true });
  }
  if (result && Number.isFinite(result.zfw) && Number.isFinite(result.zfwCg)) {
    const ok = result.zfwCgOk !== false && (!config?.mzfw || result.zfw <= config.mzfw);
    nodes.push({ id: "ZFW", shape: "square", wt: result.zfw, cg: result.zfwCg, color: ok ? "#d97706" : "#dc2626", ok });
  }
  if (result && Number.isFinite(result.tow) && Number.isFinite(result.towCg)) {
    const ok = result.towCgOk !== false && (!config?.mtow || result.tow <= config.mtow);
    nodes.push({ id: "TOW", shape: "target", wt: result.tow, cg: result.towCg, color: ok ? "#0284c7" : "#dc2626", ok });
  }
  if (result && Number.isFinite(result.lw) && Number.isFinite(result.lwCg)) {
    const ok = result.lwCgOk !== false && (!config?.mlw || result.lw <= config.mlw);
    nodes.push({ id: "LW", shape: "triangle", wt: result.lw, cg: result.lwCg, color: ok ? "#059669" : "#dc2626", ok });
  }

  const mapped = nodes
    .map((n) => ({ ...n, x: xScale(n.cg), y: yScale(n.wt) }))
    .sort((a, b) => a.y - b.y);

  const placed = [];
  for (const n of mapped) {
    const preferRight = n.x < PAD.left + plotW * 0.62;
    const boxW = n.id === "DOW" ? 76 : 92;
    const boxH = 16;
    let tx = preferRight ? n.x + 13 : n.x - 13 - boxW;
    let ty = n.y - boxH / 2;
    tx = Math.max(PAD.left + 4, Math.min(W - PAD.right - boxW - 4, tx));
    ty = Math.max(PAD.top + 4, Math.min(H - PAD.bottom - boxH - 4, ty));
    for (let attempt = 0; attempt < 6; attempt++) {
      const hit = placed.find(
        (p) => tx < p.tx + p.boxW + 4 && tx + boxW + 4 > p.tx && ty < p.ty + p.boxH + 3 && ty + boxH + 3 > p.ty
      );
      if (!hit) break;
      const moveDown = hit.ty + hit.boxH + 4;
      ty = moveDown + boxH <= H - PAD.bottom - 4 ? moveDown : Math.max(PAD.top + 4, hit.ty - boxH - 4);
    }
    placed.push({ ...n, tx, ty, boxW, boxH, anchorX: preferRight ? tx : tx + boxW, anchorY: ty + boxH / 2 });
  }

  const zfwN = placed.find((n) => n.id === "ZFW");
  const towN = placed.find((n) => n.id === "TOW");
  const lwN = placed.find((n) => n.id === "LW");
  const fuelDeltaText = result?.takeoffFuel ? `+${Math.round(result.takeoffFuel).toLocaleString()}` : "";
  const burnDeltaText = result?.tripFuel ? `-${Math.round(result.tripFuel).toLocaleString()}` : "";
  const vectorsSvg =
    (zfwN && towN
      ? `<line x1="${zfwN.x.toFixed(1)}" y1="${zfwN.y.toFixed(1)}" x2="${towN.x.toFixed(1)}" y2="${towN.y.toFixed(1)}" stroke="#0284c7" stroke-width="1.9" stroke-dasharray="5 3" marker-end="url(#printArrowFuel)"/>` +
        (fuelDeltaText
          ? `<text x="${(((zfwN.x + towN.x) / 2) - 8).toFixed(1)}" y="${((zfwN.y + towN.y) / 2).toFixed(1)}" text-anchor="end" font-size="7.5" font-weight="800" font-family="monospace" fill="#0369a1">${fuelDeltaText}</text>`
          : "")
      : "") +
    (towN && lwN
      ? `<line x1="${towN.x.toFixed(1)}" y1="${towN.y.toFixed(1)}" x2="${lwN.x.toFixed(1)}" y2="${lwN.y.toFixed(1)}" stroke="#059669" stroke-width="2.1" marker-end="url(#printArrowBurn)"/>` +
        (burnDeltaText
          ? `<text x="${(((towN.x + lwN.x) / 2) + 8).toFixed(1)}" y="${((towN.y + lwN.y) / 2).toFixed(1)}" text-anchor="start" font-size="7.5" font-weight="800" font-family="monospace" fill="#047857">${burnDeltaText}</text>`
          : "")
      : "");

  const markersSvg = placed
    .map((n) => {
      let glyph = "";
      if (n.shape === "square") {
        glyph = `<rect x="${(n.x - 4.5).toFixed(1)}" y="${(n.y - 4.5).toFixed(1)}" width="9" height="9" rx="1" fill="${n.color}" stroke="#ffffff" stroke-width="1.5"/>`;
      } else if (n.shape === "target") {
        glyph =
          `<circle cx="${n.x.toFixed(1)}" cy="${n.y.toFixed(1)}" r="6.4" fill="#ffffff" stroke="${n.color}" stroke-width="2.2"/>` +
          `<circle cx="${n.x.toFixed(1)}" cy="${n.y.toFixed(1)}" r="2.8" fill="${n.color}"/>`;
      } else if (n.shape === "triangle") {
        glyph = `<polygon points="${n.x.toFixed(1)},${(n.y - 5.8).toFixed(1)} ${(n.x + 5.2).toFixed(1)},${(n.y + 4.4).toFixed(1)} ${(n.x - 5.2).toFixed(1)},${(n.y + 4.4).toFixed(1)}" fill="${n.color}" stroke="#ffffff" stroke-width="1.4"/>`;
      } else {
        glyph = `<polygon points="${n.x.toFixed(1)},${(n.y - 4.8).toFixed(1)} ${(n.x + 4.8).toFixed(1)},${n.y.toFixed(1)} ${n.x.toFixed(1)},${(n.y + 4.8).toFixed(1)} ${(n.x - 4.8).toFixed(1)},${n.y.toFixed(1)}" fill="${n.color}" stroke="#ffffff" stroke-width="1.2"/>`;
      }
      return (
        `<line x1="${n.x.toFixed(1)}" y1="${n.y.toFixed(1)}" x2="${n.anchorX.toFixed(1)}" y2="${n.anchorY.toFixed(1)}" stroke="${n.color}" stroke-opacity="0.7" stroke-width="1"/>` +
        glyph +
        `<rect x="${n.tx.toFixed(1)}" y="${n.ty.toFixed(1)}" width="${n.boxW}" height="${n.boxH}" rx="3" fill="#ffffff" fill-opacity="0.96" stroke="${n.color}" stroke-width="1"/>` +
        `<text x="${(n.tx + n.boxW / 2).toFixed(1)}" y="${(n.ty + 11).toFixed(1)}" text-anchor="middle" font-size="8.5" font-weight="800" font-family="monospace" fill="${n.ok ? "#0f172a" : "#be123c"}">${n.id} ${Number(n.cg).toFixed(1)}${config?.cgUnit === "ARM" ? "m" : "%"}</text>`
      );
    })
    .join("");

  const cgUnitText = String(result?.cgUnit || config?.cgUnit || "%MAC").replace(/[<>&]/g, "");
  const wtUnitText = String(result?.weightUnit || config?.weightUnit || "kg").replace(/[<>&]/g, "");

  return `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" style="width:100%;max-width:720px;height:auto;background:#ffffff;border:1px solid #cbd5e1;border-radius:6px;display:block;margin:4px auto;">
    <defs>
      <pattern id="printHatch" width="8" height="8" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
        <line x1="0" y1="0" x2="0" y2="8" stroke="#64748b" stroke-opacity="0.16" stroke-width="1.1"/>
      </pattern>
      <linearGradient id="printEnvFill" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#0284c7" stop-opacity="0.22"/>
        <stop offset="100%" stop-color="#0d9488" stop-opacity="0.11"/>
      </linearGradient>
      <marker id="printArrowFuel" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#0284c7"/>
      </marker>
      <marker id="printArrowBurn" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#059669"/>
      </marker>
    </defs>
    <rect x="${PAD.left}" y="${PAD.top}" width="${plotW}" height="${plotH}" fill="url(#printHatch)"/>
    ${minorGridSvg}
    ${yTicksSvg}
    ${xTicksSvg}
    ${envelopeSvg}
    ${limitLinesSvg}
    ${vectorsSvg}
    ${markersSvg}
    <rect x="${PAD.left}" y="${PAD.top}" width="${plotW}" height="${plotH}" fill="none" stroke="#334155" stroke-width="1.25"/>
    <text x="${PAD.left + plotW / 2}" y="${H - 9}" text-anchor="middle" font-size="9.5" font-weight="800" font-family="Arial,sans-serif" fill="#1e293b">CG POSITION (${cgUnitText}) · SOLID = CERTIFIED · DASHED = CURTAILED SAFE BAND</text>
    <text x="15" y="${PAD.top + plotH / 2}" text-anchor="middle" transform="rotate(-90 15 ${PAD.top + plotH / 2})" font-size="9.5" font-weight="800" font-family="Arial,sans-serif" fill="#1e293b">AIRCRAFT WEIGHT (${wtUnitText})</text>
  </svg>`;
}

/* ═══ Official Printable / PDF Loadsheet HTML Builder ═══ */
export function buildLoadsheetPrintableHtml({
  record,
  result,
  config,
  aircraft,
  settings = {},
  langMode = "bi",
  withStamp = false,
  portalA4Mode = false,
}) {
  const isArOnly = langMode === "ar";
  const isEnOnly = langMode === "en";
  const dir = isEnOnly ? "ltr" : "rtl";
  const L = (ar, en) => (isArOnly ? ar : isEnOnly ? en : `${ar} / ${en}`);

  const logoSrc = settings?.logo ? toDisplayImageUrl(settings.logo) : "";
  const stampSrc =
    withStamp && settings?.companyStamp
      ? toDisplayImageUrl(settings.companyStamp)
      : "";
  const companyTitle = isArOnly
    ? settings?.companyNameAr || settings?.companyName || "إدارة العمليات الجوية"
    : settings?.companyName || settings?.companyNameAr || "Flight Operations";

  const unit = result?.weightUnit || config?.weightUnit || "kg";
  const cgUnit = result?.cgUnit || "%MAC";
  const envelopeSvg = buildLoadsheetEnvelopeSvg(config, result);

  if (portalA4Mode) {
    const eSig = record?.commanderSignature || null;
    const fmtN = (v) => (Number.isFinite(Number(v)) ? Math.round(Number(v)).toLocaleString("en-US") : "—");
    const fmtCg = (v) => (Number.isFinite(Number(v)) ? Number(v).toFixed(1) : "—");
    const fmtBounds = (b) =>
      b && b.fwd != null && b.aft != null ? `${Number(b.fwd).toFixed(1)} / ${Number(b.aft).toFixed(1)}` : "—";

    const cockpitCount = Number(record?.cockpitCrewCount ?? record?.input?.cockpitCrewCount ?? 2) || 0;
    const cabinCount = Number(record?.cabinCrewCount ?? record?.input?.cabinCrewCount ?? 1) || 0;
    const cockpitWt = Math.round(cockpitCount * (Number(config?.cockpitCrewStdWt) || 85));
    const cabinWt = Math.round(cabinCount * (Number(config?.cabinCrewStdWt) || 75));
    const soulsOnBoard = cockpitCount + cabinCount + (Number(result?.totalPax) || 0);

    const fuelArmNum = Number(config?.fuelArm ?? config?.bewArm) || 0;
    const fuelCgVal = config?.cgUnit !== "ARM" ? armToMacPercent(fuelArmNum, config) : fuelArmNum;
    const bowArmNum = Number(config?.bewArm) || 0;
    const bowCgVal = config?.cgUnit !== "ARM" ? armToMacPercent(bowArmNum, config) : bowArmNum;
    const maxTowByMlw =
      Number(config?.mlw) > 0 && Number.isFinite(Number(result?.tripFuel))
        ? Math.round(Number(config.mlw) + Number(result.tripFuel))
        : null;

    const acTypeLabel = aircraft?.type || config?.presetKey || "";
    const regLabel = record?.reg || config?.reg || "AIRCRAFT";
    const depLabel = record?.dep || "—";
    const arrLabel = record?.arr || "—";
    const dateLabel = record?.date || new Date().toISOString().slice(0, 10);
    const createdMeta = `${dateLabel}${record?.preparedBy ? ` by ${record.preparedBy}` : ""}`;

    const paxRowsHtml = (result?.zoneBreakdown || [])
      .map(
        (z) =>
          `<tr><td>${z.name} <span class="muted-tag">(${z.count}/${z.maxPax || "—"} PAX)</span></td><td class="mono e">${fmtN(z.weight)}</td></tr>`
      )
      .join("");
    const cargoRowsHtml = (result?.holdBreakdown || [])
      .map(
        (h) =>
          `<tr><td>${h.name} <span class="muted-tag">(Max ${fmtN(h.maxKg || 0)})</span></td><td class="mono e">${fmtN(h.weight)}</td></tr>`
      )
      .join("");

    return `<!DOCTYPE html>
<html dir="${dir}" lang="${isEnOnly ? "en" : "ar"}">
<head>
  <meta charset="utf-8" />
  <title>W&amp;B LOAD MANIFEST - ${regLabel} - ${record?.flightNo || ""}</title>
  <style>
    @page { size: A4 portrait; margin: 7mm; }
    * { box-sizing: border-box; font-family: Arial, Tahoma, sans-serif; }
    body { margin: 0; padding: 0; color: #0f172a; font-size: 9.2px; line-height: 1.25; background: #ffffff; }
    .manifest-sheet { width: 100%; max-width: 196mm; margin: 0 auto; background: #ffffff; padding: 2px 4px; }
    .m-hdr { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; border-bottom: 1.5px solid #334155; padding-bottom: 6px; margin-bottom: 8px; }
    .m-hdr-title { font-size: 13px; font-weight: 800; color: #0f172a; line-height: 1.2; }
    .m-hdr-sub { font-size: 9.2px; color: #475569; margin-top: 2px; }
    .m-hdr-meta { font-size: 9px; color: #475569; text-align: end; }
    .m-grid { display: grid; grid-template-columns: 1.06fr 0.94fr; gap: 12px; align-items: start; }
    .env-box { width: 100%; margin-bottom: 6px; page-break-inside: avoid; }
    .env-box svg { width: 100% !important; max-width: 100% !important; max-height: 255px !important; height: auto !important; border: none !important; margin: 0 !important; }
    table.m-tbl { width: 100%; border-collapse: collapse; margin: 0; border-top: 1px solid #cbd5e1; border-bottom: 1px solid #cbd5e1; }
    table.m-tbl th, table.m-tbl td { border-bottom: 1px solid #e2e8f0; padding: 3.5px 5px; text-align: start; font-size: 9px; vertical-align: middle; }
    table.m-tbl th { font-weight: 800; color: #0f172a; background: #ffffff; border-bottom: 1.5px solid #94a3b8; font-size: 8.6px; }
    table.m-tbl tr.grp td { font-weight: 800; color: #0f172a; background: #f8fafc; border-top: 1px solid #cbd5e1; border-bottom: 1px solid #cbd5e1; padding: 4px 5px; }
    table.m-tbl tr.bold-row td { font-weight: 800; color: #0f172a; border-top: 1px solid #94a3b8; }
    table.m-tbl tr.indented td:first-child { padding-inline-start: 14px; color: #334155; }
    .mono { font-family: "Courier New", monospace; font-weight: 700; }
    .e { text-align: end !important; }
    .c { text-align: center !important; }
    .ok { color: #047857; font-weight: 800; }
    .bad { color: #be123c; font-weight: 800; }
    .bow-pill { display: inline-block; padding: 1px 5px; border-radius: 3px; background: #cbd5e1; color: #334155; font-size: 7.5px; font-weight: 800; margin-inline-start: 4px; vertical-align: middle; }
    .muted-tag { font-size: 8px; color: #64748b; }
    .limit-note { margin-top: 7px; font-size: 8.8px; font-weight: 700; color: #0f172a; line-height: 1.35; }
    .status-line { margin-top: 4px; font-size: 8.5px; font-weight: 800; }
    .esig-footer { margin-top: 10px; padding-top: 7px; border-top: 1.5px solid #334155; display: flex; align-items: center; justify-content: space-between; gap: 12px; page-break-inside: avoid; }
    .esig-label { font-size: 9.5px; font-weight: 800; color: #0f172a; }
    .esig-meta { font-size: 8.5px; color: #475569; margin-top: 2px; }
    .esig-pad { min-width: 180px; min-height: 44px; border-bottom: 1.2px solid #0f172a; display: flex; align-items: center; justify-content: center; padding: 2px 6px; }
  </style>
</head>
<body>
  <div class="manifest-sheet">
    <div class="m-hdr">
      <div style="display:flex;align-items:center;gap:8px;">
        ${logoSrc ? `<img src="${logoSrc}" style="height:30px;object-fit:contain;" />` : ""}
        <div>
          <div class="m-hdr-title">${depLabel} - ${arrLabel} (${dateLabel}) ${regLabel}${acTypeLabel ? ` (${acTypeLabel})` : ""}</div>
          <div class="m-hdr-sub">${companyTitle} · ${L("كشف الوزن والتوازن", "Weight & Balance Load Manifest")} · ${L("الرحلة", "Flight")}: <b>${record?.flightNo || "—"}</b></div>
        </div>
      </div>
      <div style="display:flex;align-items:center;gap:8px;">
        ${stampSrc ? `<img src="${stampSrc}" style="height:32px;object-fit:contain;opacity:0.9;" />` : ""}
        <div class="m-hdr-meta">
          <div>Created ${createdMeta}</div>
          <div class="mono ${result.withinLimits ? "ok" : "bad"}">${result.withinLimits ? "WITHIN LIMITS" : "LIMIT EXCEEDED"}</div>
        </div>
      </div>
    </div>

    <div class="m-grid">
      <div>
        <div class="env-box">
          ${envelopeSvg}
        </div>

        <table class="m-tbl">
          <thead>
            <tr>
              <th></th>
              <th class="e">${L("الوزن", "Weight")}<br/>(${unit})</th>
              <th class="e">${L("الحد", "Limit")}<br/>(${unit})</th>
              <th class="e">CG<br/>(${cgUnit})</th>
              <th class="e">FWD / AFT<br/>Limits (${cgUnit})</th>
            </tr>
          </thead>
          <tbody>
            <tr class="bold-row">
              <td>BOW / DOW</td>
              <td class="mono e">${fmtN(result.dow)}</td>
              <td class="mono e">-</td>
              <td class="mono e">${fmtCg(result.dowCg)}</td>
              <td class="mono e">${fmtBounds(getEnvelopeBoundsAtWeight(config?.envelope, result.dow))}</td>
            </tr>
            <tr class="indented">
              <td>${L("الحمولة", "Payload")}</td>
              <td class="mono e">${fmtN(result.payload)}</td>
              <td class="mono e">${fmtN(result.maxAllowedTrafficLoad)}</td>
              <td class="mono e">-</td>
              <td class="mono e">-</td>
            </tr>
            <tr class="bold-row">
              <td>${L("الوزن بدون وقود", "Zero Fuel Weight")}</td>
              <td class="mono e ${config?.mzfw && result.zfw > config.mzfw ? "bad" : ""}">${fmtN(result.zfw)}</td>
              <td class="mono e">${config?.mzfw ? fmtN(config.mzfw) : "-"}</td>
              <td class="mono e ${result.zfwCgOk ? "" : "bad"}">${fmtCg(result.zfwCg)}</td>
              <td class="mono e">${fmtBounds(result.zfwBounds)}</td>
            </tr>
            <tr class="indented">
              <td>${L("وقود الرحلة", "Block Fuel")}</td>
              <td class="mono e">${fmtN(result.blockFuel)}</td>
              <td class="mono e">${config?.maxFuelKg ? fmtN(config.maxFuelKg) : "-"}</td>
              <td class="mono e">${fmtCg(fuelCgVal)}</td>
              <td class="mono e">-</td>
            </tr>
            <tr class="bold-row">
              <td>${L("وزن التاكسي", "Ramp Weight")}</td>
              <td class="mono e ${config?.mrw && result.rw > config.mrw ? "bad" : ""}">${fmtN(result.rw)}</td>
              <td class="mono e">${config?.mrw ? fmtN(config.mrw) : "-"}</td>
              <td class="mono e">${fmtCg(result.towCg)}</td>
              <td class="mono e">${fmtBounds(result.towBounds)}</td>
            </tr>
            <tr class="indented">
              <td>${L("وقود التاكسي", "Taxi Fuel")}</td>
              <td class="mono e">${fmtN(result.taxiFuel)}</td>
              <td class="mono e">-</td>
              <td class="mono e">${fmtCg(fuelCgVal)}</td>
              <td class="mono e">-</td>
            </tr>
            <tr class="bold-row">
              <td>${L("وزن الإقلاع", "Takeoff Weight")}</td>
              <td class="mono e ${config?.mtow && result.tow > config.mtow ? "bad" : ""}">${fmtN(result.tow)}</td>
              <td class="mono e">${config?.mtow ? fmtN(config.mtow) : "-"}</td>
              <td class="mono e ${result.towCgOk ? "" : "bad"}">${fmtCg(result.towCg)}</td>
              <td class="mono e">${fmtBounds(result.towBounds)}</td>
            </tr>
            <tr class="indented">
              <td>${L("وقود الاستهلاك", "Trip Fuel")}</td>
              <td class="mono e">${fmtN(result.tripFuel)}</td>
              <td class="mono e">-</td>
              <td class="mono e">${fmtCg(fuelCgVal)}</td>
              <td class="mono e">-</td>
            </tr>
            <tr class="bold-row">
              <td>${L("وزن الهبوط", "Landing Weight")}</td>
              <td class="mono e ${config?.mlw && result.lw > config.mlw ? "bad" : ""}">${fmtN(result.lw)}</td>
              <td class="mono e">${config?.mlw ? fmtN(config.mlw) : "-"}</td>
              <td class="mono e ${result.lwCgOk ? "" : "bad"}">${fmtCg(result.lwCg)}</td>
              <td class="mono e">${fmtBounds(result.lwBounds)}</td>
            </tr>
          </tbody>
        </table>

        <div class="limit-note">
          ${maxTowByMlw
            ? `${L("أقصى وزن إقلاع مسموح به حسب حد الهبوط", "Max allowable takeoff weight is")} ${fmtN(maxTowByMlw)} ${unit} (${L("الحمولة المتبقية", "Underload")}: ${fmtN(result.underload)} ${unit}).`
            : `${L("الحمولة المتاحة المتبقية (Underload)", "Underload before limit")}: ${fmtN(result.underload)} ${unit}.`}
          ${record?.notes ? `<div style="font-weight:400;color:#475569;margin-top:2px;">${L("ملاحظات", "Remarks")}: ${record.notes}</div>` : ""}
        </div>
        <div class="status-line ${result.withinLimits ? "ok" : "bad"}">
          ${result.withinLimits
            ? L("ضمن حدود الوزن والتوازن المسموحة (WITHIN LIMITS)", "WITHIN WEIGHT & BALANCE LIMITS")
            : L("تحذير: يوجد تجاوز في حدود الوزن أو مركز الثقل", "WARNING: WEIGHT / CG LIMIT EXCEEDED")}
        </div>
      </div>

      <div>
        <table class="m-tbl">
          <thead>
            <tr>
              <th>${L("الوصف", "Item Description")}</th>
              <th class="e">${L("الوزن", "Weight")} (${unit})</th>
            </tr>
          </thead>
          <tbody>
            <tr class="bold-row">
              <td>${L("إجمالي الأشخاص على متن الطائرة", "Souls on board")}</td>
              <td class="mono e">${soulsOnBoard}</td>
            </tr>
            <tr class="grp"><td colspan="2">${L("الأشخاص والركاب", "People")}</td></tr>
            <tr>
              <td>${L("طاقم القيادة", "Flight Deck / Cockpit Crew")} (${cockpitCount}) <span class="bow-pill">BOW</span></td>
              <td class="mono e">${fmtN(cockpitWt)}</td>
            </tr>
            <tr>
              <td>${L("طاقم الضيافة", "Cabin Crew")} (${cabinCount}) <span class="bow-pill">BOW</span></td>
              <td class="mono e">${fmtN(cabinWt)}</td>
            </tr>
            ${paxRowsHtml}
            <tr class="grp"><td colspan="2">${L("الشحن والحقائب", "Cargo")}</td></tr>
            ${cargoRowsHtml}
            <tr class="grp"><td colspan="2">${L("تجهيزات الطائرة", "Aircraft Items")}</td></tr>
            <tr>
              <td>${L("الوزن الأساسي الفارغ BEW", "Basic Empty Weight (BEW)")} <span class="bow-pill">BOW</span><div class="muted-tag">CG ${fmtCg(bowCgVal)} ${cgUnit}</div></td>
              <td class="mono e">${fmtN(result.bew)}</td>
            </tr>
            <tr>
              <td>${L("المؤن والخدمات", "Galley / Pantry")} <span class="bow-pill">BOW</span></td>
              <td class="mono e">${fmtN(result.pantryWt)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div class="esig-footer">
      <div>
        <div class="esig-label">${L("التوقيع الإلكتروني", "Electronic Signature")}</div>
        <div class="esig-meta mono">
          ${eSig?.signerName ? `${eSig.signerName}${eSig.signerRole ? ` · ${eSig.signerRole}` : ""}` : (record?.preparedBy || "—")}
          ${eSig?.signedAt ? ` · ${String(eSig.signedAt).slice(0, 16).replace("T", " ")} UTC` : ""}
        </div>
      </div>
      <div class="esig-pad">
        ${eSig?.dataUrl
          ? `<img src="${eSig.dataUrl}" style="height:40px;max-width:175px;object-fit:contain;display:block;" />`
          : `<span style="font-size:8.5px;color:#94a3b8;">${L("مكان التوقيع الإلكتروني", "Electronic Signature")}</span>`}
      </div>
    </div>
  </div>
</body>
</html>`;
  }

  return `<!DOCTYPE html>
<html dir="${dir}" lang="${isEnOnly ? "en" : "ar"}">
<head>
  <meta charset="utf-8" />
  <title>LOADSHEET - ${record?.reg || config?.reg || "AIRCRAFT"} - ${record?.flightNo || ""}</title>
  <style>
    @page { size: A4 portrait; margin: 10mm; }
    * { box-sizing: border-box; font-family: Arial, Tahoma, sans-serif; }
    body { margin: 0; color: #0f172a; font-size: 10.5px; line-height: 1.35; }
    .hdr { display: flex; align-items: center; justify-content: space-between; border-bottom: 2px solid #0f172a; padding-bottom: 6px; margin-bottom: 8px; }
    .hdr-title { font-size: 15px; font-weight: 800; letter-spacing: 0.5px; }
    .hdr-sub { font-size: 10.5px; color: #475569; }
    .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 8px; }
    .box { border: 1px solid #cbd5e1; border-radius: 6px; padding: 7px; background: #f8fafc; }
    .box h4 { margin: 0 0 5px 0; font-size: 10.5px; text-transform: uppercase; border-bottom: 1px solid #cbd5e1; padding-bottom: 3px; color: #1e293b; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 8px; }
    th, td { border: 1px solid #cbd5e1; padding: 4px 6px; text-align: start; font-size: 10px; }
    th { background: #e2e8f0; font-weight: 700; }
    .mono { font-family: "Courier New", monospace; font-weight: 700; }
    .ok { color: #047857; font-weight: 800; }
    .bad { color: #be123c; font-weight: 800; }
    .banner { padding: 6px 10px; border-radius: 6px; font-weight: 800; margin-bottom: 8px; text-align: center; }
    .banner.ok { background: #d1fae5; color: #065f46; border: 1px solid #34d399; }
    .banner.bad { background: #ffe4e6; color: #9f1239; border: 1px solid #fb7185; }
    .env-box { border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px; background: #ffffff; margin-bottom: 8px; page-break-inside: avoid; }
    .env-hdr { display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px; font-size: 10.5px; font-weight: 800; color: #16325c; }
    .sign-grid { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 12px; margin-top: 12px; page-break-inside: avoid; }
    .sign-box { border-top: 1px dashed #64748b; padding-top: 5px; font-size: 10px; color: #475569; }
  </style>
</head>
<body>
  <div class="hdr">
    <div style="display:flex;align-items:center;gap:10px;">
      ${logoSrc ? `<img src="${logoSrc}" style="height:40px;object-fit:contain;" />` : ""}
      <div>
        <div class="hdr-title">${L("كشف الوزن والتوازن", "LOADSHEET — WEIGHT & BALANCE")}</div>
        <div class="hdr-sub">${companyTitle}</div>
      </div>
    </div>
    <div style="text-align:end;">
      <div class="mono" style="font-size:12.5px;">${record?.reg || config?.reg || "—"} (${aircraft?.type || config?.presetKey || ""})</div>
      <div class="hdr-sub">${L("رقم الرحلة", "Flight")}: <b>${record?.flightNo || "—"}</b> | ${record?.dep || "—"} → ${record?.arr || "—"} | ${record?.date || new Date().toISOString().slice(0, 10)}</div>
    </div>
  </div>

  <div class="banner ${result.withinLimits ? "ok" : "bad"}">
    ${result.withinLimits
      ? L("ضمن حدود الوزن والتوازن المسموحة (WITHIN LIMITS)", "LOADSHEET APPROVED — WITHIN WEIGHT & BALANCE LIMITS")
      : L("تحذير: يوجد تجاوز في حدود الوزن أو التوازن", "WARNING: WEIGHT / CG LIMIT EXCEEDED")}
  </div>

  <div class="grid2">
    <div class="box">
      <h4>${L("بيانات الوزن التشغيلي", "OPERATING WEIGHT SUMMARY")}</h4>
      <table>
        <tr><td>${L("الوزن الفارغ الأساسي BEW", "Basic Empty Weight")}</td><td class="mono">${result.bew} ${unit}</td></tr>
        <tr><td>${L("وزن الطاقم والضيافة", "Crew + Pantry")}</td><td class="mono">${result.crewWeight + result.pantryWt} ${unit} (${record?.cockpitCrewCount || 2}+${record?.cabinCrewCount || 1})</td></tr>
        <tr><td><b>${L("الوزن التشغيلي الجاف DOW", "Dry Operating Weight")}</b></td><td class="mono">${result.dow} ${unit} (CG: ${result.dowCg} ${cgUnit})</td></tr>
        <tr><td>${L("وزن الركاب", "Total PAX Weight")} (${result.totalPax} PAX)</td><td class="mono">${result.totalPaxWeight} ${unit}</td></tr>
        <tr><td>${L("وزن الشحن والحقائب", "Total Cargo / Bag")}</td><td class="mono">${result.totalCargoWeight} ${unit}</td></tr>
        <tr><td><b>${L("الحمولة الإجمالية", "Total Traffic Load")}</b></td><td class="mono">${result.payload} ${unit}</td></tr>
      </table>
    </div>
    <div class="box">
      <h4>${L("الوقود والأوزان الإجمالية", "FUEL & STRUCTURAL WEIGHTS")}</h4>
      <table>
        <tr><td>${L("وقود الرحلة الكلي", "Block Fuel")}</td><td class="mono">${result.blockFuel} ${unit}</td></tr>
        <tr><td>${L("وقود التاكسي / الإقلاع", "Taxi / T/O Fuel")}</td><td class="mono">${result.taxiFuel} / ${result.takeoffFuel} ${unit}</td></tr>
        <tr><td>${L("وقود الرحلة المستهلك", "Trip Fuel")}</td><td class="mono">${result.tripFuel} ${unit}</td></tr>
        <tr><td><b>ZFW / MZFW</b></td><td class="mono ${config.mzfw && result.zfw > config.mzfw ? "bad" : "ok"}">${result.zfw} / ${config.mzfw || "—"} ${unit}</td></tr>
        <tr><td><b>TOW / MTOW</b></td><td class="mono ${config.mtow && result.tow > config.mtow ? "bad" : "ok"}">${result.tow} / ${config.mtow || "—"} ${unit}</td></tr>
        <tr><td><b>LW / MLW</b></td><td class="mono ${config.mlw && result.lw > config.mlw ? "bad" : "ok"}">${result.lw} / ${config.mlw || "—"} ${unit}</td></tr>
      </table>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th>${L("المرحلة", "Condition")}</th>
        <th>${L("الوزن", "Weight")} (${unit})</th>
        <th>${L("الحد الأقصى", "Max Limit")}</th>
        <th>CG (${cgUnit})</th>
        <th>${L("حدود التوازن", "CG Envelope Limits")}</th>
        <th>${L("الحالة", "Status")}</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><b>ZFW</b> (${L("بدون وقود", "Zero Fuel")})</td>
        <td class="mono">${result.zfw}</td>
        <td class="mono">${config.mzfw || "—"}</td>
        <td class="mono">${result.zfwCg} ${cgUnit}</td>
        <td class="mono">${result.zfwBounds?.fwd?.toFixed(1) ?? "—"} – ${result.zfwBounds?.aft?.toFixed(1) ?? "—"}</td>
        <td class="${result.zfwCgOk && (!config.mzfw || result.zfw <= config.mzfw) ? "ok" : "bad"}">${result.zfwCgOk ? "OK" : "LIMIT"}</td>
      </tr>
      <tr>
        <td><b>TOW</b> (${L("الإقلاع", "Takeoff")})</td>
        <td class="mono">${result.tow}</td>
        <td class="mono">${config.mtow || "—"}</td>
        <td class="mono">${result.towCg} ${cgUnit}</td>
        <td class="mono">${result.towBounds?.fwd?.toFixed(1) ?? "—"} – ${result.towBounds?.aft?.toFixed(1) ?? "—"}</td>
        <td class="${result.towCgOk && (!config.mtow || result.tow <= config.mtow) ? "ok" : "bad"}">${result.towCgOk ? "OK" : "LIMIT"}</td>
      </tr>
      <tr>
        <td><b>LW</b> (${L("الهبوط", "Landing")})</td>
        <td class="mono">${result.lw}</td>
        <td class="mono">${config.mlw || "—"}</td>
        <td class="mono">${result.lwCg} ${cgUnit}</td>
        <td class="mono">${result.lwBounds?.fwd?.toFixed(1) ?? "—"} – ${result.lwBounds?.aft?.toFixed(1) ?? "—"}</td>
        <td class="${result.lwCgOk && (!config.mlw || result.lw <= config.mlw) ? "ok" : "bad"}">${result.lwCgOk ? "OK" : "LIMIT"}</td>
      </tr>
    </tbody>
  </table>

  <div class="env-box">
    <div class="env-hdr">
      <span>${L("مخطط حدود مركز الثقل والوزن (LIMIT CG ENVELOPE)", "WEIGHT & CG LIMIT ENVELOPE CHART")}</span>
      <span class="mono" style="font-size:9px;color:#475569;">ZFW: ${result.zfwCg}${cgUnit} · TOW: ${result.towCg}${cgUnit} · LW: ${result.lwCg}${cgUnit}</span>
    </div>
    ${envelopeSvg}
  </div>

  <div class="grid2">
    <div class="box">
      <h4>${L("توزيع الركاب حسب المناطق", "CABIN ZONE PAX DISTRIBUTION")}</h4>
      <table>
        <thead><tr><th>${L("المنطقة", "Zone")}</th><th>PAX</th><th>${L("الحد", "Max")}</th><th>${L("الوزن", "Wt")}</th></tr></thead>
        <tbody>
          ${result.zoneBreakdown
            .map(
              (z) =>
                `<tr><td>${z.name}</td><td class="mono">${z.count}</td><td class="mono">${z.maxPax}</td><td class="mono">${z.weight} ${unit}</td></tr>`
            )
            .join("")}
        </tbody>
      </table>
    </div>
    <div class="box">
      <h4>${L("توزيع مخازن الشحن والحقائب", "CARGO / BAGGAGE HOLD DISTRIBUTION")}</h4>
      <table>
        <thead><tr><th>${L("المخزن", "Hold")}</th><th>${L("الوزن", "Wt")} (${unit})</th><th>${L("الحد", "Max")}</th></tr></thead>
        <tbody>
          ${result.holdBreakdown
            .map(
              (h) =>
                `<tr><td>${h.name}</td><td class="mono">${h.weight}</td><td class="mono">${h.maxKg}</td></tr>`
            )
            .join("")}
        </tbody>
      </table>
    </div>
  </div>

  <div class="box" style="margin-bottom:8px;">
    <b>${L("الحمولة المتاحة المتبقية (Underload)", "UNDERLOAD BEFORE LIMIT")}:</b>
    <span class="mono">${result.underload} ${unit}</span>
    ${record?.notes ? `<div style="margin-top:4px;"><b>${L("ملاحظات", "Remarks")}:</b> ${record.notes}</div>` : ""}
  </div>

  <div class="sign-grid">
    <div class="sign-box">
      <div>${L("إعداد / مرحل العمليات", "Prepared By (Load Control)")}</div>
      <div class="mono" style="margin-top:4px;">${record?.preparedBy || "—"}</div>
      ${
        record?.preparedAt
          ? `<div style="font-size:8.5px;color:#64748b;margin-top:2px;">${String(record.preparedAt).slice(0, 16).replace("T", " ")}</div>`
          : ""
      }
    </div>
    <div class="sign-box">
      <div>${L("اعتماد وتوقيع الطاقم / القائد", "Crew / Commander E-Signature")}</div>
      ${
        record?.commanderSignature?.dataUrl
          ? `<div style="margin-top:4px;border:1px solid #cbd5e1;border-radius:4px;background:#ffffff;padding:3px;display:inline-block;">
              <img src="${record.commanderSignature.dataUrl}" style="height:44px;max-width:170px;object-fit:contain;display:block;" />
             </div>
             <div class="mono" style="font-size:9px;margin-top:3px;color:#0f172a;">
               ${record.commanderSignature.signerName || "—"}${record.commanderSignature.signerRole ? ` (${record.commanderSignature.signerRole})` : ""}
             </div>
             ${
               record.commanderSignature.signedAt
                 ? `<div style="font-size:8px;color:#64748b;">${String(record.commanderSignature.signedAt).slice(0, 16).replace("T", " ")} UTC</div>`
                 : ""
             }`
          : `<div style="margin-top:16px;">______________________</div>`
      }
    </div>
    <div class="sign-box" style="text-align:center;">
      ${stampSrc ? `<img src="${stampSrc}" style="height:50px;object-fit:contain;" />` : `<div>${L("ختم العمليات", "Operations Stamp")}</div>`}
    </div>
  </div>
  ${
    Array.isArray(record?.crewSignatures) && record.crewSignatures.length > 0
      ? `<div class="box" style="margin-top:8px;">
          <h4>${L("توقيعات أفراد الطاقم الإضافية", "ASSIGNED CREW SIGNATURES")}</h4>
          <div style="display:flex;flex-wrap:wrap;gap:10px;">
            ${record.crewSignatures
              .map(
                (sig) => `<div style="border:1px solid #cbd5e1;border-radius:4px;padding:4px 6px;background:#ffffff;min-width:130px;">
                  ${sig?.dataUrl ? `<img src="${sig.dataUrl}" style="height:34px;max-width:140px;object-fit:contain;display:block;" />` : ""}
                  <div class="mono" style="font-size:8.5px;margin-top:2px;">${sig?.signerName || "Crew"} ${sig?.signerRole ? `· ${sig.signerRole}` : ""}</div>
                </div>`
              )
              .join("")}
          </div>
        </div>`
      : ""
  }
</body>
</html>`;
}
