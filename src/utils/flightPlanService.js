/* ═══════════════════════════════════════════════════════════
 * FLIGHT PLAN & BRIEFING ENGINE (INTEGRATED WITH LOADSHEET)
 * Real Schedule Flights + Real Airports + Live Upper-Air Winds
 * + Live METAR/TAF/NOTAM + Loadsheet W&B Sync + 3-Page Operational OFP
 * ═══════════════════════════════════════════════════════════ */
import { appConfigAPI, toDisplayImageUrl } from "../api";
import { AIRPORTS } from "../airports";
import { findAirportDetails } from "./airportDatabase";

export function getCrewMemberCode(member, fallbackId = "") {
  if (!member) return String(fallbackId || "").slice(0, 5).toUpperCase();
  if (member.code) return String(member.code).trim().toUpperCase();
  if (member.crewCode) return String(member.crewCode).trim().toUpperCase();
  if (member.empNo) return String(member.empNo).trim().toUpperCase();
  const fullStr = String(member.fullName || member.name || "").trim();
  if (!fullStr) return String(fallbackId || "").slice(0, 5).toUpperCase();
  const parts = fullStr.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 3).toUpperCase();
  return parts
    .slice(0, 3)
    .map((p) => p[0] || "")
    .join("")
    .toUpperCase();
}

export const FLIGHT_PLAN_DOCS_KEY = "aeroops_flight_plan_docs";
const LS_FP_DOCS_STORAGE = "aeroops.flightPlanDocs";

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

export function haversineNm(lat1, lon1, lat2, lon2) {
  if (
    lat1 == null ||
    lon1 == null ||
    lat2 == null ||
    lon2 == null ||
    Number.isNaN(Number(lat1)) ||
    Number.isNaN(Number(lon1)) ||
    Number.isNaN(Number(lat2)) ||
    Number.isNaN(Number(lon2))
  ) {
    return 0;
  }
  const R = 3440.065;
  const dLat = (lat2 - lat1) * DEG2RAD;
  const dLon = (lon2 - lon1) * DEG2RAD;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * DEG2RAD) * Math.cos(lat2 * DEG2RAD) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function initialBearingDeg(lat1, lon1, lat2, lon2) {
  const phi1 = lat1 * DEG2RAD;
  const phi2 = lat2 * DEG2RAD;
  const dLon = (lon2 - lon1) * DEG2RAD;
  const y = Math.sin(dLon) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLon);
  return ((Math.atan2(y, x) * RAD2DEG) + 360) % 360;
}

export function interpolateLatLon(lat1, lon1, lat2, lon2, t) {
  return {
    lat: lat1 + (lat2 - lat1) * t,
    lon: lon1 + (lon2 - lon1) * t,
  };
}

export function estimateMagVarDeg(lat, lon) {
  // Approximate regional magnetic declination for Libya / Med / MENA / Europe
  return Math.round((lon - 5) * 0.14);
}

export function formatCoordDms(val, isLat) {
  if (val == null || Number.isNaN(Number(val))) return isLat ? "N00:00.0" : "E000:00.0";
  const num = Number(val);
  const hemi = isLat ? (num >= 0 ? "N" : "S") : num >= 0 ? "E" : "W";
  const abs = Math.abs(num);
  const deg = Math.floor(abs);
  const min = ((abs - deg) * 60).toFixed(1).padStart(4, "0");
  return `${hemi}${String(deg).padStart(isLat ? 2 : 3, "0")}:${min}`;
}

export function formatMinutesColon(totalMin) {
  const m = Math.max(0, Math.round(Number(totalMin) || 0));
  const hh = Math.floor(m / 60);
  const mm = m % 60;
  return `${hh}:${String(mm).padStart(2, "0")}`;
}

export function formatMinutesHHMM(totalMin) {
  const m = Math.max(0, Math.round(Number(totalMin) || 0));
  const hh = Math.floor(m / 60);
  const mm = m % 60;
  return `${String(hh).padStart(2, "0")}${String(mm).padStart(2, "0")}`;
}

export function addMinutesToHHMM(hhmm, addMin) {
  const match = String(hhmm || "").match(/(\d{1,2}):(\d{2})/);
  if (!match) return "—";
  const base = Number(match[1]) * 60 + Number(match[2]);
  const res = ((base + Math.round(addMin)) % 1440 + 1440) % 1440;
  return `${String(Math.floor(res / 60)).padStart(2, "0")}:${String(res % 60).padStart(2, "0")}`;
}

export function formatDofBanner(dateStr) {
  const d = dateStr ? new Date(`${String(dateStr).slice(0, 10)}T00:00:00Z`) : new Date();
  if (Number.isNaN(d.getTime())) return "01JAN26";
  const months = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  return `${String(d.getUTCDate()).padStart(2, "0")}${months[d.getUTCMonth()]}${String(d.getUTCFullYear()).slice(-2)}`;
}

export function formatDofIcao(dateStr) {
  const clean = String(dateStr || new Date().toISOString()).slice(0, 10).replace(/-/g, "");
  return clean.length === 8 ? clean.slice(2) : "261201";
}

export function formatDisplayDateTime(iso) {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return "—";
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const yyyy = d.getUTCFullYear();
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const min = String(d.getUTCMinutes()).padStart(2, "0");
  return `${dd}-${mm}-${yyyy} ${hh}:${min}`;
}

/* ═══ Per-Aircraft Flight Planning Performance Profiles ═══ */
export const LS_FP_AIRCRAFT_PROFILES_STORAGE = "aeroops.fpAircraftProfiles";
export const FLIGHT_PLAN_PROFILES_KEY = "aeroops_fp_aircraft_profiles";
export const FP_PROFILES_UPDATED_EVENT = "aeroops:fpProfilesUpdated";

export const AIRCRAFT_FP_PRESETS = {
  E145: {
    presetKey: "E145",
    label: "Embraer ERJ-145LR",
    icaoType: "E145",
    fullModel: "EMBRAER ERJ 145LR",
    wtc: "M",
    cruiseSpeedLabel: "MSC",
    cruiseTas: 452,
    climbTas: 309,
    descentTas: 308,
    hourlyBurnKg: 1220,
    climbBurnPerHr: 1950,
    descentBurnPerHr: 600,
    taxiBurnPerMin: 7.3,
    defaultFl: 300,
    maxCeilingFl: 370,
    fuelBiasPct: 0,
    equip: "SDFGHRWY/S",
    pbn: "B2B3B4C2C3D2D3",
    transponder: "SB1",
    color: "WHITE/BLUE",
    reserveMin: 30,
    contingencyPct: 5,
  },
  CRJ9: {
    presetKey: "CRJ9",
    label: "Bombardier CRJ-900",
    icaoType: "CRJ9",
    fullModel: "BOMBARDIER CRJ-900",
    wtc: "M",
    cruiseSpeedLabel: "M0.78",
    cruiseTas: 448,
    climbTas: 315,
    descentTas: 310,
    hourlyBurnKg: 1480,
    climbBurnPerHr: 2200,
    descentBurnPerHr: 680,
    taxiBurnPerMin: 9.0,
    defaultFl: 340,
    maxCeilingFl: 410,
    fuelBiasPct: 0,
    equip: "SDFGHIJ1RWY/S",
    pbn: "A1B2B3B4C2D2O2S1",
    transponder: "SB1",
    color: "WHITE/NAVY",
    reserveMin: 30,
    contingencyPct: 5,
  },
  B738: {
    presetKey: "B738",
    label: "Boeing 737-800",
    icaoType: "B738",
    fullModel: "BOEING 737-800",
    wtc: "M",
    cruiseSpeedLabel: "M0.79",
    cruiseTas: 455,
    climbTas: 325,
    descentTas: 320,
    hourlyBurnKg: 2450,
    climbBurnPerHr: 3600,
    descentBurnPerHr: 950,
    taxiBurnPerMin: 12.0,
    defaultFl: 360,
    maxCeilingFl: 410,
    fuelBiasPct: 0,
    equip: "SDFGHIJ1RWYZ/SB1",
    pbn: "A1B1C1D1L1O1S2",
    transponder: "EB1",
    color: "WHITE/GOLD",
    reserveMin: 30,
    contingencyPct: 5,
  },
  A320: {
    presetKey: "A320",
    label: "Airbus A320-200",
    icaoType: "A320",
    fullModel: "AIRBUS A320-200",
    wtc: "M",
    cruiseSpeedLabel: "M0.78",
    cruiseTas: 450,
    climbTas: 320,
    descentTas: 315,
    hourlyBurnKg: 2350,
    climbBurnPerHr: 3450,
    descentBurnPerHr: 920,
    taxiBurnPerMin: 11.5,
    defaultFl: 360,
    maxCeilingFl: 390,
    fuelBiasPct: 0,
    equip: "SDFGHIJ1RWYZ/SB1",
    pbn: "A1B1C1D1O1S2",
    transponder: "EB1",
    color: "WHITE/BLUE",
    reserveMin: 30,
    contingencyPct: 5,
  },
  CL60: {
    presetKey: "CL60",
    label: "Bombardier Challenger 605",
    icaoType: "CL60",
    fullModel: "BOMBARDIER CHALLENGER 605",
    wtc: "M",
    cruiseSpeedLabel: "M0.80",
    cruiseTas: 460,
    climbTas: 310,
    descentTas: 300,
    hourlyBurnKg: 1050,
    climbBurnPerHr: 1650,
    descentBurnPerHr: 520,
    taxiBurnPerMin: 6.5,
    defaultFl: 380,
    maxCeilingFl: 410,
    fuelBiasPct: 0,
    equip: "SDFGHIJ1RWYZ/LB1",
    pbn: "A1B2C2D2O2S1",
    transponder: "LB1",
    color: "WHITE/SILVER",
    reserveMin: 45,
    contingencyPct: 5,
  },
  G550: {
    presetKey: "G550",
    label: "Gulfstream G550",
    icaoType: "GLF5",
    fullModel: "GULFSTREAM G550",
    wtc: "M",
    cruiseSpeedLabel: "M0.85",
    cruiseTas: 488,
    climbTas: 330,
    descentTas: 320,
    hourlyBurnKg: 1650,
    climbBurnPerHr: 2600,
    descentBurnPerHr: 700,
    taxiBurnPerMin: 8.0,
    defaultFl: 410,
    maxCeilingFl: 510,
    fuelBiasPct: 0,
    equip: "SDFGHIJ1RWYZ/LB1",
    pbn: "A1B1C1D1O1S1",
    transponder: "LB1",
    color: "WHITE/BURGUNDY",
    reserveMin: 45,
    contingencyPct: 5,
  },
  AT72: {
    presetKey: "AT72",
    label: "ATR 72-500",
    icaoType: "AT72",
    fullModel: "ATR 72-500",
    wtc: "M",
    cruiseSpeedLabel: "280KT",
    cruiseTas: 280,
    climbTas: 190,
    descentTas: 220,
    hourlyBurnKg: 680,
    climbBurnPerHr: 950,
    descentBurnPerHr: 420,
    taxiBurnPerMin: 4.0,
    defaultFl: 200,
    maxCeilingFl: 250,
    fuelBiasPct: 0,
    equip: "SDFGRWY/S",
    pbn: "B2B3C2D2",
    transponder: "SB1",
    color: "WHITE/GREEN",
    reserveMin: 45,
    contingencyPct: 5,
  },
};

export function readFlightPlanAircraftProfiles() {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(LS_FP_AIRCRAFT_PROFILES_STORAGE);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function saveFlightPlanAircraftProfiles(map) {
  const clean = map && typeof map === "object" ? map : {};
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(LS_FP_AIRCRAFT_PROFILES_STORAGE, JSON.stringify(clean));
    } catch {}
    try {
      window.dispatchEvent(new CustomEvent(FP_PROFILES_UPDATED_EVENT, { detail: clean }));
    } catch {}
  }
  appConfigAPI.set(FLIGHT_PLAN_PROFILES_KEY, clean).catch(() => {});
  return clean;
}

export async function hydrateFlightPlanAircraftProfilesFromSheet() {
  try {
    const remote = await appConfigAPI.get(FLIGHT_PLAN_PROFILES_KEY).catch(() => null);
    if (remote && typeof remote === "object" && !Array.isArray(remote) && typeof window !== "undefined") {
      window.localStorage.setItem(LS_FP_AIRCRAFT_PROFILES_STORAGE, JSON.stringify(remote));
      return remote;
    }
  } catch {}
  return readFlightPlanAircraftProfiles();
}

export function getAircraftPerfProfile(aircraft, wbConfig) {
  const hay = `${aircraft?.icaoCode || ""} ${aircraft?.type || ""} ${wbConfig?.presetKey || ""}`.toUpperCase();
  if (/E145|ERJ|145|E135|E170|E190/.test(hay)) {
    return { ...AIRCRAFT_FP_PRESETS.E145, icaoType: aircraft?.icaoCode || "E145", fullModel: aircraft?.type || "EMBRAER ERJ E145LR" };
  }
  if (/CRJ|CL65/.test(hay)) {
    return { ...AIRCRAFT_FP_PRESETS.CRJ9, icaoType: aircraft?.icaoCode || "CRJ9", fullModel: aircraft?.type || "BOMBARDIER CRJ-900" };
  }
  if (/B73|737/.test(hay)) {
    return { ...AIRCRAFT_FP_PRESETS.B738, icaoType: aircraft?.icaoCode || "B738", fullModel: aircraft?.type || "BOEING 737-800" };
  }
  if (/A318|A319|A320|A321|320/.test(hay)) {
    return { ...AIRCRAFT_FP_PRESETS.A320, icaoType: aircraft?.icaoCode || "A320", fullModel: aircraft?.type || "AIRBUS A320-200" };
  }
  if (/CL60|CHALLENGER/.test(hay)) {
    return { ...AIRCRAFT_FP_PRESETS.CL60, icaoType: aircraft?.icaoCode || "CL60", fullModel: aircraft?.type || "BOMBARDIER CHALLENGER 605" };
  }
  if (/G550|G650|G450|GLF|FALCON|F900/.test(hay)) {
    return { ...AIRCRAFT_FP_PRESETS.G550, icaoType: aircraft?.icaoCode || "GLF5", fullModel: aircraft?.type || "GULFSTREAM G550" };
  }
  if (/ATR|AT7|AT4/.test(hay)) {
    return { ...AIRCRAFT_FP_PRESETS.AT72, icaoType: aircraft?.icaoCode || "AT72", fullModel: aircraft?.type || "ATR 72-500" };
  }
  return {
    ...AIRCRAFT_FP_PRESETS.E145,
    icaoType: aircraft?.icaoCode || "JET",
    fullModel: aircraft?.type || "COMMERCIAL TRANSPORT",
    color: "WHITE",
  };
}

export function getAircraftFpProfile(aircraft, customProfiles = {}, wbConfig = null) {
  const base = getAircraftPerfProfile(aircraft, wbConfig);
  const reg = String(aircraft?.reg || wbConfig?.reg || "").trim().toUpperCase();
  const custom =
    customProfiles[reg] ||
    (typeof window !== "undefined" ? readFlightPlanAircraftProfiles()[reg] : null);

  if (custom && typeof custom === "object") {
    return {
      ...base,
      ...custom,
      cruiseTas: Number(custom.cruiseTas) || base.cruiseTas,
      climbTas: Number(custom.climbTas) || base.climbTas,
      descentTas: Number(custom.descentTas) || base.descentTas,
      hourlyBurnKg: Number(custom.hourlyBurnKg) || base.hourlyBurnKg,
      climbBurnPerHr: Number(custom.climbBurnPerHr) || base.climbBurnPerHr,
      descentBurnPerHr: Number(custom.descentBurnPerHr) || base.descentBurnPerHr,
      taxiBurnPerMin: Number(custom.taxiBurnPerMin) || base.taxiBurnPerMin,
      defaultFl: Number(custom.defaultFl) || base.defaultFl,
      maxCeilingFl: Number(custom.maxCeilingFl) || base.maxCeilingFl,
      fuelBiasPct: Number(custom.fuelBiasPct) || 0,
      reserveMin: Number(custom.reserveMin) || base.reserveMin || 30,
      contingencyPct: Number(custom.contingencyPct) || base.contingencyPct || 5,
    };
  }
  return base;
}

/* ═══ Flatten Flights + Multi-Sector Legs from Schedule ═══ */
export function extractAllScheduledSectors(flights = []) {
  const out = [];
  (flights || []).forEach((f) => {
    if (!f) return;
    const baseDate = String(f.date || f.std || "").slice(0, 10);
    out.push({
      key: `${f.id}::main`,
      flightId: f.id,
      legIdx: -1,
      sectorNo: 1,
      totalSectors: 1 + (Array.isArray(f.legs) ? f.legs.length : 0),
      flightNo: f.flightNo || "FLT",
      date: baseDate,
      dep: String(f.dep || "").toUpperCase().trim(),
      arr: String(f.arr || "").toUpperCase().trim(),
      altn: String(f.altn || "").toUpperCase().trim(),
      altn2: String(f.altn2 || "").toUpperCase().trim(),
      std: f.std || "",
      sta: f.sta || "",
      acft: String(f.acft || "").toUpperCase().trim(),
      pax: f.pax,
      cargo: f.cargo,
      baggage: f.baggage,
      status: f.status || "SCHEDULED",
      flightType: f.flightType || "SCHEDULED",
      flightNature: f.flightNature || "PAX",
      crewSlots: Array.isArray(f.crewSlots) ? f.crewSlots : [],
      crew: f.crew || {},
      pic: f.pic || "",
      actual: f.actual || {},
      fuel: f.fuel || {},
      notes: f.notes || "",
      permits: f.permits || "",
      handlingAgent: f.handlingAgent || "",
      updatedAt: f.updatedAt || "",
      rawFlight: f,
    });
    const legs = Array.isArray(f.legs) ? f.legs : [];
    legs.forEach((leg, idx) => {
      out.push({
        key: `${f.id}::leg_${idx}`,
        flightId: f.id,
        legIdx: idx,
        sectorNo: idx + 2,
        totalSectors: 1 + legs.length,
        flightNo: leg.flightNo || f.flightNo || "FLT",
        date: String(leg.date || baseDate || "").slice(0, 10),
        dep: String(leg.dep || "").toUpperCase().trim(),
        arr: String(leg.arr || "").toUpperCase().trim(),
        altn: String(leg.altn || f.altn || "").toUpperCase().trim(),
        altn2: String(leg.altn2 || f.altn2 || "").toUpperCase().trim(),
        std: leg.std || "",
        sta: leg.sta || "",
        acft: String(leg.acft || f.acft || "").toUpperCase().trim(),
        pax: leg.pax ?? f.pax,
        cargo: leg.cargo ?? f.cargo,
        baggage: leg.baggage ?? f.baggage,
        status: leg.status || f.status || "SCHEDULED",
        flightType: leg.flightType || f.flightType || "SCHEDULED",
        flightNature: leg.flightNature || f.flightNature || "PAX",
        crewSlots: Array.isArray(leg.crewSlots) && leg.crewSlots.length > 0 ? leg.crewSlots : f.crewSlots || [],
        crew: leg.crew || f.crew || {},
        pic: leg.pic || f.pic || "",
        actual: leg.actual || {},
        fuel: leg.fuel || {},
        notes: leg.notes || f.notes || "",
        permits: leg.permits || f.permits || "",
        handlingAgent: leg.handlingAgent || f.handlingAgent || "",
        updatedAt: leg.updatedAt || f.updatedAt || "",
        rawFlight: f,
      });
    });
  });

  // Sort nearest / active flights first (today & future ascending, then recent past)
  const today = new Date().toISOString().slice(0, 10);
  return out.sort((a, b) => {
    const aFuture = (a.date || "") >= today ? 0 : 1;
    const bFuture = (b.date || "") >= today ? 0 : 1;
    if (aFuture !== bFuture) return aFuture - bFuture;
    if (aFuture === 0) {
      return `${a.date} ${a.std}`.localeCompare(`${b.date} ${b.std}`);
    }
    return `${b.date} ${b.std}`.localeCompare(`${a.date} ${a.std}`);
  });
}

/* ═══ Crew Extractor for Selected Sector ═══ */
export function resolveSectorCrew(sector, crewList = []) {
  const slots = Array.isArray(sector?.crewSlots) ? sector.crewSlots : [];
  const findById = (id) =>
    crewList.find((c) => String(c.id) === String(id)) || null;
  const resolveCode = (m, fallbackName) => {
    if (m) {
      const code = getCrewMemberCode(m);
      if (code) return code.toUpperCase();
      if (m.empNo) return String(m.empNo).slice(-3).toUpperCase();
    }
    const parts = String(fallbackName || "").trim().split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}${parts[parts.length - 1][0]}`.toUpperCase();
    return String(fallbackName || "CRW").slice(0, 3).toUpperCase();
  };

  let pic = null;
  let fo = null;
  const cabin = [];

  slots.forEach((s) => {
    if (!s) return;
    const pos = String(s.position || "").toUpperCase();
    const member = s.crewId ? findById(s.crewId) : null;
    const name = member?.fullName || member?.name || s.crewName || "";
    if (!name && !member) return;
    const entry = {
      id: member?.id || s.crewId || "",
      code: resolveCode(member, name),
      name: String(name).toUpperCase(),
      pos,
      member,
    };
    if (/CPT|CAPTAIN|PIC|TRI|INS/.test(pos)) {
      if (!pic) pic = entry;
      else cabin.push(entry);
    } else if (/^FO$|FIRST|SP|UTR|COPILOT/.test(pos)) {
      if (!fo) fo = entry;
      else cabin.push(entry);
    } else {
      cabin.push(entry);
    }
  });

  // Fallback to legacy crew object or pic string
  if (!pic && (sector?.crew?.captain || sector?.pic)) {
    const raw = sector?.crew?.captain || sector?.pic;
    const m = crewList.find((c) => String(c.id) === String(raw) || c.fullName === raw);
    const nm = m?.fullName || String(raw);
    pic = { id: m?.id || "", code: resolveCode(m, nm), name: nm.toUpperCase(), pos: "PIC", member: m };
  }
  if (!fo && sector?.crew?.firstOfficer) {
    const raw = sector.crew.firstOfficer;
    const m = crewList.find((c) => String(c.id) === String(raw) || c.fullName === raw);
    const nm = m?.fullName || String(raw);
    fo = { id: m?.id || "", code: resolveCode(m, nm), name: nm.toUpperCase(), pos: "F/O", member: m };
  }
  if (cabin.length === 0) {
    [sector?.crew?.fa1, sector?.crew?.fa2, sector?.crew?.flightAttendant].forEach((raw) => {
      if (!raw) return;
      const m = crewList.find((c) => String(c.id) === String(raw) || c.fullName === raw);
      const nm = m?.fullName || String(raw);
      cabin.push({ id: m?.id || "", code: resolveCode(m, nm), name: nm.toUpperCase(), pos: "CPT/FA", member: m });
    });
  }

  return {
    pic: pic || { code: "PIC", name: "TO BE ASSIGNED", pos: "PIC", member: null },
    fo: fo || { code: "F/O", name: "TO BE ASSIGNED", pos: "F/O", member: null },
    cabin,
    totalCrewCount: (pic?.name !== "TO BE ASSIGNED" ? 1 : 0) + (fo?.name !== "TO BE ASSIGNED" ? 1 : 0) + cabin.length,
    cockpitCount: (pic?.name !== "TO BE ASSIGNED" ? 1 : 0) + (fo?.name !== "TO BE ASSIGNED" ? 1 : 0) || 2,
    cabinCount: cabin.length || 1,
  };
}

/* ═══ Real-World Jeppesen Waypoints, VOR/DMEs & Compulsory Fixes Database ═══ */
export const KNOWN_AIRWAYS_FIXES = [
  // Libya & Tripoli/Benghazi FIR (HLLL)
  { ident: "TRO", type: "VOR/DME", freq: "112.10", lat: 32.795, lon: 12.828, name: "TRIPOLI VOR/DME", defaultAirway: "A18", hiLo: "BOTH" },
  { ident: "KHI", type: "FIX", freq: "", lat: 32.650, lon: 14.267, name: "KHOMS COMPULSORY FIX", defaultAirway: "A18", hiLo: "BOTH" },
  { ident: "MISRA", type: "VOR/DME", freq: "115.60", lat: 32.325, lon: 15.060, name: "MISRATA VOR/DME", defaultAirway: "A18", hiLo: "BOTH" },
  { ident: "MRA", type: "FIX", freq: "", lat: 32.325, lon: 15.060, name: "MISRATA FIX", defaultAirway: "A18", hiLo: "LO" },
  { ident: "SRT", type: "VOR/DME", freq: "114.30", lat: 31.063, lon: 16.595, name: "SIRTE VOR/DME", defaultAirway: "A18", hiLo: "BOTH" },
  { ident: "BNA", type: "VOR/DME", freq: "117.70", lat: 32.097, lon: 20.270, name: "BENINA VOR/DME", defaultAirway: "A18", hiLo: "BOTH" },
  { ident: "TOB", type: "VOR", freq: "113.80", lat: 32.097, lon: 23.976, name: "TOBRUK VOR", defaultAirway: "A18", hiLo: "BOTH" },
  { ident: "NABAR", type: "COMPULSORY", freq: "", lat: 32.020, lon: 25.000, name: "NABAR HLLL/HECC BDRY", defaultAirway: "A18", hiLo: "BOTH" },
  { ident: "CONCH", type: "FIX", freq: "", lat: 32.890, lon: 13.210, name: "CONCH RNAV FIX", defaultAirway: "UM601", hiLo: "HI" },
  { ident: "SAKKR", type: "FIX", freq: "", lat: 32.180, lon: 13.060, name: "SAKKR RNAV FIX", defaultAirway: "M727", hiLo: "BOTH" },
  { ident: "IZD", type: "COMPULSORY", freq: "116.50", lat: 31.453, lon: 13.010, name: "IZD VOR/COMPULSORY", defaultAirway: "M727", hiLo: "BOTH" },
  { ident: "IMLES", type: "FIX", freq: "", lat: 29.880, lon: 12.920, name: "IMLES ENROUTE FIX", defaultAirway: "M727", hiLo: "BOTH" },
  { ident: "WANIN", type: "FIX", freq: "", lat: 29.140, lon: 13.680, name: "WANIN FIX", defaultAirway: "M727", hiLo: "BOTH" },
  { ident: "BURHA", type: "FIX", freq: "", lat: 27.950, lon: 12.850, name: "BURHA RNAV FIX", defaultAirway: "M727", hiLo: "BOTH" },
  { ident: "SEB", type: "VOR/DME", freq: "112.90", lat: 27.039, lon: 14.426, name: "SEBHA VOR/DME", defaultAirway: "M727", hiLo: "BOTH" },
  { ident: "TMT", type: "FIX", freq: "", lat: 27.240, lon: 14.480, name: "TAMANHINT FIX", defaultAirway: "M727", hiLo: "LO" },
  { ident: "UBARI", type: "FIX", freq: "", lat: 26.588, lon: 12.775, name: "UBARI FIX", defaultAirway: "M727", hiLo: "BOTH" },
  { ident: "HON", type: "VOR", freq: "113.90", lat: 29.124, lon: 15.948, name: "HUN / AL JUFRAH VOR", defaultAirway: "M872", hiLo: "BOTH" },
  { ident: "JALO", type: "FIX", freq: "", lat: 29.035, lon: 21.545, name: "JALO OASIS FIX", defaultAirway: "UA411", hiLo: "BOTH" },
  { ident: "KUF", type: "VOR/DME", freq: "114.50", lat: 24.179, lon: 23.315, name: "KUFRA VOR/DME", defaultAirway: "UA411", hiLo: "BOTH" },
  { ident: "GAD", type: "VOR/DME", freq: "114.90", lat: 30.152, lon: 9.715, name: "GHADAMES VOR/DME", defaultAirway: "G655", hiLo: "BOTH" },
  { ident: "DERJE", type: "FIX", freq: "", lat: 29.795, lon: 11.317, name: "DERJE FIX", defaultAirway: "UA411", hiLo: "HI" },
  { ident: "FUNGI", type: "FIX", freq: "", lat: 30.610, lon: 12.140, name: "FUNGI FIX", defaultAirway: "M872", hiLo: "BOTH" },
  { ident: "PURTA", type: "FIX", freq: "", lat: 32.200, lon: 12.800, name: "PURTA FIX", defaultAirway: "A18", hiLo: "LO" },
  { ident: "KOT", type: "FIX", freq: "", lat: 31.950, lon: 14.500, name: "KOT FIX", defaultAirway: "A18", hiLo: "LO" },
  { ident: "WAF", type: "FIX", freq: "", lat: 28.214, lon: 10.655, name: "WAFA FIX", defaultAirway: "G655", hiLo: "LO" },
  { ident: "GHT", type: "VOR", freq: "113.50", lat: 25.145, lon: 10.142, name: "GHAT VOR", defaultAirway: "G655", hiLo: "BOTH" },
  { ident: "RASLA", type: "COMPULSORY", freq: "", lat: 34.480, lon: 13.950, name: "RASLA HLLL/LMMM BDRY", defaultAirway: "UM601", hiLo: "HI" },
  { ident: "PAXIS", type: "COMPULSORY", freq: "", lat: 34.950, lon: 15.320, name: "PAXIS LMMM BDRY", defaultAirway: "UM601", hiLo: "HI" },
  { ident: "TANIT", type: "COMPULSORY", freq: "", lat: 33.420, lon: 11.450, name: "TANIT HLLL/DTTC BDRY", defaultAirway: "UL612", hiLo: "BOTH" },

  // Tunisia, Algeria & Morocco (DTTC / DAAA / GMMM)
  { ident: "DIRKA", type: "FIX", freq: "", lat: 35.120, lon: 11.750, name: "DIRKA FIX", defaultAirway: "UL612", hiLo: "HI" },
  { ident: "DJA", type: "VOR/DME", freq: "112.20", lat: 33.875, lon: 10.775, name: "DJERBA VOR/DME", defaultAirway: "UL612", hiLo: "BOTH" },
  { ident: "MONAS", type: "VOR/DME", freq: "113.50", lat: 35.758, lon: 10.755, name: "MONASTIR VOR/DME", defaultAirway: "UL612", hiLo: "BOTH" },
  { ident: "SFA", type: "VOR", freq: "114.70", lat: 34.718, lon: 10.691, name: "SFAX VOR", defaultAirway: "UL612", hiLo: "LO" },
  { ident: "TNS", type: "VOR/DME", freq: "113.10", lat: 36.851, lon: 10.227, name: "TUNIS CARTHAGE VOR/DME", defaultAirway: "UA411", hiLo: "BOTH" },
  { ident: "TOE", type: "VOR", freq: "115.60", lat: 33.940, lon: 8.111, name: "TOZEUR VOR", defaultAirway: "G655", hiLo: "LO" },
  { ident: "CSN", type: "VOR/DME", freq: "114.90", lat: 36.276, lon: 6.620, name: "CONSTANTINE VOR/DME", defaultAirway: "G655", hiLo: "BOTH" },
  { ident: "ALG", type: "VOR/DME", freq: "112.50", lat: 36.691, lon: 3.215, name: "ALGIERS VOR/DME", defaultAirway: "G655", hiLo: "BOTH" },
  { ident: "HRM", type: "VOR", freq: "115.30", lat: 32.930, lon: 3.310, name: "HASSI R'MEL VOR", defaultAirway: "UA411", hiLo: "HI" },
  { ident: "ORN", type: "VOR/DME", freq: "114.50", lat: 35.623, lon: -0.621, name: "ORAN VOR/DME", defaultAirway: "G655", hiLo: "BOTH" },
  { ident: "TAM", type: "VOR/DME", freq: "113.40", lat: 22.811, lon: 5.451, name: "TAMANRASSET VOR/DME", defaultAirway: "UG727", hiLo: "BOTH" },
  { ident: "CBA", type: "VOR/DME", freq: "116.70", lat: 33.367, lon: -7.589, name: "CASABLANCA VOR/DME", defaultAirway: "N729", hiLo: "BOTH" },
  { ident: "TNG", type: "VOR/DME", freq: "115.90", lat: 35.727, lon: -5.917, name: "TANGIER VOR/DME", defaultAirway: "N729", hiLo: "BOTH" },

  // Malta, Italy, France, Spain, UK (LMMM / LIRR / LIBB / LIMM / LFFF / LECM / EGTT)
  { ident: "MLT", type: "VOR/DME", freq: "115.70", lat: 35.857, lon: 14.477, name: "MALTA VOR/DME", defaultAirway: "UM601", hiLo: "BOTH" },
  { ident: "GZO", type: "VOR", freq: "115.00", lat: 36.040, lon: 14.210, name: "GOZO VOR", defaultAirway: "UM601", hiLo: "BOTH" },
  { ident: "LMP", type: "VOR/DME", freq: "115.30", lat: 35.498, lon: 12.618, name: "LAMPEDUSA VOR/DME", defaultAirway: "M872", hiLo: "BOTH" },
  { ident: "PNT", type: "VOR/DME", freq: "114.70", lat: 36.816, lon: 11.969, name: "PANTELLERIA VOR/DME", defaultAirway: "UL612", hiLo: "BOTH" },
  { ident: "CAT", type: "VOR/DME", freq: "116.20", lat: 37.466, lon: 15.066, name: "CATANIA VOR/DME", defaultAirway: "UM601", hiLo: "BOTH" },
  { ident: "PAL", type: "VOR/DME", freq: "112.30", lat: 38.176, lon: 13.091, name: "PALERMO VOR/DME", defaultAirway: "UM601", hiLo: "BOTH" },
  { ident: "REG", type: "VOR", freq: "116.00", lat: 38.071, lon: 15.651, name: "REGGIO CALABRIA VOR", defaultAirway: "UM601", hiLo: "BOTH" },
  { ident: "NAP", type: "VOR/DME", freq: "113.20", lat: 40.886, lon: 14.291, name: "NAPOLI VOR/DME", defaultAirway: "UM601", hiLo: "HI" },
  { ident: "ROM", type: "VOR/DME", freq: "114.90", lat: 41.800, lon: 12.239, name: "ROMA FIUMICINO VOR/DME", defaultAirway: "UM738", hiLo: "BOTH" },
  { ident: "GEN", type: "VOR/DME", freq: "112.80", lat: 44.413, lon: 8.838, name: "GENOVA VOR/DME", defaultAirway: "UM738", hiLo: "HI" },
  { ident: "MIL", type: "VOR/DME", freq: "113.70", lat: 45.630, lon: 8.728, name: "MILANO VOR/DME", defaultAirway: "UM738", hiLo: "HI" },
  { ident: "NCE", type: "VOR/DME", freq: "112.40", lat: 43.658, lon: 7.216, name: "NICE VOR/DME", defaultAirway: "UL612", hiLo: "HI" },
  { ident: "MRS", type: "VOR/DME", freq: "117.30", lat: 43.437, lon: 5.215, name: "MARSEILLE VOR/DME", defaultAirway: "UL612", hiLo: "HI" },
  { ident: "BCN", type: "VOR/DME", freq: "116.70", lat: 41.297, lon: 2.078, name: "BARCELONA VOR/DME", defaultAirway: "N729", hiLo: "HI" },
  { ident: "MAD", type: "VOR/DME", freq: "116.45", lat: 40.472, lon: -3.561, name: "MADRID VOR/DME", defaultAirway: "N729", hiLo: "HI" },
  { ident: "PIS", type: "VOR/DME", freq: "114.20", lat: 49.010, lon: 2.548, name: "PARIS CDG VOR/DME", defaultAirway: "UM738", hiLo: "HI" },
  { ident: "FFM", type: "VOR/DME", freq: "114.20", lat: 50.033, lon: 8.571, name: "FRANKFURT VOR/DME", defaultAirway: "UM738", hiLo: "HI" },
  { ident: "LON", type: "VOR/DME", freq: "113.60", lat: 51.487, lon: -0.467, name: "LONDON VOR/DME", defaultAirway: "UM738", hiLo: "HI" },

  // Greece, Turkey & Cyprus (LGGG / LTBB / LTAA / LCCC)
  { ident: "MILAS", type: "COMPULSORY", freq: "", lat: 36.450, lon: 23.120, name: "MILAS LMMM/LGGG BDRY", defaultAirway: "UM601", hiLo: "HI" },
  { ident: "ATV", type: "VOR/DME", freq: "114.40", lat: 37.936, lon: 23.944, name: "ATHENS VOR/DME", defaultAirway: "UL614", hiLo: "BOTH" },
  { ident: "IRA", type: "VOR/DME", freq: "113.60", lat: 35.340, lon: 25.180, name: "HERAKLION VOR/DME", defaultAirway: "UL612", hiLo: "BOTH" },
  { ident: "SIT", type: "VOR/DME", freq: "114.60", lat: 35.206, lon: 26.101, name: "SITIA VOR/DME", defaultAirway: "UM601", hiLo: "BOTH" },
  { ident: "RDS", type: "VOR/DME", freq: "115.60", lat: 36.405, lon: 28.086, name: "RHODES VOR/DME", defaultAirway: "UL612", hiLo: "BOTH" },
  { ident: "IZM", type: "VOR/DME", freq: "113.70", lat: 38.292, lon: 27.157, name: "IZMIR VOR/DME", defaultAirway: "UL614", hiLo: "HI" },
  { ident: "IST", type: "VOR/DME", freq: "112.50", lat: 41.275, lon: 28.752, name: "ISTANBUL VOR/DME", defaultAirway: "UL614", hiLo: "HI" },
  { ident: "AYT", type: "VOR/DME", freq: "114.00", lat: 36.899, lon: 30.801, name: "ANTALYA VOR/DME", defaultAirway: "N729", hiLo: "HI" },
  { ident: "ANK", type: "VOR/DME", freq: "113.10", lat: 40.128, lon: 32.995, name: "ANKARA VOR/DME", defaultAirway: "UL614", hiLo: "HI" },
  { ident: "LCA", type: "VOR/DME", freq: "112.80", lat: 34.875, lon: 33.625, name: "LARNACA VOR/DME", defaultAirway: "UL612", hiLo: "BOTH" },

  // Egypt, Levant, Gulf & Sahel (HECC / OJAC / OEJD / HSSS / FTTT / DRRR)
  { ident: "BRN", type: "VOR/DME", freq: "115.10", lat: 31.324, lon: 27.221, name: "BARANI VOR/DME", defaultAirway: "A18", hiLo: "BOTH" },
  { ident: "ALX", type: "VOR/DME", freq: "115.30", lat: 30.917, lon: 29.696, name: "ALEXANDRIA VOR/DME", defaultAirway: "A18", hiLo: "BOTH" },
  { ident: "BLT", type: "VOR/DME", freq: "115.90", lat: 31.590, lon: 31.120, name: "BALTIM VOR/DME", defaultAirway: "A18", hiLo: "BOTH" },
  { ident: "CVO", type: "VOR/DME", freq: "112.50", lat: 30.111, lon: 31.414, name: "CAIRO VOR/DME", defaultAirway: "A18", hiLo: "BOTH" },
  { ident: "PSD", type: "VOR", freq: "113.30", lat: 31.279, lon: 32.240, name: "PORT SAID VOR", defaultAirway: "UL602", hiLo: "LO" },
  { ident: "HGD", type: "VOR/DME", freq: "116.50", lat: 27.178, lon: 33.799, name: "HURGHADA VOR/DME", defaultAirway: "L677", hiLo: "BOTH" },
  { ident: "SHM", type: "VOR/DME", freq: "114.20", lat: 27.977, lon: 34.395, name: "SHARM EL SHEIKH VOR/DME", defaultAirway: "UL602", hiLo: "BOTH" },
  { ident: "SALUN", type: "COMPULSORY", freq: "", lat: 27.320, lon: 34.480, name: "SALUN HECC/OEJD BDRY", defaultAirway: "L677", hiLo: "BOTH" },
  { ident: "LXR", type: "VOR/DME", freq: "114.40", lat: 25.671, lon: 32.707, name: "LUXOR VOR/DME", defaultAirway: "L677", hiLo: "BOTH" },
  { ident: "ASN", type: "VOR/DME", freq: "115.70", lat: 23.964, lon: 32.820, name: "ASWAN VOR/DME", defaultAirway: "L677", hiLo: "BOTH" },
  { ident: "QAA", type: "VOR/DME", freq: "115.20", lat: 31.723, lon: 35.993, name: "AMMAN QUEEN ALIA VOR", defaultAirway: "N729", hiLo: "HI" },
  { ident: "AQB", type: "VOR/DME", freq: "113.10", lat: 29.612, lon: 35.018, name: "AQABA VOR/DME", defaultAirway: "UL602", hiLo: "BOTH" },
  { ident: "MED", type: "VOR/DME", freq: "115.50", lat: 24.553, lon: 39.705, name: "MADINAH VOR/DME", defaultAirway: "UL602", hiLo: "BOTH" },
  { ident: "JED", type: "VOR/DME", freq: "112.70", lat: 21.679, lon: 39.156, name: "JEDDAH VOR/DME", defaultAirway: "UL602", hiLo: "BOTH" },
  { ident: "KIA", type: "VOR/DME", freq: "114.50", lat: 24.958, lon: 46.699, name: "RIYADH VOR/DME", defaultAirway: "UL602", hiLo: "HI" },
  { ident: "DOH", type: "VOR/DME", freq: "114.40", lat: 25.273, lon: 51.608, name: "DOHA VOR/DME", defaultAirway: "UL602", hiLo: "HI" },
  { ident: "DXB", type: "VOR/DME", freq: "115.70", lat: 25.253, lon: 55.366, name: "DUBAI VOR/DME", defaultAirway: "UL602", hiLo: "HI" },
  { ident: "KRT", type: "VOR/DME", freq: "112.10", lat: 15.590, lon: 32.553, name: "KHARTOUM VOR/DME", defaultAirway: "L677", hiLo: "BOTH" },
  { ident: "MTG", type: "VOR/DME", freq: "112.90", lat: 32.894, lon: 13.276, name: "MITIGA VOR/DME", defaultAirway: "W860", hiLo: "BOTH" },
  { ident: "ABU", type: "VOR/DME", freq: "115.10", lat: 32.463, lon: 13.169, name: "ABU ARGUB VOR/DME", defaultAirway: "A18", hiLo: "BOTH" },
  { ident: "KUTAB", type: "FIX", freq: "", lat: 32.350, lon: 13.180, name: "KUTAB ENROUTE FIX", defaultAirway: "W860", hiLo: "BOTH" },
  { ident: "KDR", type: "FIX", freq: "", lat: 31.950, lon: 13.090, name: "KADDORA FIX", defaultAirway: "A18", hiLo: "BOTH" },
  { ident: "DHR", type: "VOR/DME", freq: "116.10", lat: 29.467, lon: 17.932, name: "DAHRA VOR/DME", defaultAirway: "M872", hiLo: "BOTH" },
  { ident: "BRG", type: "VOR/DME", freq: "115.40", lat: 30.378, lon: 19.576, name: "MARSA BREGA VOR/DME", defaultAirway: "A18", hiLo: "BOTH" },
  { ident: "GAL", type: "NDB", freq: "273 kHz", lat: 28.694, lon: 21.439, name: "GIALLO NDB", defaultAirway: "UA411", hiLo: "LO" },
  { ident: "UBR", type: "FIX", freq: "", lat: 26.588, lon: 12.775, name: "UBR ENROUTE FIX", defaultAirway: "M727", hiLo: "BOTH" },
  { ident: "NDJ", type: "VOR/DME", freq: "115.90", lat: 12.134, lon: 15.034, name: "N'DJAMENA VOR/DME", defaultAirway: "UB729", hiLo: "BOTH" },
  { ident: "NY", type: "VOR/DME", freq: "114.10", lat: 13.482, lon: 2.184, name: "NIAMEY VOR/DME", defaultAirway: "UG727", hiLo: "BOTH" },
  { ident: "BREAM", type: "FIX", freq: "", lat: 32.8917, lon: 14.0833, name: "BREAM RNAV FIX", defaultAirway: "V950", hiLo: "BOTH" },
  { ident: "GARUS", type: "FIX", freq: "", lat: 32.6667, lon: 17.0000, name: "GARUS RNAV FIX", defaultAirway: "V950", hiLo: "HI" },
  { ident: "PRAWN", type: "FIX", freq: "", lat: 32.6667, lon: 18.0833, name: "PRAWN RNAV FIX", defaultAirway: "A411", hiLo: "HI" },
];

/* ═══ Connected Jeppesen ATS Airways Network (Geographically Monotonic & Real) ═══ */
export const JEPPESEN_AIRWAYS = [
  { id: "A18", level: "BOTH", meaFl: 100, points: ["TNS", "TANIT", "TRO", "KHI", "MISRA", "SRT", "BRG", "BNA", "TOB", "NABAR", "BRN", "ALX", "BLT", "CVO"] },
  { id: "V950", level: "BOTH", meaFl: 120, points: ["TRO", "MTG", "BREAM", "GARUS"] },
  { id: "A411", level: "HI", meaFl: 245, points: ["GARUS", "PRAWN", "BNA", "TOB", "NABAR"] },
  { id: "W860", level: "BOTH", meaFl: 100, points: ["MTG", "ABU", "KUTAB", "KDR", "IZD"] },
  { id: "M727", level: "BOTH", meaFl: 120, points: ["MLT", "RASLA", "MTG", "ABU", "SAKKR", "IZD", "IMLES", "WANIN", "BURHA", "SEB", "TMT"] },
  { id: "UM601", level: "HI", meaFl: 245, points: ["ROM", "NAP", "REG", "CAT", "GZO", "MLT", "PAXIS", "RASLA", "BREAM", "KHI", "MISRA", "SRT", "DHR", "JALO", "KUF"] },
  { id: "UL612", level: "HI", meaFl: 245, points: ["MRS", "NCE", "PNT", "TNS", "MONAS", "SFA", "DJA", "TANIT", "TRO", "BNA", "MILAS", "IRA", "SIT", "RDS", "LCA"] },
  { id: "UA411", level: "HI", meaFl: 245, points: ["TNS", "MONAS", "DJA", "GAD", "DERJE", "SEB", "JALO", "KUF", "ASN"] },
  { id: "G655", level: "LO", meaFl: 90, points: ["ORN", "ALG", "CSN", "TOE", "GAD", "WAF", "GHT", "UBARI", "SEB"] },
  { id: "UM738", level: "HI", meaFl: 245, points: ["LON", "PIS", "FFM", "MIL", "GEN", "ROM", "PAL", "LMP", "MLT", "PAXIS", "BNA"] },
  { id: "UL602", level: "HI", meaFl: 245, points: ["CVO", "PSD", "AQB", "SALUN", "MED", "JED", "KIA", "DOH", "DXB"] },
  { id: "L677", level: "BOTH", meaFl: 110, points: ["ALX", "CVO", "HGD", "SHM", "SALUN", "LXR", "ASN", "KRT"] },
  { id: "UL614", level: "HI", meaFl: 245, points: ["IST", "IZM", "ATV", "MILAS", "IRA", "ALX", "CVO"] },
  { id: "M872", level: "BOTH", meaFl: 140, points: ["CAT", "MLT", "LMP", "TANIT", "FUNGI", "IZD", "HON", "SEB"] },
  { id: "N729", level: "HI", meaFl: 245, points: ["CBA", "TNG", "MAD", "BCN", "PAL", "CAT", "ATV", "AYT", "LCA", "QAA"] },
  { id: "UB729", level: "HI", meaFl: 245, points: ["TRO", "IZD", "BURHA", "SEB", "KUF", "NDJ"] },
  { id: "UG727", level: "HI", meaFl: 245, points: ["NY", "TAM", "GHT", "SEB", "HON", "SRT"] },
];

const FIX_BY_IDENT = KNOWN_AIRWAYS_FIXES.reduce((acc, f) => {
  acc[f.ident] = f;
  return acc;
}, {});

function angleDiffDeg(a, b) {
  return Math.abs(((a - b) + 540) % 360 - 180);
}

/**
 * Spatial upper-air wind lookup from Open-Meteo WAFC 5x5 grid or route weather points.
 */
function sampleSpatialWind(lat, lon, fl = 300, routeWeather = null, fallback = { dir: 270, spd: 28, temp: -35 }) {
  const flKey = `FL${String(Math.min(380, Math.max(100, Math.round((Number(fl) || 300) / 20) * 20))).padStart(3, "0")}`;
  const gridCells = Array.isArray(routeWeather?.grid?.cells) ? routeWeather.grid.cells : [];
  if (gridCells.length > 0) {
    let best = null;
    let minD2 = Infinity;
    for (let i = 0; i < gridCells.length; i++) {
      const c = gridCells[i];
      if (!Number.isFinite(c?.lat) || !Number.isFinite(c?.lon)) continue;
      const d2 = (c.lat - lat) ** 2 + (c.lon - lon) ** 2;
      if (d2 < minD2) {
        minD2 = d2;
        best = c;
      }
    }
    if (best?.levels?.[flKey]) return best.levels[flKey];
  }
  const pts = Array.isArray(routeWeather?.points) ? routeWeather.points : [];
  if (pts.length > 0) {
    const mid = pts[Math.floor(pts.length / 2)];
    if (mid?.levels?.[flKey]) return mid.levels[flKey];
    const nearKeys = Object.keys(mid?.levels || {});
    if (nearKeys.length > 0) return mid.levels[nearKeys[Math.floor(nearKeys.length / 2)]];
  }
  return fallback;
}

/**
 * Formats an ICAO Item 15 ATS route string cleanly:
 * - Skips DEP, ARR, -TOC-, and -TOD-
 * - Collapses consecutive waypoints sharing the same airway: "V950 GARUS A411 PRAWN BNA"
 * - Emits "DCT" only when transitioning off an airway
 */
export function formatIcaoRouteString(waypoints = [], depCode = "", arrCode = "", speedFlPrefix = "") {
  const depU = String(depCode || "").toUpperCase();
  const arrU = String(arrCode || "").toUpperCase();
  const fixes = (Array.isArray(waypoints) ? waypoints : []).filter((w) => {
    if (!w?.ident) return false;
    const id = String(w.ident).toUpperCase();
    if (id === "-TOC-" || id === "-TOD-" || id === depU || id === arrU) return false;
    if (w.phase === "DEP" || w.phase === "ARR") return false;
    return true;
  });

  if (fixes.length === 0) {
    return speedFlPrefix ? `${speedFlPrefix} DCT` : "DCT";
  }

  const tokens = [];
  let prevAirway = "";
  fixes.forEach((f, idx) => {
    const aw = String(f.airway || "DCT").toUpperCase();
    const id = String(f.ident).toUpperCase();
    if (aw === "DCT" || aw === "SID" || aw === "STAR" || aw === "GEOJSON" || aw === "KML") {
      if (idx > 0 && prevAirway !== "DCT") tokens.push("DCT");
      else if (idx === 0) tokens.push("DCT");
      tokens.push(id);
      prevAirway = "DCT";
    } else if (aw !== prevAirway) {
      tokens.push(aw);
      tokens.push(id);
      prevAirway = aw;
    } else {
      tokens.push(id);
    }
  });
  tokens.push("DCT");

  const body = tokens.join(" ").replace(/\s+/g, " ").trim();
  return speedFlPrefix ? `${speedFlPrefix} ${body}` : body;
}

/* ═══ Dijkstra Best-Route, Shortest-Airway & Wind-Optimal Finder ═══ */
export function findBestAirwayPaths(
  depInfo = {},
  arrInfo = {},
  perf = {},
  routeWeather = null,
  activeFl = 300,
  liveNavaids = []
) {
  const lat1 = Number(depInfo?.lat);
  const lon1 = Number(depInfo?.lon);
  const lat2 = Number(arrInfo?.lat);
  const lon2 = Number(arrInfo?.lon);
  const depCode = (depInfo?.icao || "DEP").toUpperCase();
  const arrCode = (arrInfo?.icao || "ARR").toUpperCase();

  if (!Number.isFinite(lat1) || !Number.isFinite(lon1) || !Number.isFinite(lat2) || !Number.isFinite(lon2)) {
    return [];
  }

  const directNm = Math.max(25, haversineNm(lat1, lon1, lat2, lon2));
  const overallBrg = initialBearingDeg(lat1, lon1, lat2, lon2);
  const baseTas = Number(perf?.cruiseTas) || 445;

  const sampleWindAt = (lat, lon, fl = activeFl) =>
    sampleSpatialWind(lat, lon, fl, routeWeather, { dir: 270, spd: 28, temp: -35 });

  // Merge static ATS fixes with high-power live OurAirports VOR/VOR-DME/VORTAC navaids
  const combinedNodes = { ...FIX_BY_IDENT };
  const liveClean = (Array.isArray(liveNavaids) ? liveNavaids : []).filter(
    (n) =>
      n?.ident &&
      Number.isFinite(n.lat) &&
      Number.isFinite(n.lon) &&
      (String(n.type || "").includes("VOR") || n.power === "HIGH")
  );
  liveClean.forEach((n) => {
    if (!combinedNodes[n.ident]) {
      combinedNodes[n.ident] = {
        ident: n.ident,
        type: n.type,
        freq: n.freq || "",
        lat: n.lat,
        lon: n.lon,
        name: n.name || n.ident,
        defaultAirway: "DCT",
        hiLo: n.hiLo || "BOTH",
      };
    }
  });

  // Build adjacency list over real connected airway edges
  const adj = {};
  const addEdge = (u, v, distNm, airwayId, level) => {
    if (!adj[u]) adj[u] = [];
    adj[u].push({ to: v, distNm, airwayId, level });
  };

  const isColocatedWithEndpoint = (f) =>
    !f ||
    haversineNm(lat1, lon1, f.lat, f.lon) < 6 ||
    haversineNm(f.lat, f.lon, lat2, lon2) < 6;

  // Map raw airway nodes, but skip airport-colocated intermediate fixes cleanly when connecting DEP/ARR
  JEPPESEN_AIRWAYS.forEach((aw) => {
    for (let i = 0; i < aw.points.length - 1; i++) {
      const aId = aw.points[i];
      const bId = aw.points[i + 1];
      const aFix = combinedNodes[aId];
      const bFix = combinedNodes[bId];
      if (!aFix || !bFix) continue;
      const d = Math.max(4, haversineNm(aFix.lat, aFix.lon, bFix.lat, bFix.lon));
      addEdge(aId, bId, d, aw.id, aw.level);
      addEdge(bId, aId, d, aw.id, aw.level);
    }
  });

  const nodesMap = { ...combinedNodes };
  nodesMap["__DEP__"] = { ident: depCode, lat: lat1, lon: lon1, freq: "" };
  nodesMap["__ARR__"] = { ident: arrCode, lat: lat2, lon: lon2, freq: "" };

  // Only connect DEP/ARR to airway-connected nodes in the FORWARD direction (no flying backward first!)
  const airwayNodeIds = Object.keys(adj);
  const entryRadius = Math.max(110, Math.min(240, directNm * 0.42));

  const depNearest = airwayNodeIds
    .map((id) => {
      const f = combinedNodes[id];
      if (!f || isColocatedWithEndpoint(f)) return null;
      const dDep = haversineNm(lat1, lon1, f.lat, f.lon);
      if (dDep > entryRadius) return null;
      const dArr = haversineNm(f.lat, f.lon, lat2, lon2);
      const brg = initialBearingDeg(lat1, lon1, f.lat, f.lon);
      const offAngle = angleDiffDeg(brg, overallBrg);
      // Reject entry points that move backward away from destination
      if (dDep > 25 && offAngle > 72) return null;
      if (dArr > directNm - Math.min(12, dDep * 0.35)) return null;
      return { f, d: dDep, score: dDep + offAngle * 0.7 };
    })
    .filter(Boolean)
    .sort((a, b) => a.score - b.score)
    .slice(0, 8);

  const arrNearest = airwayNodeIds
    .map((id) => {
      const f = combinedNodes[id];
      if (!f || isColocatedWithEndpoint(f)) return null;
      const dArr = haversineNm(f.lat, f.lon, lat2, lon2);
      if (dArr > entryRadius) return null;
      const dDep = haversineNm(lat1, lon1, f.lat, f.lon);
      const brg = initialBearingDeg(f.lat, f.lon, lat2, lon2);
      const offAngle = angleDiffDeg(brg, overallBrg);
      if (dArr > 25 && offAngle > 72) return null;
      if (dDep > directNm - Math.min(12, dArr * 0.35)) return null;
      return { f, d: dArr, score: dArr + offAngle * 0.7 };
    })
    .filter(Boolean)
    .sort((a, b) => a.score - b.score)
    .slice(0, 8);

  depNearest.forEach((x) => addEdge("__DEP__", x.f.ident, x.d, "DCT", "BOTH"));
  arrNearest.forEach((x) => addEdge(x.f.ident, "__ARR__", x.d, "DCT", "BOTH"));

  // Allow direct bridge from DEP-colocated airway fixes (e.g., MTG at HLLM) outward on real airways
  airwayNodeIds.forEach((id) => {
    const f = combinedNodes[id];
    if (!f) return;
    const dDep = haversineNm(lat1, lon1, f.lat, f.lon);
    const dArr = haversineNm(f.lat, f.lon, lat2, lon2);
    if (dDep < 10 && adj[id]) {
      adj[id].forEach((e) => {
        const nextF = combinedNodes[e.to];
        if (!nextF || isColocatedWithEndpoint(nextF)) return;
        const brg = initialBearingDeg(lat1, lon1, nextF.lat, nextF.lon);
        if (angleDiffDeg(brg, overallBrg) <= 68 && haversineNm(nextF.lat, nextF.lon, lat2, lon2) < directNm) {
          addEdge("__DEP__", e.to, haversineNm(lat1, lon1, nextF.lat, nextF.lon), e.airwayId, e.level);
        }
      });
    }
    if (dArr < 10 && adj[id]) {
      adj[id].forEach((e) => {
        const prevF = combinedNodes[e.to];
        if (!prevF || isColocatedWithEndpoint(prevF)) return;
        const brg = initialBearingDeg(prevF.lat, prevF.lon, lat2, lon2);
        if (angleDiffDeg(brg, overallBrg) <= 68 && haversineNm(lat1, lon1, prevF.lat, prevF.lon) < directNm) {
          addEdge(e.to, "__ARR__", haversineNm(prevF.lat, prevF.lon, lat2, lon2), e.airwayId, e.level);
        }
      });
    }
  });

  const runDijkstra = ({ mode = "wind_best", avoidFix = null, targetFl = activeFl } = {}) => {
    const distScore = {};
    const prevNode = {};
    const visited = new Set();
    const nodes = Object.keys(nodesMap);
    nodes.forEach((n) => (distScore[n] = Infinity));
    distScore["__DEP__"] = 0;

    for (let iter = 0; iter < nodes.length; iter++) {
      let u = null;
      let best = Infinity;
      for (let i = 0; i < nodes.length; i++) {
        const cand = nodes[i];
        if (!visited.has(cand) && distScore[cand] < best) {
          best = distScore[cand];
          u = cand;
        }
      }
      if (!u || u === "__ARR__" || best === Infinity) break;
      visited.add(u);

      const edges = adj[u] || [];
      const uObj = nodesMap[u];
      const uDistToArr = u === "__DEP__" ? directNm : haversineNm(uObj.lat, uObj.lon, lat2, lon2);

      for (let i = 0; i < edges.length; i++) {
        const e = edges[i];
        if (avoidFix && e.to === avoidFix) continue;
        if (mode === "hi_only" && e.level === "LO") continue;
        if (e.to !== "__ARR__" && isColocatedWithEndpoint(nodesMap[e.to])) continue;

        const bObj = nodesMap[e.to];
        if (!uObj || !bObj) continue;

        // Enforce forward progress (no looping back toward DEP)
        const bDistToArr = e.to === "__ARR__" ? 0 : haversineNm(bObj.lat, bObj.lon, lat2, lon2);
        const progressNm = uDistToArr - bDistToArr;
        if (e.to !== "__ARR__" && progressNm < -5) continue;

        const segBrg = initialBearingDeg(uObj.lat, uObj.lon, bObj.lat, bObj.lon);
        const offCourseDeg = angleDiffDeg(segBrg, overallBrg);
        if (e.distNm > 30 && offCourseDeg > 88) continue;

        // Smoothness penalty against sharp zigzags relative to previous segment
        let turnPenalty = 0;
        const prevInfo = prevNode[u];
        if (prevInfo && prevInfo.node !== "__DEP__") {
          const pObj = nodesMap[prevInfo.node];
          if (pObj) {
            const prevBrg = initialBearingDeg(pObj.lat, pObj.lon, uObj.lat, uObj.lon);
            const turn = angleDiffDeg(prevBrg, segBrg);
            if (turn > 65) turnPenalty += (turn - 65) * 0.65;
          }
        }

        let weight = e.distNm;
        if (mode === "wind_best" || mode === "hi_only") {
          const windSeg = sampleWindAt((uObj.lat + bObj.lat) / 2, (uObj.lon + bObj.lon) / 2, targetFl);
          const wc = calcWindComponent(windSeg.dir, windSeg.spd, segBrg);
          const gs = Math.max(160, baseTas + wc.tailwind);
          const airwayBonus = e.airwayId !== "DCT" && prevInfo?.airway === e.airwayId ? -2 : 0;
          weight = (e.distNm / gs) * baseTas + (e.airwayId === "DCT" ? 4 : 0) + turnPenalty + airwayBonus;
        } else {
          // Pure shortest airway distance with mild DCT transition cost
          weight = e.distNm + (e.airwayId === "DCT" ? 3 : 0) + turnPenalty * 0.4;
        }

        const alt = distScore[u] + Math.max(1, weight);
        if (alt < distScore[e.to]) {
          distScore[e.to] = alt;
          prevNode[e.to] = { node: u, airway: e.airwayId };
        }
      }
    }

    if (!prevNode["__ARR__"]) return null;
    const rawPath = [];
    let curr = "__ARR__";
    while (curr) {
      const p = prevNode[curr];
      const obj = nodesMap[curr];
      rawPath.unshift({
        ident: obj.ident,
        airway: p ? p.airway : "",
        lat: obj.lat,
        lon: obj.lon,
        freq: obj.freq || "",
        phase: curr === "__DEP__" ? "DEP" : curr === "__ARR__" ? "ARR" : "CRZ",
      });
      curr = p ? p.node : null;
    }

    // Deduplicate near-identical intermediate waypoints (< 5 NM apart)
    const path = [rawPath[0]];
    for (let i = 1; i < rawPath.length - 1; i++) {
      const pt = rawPath[i];
      const prev = path[path.length - 1];
      if (haversineNm(prev.lat, prev.lon, pt.lat, pt.lon) < 5) continue;
      if (haversineNm(pt.lat, pt.lon, lat2, lon2) < 6) continue;
      path.push(pt);
    }
    path.push(rawPath[rawPath.length - 1]);

    if (path.length < 3) return null;

    let totalAwNm = 0;
    for (let i = 1; i < path.length; i++) {
      totalAwNm += haversineNm(path[i - 1].lat, path[i - 1].lon, path[i].lat, path[i].lon);
    }
    // Strict real-world detour cap: never accept crooked routes much longer than great circle
    const maxDetour =
      mode === "shortest_aw"
        ? Math.min(directNm * 1.16 + 25, directNm + 75)
        : Math.min(directNm * 1.22 + 35, directNm + 100);
    if (totalAwNm > maxDetour) return null;
    return path;
  };

  const out = [];
  const seenSigs = new Set();
  const pushUnique = (item) => {
    if (!item?.rawPoints) return;
    const sig = item.rawPoints.map((p) => p.ident).join(">");
    if (seenSigs.has(sig)) return;
    seenSigs.add(sig);
    out.push(item);
  };

  const shortestPath = runDijkstra({ mode: "shortest_aw", targetFl: activeFl });
  if (shortestPath) {
    pushUnique({
      id: "dijkstra_shortest_aw",
      label: "Shortest Airway",
      remarks: "Closest Connected ATS Airway Route",
      rawPoints: shortestPath,
      fl: activeFl,
    });
  }

  const windBest = runDijkstra({ mode: "wind_best", targetFl: activeFl });
  if (windBest) {
    pushUnique({
      id: "dijkstra_wind_best",
      label: "Wind-Optimal Airway",
      remarks: "Optimal Jeppesen Airways (Wind + Fuel)",
      rawPoints: windBest,
      fl: activeFl,
    });
  }

  const hiFl = Math.min(Number(perf?.maxCeilingFl) || 370, activeFl + 20);
  const hiBest = runDijkstra({ mode: "hi_only", targetFl: hiFl });
  if (hiBest) {
    pushUnique({
      id: "dijkstra_hi_jet",
      label: "Upper Jet RNAV",
      remarks: "High-Altitude Enroute Airways",
      rawPoints: hiBest,
      fl: hiFl,
    });
  }

  const baseForAlt = windBest || shortestPath;
  if (baseForAlt && baseForAlt.length >= 4) {
    const midIdx = Math.floor(baseForAlt.length / 2);
    const midIdent = baseForAlt[midIdx]?.ident;
    if (midIdent) {
      const altPath = runDijkstra({ mode: "shortest_aw", avoidFix: midIdent, targetFl: activeFl });
      if (altPath) {
        pushUnique({
          id: "dijkstra_alt_corridor",
          label: "Alt Airway Corridor",
          remarks: `Bypassing ${midIdent} · Valid Airway`,
          rawPoints: altPath,
          fl: activeFl,
        });
      }
    }
  }

  return out;
}

/* ═══ Corridor Waypoint Generator (Real Jeppesen Airways + VOR/Fixes) ═══ */
export function buildRoutePoints(depInfo, arrInfo, totalDistNm, depCode, arrCode) {
  const lat1 = Number(depInfo?.lat);
  const lon1 = Number(depInfo?.lon);
  const lat2 = Number(arrInfo?.lat);
  const lon2 = Number(arrInfo?.lon);
  const hasCoords =
    Number.isFinite(lat1) &&
    Number.isFinite(lon1) &&
    Number.isFinite(lat2) &&
    Number.isFinite(lon2) &&
    !(lat1 === 0 && lon1 === 0) &&
    !(lat2 === 0 && lon2 === 0);

  if (!hasCoords) {
    return [
      { ident: depCode || "DEP", airway: "SID", phase: "DEP", lat: 32.66, lon: 13.16, freq: "", elevFt: depInfo?.elevationFt ?? 30 },
      { ident: "-TOC-", airway: "DCT", phase: "CLB", lat: 31.8, lon: 13.0, freq: "", elevFt: null },
      { ident: "MIDPT", airway: "DCT", phase: "CRZ", lat: 30.8, lon: 12.2, freq: "", elevFt: null },
      { ident: "-TOD-", airway: "DCT", phase: "CRZ", lat: 29.8, lon: 11.4, freq: "", elevFt: null },
      { ident: arrCode || "DEST", airway: "DCT", phase: "ARR", lat: 28.9, lon: 10.1, freq: "", elevFt: arrInfo?.elevationFt ?? 100 },
    ];
  }

  // Try real connected Jeppesen Airway Path first
  const airwayPaths = findBestAirwayPaths(
    { ...depInfo, icao: depCode, lat: lat1, lon: lon1 },
    { ...arrInfo, icao: arrCode, lat: lat2, lon: lon2 },
    {},
    null,
    300
  );
  if (airwayPaths.length > 0 && Array.isArray(airwayPaths[0].rawPoints) && airwayPaths[0].rawPoints.length >= 3) {
    const first = airwayPaths[0].rawPoints;
    first[0] = { ...first[0], elevFt: depInfo?.elevationFt ?? 30 };
    first[first.length - 1] = { ...first[first.length - 1], elevFt: arrInfo?.elevationFt ?? 100 };
    return rebuildWaypointsSequence(first, depInfo, arrInfo);
  }

  // Fallback corridor selection along Great Circle using nearest KNOWN_AIRWAYS_FIXES
  const corridorNavaids = KNOWN_AIRWAYS_FIXES.map((f) => ({
    ident: f.ident,
    freq: f.freq || "",
    lat: f.lat,
    lon: f.lon,
    airway: f.defaultAirway || "A18",
  }));

  const distToSegmentScore = (pLat, pLon) => {
    const d1 = haversineNm(lat1, lon1, pLat, pLon);
    const d2 = haversineNm(pLat, pLon, lat2, lon2);
    const crossTrack = d1 + d2 - totalDistNm;
    return { crossTrack, frac: totalDistNm > 0 ? d1 / totalDistNm : 0.5 };
  };

  const candidates = [];
  corridorNavaids.forEach((n) => {
    const s = distToSegmentScore(n.lat, n.lon);
    if (s.crossTrack <= 52 && s.frac > 0.08 && s.frac < 0.92) {
      candidates.push({ ...n, frac: s.frac, crossTrack: s.crossTrack });
    }
  });

  if (candidates.length < 2 && Array.isArray(AIRPORTS)) {
    AIRPORTS.forEach((ap) => {
      if (!ap.icao || ap.icao === depCode || ap.icao === arrCode) return;
      const s = distToSegmentScore(ap.lat, ap.lon);
      if (s.crossTrack <= 55 && s.frac > 0.14 && s.frac < 0.86) {
        candidates.push({
          ident: ap.iata && ap.iata !== "—" ? ap.iata : ap.icao,
          freq: "",
          lat: ap.lat,
          lon: ap.lon,
          frac: s.frac,
          crossTrack: s.crossTrack,
          airway: "DCT",
        });
      }
    });
  }

  candidates.sort((a, b) => a.frac - b.frac);
  const picked = [];
  candidates.forEach((c) => {
    const tooCloseIdx = picked.findIndex((p) => Math.abs(p.frac - c.frac) < 0.14);
    if (tooCloseIdx === -1) {
      picked.push(c);
    } else if ((c.crossTrack ?? 99) < (picked[tooCloseIdx].crossTrack ?? 99)) {
      picked[tooCloseIdx] = c;
    }
  });

  if (picked.length === 0 && totalDistNm > 70) {
    const p1 = interpolateLatLon(lat1, lon1, lat2, lon2, 0.36);
    const p2 = interpolateLatLon(lat1, lon1, lat2, lon2, 0.66);
    picked.push({ ident: `${depCode.slice(0, 2)}01W`, freq: "", lat: p1.lat, lon: p1.lon, frac: 0.36, airway: "DCT" });
    picked.push({ ident: `${arrCode.slice(0, 2)}02W`, freq: "", lat: p2.lat, lon: p2.lon, frac: 0.66, airway: "DCT" });
  } else if (picked.length === 1 && totalDistNm > 150) {
    const targetFrac = picked[0].frac < 0.5 ? 0.72 : 0.28;
    const pm = interpolateLatLon(lat1, lon1, lat2, lon2, targetFrac);
    picked.push({ ident: `ENRT${picked[0].frac < 0.5 ? 2 : 1}`, freq: "", lat: pm.lat, lon: pm.lon, frac: targetFrac, airway: "DCT" });
    picked.sort((a, b) => a.frac - b.frac);
  }

  const tocFrac = Math.min(0.32, Math.max(0.14, 95 / Math.max(100, totalDistNm)));
  const todFrac = Math.max(tocFrac + 0.15, Math.min(0.88, 1 - 65 / Math.max(100, totalDistNm)));
  const tocPos = interpolateLatLon(lat1, lon1, lat2, lon2, tocFrac);
  const todPos = interpolateLatLon(lat1, lon1, lat2, lon2, todFrac);

  const waypoints = [
    {
      ident: depCode,
      airway: "",
      phase: "DEP",
      lat: lat1,
      lon: lon1,
      freq: "",
      elevFt: depInfo?.elevationFt ?? 30,
      frac: 0,
    },
  ];

  const midPoints = [
    ...picked.map((p) => ({
      ...p,
      phase: p.frac < tocFrac ? "CLB" : p.frac > todFrac ? "DSC" : "CRZ",
      elevFt: null,
    })),
    { ident: "-TOC-", airway: picked[0]?.airway || "DCT", phase: "CLB", lat: tocPos.lat, lon: tocPos.lon, freq: "", elevFt: null, frac: tocFrac },
    { ident: "-TOD-", airway: "DCT", phase: "CRZ", lat: todPos.lat, lon: todPos.lon, freq: "", elevFt: null, frac: todFrac },
  ].sort((a, b) => a.frac - b.frac);

  waypoints.push(...midPoints);
  waypoints.push({
    ident: arrCode,
    airway: "DCT",
    phase: "ARR",
    lat: lat2,
    lon: lon2,
    freq: "",
    elevFt: arrInfo?.elevationFt ?? 100,
    frac: 1,
  });

  return waypoints;
}

/* ═══ ICAO Flight Information Regions (FIR) Boundaries & ACC Metadata ═══ */
export const FIR_REGIONS_DB = [
  {
    code: "HLLL",
    name: "TRIPOLI FIR",
    acc: "Tripoli ACC",
    freq: "126.10 / 128.30",
    limits: "GND - UNL",
    color: "#0284c7",
    center: [28.4, 17.5],
    polygon: [
      [34.3, 11.5], [34.3, 25.1], [31.5, 25.1], [22.0, 25.0],
      [19.5, 24.0], [23.0, 15.0], [24.0, 9.9], [30.2, 9.5], [33.2, 11.5],
    ],
  },
  {
    code: "DTTC",
    name: "TUNIS FIR",
    acc: "Tunis ACC",
    freq: "124.70 / 131.30",
    limits: "GND - UNL",
    color: "#0ea5e9",
    center: [34.7, 9.8],
    polygon: [
      [38.0, 8.4], [38.0, 11.5], [34.3, 11.5], [33.2, 11.5],
      [30.2, 9.5], [32.8, 7.6], [36.9, 8.3],
    ],
  },
  {
    code: "LMMM",
    name: "MALTA FIR",
    acc: "Malta ACC",
    freq: "128.15 / 134.10",
    limits: "GND - UNL",
    color: "#6366f1",
    center: [35.5, 16.5],
    polygon: [
      [36.5, 11.5], [36.5, 15.5], [36.0, 23.5], [34.3, 23.5], [34.3, 11.5],
    ],
  },
  {
    code: "HECC",
    name: "CAIRO FIR",
    acc: "Cairo ACC",
    freq: "124.70 / 126.90",
    limits: "GND - UNL",
    color: "#10b981",
    center: [27.5, 30.2],
    polygon: [
      [33.5, 25.1], [33.5, 34.2], [29.5, 34.9], [22.0, 36.8],
      [22.0, 25.0], [31.5, 25.1],
    ],
  },
  {
    code: "DAAA",
    name: "ALGIERS FIR",
    acc: "Algiers ACC",
    freq: "127.30 / 131.20",
    limits: "GND - UNL",
    color: "#8b5cf6",
    center: [29.0, 3.0],
    polygon: [
      [37.6, -2.2], [38.0, 8.4], [32.8, 7.6], [30.2, 9.5],
      [24.0, 9.9], [19.0, 4.2], [25.0, -4.8], [35.1, -2.2],
    ],
  },
  {
    code: "LIRR",
    name: "ROMA FIR",
    acc: "Roma ACC",
    freq: "124.20 / 133.70",
    limits: "GND - FL660",
    color: "#f59e0b",
    center: [40.2, 12.2],
    polygon: [
      [44.1, 8.3], [43.5, 14.5], [39.5, 16.0], [36.5, 15.5],
      [36.5, 11.5], [38.0, 8.4], [41.5, 7.5],
    ],
  },
  {
    code: "LIBB",
    name: "BRINDISI FIR",
    acc: "Brindisi ACC",
    freq: "125.10 / 132.40",
    limits: "GND - FL660",
    color: "#d97706",
    center: [39.8, 17.8],
    polygon: [
      [43.5, 14.5], [42.0, 19.2], [36.5, 19.0], [36.5, 15.5], [39.5, 16.0],
    ],
  },
  {
    code: "LIMM",
    name: "MILANO FIR",
    acc: "Milano ACC",
    freq: "126.30 / 134.50",
    limits: "GND - FL660",
    color: "#ea580c",
    center: [45.4, 9.8],
    polygon: [
      [47.0, 6.6], [47.0, 13.8], [44.1, 13.8], [44.1, 8.3], [45.0, 6.6],
    ],
  },
  {
    code: "LGGG",
    name: "ATHENS FIR",
    acc: "Athinai ACC",
    freq: "124.40 / 128.90",
    limits: "GND - UNL",
    color: "#06b6d4",
    center: [37.5, 23.8],
    polygon: [
      [41.5, 19.2], [41.5, 26.5], [36.0, 29.0], [33.5, 28.0],
      [34.3, 23.5], [36.0, 23.5], [36.5, 19.0],
    ],
  },
  {
    code: "LTBB",
    name: "ISTANBUL FIR",
    acc: "Istanbul ACC",
    freq: "125.60 / 131.50",
    limits: "GND - UNL",
    color: "#ec4899",
    center: [40.8, 28.8],
    polygon: [
      [42.5, 26.4], [42.5, 31.5], [39.5, 31.5], [38.5, 26.5], [41.5, 26.5],
    ],
  },
  {
    code: "LTAA",
    name: "ANKARA FIR",
    acc: "Ankara ACC",
    freq: "128.20 / 132.30",
    limits: "GND - UNL",
    color: "#db2777",
    center: [39.2, 35.5],
    polygon: [
      [42.2, 31.5], [42.2, 44.5], [36.0, 44.5], [36.0, 29.0], [38.5, 26.5], [39.5, 31.5],
    ],
  },
  {
    code: "LCCC",
    name: "NICOSIA FIR",
    acc: "Nicosia ACC",
    freq: "124.20 / 126.30",
    limits: "GND - UNL",
    color: "#14b8a6",
    center: [34.7, 33.2],
    polygon: [
      [36.0, 29.0], [36.0, 35.8], [33.5, 34.2], [33.5, 28.0],
    ],
  },
  {
    code: "OJAC",
    name: "AMMAN FIR",
    acc: "Amman ACC",
    freq: "128.50",
    limits: "GND - UNL",
    color: "#22c55e",
    center: [31.2, 36.8],
    polygon: [
      [33.4, 34.9], [33.4, 39.2], [29.2, 39.2], [29.5, 34.9],
    ],
  },
  {
    code: "OEJD",
    name: "JEDDAH FIR",
    acc: "Jeddah ACC",
    freq: "125.50 / 133.90",
    limits: "GND - UNL",
    color: "#16a34a",
    center: [24.0, 41.5],
    polygon: [
      [32.0, 34.9], [32.0, 50.0], [16.5, 45.0], [16.5, 39.0], [29.5, 34.9],
    ],
  },
  {
    code: "HSSS",
    name: "KHARTOUM FIR",
    acc: "Khartoum ACC",
    freq: "125.30",
    limits: "GND - UNL",
    color: "#84cc16",
    center: [15.5, 30.5],
    polygon: [
      [22.0, 24.0], [22.0, 38.5], [9.5, 35.5], [9.5, 23.0], [19.5, 24.0],
    ],
  },
  {
    code: "FTTT",
    name: "N'DJAMENA FIR",
    acc: "N'Djamena ACC",
    freq: "126.70",
    limits: "GND - UNL",
    color: "#eab308",
    center: [15.0, 18.5],
    polygon: [
      [23.0, 15.0], [19.5, 24.0], [9.5, 23.0], [7.5, 14.0], [15.0, 13.5],
    ],
  },
  {
    code: "DRRR",
    name: "NIAMEY FIR",
    acc: "Niamey ACC",
    freq: "125.10",
    limits: "GND - UNL",
    color: "#f97316",
    center: [17.0, 8.5],
    polygon: [
      [24.0, 4.2], [24.0, 9.9], [23.0, 15.0], [15.0, 13.5], [11.5, 3.0], [19.0, 4.2],
    ],
  },
  {
    code: "GMMM",
    name: "CASABLANCA FIR",
    acc: "Casablanca ACC",
    freq: "125.70 / 131.10",
    limits: "GND - UNL",
    color: "#a855f7",
    center: [32.0, -6.5],
    polygon: [
      [35.9, -11.0], [35.9, -2.2], [35.1, -2.2], [25.0, -4.8], [27.5, -13.5],
    ],
  },
  {
    code: "LECM",
    name: "MADRID FIR",
    acc: "Madrid ACC",
    freq: "126.10 / 133.50",
    limits: "GND - UNL",
    color: "#ef4444",
    center: [40.4, -3.5],
    polygon: [
      [43.8, -9.5], [43.8, 3.3], [36.0, 3.3], [36.0, -7.5],
    ],
  },
  {
    code: "LFFF",
    name: "PARIS FIR",
    acc: "Paris ACC",
    freq: "125.70 / 132.10",
    limits: "GND - FL660",
    color: "#3b82f6",
    center: [48.2, 2.3],
    polygon: [
      [51.1, -5.0], [51.1, 7.6], [45.0, 6.6], [43.8, 3.3], [43.8, -2.0],
    ],
  },
  {
    code: "EDGG",
    name: "LANGEN FIR",
    acc: "Langen ACC",
    freq: "127.70 / 135.70",
    limits: "GND - FL660",
    color: "#64748b",
    center: [50.2, 8.8],
    polygon: [
      [52.5, 6.0], [52.5, 12.2], [47.5, 13.0], [47.5, 7.6], [51.1, 6.0],
    ],
  },
  {
    code: "EGTT",
    name: "LONDON FIR",
    acc: "London ACC",
    freq: "127.10 / 132.60",
    limits: "GND - FL660",
    color: "#0284c7",
    center: [52.2, -1.5],
    polygon: [
      [55.5, -6.5], [55.5, 2.5], [50.0, 2.5], [50.0, -6.5],
    ],
  },
];

export function isPointInPolygon(lat, lon, polygon) {
  if (!Array.isArray(polygon) || polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const yi = polygon[i][0];
    const xi = polygon[i][1];
    const yj = polygon[j][0];
    const xj = polygon[j][1];
    const intersect =
      (yi > lat) !== (yj > lat) &&
      lon < ((xj - xi) * (lat - yi)) / ((yj - yi) || 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function findFirAtCoord(lat, lon) {
  for (let i = 0; i < FIR_REGIONS_DB.length; i++) {
    if (isPointInPolygon(lat, lon, FIR_REGIONS_DB[i].polygon)) {
      return FIR_REGIONS_DB[i];
    }
  }
  // Fallback nearest FIR center if outside exact polygons
  let best = null;
  let bestDist = Infinity;
  FIR_REGIONS_DB.forEach((f) => {
    const d = haversineNm(lat, lon, f.center[0], f.center[1]);
    if (d < bestDist) {
      bestDist = d;
      best = f;
    }
  });
  return bestDist < 700 ? best : null;
}

export function computeRouteFirCrossings(navRows = [], stdStr = "06:00", fallbackTotalMin = 60) {
  const validRows = (navRows || []).filter(
    (r) => Number.isFinite(Number(r.lat)) && Number.isFinite(Number(r.lon))
  );
  if (validRows.length < 2) {
    return {
      firsCrossed: [],
      firBoundaries: [],
      relevantFirs: [],
      firSummaryStr: "—",
      firEetItem18: "",
    };
  }

  // Build ordered dense samples along route with exact accumulated distance & time
  const samples = [];
  let minLat = 90;
  let maxLat = -90;
  let minLon = 180;
  let maxLon = -180;

  for (let i = 0; i < validRows.length - 1; i++) {
    const a = validRows[i];
    const b = validRows[i + 1];
    const aLat = Number(a.lat);
    const aLon = Number(a.lon);
    const bLat = Number(b.lat);
    const bLon = Number(b.lon);
    const segDist = haversineNm(aLat, aLon, bLat, bLon);
    const steps = Math.max(10, Math.min(48, Math.ceil(segDist / 6)));

    const startDist = Number(a.accDist) || 0;
    const endDist = Number(b.accDist) || startDist + segDist;
    const startMin = Number(a.accTimeMin) || 0;
    const endMin =
      Number(b.accTimeMin) > startMin
        ? Number(b.accTimeMin)
        : startMin + Math.max(1, Math.round((segDist / Math.max(1, fallbackTotalMin)) * 10));

    for (let s = 0; s < (i === validRows.length - 2 ? steps + 1 : steps); s++) {
      const t = s / steps;
      const lat = aLat + (bLat - aLat) * t;
      const lon = aLon + (bLon - aLon) * t;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
      if (lon < minLon) minLon = lon;
      if (lon > maxLon) maxLon = lon;
      const distNm = startDist + (endDist - startDist) * t;
      const eetMin = startMin + (endMin - startMin) * t;
      const fir = findFirAtCoord(lat, lon);
      samples.push({ lat, lon, distNm, eetMin, fir });
    }
  }

  const firsCrossed = [];
  const firBoundaries = [];
  let current = null;

  samples.forEach((smp) => {
    const code = smp.fir?.code || "OCEAN";
    if (!current) {
      current = {
        firCode: code,
        firName: smp.fir?.name || "OCEANIC / UNCONTROLLED",
        acc: smp.fir?.acc || "Oceanic ACC",
        freq: smp.fir?.freq || "—",
        limits: smp.fir?.limits || "GND - UNL",
        color: smp.fir?.color || "#64748b",
        entryLat: smp.lat,
        entryLon: smp.lon,
        exitLat: smp.lat,
        exitLon: smp.lon,
        entryDistNm: Math.round(smp.distNm),
        exitDistNm: Math.round(smp.distNm),
        entryEetMin: Math.round(smp.eetMin),
        exitEetMin: Math.round(smp.eetMin),
      };
    } else if (current.firCode === code) {
      current.exitLat = smp.lat;
      current.exitLon = smp.lon;
      current.exitDistNm = Math.round(smp.distNm);
      current.exitEetMin = Math.round(smp.eetMin);
    } else {
      firsCrossed.push(current);
      firBoundaries.push({
        fromFir: current.firCode,
        toFir: code,
        toFirName: smp.fir?.name || code,
        lat: smp.lat,
        lon: smp.lon,
        distNm: Math.round(smp.distNm),
        eetMin: Math.round(smp.eetMin),
        eetStr: formatMinutesColon(Math.round(smp.eetMin)),
        eetIcao: formatMinutesHHMM(Math.round(smp.eetMin)),
        etoStr: addMinutesToHHMM(stdStr, smp.eetMin),
        freq: smp.fir?.freq || "—",
      });
      current = {
        firCode: code,
        firName: smp.fir?.name || "OCEANIC / UNCONTROLLED",
        acc: smp.fir?.acc || "Oceanic ACC",
        freq: smp.fir?.freq || "—",
        limits: smp.fir?.limits || "GND - UNL",
        color: smp.fir?.color || "#64748b",
        entryLat: smp.lat,
        entryLon: smp.lon,
        exitLat: smp.lat,
        exitLon: smp.lon,
        entryDistNm: Math.round(smp.distNm),
        exitDistNm: Math.round(smp.distNm),
        entryEetMin: Math.round(smp.eetMin),
        exitEetMin: Math.round(smp.eetMin),
      };
    }
  });
  if (current) firsCrossed.push(current);

  const decorated = firsCrossed.map((f) => {
    const dur = Math.max(1, f.exitEetMin - f.entryEetMin);
    return {
      ...f,
      entryEetStr: formatMinutesColon(f.entryEetMin),
      exitEetStr: formatMinutesColon(f.exitEetMin),
      entryEetIcao: formatMinutesHHMM(f.entryEetMin),
      entryEtoStr: addMinutesToHHMM(stdStr, f.entryEetMin),
      exitEtoStr: addMinutesToHHMM(stdStr, f.exitEetMin),
      durationMin: dur,
      durationStr: formatMinutesColon(dur),
      distInFirNm: Math.max(0, f.exitDistNm - f.entryDistNm),
    };
  });

  const crossedSet = new Set(decorated.map((f) => f.firCode));
  const padLat = 3.2;
  const padLon = 4.2;
  const relevantFirs = FIR_REGIONS_DB.filter((fir) => {
    if (crossedSet.has(fir.code)) return true;
    const lats = fir.polygon.map((p) => p[0]);
    const lons = fir.polygon.map((p) => p[1]);
    const fMinLat = Math.min(...lats);
    const fMaxLat = Math.max(...lats);
    const fMinLon = Math.min(...lons);
    const fMaxLon = Math.max(...lons);
    return !(
      fMaxLat < minLat - padLat ||
      fMinLat > maxLat + padLat ||
      fMaxLon < minLon - padLon ||
      fMinLon > maxLon + padLon
    );
  }).map((fir) => ({
    ...fir,
    isCrossed: crossedSet.has(fir.code),
    crossing: decorated.find((d) => d.firCode === fir.code) || null,
  }));

  const firSummaryStr = decorated.map((f) => f.firCode).join(" → ");
  const firEetItem18 = decorated
    .slice(1)
    .filter((f) => f.firCode !== "OCEAN")
    .map((f) => `${f.firCode}${f.entryEetIcao}`)
    .join(" ");

  return {
    firsCrossed: decorated,
    firBoundaries,
    relevantFirs,
    firSummaryStr,
    firEetItem18,
  };
}

/* ═══ Route Parser: Turn ATS String (e.g., "TRO A18 IZD DCT DERJE") into Waypoints ═══ */
export function parseAtsRouteString(routeStr = "", depInfo = {}, arrInfo = {}, extraFixes = []) {
  const depLat = Number(depInfo?.lat) || 32.66;
  const depLon = Number(depInfo?.lon) || 13.16;
  const arrLat = Number(arrInfo?.lat) || 30.11;
  const arrLon = Number(arrInfo?.lon) || 31.41;
  const depCode = (depInfo?.icao || "DEP").toUpperCase();
  const arrCode = (arrInfo?.icao || "ARR").toUpperCase();

  const cleaned = String(routeStr || "")
    .replace(/[,\/;]+/g, " ")
    .toUpperCase()
    .trim();

  const tokens = cleaned.split(/\s+/).filter(Boolean);
  const midWaypoints = [];
  let currentAirway = "DCT";
  const allFixesPool = Array.isArray(extraFixes) && extraFixes.length > 0
    ? [...KNOWN_AIRWAYS_FIXES, ...extraFixes]
    : KNOWN_AIRWAYS_FIXES;

  tokens.forEach((tk, idx) => {
    // Skip flight level / speed indicators (e.g. N0450F300, F320, M078F360)
    if (/^[NM]\d{3,4}[FS]\d{3,4}$/.test(tk) || /^F\d{3}$/.test(tk) || /^FL\d{2,3}$/.test(tk)) return;
    // Skip if it's departure or arrival repeated at extremities
    if ((idx === 0 && tk === depCode) || (idx === tokens.length - 1 && tk === arrCode)) return;

    if (tk === "DCT") {
      currentAirway = "DCT";
      return;
    }

    // Check if token looks like an Airway designator (e.g. A18, UB729, UA411, UM738, L607, B12, J10, V1)
    if (/^[A-Z]{1,2}\d{1,4}[A-Z]?$/.test(tk) && !allFixesPool.some((f) => f.ident === tk)) {
      currentAirway = tk;
      return;
    }

    // It's a waypoint fix ident!
    const ident = tk;
    // 1. Search known + live fixes
    const knownFix = allFixesPool.find((f) => f.ident === ident);
    if (knownFix) {
      midWaypoints.push({
        ident: knownFix.ident,
        airway: currentAirway,
        lat: knownFix.lat,
        lon: knownFix.lon,
        freq: knownFix.freq || "",
        phase: "CRZ",
      });
      return;
    }

    // 2. Search Airports database
    const ap = Array.isArray(AIRPORTS)
      ? AIRPORTS.find((a) => a.icao === ident || a.iata === ident)
      : null;
    if (ap && Number.isFinite(ap.lat) && Number.isFinite(ap.lon)) {
      midWaypoints.push({
        ident: ap.iata && ap.iata !== "—" ? ap.iata : ap.icao,
        airway: currentAirway,
        lat: ap.lat,
        lon: ap.lon,
        freq: "",
        phase: "CRZ",
      });
      return;
    }

    // 3. Coordinate parsing (e.g. "3215N01320E" or "32.5/13.2")
    const coordMatch = ident.match(/^(\d{2})(\d{2})?([NS])(\d{3})(\d{2})?([EW])$/);
    if (coordMatch) {
      const latVal = (Number(coordMatch[1]) + (Number(coordMatch[2] || 0) / 60)) * (coordMatch[3] === "S" ? -1 : 1);
      const lonVal = (Number(coordMatch[4]) + (Number(coordMatch[5] || 0) / 60)) * (coordMatch[6] === "W" ? -1 : 1);
      midWaypoints.push({
        ident,
        airway: currentAirway,
        lat: latVal,
        lon: lonVal,
        freq: "",
        phase: "CRZ",
      });
      return;
    }

    // 4. Fallback: Interpolate along Great Circle based on position
    const frac = (midWaypoints.length + 1) / (tokens.length + 1);
    const interp = interpolateLatLon(depLat, depLon, arrLat, arrLon, Math.max(0.1, Math.min(0.9, frac)));
    midWaypoints.push({
      ident,
      airway: currentAirway,
      lat: interp.lat,
      lon: interp.lon,
      freq: "",
      phase: "CRZ",
    });
  });

  const fullList = [
    { ident: depCode, airway: "", phase: "DEP", lat: depLat, lon: depLon, freq: "", elevFt: depInfo?.elevationFt ?? 30 },
    ...midWaypoints,
    { ident: arrCode, airway: "DCT", phase: "ARR", lat: arrLat, lon: arrLon, freq: "", elevFt: arrInfo?.elevationFt ?? 100 },
  ];

  return rebuildWaypointsSequence(fullList, depInfo, arrInfo);
}

/* ═══ Rebuild Waypoints Sequence with Exact Polyline Distances & TOC/TOD Placement ═══ */
export function rebuildWaypointsSequence(rawWps = [], depInfo = {}, arrInfo = {}) {
  if (!Array.isArray(rawWps) || rawWps.length === 0) {
    const depLat = Number(depInfo?.lat) || 32.66;
    const depLon = Number(depInfo?.lon) || 13.16;
    const arrLat = Number(arrInfo?.lat) || 30.11;
    const arrLon = Number(arrInfo?.lon) || 31.41;
    return [
      { ident: depInfo?.icao || "DEP", airway: "", phase: "DEP", lat: depLat, lon: depLon, frac: 0 },
      { ident: arrInfo?.icao || "ARR", airway: "DCT", phase: "ARR", lat: arrLat, lon: arrLon, frac: 1 },
    ];
  }

  // Remove existing auto-inserted -TOC- and -TOD- before recalculation (shallow clone to avoid mutating callers)
  const clean = rawWps
    .filter((w) => w && w.ident !== "-TOC-" && w.ident !== "-TOD-")
    .map((w) => ({ ...w, lat: Number(w.lat), lon: Number(w.lon) }))
    .filter((w) => Number.isFinite(w.lat) && Number.isFinite(w.lon));
  if (clean.length < 2) return clean;

  // Accumulate exact distance along the ACTUAL route polyline (never great-circle direct!)
  const cumDist = [0];
  let totalRouteDist = 0;
  for (let i = 1; i < clean.length; i++) {
    const segD = haversineNm(clean[i - 1].lat, clean[i - 1].lon, clean[i].lat, clean[i].lon);
    totalRouteDist += segD;
    cumDist.push(totalRouteDist);
    clean[i].legDist = Math.round(segD);
  }
  clean[0].legDist = 0;
  totalRouteDist = Math.max(10, totalRouteDist);

  clean.forEach((pt, idx) => {
    pt.frac = idx === 0 ? 0 : idx === clean.length - 1 ? 1 : cumDist[idx] / totalRouteDist;
    pt.phase = idx === 0 ? "DEP" : idx === clean.length - 1 ? "ARR" : "CRZ";
  });

  // Helper: interpolate a point strictly along the actual route polyline at target distance (NM)
  const interpolateAlongRoute = (targetNm, ident, phase) => {
    for (let i = 1; i < clean.length; i++) {
      const startD = cumDist[i - 1];
      const endD = cumDist[i];
      if (targetNm <= endD || i === clean.length - 1) {
        const segLen = Math.max(0.001, endD - startD);
        const t = Math.max(0.001, Math.min(0.999, (targetNm - startD) / segLen));
        const pos = interpolateLatLon(clean[i - 1].lat, clean[i - 1].lon, clean[i].lat, clean[i].lon, t);
        return {
          segIdx: i,
          point: {
            ident,
            airway: clean[i].airway || "DCT",
            phase,
            lat: pos.lat,
            lon: pos.lon,
            freq: "",
            elevFt: null,
            frac: targetNm / totalRouteDist,
          },
        };
      }
    }
    return null;
  };

  // Realistic TOC (~80-95 NM) and TOD (~65-80 NM before dest), scaled for short sectors
  const tocTargetNm = Math.min(totalRouteDist * 0.30, Math.max(totalRouteDist * 0.14, 90));
  const todTargetNm = Math.max(tocTargetNm + Math.max(8, totalRouteDist * 0.12), totalRouteDist - Math.min(70, totalRouteDist * 0.25));

  const tocHit = interpolateAlongRoute(tocTargetNm, "-TOC-", "CLB");
  const todHit = todTargetNm < totalRouteDist - 2 ? interpolateAlongRoute(todTargetNm, "-TOD-", "CRZ") : null;

  // Insert -TOC- and -TOD- strictly into their true polyline segment order (never re-sorting!)
  const ordered = [];
  for (let i = 0; i < clean.length; i++) {
    if (tocHit && tocHit.segIdx === i) {
      // Skip duplicate TOC if right on top of a real fix (< 3 NM)
      const prevPt = ordered[ordered.length - 1];
      const nextPt = clean[i];
      const tooClose =
        (prevPt && haversineNm(prevPt.lat, prevPt.lon, tocHit.point.lat, tocHit.point.lon) < 3) ||
        haversineNm(tocHit.point.lat, tocHit.point.lon, nextPt.lat, nextPt.lon) < 3;
      if (!tooClose) ordered.push(tocHit.point);
    }
    if (todHit && todHit.segIdx === i) {
      const prevPt = ordered[ordered.length - 1];
      const nextPt = clean[i];
      const tooClose =
        (prevPt && haversineNm(prevPt.lat, prevPt.lon, todHit.point.lat, todHit.point.lon) < 3) ||
        haversineNm(todHit.point.lat, todHit.point.lon, nextPt.lat, nextPt.lon) < 3;
      if (!tooClose) ordered.push(todHit.point);
    }
    ordered.push(clean[i]);
  }

  // Recompute final legDist & monotonic frac + flight phases
  let acc = 0;
  const dists = ordered.map((pt, idx) => {
    if (idx === 0) return 0;
    const d = haversineNm(ordered[idx - 1].lat, ordered[idx - 1].lon, pt.lat, pt.lon);
    acc += d;
    return acc;
  });
  const finalTotal = Math.max(1, acc);
  const tocFrac = tocTargetNm / totalRouteDist;
  const todFrac = todTargetNm / totalRouteDist;

  return ordered.map((pt, idx) => {
    const legDist = idx === 0 ? 0 : Math.round(haversineNm(ordered[idx - 1].lat, ordered[idx - 1].lon, pt.lat, pt.lon));
    const frac = idx === 0 ? 0 : idx === ordered.length - 1 ? 1 : dists[idx] / finalTotal;
    let phase = "CRZ";
    if (idx === 0) phase = "DEP";
    else if (idx === ordered.length - 1) phase = "ARR";
    else if (pt.ident === "-TOC-") phase = "CLB";
    else if (pt.ident === "-TOD-") phase = "CRZ";
    else if (frac < tocFrac) phase = "CLB";
    else if (frac > todFrac) phase = "DSC";
    return { ...pt, legDist, frac, phase };
  });
}

/* ═══ Flight Plan Altitude & Flight Level Optimizer ═══
 * Evaluates ICAO Semi-Circular Rule (Eastbound ODD, Westbound EVEN)
 * Tests candidate FLs against live upper-air winds & aircraft climb/cruise/descent burns
 * Identifies OPTIMUM FL (least fuel) and FASTEST FL (minimum time)
 * ═══════════════════════════════════════════════════════ */
export function calculatePpsAltitudeOptimizer({
  depInfo = {},
  arrInfo = {},
  routeDistNm = 250,
  towKg = 18000,
  maxCeilingFl = 370,
  routeWeather = null,
  perf = {},
  weightFactor = 1,
  activeFl = 300,
}) {
  const depLat = Number(depInfo?.lat) || 32.66;
  const depLon = Number(depInfo?.lon) || 13.16;
  const arrLat = Number(arrInfo?.lat) || 30.11;
  const arrLon = Number(arrInfo?.lon) || 31.41;

  const trackDeg = Math.round(initialBearingDeg(depLat, depLon, arrLat, arrLon));
  const isEastbound = trackDeg >= 0 && trackDeg <= 179;
  const ruleDirection = isEastbound ? "Eastbound (000°–179°)" : "Westbound (180°–359°)";
  const ruleRequiredType = isEastbound ? "ODD" : "EVEN";

  const isActiveOdd = Math.round(activeFl / 10) % 2 === 1;
  const isCompliant = (isEastbound && isActiveOdd) || (!isEastbound && !isActiveOdd);

  const midWeather =
    routeWeather?.points && routeWeather.points.length > 0
      ? routeWeather.points[Math.floor(routeWeather.points.length / 2)]
      : null;

  const biasFactor = 1 + (Number(perf.fuelBiasPct) || 0) / 100;
  const baseHourlyBurn = (perf.hourlyBurnKg || 1200) * biasFactor;
  const baseClimbBurn = (perf.climbBurnPerHr || 1950) * biasFactor;
  const baseDescentBurn = (perf.descentBurnPerHr || 600) * biasFactor;

  // Generate candidate Flight Levels from FL240 to min(maxCeiling, FL410)
  const allLevels = [240, 260, 270, 280, 290, 300, 310, 320, 330, 340, 350, 360, 370, 380, 390, 400];
  const ceiling = Math.min(410, Number(maxCeilingFl) || 370);
  const candidates = allLevels.filter((fl) => fl <= ceiling);

  // Compute burn and flight time for active level as baseline
  const evalFl = (fl) => {
    const w = midWeather?.levels?.[`FL${fl}`] || { dir: 270, spd: 35, temp: -35 };
    const wc = calcWindComponent(w.dir, w.spd, trackDeg);
    const tasAtFl = (perf.cruiseTas || 450) + (fl >= 300 ? Math.round((fl - 300) * 0.12) : Math.round((fl - 300) * 0.2));
    const gs = Math.max(140, tasAtFl + wc.tailwind);

    const climbMin = Math.round((fl / 300) * 11);
    const climbFuelKg = (climbMin / 60) * baseClimbBurn;
    const climbDist = Math.round((climbMin / 60) * ((perf.climbTas || 310) + wc.tailwind * 0.5));

    const descMin = Math.round((fl / 300) * 13);
    const descFuelKg = (descMin / 60) * baseDescentBurn;
    const descDist = Math.round((descMin / 60) * ((perf.descentTas || 300) + wc.tailwind * 0.5));

    const cruiseDist = Math.max(10, routeDistNm - climbDist - descDist);
    const cruiseMin = Math.max(3, Math.round((cruiseDist / gs) * 60));
    // Higher flight level yields lower specific fuel consumption (~0.16% per FL)
    const altitudeBurnFactor = Math.max(0.82, 1 - (fl - 260) * 0.0016);
    const cruiseFuelKg = (cruiseMin / 60) * (baseHourlyBurn * altitudeBurnFactor);

    const totalMin = climbMin + cruiseMin + descMin;
    const totalFuelKg = Math.round(climbFuelKg + cruiseFuelKg + descFuelKg);

    const flIsOdd = Math.round(fl / 10) % 2 === 1;
    const flCompliant = (isEastbound && flIsOdd) || (!isEastbound && !flIsOdd);
    const isWeightLimited = towKg > 20000 && fl >= ceiling - 10;

    return {
      fl,
      windStr: `${String(w.dir).padStart(3, "0")}/${String(w.spd).padStart(2, "0")}`,
      tempC: w.temp ?? -35,
      wcSigned: wc.wcSigned,
      wcLabel: wc.shortLabel,
      tas: tasAtFl,
      gs,
      tripTimeMin: totalMin,
      tripTimeStr: formatMinutesColon(totalMin),
      tripFuelKg: totalFuelKg,
      tripFuelDisplay: Math.round(totalFuelKg * weightFactor),
      isCompliant: flCompliant,
      isWeightLimited,
      isActive: Math.abs(fl - activeFl) <= 5,
    };
  };

  const evaluated = candidates.map(evalFl);
  const baseline = evaluated.find((e) => e.isActive) || evaluated[0];

  // Decorate with deltas vs active FL
  evaluated.forEach((item) => {
    item.fuelDeltaKg = item.tripFuelKg - (baseline?.tripFuelKg || item.tripFuelKg);
    item.fuelDeltaDisplay = Math.round(item.fuelDeltaKg * weightFactor);
    item.timeDeltaMin = item.tripTimeMin - (baseline?.tripTimeMin || item.tripTimeMin);
  });

  // Pick Optimum FL (least fuel among compliant, or least overall if none)
  const compliantCandidates = evaluated.filter((e) => e.isCompliant && !e.isWeightLimited);
  const pool = compliantCandidates.length > 0 ? compliantCandidates : evaluated;
  const optimumFlObj = [...pool].sort((a, b) => a.tripFuelKg - b.tripFuelKg)[0];
  const fastestFlObj = [...pool].sort((a, b) => a.tripTimeMin - b.tripTimeMin)[0];

  evaluated.forEach((e) => {
    e.isOptimum = e.fl === optimumFlObj?.fl;
    e.isFastest = e.fl === fastestFlObj?.fl;
  });

  return {
    trackDeg,
    ruleDirection,
    ruleRequiredType,
    isCompliant,
    activeFl,
    optimumFl: optimumFlObj?.fl || activeFl,
    fastestFl: fastestFlObj?.fl || activeFl,
    optimumFuelSavingKg: baseline ? baseline.tripFuelKg - (optimumFlObj?.tripFuelKg || baseline.tripFuelKg) : 0,
    fastestTimeSavingMin: baseline ? baseline.tripTimeMin - (fastestFlObj?.tripTimeMin || baseline.tripTimeMin) : 0,
    candidates: evaluated,
    advice: isCompliant
      ? `Track ${trackDeg}° complies with ICAO ${ruleRequiredType} Semi-Circular Rule.`
      : `Track ${trackDeg}° requires ${ruleRequiredType} FL. Current FL${activeFl} is non-standard. Recommended: FL${optimumFlObj?.fl || activeFl}.`,
  };
}

/* ═══ Per-Flight Actuals (OUT/OFF/ON/IN & Fuel) Storage ═══ */
export const LS_FP_ACTUALS_STORAGE = "aeroops.fpActuals";
export const FLIGHT_PLAN_ACTUALS_KEY = "aeroops_fp_actuals";

export function readFlightPlanActuals() {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(LS_FP_ACTUALS_STORAGE);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function saveFlightPlanActuals(map) {
  const clean = map && typeof map === "object" ? map : {};
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(LS_FP_ACTUALS_STORAGE, JSON.stringify(clean));
    } catch {}
  }
  appConfigAPI.set(FLIGHT_PLAN_ACTUALS_KEY, clean).catch(() => {});
  return clean;
}

export async function hydrateFlightPlanActualsFromSheet() {
  try {
    const remote = await appConfigAPI.get(FLIGHT_PLAN_ACTUALS_KEY).catch(() => null);
    if (remote && typeof remote === "object" && !Array.isArray(remote) && typeof window !== "undefined") {
      window.localStorage.setItem(LS_FP_ACTUALS_STORAGE, JSON.stringify(remote));
      return remote;
    }
  } catch {}
  return readFlightPlanActuals();
}

/* ═══ Per-Flight Custom Route, Waypoints & Cruise FL Storage ═══ */
export const LS_FP_ROUTES_STORAGE = "aeroops.fpRoutes";
export const FLIGHT_PLAN_ROUTES_KEY = "aeroops_fp_routes";

export function readFlightPlanRoutes() {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(LS_FP_ROUTES_STORAGE);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function saveFlightPlanRoutes(map) {
  const clean = map && typeof map === "object" ? map : {};
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(LS_FP_ROUTES_STORAGE, JSON.stringify(clean));
    } catch {}
  }
  appConfigAPI.set(FLIGHT_PLAN_ROUTES_KEY, clean).catch(() => {});
  return clean;
}

export async function hydrateFlightPlanRoutesFromSheet() {
  try {
    const remote = await appConfigAPI.get(FLIGHT_PLAN_ROUTES_KEY).catch(() => null);
    if (remote && typeof remote === "object" && !Array.isArray(remote) && typeof window !== "undefined") {
      window.localStorage.setItem(LS_FP_ROUTES_STORAGE, JSON.stringify(remote));
      return remote;
    }
  } catch {}
  return readFlightPlanRoutes();
}

/* ═══ Company Saved Routes & Auto-Route Candidate Generator ═══ */
export const LS_FP_COMPANY_ROUTES_STORAGE = "aeroops.fpCompanyRoutes";
export const FLIGHT_PLAN_COMPANY_ROUTES_KEY = "aeroops_fp_company_routes";

export function readCompanyRoutes() {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LS_FP_COMPANY_ROUTES_STORAGE);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCompanyRoutes(list) {
  const clean = Array.isArray(list) ? list : [];
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(LS_FP_COMPANY_ROUTES_STORAGE, JSON.stringify(clean));
    } catch {}
  }
  appConfigAPI.set(FLIGHT_PLAN_COMPANY_ROUTES_KEY, clean).catch(() => {});
  return clean;
}

export async function hydrateCompanyRoutesFromSheet() {
  try {
    const remote = await appConfigAPI.get(FLIGHT_PLAN_COMPANY_ROUTES_KEY).catch(() => null);
    if (Array.isArray(remote) && typeof window !== "undefined") {
      window.localStorage.setItem(LS_FP_COMPANY_ROUTES_STORAGE, JSON.stringify(remote));
      return remote;
    }
  } catch {}
  return readCompanyRoutes();
}

export function generateCandidateRoutesForSector({
  depInfo = {},
  arrInfo = {},
  activeFl = 300,
  perf = {},
  routeWeather = null,
  companyRoutes = [],
  targetType = "dest",
  liveNavaids = [],
  liveAutoRoutes = [],
}) {
  const depCode = (depInfo?.icao || "HLLM").toUpperCase();
  const arrCode = (arrInfo?.icao || "HLFE").toUpperCase();
  const lat1 = Number(depInfo?.lat) || 32.66;
  const lon1 = Number(depInfo?.lon) || 13.16;
  const lat2 = Number(arrInfo?.lat) || 26.8;
  const lon2 = Number(arrInfo?.lon) || 13.0;
  const directDistNm = Math.max(25, haversineNm(lat1, lon1, lat2, lon2));
  const trackDeg = Math.round(initialBearingDeg(lat1, lon1, lat2, lon2));

  const evalRoute = ({
    id,
    source,
    remarks = "",
    rawPoints,
    fl,
    valid = true,
    isCompany = false,
    isRealAirac = false,
  }) => {
    const wps = rebuildWaypointsSequence(rawPoints, depInfo, arrInfo);
    const flNum = Number(fl) || activeFl || 300;
    const flBonus = 1 - Math.max(-0.04, Math.min(0.06, (flNum - 300) * 0.0014));
    const tas = (Number(perf?.cruiseTas) || 448) + (flNum >= 300 ? 4 : -5);
    const burnHr =
      (Number(perf?.hourlyBurnKg) || 1220) *
      (1 + (Number(perf?.fuelBiasPct) || 0) / 100) *
      flBonus;

    // Accurate per-segment distance, track, spatial upper-air wind, time & FIR accumulation
    let totalDistExact = 0;
    let totalAirMinExact = 0;
    let weightedWcSum = 0;
    const navSample = wps.map((p, idx) => {
      if (idx === 0) return { ...p, accDist: 0, accTimeMin: 0 };
      const prev = wps[idx - 1];
      const segDist = haversineNm(prev.lat, prev.lon, p.lat, p.lon);
      const segBrg = initialBearingDeg(prev.lat, prev.lon, p.lat, p.lon);
      const segWind = sampleSpatialWind(
        (prev.lat + p.lat) / 2,
        (prev.lon + p.lon) / 2,
        flNum,
        routeWeather,
        { dir: 270, spd: 28, temp: -35 }
      );
      const segWc = calcWindComponent(segWind.dir, segWind.spd, segBrg);
      const segGs = Math.max(150, tas + segWc.tailwind);
      const segMin = (segDist / segGs) * 60;
      totalDistExact += segDist;
      totalAirMinExact += segMin;
      weightedWcSum += segWc.wcSigned * segDist;
      return {
        ...p,
        accDist: Math.round(totalDistExact),
        accTimeMin: Math.round(totalAirMinExact),
      };
    });

    const dist = Math.max(25, Math.round(totalDistExact));
    const avgWcSigned = totalDistExact > 0 ? Math.round(weightedWcSum / totalDistExact) : 0;
    const wcLabel = `${avgWcSigned >= 0 ? "+" : "-"}${Math.abs(avgWcSigned)}`;
    const eetMin = Math.max(10, Math.round(totalAirMinExact + 8));
    const fuelKg = Math.round((eetMin / 60) * burnHr);
    const aircraftCost = Math.round(fuelKg * 0.42);
    const totalCost = aircraftCost + Math.round(dist * 0.72);
    const detourNm = Math.max(0, Math.round(totalDistExact - directDistNm));

    const atcRoute = formatIcaoRouteString(wps, depCode, arrCode);
    const firAnalysis = computeRouteFirCrossings(navSample, "06:00", eetMin);

    return {
      id,
      targetType,
      isCompany,
      isRealAirac,
      source,
      remarks,
      valid,
      atcRoute,
      fl: flNum,
      distNm: dist,
      directDistNm: Math.round(directDistNm),
      detourNm,
      eetMin,
      eetStr: formatMinutesColon(eetMin),
      wcLabel,
      wcSigned: avgWcSigned,
      fuelKg,
      aircraftCost,
      totalCost,
      waypoints: wps,
      firsCrossed: firAnalysis.firsCrossed,
      firSummaryStr: firAnalysis.firSummaryStr,
      firBoundaries: firAnalysis.firBoundaries,
      isBestRoute: false,
    };
  };

  const results = [];
  const seenRoutes = new Set();
  const pushUnique = (cand) => {
    if (!cand) return;
    const key = `${cand.atcRoute}@${cand.fl}`;
    if (seenRoutes.has(key)) return;
    seenRoutes.add(key);
    results.push(cand);
  };

  // 1. Saved Company Routes matching DEP-DEST pair
  (companyRoutes || [])
    .filter((cr) => cr && cr.dep === depCode && cr.arr === arrCode)
    .forEach((cr, idx) => {
      const wps =
        Array.isArray(cr.waypoints) && cr.waypoints.length >= 2
          ? cr.waypoints
          : parseAtsRouteString(cr.atcRoute || "DCT", depInfo, arrInfo, liveNavaids);
      pushUnique(
        evalRoute({
          id: cr.id || `comp_${idx}`,
          source: "Company Route",
          remarks: cr.remarks || "Saved Company Standard",
          rawPoints: wps,
          fl: Number(cr.fl) || activeFl,
          valid: true,
          isCompany: true,
        })
      );
    });

  // 2. Real Published AIRAC Routes (from /api/auto-route -> Flight Plan Database)
  (Array.isArray(liveAutoRoutes) ? liveAutoRoutes : []).forEach((lr, idx) => {
    if (!Array.isArray(lr?.waypoints) || lr.waypoints.length < 3) return;
    // Double-check total polyline distance sanity
    let exactNm = 0;
    for (let i = 1; i < lr.waypoints.length; i++) {
      exactNm += haversineNm(
        lr.waypoints[i - 1].lat,
        lr.waypoints[i - 1].lon,
        lr.waypoints[i].lat,
        lr.waypoints[i].lon
      );
    }
    const maxAllowed = Math.min(directDistNm * 1.25 + 35, directDistNm + 130);
    if (exactNm < directDistNm * 0.94 || exactNm > maxAllowed) return;
    pushUnique(
      evalRoute({
        id: lr.id || `airac_${idx}_${targetType}`,
        source: lr.source || "AIRAC Real Route",
        remarks: lr.remarks || "Published Real-World Airways",
        rawPoints: lr.waypoints,
        fl: lr.maxFl ? Math.min(Number(perf?.maxCeilingFl) || 370, activeFl) : activeFl,
        valid: true,
        isRealAirac: true,
      })
    );
  });

  // 3. Connected Jeppesen Airway Graph (Dijkstra Shortest, Wind-Optimal, Upper Jet, Alt Corridor)
  const airwayPaths = findBestAirwayPaths(depInfo, arrInfo, perf, routeWeather, activeFl, liveNavaids);
  airwayPaths.forEach((ap) => {
    pushUnique(
      evalRoute({
        id: `${ap.id}_${targetType}`,
        source: `Jeppesen Airway (${ap.label})`,
        remarks: ap.remarks,
        rawPoints: ap.rawPoints,
        fl: ap.fl,
        valid: true,
      })
    );
  });

  // 4. Tight Real VOR/Navaid Great-Circle Corridor (strictly forward, max 22 NM detour, honest DCT)
  const combinedPool = [...KNOWN_AIRWAYS_FIXES, ...(Array.isArray(liveNavaids) ? liveNavaids : [])];
  const maxCrossTrack = Math.min(22, Math.max(9, directDistNm * 0.055));
  const nearFixesAll = [];
  const seenFixIdent = new Set();

  combinedPool.forEach((f) => {
    if (!f?.ident || !Number.isFinite(f.lat) || !Number.isFinite(f.lon)) return;
    if (!(String(f.type || "").includes("VOR") || f.type === "COMPULSORY" || f.type === "FIX")) return;
    if (f.ident === depCode || f.ident === arrCode || seenFixIdent.has(f.ident)) return;
    const d1 = haversineNm(lat1, lon1, f.lat, f.lon);
    const d2 = haversineNm(f.lat, f.lon, lat2, lon2);
    if (d1 < 10 || d2 < 10) return;
    const crossTrack = d1 + d2 - directDistNm;
    const frac = directDistNm > 0 ? d1 / directDistNm : 0.5;
    if (crossTrack <= maxCrossTrack && frac > 0.12 && frac < 0.88) {
      seenFixIdent.add(f.ident);
      nearFixesAll.push({ ...f, crossTrack, frac });
    }
  });

  nearFixesAll.sort((a, b) => a.frac - b.frac);
  const vorCorridor = [];
  nearFixesAll.forEach((c) => {
    const dupIdx = vorCorridor.findIndex((p) => Math.abs(p.frac - c.frac) < 0.18);
    if (dupIdx === -1) {
      vorCorridor.push(c);
    } else if (c.crossTrack < vorCorridor[dupIdx].crossTrack) {
      vorCorridor[dupIdx] = c;
    }
  });

  // Verify the chained corridor itself doesn't detour wildly or turn backward
  if (vorCorridor.length >= 1) {
    const filteredChain = vorCorridor.slice(0, 5);
    let chainNm = haversineNm(lat1, lon1, filteredChain[0].lat, filteredChain[0].lon);
    for (let i = 1; i < filteredChain.length; i++) {
      chainNm += haversineNm(
        filteredChain[i - 1].lat,
        filteredChain[i - 1].lon,
        filteredChain[i].lat,
        filteredChain[i].lon
      );
    }
    chainNm += haversineNm(
      filteredChain[filteredChain.length - 1].lat,
      filteredChain[filteredChain.length - 1].lon,
      lat2,
      lon2
    );

    if (chainNm <= directDistNm * 1.09 + 12) {
      const liveCorridorRaw = [
        { ident: depCode, airway: "", phase: "DEP", lat: lat1, lon: lon1, freq: "" },
        ...filteredChain.map((f) => ({
          ident: f.ident,
          airway: "DCT", // Honest DCT — do not stamp unrelated airways
          phase: "CRZ",
          lat: f.lat,
          lon: f.lon,
          freq: f.freq || "",
        })),
        { ident: arrCode, airway: "DCT", phase: "ARR", lat: lat2, lon: lon2, freq: "" },
      ];
      pushUnique(
        evalRoute({
          id: `live_vor_corridor_${targetType}`,
          source: "Direct VOR Corridor",
          remarks: `Closest Enroute Fixes (Track ${trackDeg}°)`,
          rawPoints: liveCorridorRaw,
          fl: activeFl,
          valid: true,
        })
      );
    }
  }

  // 5. Direct Great Circle DCT Route (exact shortest theoretical distance)
  pushUnique(
    evalRoute({
      id: `auto_dct_${targetType}`,
      source: "Direct (Great Circle)",
      remarks: `Shortest Direct DCT (${Math.round(directDistNm)} NM)`,
      rawPoints: [
        { ident: depCode, airway: "", phase: "DEP", lat: lat1, lon: lon1, freq: "" },
        { ident: arrCode, airway: "DCT", phase: "ARR", lat: lat2, lon: lon2, freq: "" },
      ],
      fl: activeFl,
      valid: true,
    })
  );

  // Rank candidates accurately:
  // 1) Company Route if saved
  // 2) Real published AIRAC route if within <= 8% of direct distance
  // 3) Otherwise truly lowest fuel / closest real route (small 20kg edge to connected airway vs raw DCT)
  results.sort((a, b) => {
    if (a.isCompany !== b.isCompany) return a.isCompany ? -1 : 1;
    const bonusA = a.isRealAirac ? -55 : a.atcRoute === "DCT" ? 18 : 0;
    const bonusB = b.isRealAirac ? -55 : b.atcRoute === "DCT" ? 18 : 0;
    const scoreA = a.fuelKg + a.detourNm * 1.4 + bonusA;
    const scoreB = b.fuelKg + b.detourNm * 1.4 + bonusB;
    return scoreA - scoreB;
  });

  if (results.length > 0) {
    results[0].isBestRoute = true;
  }

  return results;
}


/* ═══ Actual Flight Times & Fuel Performance Engine ═══ */
export function calculatePpsActuals({
  plannedStd = "06:00",
  plannedSta = "07:03",
  plannedEetMin = 63,
  plannedTripFuelKg = 1200,
  actualTimes = {},
  weightFactor = 1,
  hourlyBurnKg = 1220,
}) {
  const extractHHMM = (t) => {
    if (!t || typeof t !== "string") return "";
    const trimmed = t.trim();
    if (/^\d{1,2}:\d{2}/.test(trimmed)) return trimmed.slice(0, 5);
    const m = trimmed.match(/T(\d{2}:\d{2})/);
    if (m) return m[1];
    const m2 = trimmed.match(/(\d{1,2}:\d{2})/);
    return m2 ? m2[1] : "";
  };

  const parseMin = (t) => {
    const hhmm = extractHHMM(t);
    if (!hhmm || !hhmm.includes(":")) return null;
    const parts = hhmm.split(":").map(Number);
    if (Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
      return parts[0] * 60 + parts[1];
    }
    return null;
  };

  const diffMin = (startStr, endStr) => {
    const m1 = parseMin(startStr);
    const m2 = parseMin(endStr);
    if (m1 == null || m2 == null) return null;
    let diff = m2 - m1;
    if (diff < 0) diff += 1440; // midnight wrap
    return diff;
  };

  const bloff = extractHHMM(actualTimes.out || actualTimes.bloff || actualTimes.std || "");
  const takeoff = extractHHMM(actualTimes.off || actualTimes.to || actualTimes.takeoff || "");
  const landing = extractHHMM(actualTimes.on || actualTimes.onTouch || actualTimes.ab || actualTimes.landing || "");
  const blon = extractHHMM(actualTimes.in || actualTimes.blon || actualTimes.ldg || actualTimes.sta || "");

  const taxiOutMin = diffMin(bloff, takeoff);
  const airborneMin = diffMin(takeoff, landing);
  const taxiInMin = diffMin(landing, blon);
  const blockMin = diffMin(bloff, blon);

  const numOrNull = (v) => (v !== "" && v != null && Number.isFinite(Number(v)) ? Number(v) : null);
  const rampFuel = numOrNull(actualTimes.rampFuel ?? actualTimes.blockFuel ?? actualTimes.ramp);
  const takeoffFuel = numOrNull(actualTimes.takeoffFuel);
  const landingFuel = numOrNull(actualTimes.landingFuel);
  const blockInFuel = numOrNull(actualTimes.blockInFuel ?? actualTimes.fuelRemaining ?? actualTimes.remain);

  const actualAirborneBurn =
    takeoffFuel != null && landingFuel != null && takeoffFuel >= landingFuel
      ? takeoffFuel - landingFuel
      : numOrNull(actualTimes.fuelUsed ?? actualTimes.used);

  const actualBlockBurn =
    rampFuel != null && blockInFuel != null && rampFuel >= blockInFuel
      ? rampFuel - blockInFuel
      : null;

  const fuelVarianceKg =
    actualAirborneBurn != null && plannedTripFuelKg > 0
      ? actualAirborneBurn - plannedTripFuelKg
      : null;

  const flightTimeVarianceMin =
    airborneMin != null && plannedEetMin > 0 ? airborneMin - plannedEetMin : null;

  const blockTimeVarianceMin =
    blockMin != null && plannedEetMin > 0 ? blockMin - (plannedEetMin + 15) : null;

  const avgBurnPerHour =
    airborneMin != null && airborneMin > 0 && actualAirborneBurn != null
      ? Math.round((actualAirborneBurn / airborneMin) * 60)
      : null;

  return {
    raw: { bloff, takeoff, landing, blon, rampFuel, takeoffFuel, landingFuel, blockInFuel },
    airborneMin,
    airborneTimeStr: airborneMin != null ? formatMinutesColon(airborneMin) : "—",
    blockMin,
    blockTimeStr: blockMin != null ? formatMinutesColon(blockMin) : "—",
    taxiOutMin,
    taxiInMin,
    plannedEetMin,
    flightTimeVarianceMin,
    flightTimeVarianceStr:
      flightTimeVarianceMin != null
        ? `${flightTimeVarianceMin >= 0 ? "+" : ""}${flightTimeVarianceMin} min`
        : "—",
    blockTimeVarianceMin,
    actualAirborneBurn,
    actualAirborneBurnDisplay:
      actualAirborneBurn != null ? Math.round(actualAirborneBurn * weightFactor) : null,
    actualBlockBurn,
    actualBlockBurnDisplay:
      actualBlockBurn != null ? Math.round(actualBlockBurn * weightFactor) : null,
    fuelVarianceKg,
    fuelVarianceDisplay:
      fuelVarianceKg != null ? Math.round(fuelVarianceKg * weightFactor) : null,
    avgBurnPerHour,
  };
}

/* ═══ Wind Component Helper ═══ */
export function calcWindComponent(windDirDeg, windSpdKt, trackDeg) {
  const angleRad = ((Number(windDirDeg) || 0) - (Number(trackDeg) || 0)) * DEG2RAD;
  const headwind = Math.round((Number(windSpdKt) || 0) * Math.cos(angleRad));
  return {
    headwind,
    tailwind: -headwind,
    label: headwind >= 0 ? `H ${String(headwind).padStart(2, "0")}` : `T ${String(Math.abs(headwind)).padStart(2, "0")}`,
    shortLabel: `${headwind >= 0 ? "-" : "+"}${Math.abs(headwind)}`,
    wcSigned: -headwind,
  };
}

/* ═══ MAIN FLIGHT PLAN COMPUTATION ENGINE ═══ */
export function computeOperationalFlightPlan({
  sector,
  aircraft,
  wbConfig,
  wbInput,
  wbResult,
  crewList = [],
  settings = {},
  depIntel = null,
  arrIntel = null,
  altnIntel = null,
  routeWeather = null,
  overrides = {},
  fpAircraftProfiles = {},
  customWaypoints = null,
  actualTimesInput = null,
}) {
  const depCode = (overrides.dep || sector?.dep || wbInput?.dep || "HLLM").toUpperCase();
  const arrCode = (overrides.arr || sector?.arr || wbInput?.arr || "HLWF").toUpperCase();
  const altnCode = (overrides.altn || sector?.altn || depCode).toUpperCase();
  const altn2Code = (overrides.altn2 || sector?.altn2 || "").toUpperCase();

  const depInfoRaw = findAirportDetails(depCode) || {};
  const arrInfoRaw = findAirportDetails(arrCode) || {};
  const altnInfoRaw = findAirportDetails(altnCode) || {};

  const depInfo = {
    ...depInfoRaw,
    icao: depCode,
    iata: depIntel?.airportMeta?.iataId || depInfoRaw.iata || depCode.slice(0, 3),
    name: (depIntel?.airportMeta?.name || depInfoRaw.name || depCode).toUpperCase(),
    lat: depInfoRaw.lat ?? depIntel?.airportMeta?.lat ?? 32.6635,
    lon: depInfoRaw.lon ?? depIntel?.airportMeta?.lon ?? 13.159,
    elevationFt: depIntel?.airportMeta?.elevationFt ?? depInfoRaw.elevationFt ?? 35,
  };
  const arrInfo = {
    ...arrInfoRaw,
    icao: arrCode,
    iata: arrIntel?.airportMeta?.iataId || arrInfoRaw.iata || arrCode.slice(0, 3),
    name: (arrIntel?.airportMeta?.name || arrInfoRaw.name || arrCode).toUpperCase(),
    lat: arrInfoRaw.lat ?? arrIntel?.airportMeta?.lat ?? 30.1114,
    lon: arrInfoRaw.lon ?? arrIntel?.airportMeta?.lon ?? 31.4139,
    elevationFt: arrIntel?.airportMeta?.elevationFt ?? arrInfoRaw.elevationFt ?? 250,
  };
  const altnInfo = {
    ...altnInfoRaw,
    icao: altnCode,
    iata: altnIntel?.airportMeta?.iataId || altnInfoRaw.iata || altnCode.slice(0, 3),
    name: (altnIntel?.airportMeta?.name || altnInfoRaw.name || altnCode).toUpperCase(),
    lat: altnInfoRaw.lat ?? altnIntel?.airportMeta?.lat ?? depInfo.lat,
    lon: altnInfoRaw.lon ?? altnIntel?.airportMeta?.lon ?? depInfo.lon,
    elevationFt: altnIntel?.airportMeta?.elevationFt ?? altnInfoRaw.elevationFt ?? depInfo.elevationFt,
  };

  const perf = getAircraftFpProfile(aircraft, fpAircraftProfiles, wbConfig);
  const biasFactor = 1 + (Number(perf.fuelBiasPct) || 0) / 100;
  const effectiveHourlyBurnKg = Math.round((perf.hourlyBurnKg || 1220) * biasFactor);
  const effectiveClimbBurn = Math.round((perf.climbBurnPerHr || 1950) * biasFactor);
  const effectiveDescentBurn = Math.round((perf.descentBurnPerHr || 600) * biasFactor);
  const effectiveTaxiBurnPerMin = (perf.taxiBurnPerMin || 7.3) * biasFactor;

  const directDistNm = Math.max(
    35,
    Math.round(haversineNm(depInfo.lat, depInfo.lon, arrInfo.lat, arrInfo.lon))
  );

  // Recommended FL based on distance if not overridden
  const recommendedFl =
    directDistNm < 130 ? 180 : directDistNm < 240 ? 240 : directDistNm < 420 ? 300 : perf.defaultFl;
  const activeFl = Number(overrides.cruiseFl || recommendedFl) || 300;

  // Use custom waypoints if provided, otherwise build Great Circle corridor
  const pointsRaw =
    Array.isArray(customWaypoints) && customWaypoints.length >= 2
      ? rebuildWaypointsSequence(customWaypoints, depInfo, arrInfo)
      : buildRoutePoints(depInfo, arrInfo, directDistNm, depCode, arrCode);

  const stdStr = String(sector?.std || "06:00").slice(-5);

  const weatherPoints = routeWeather?.points || [];
  const getWeatherAtFrac = (frac) => {
    if (weatherPoints.length === 0) return null;
    if (frac < 0.33) return weatherPoints[0];
    if (frac < 0.67) return weatherPoints[1] || weatherPoints[0];
    return weatherPoints[2] || weatherPoints[weatherPoints.length - 1];
  };

  const flKeyFor = (fl) => {
    const keys = [50, 100, 180, 240, 260, 280, 300, 320, 340, 360, 380, 400];
    let best = keys[0];
    keys.forEach((k) => {
      if (Math.abs(k - fl) < Math.abs(best - fl)) best = k;
    });
    return `FL${String(best).padStart(3, "0")}`;
  };

  const weightFactor = wbConfig?.weightUnit === "lbs" ? 2.20462 : 1;
  const weightUnitLabel = wbConfig?.weightUnit === "lbs" ? "Lbs" : "kg";
  const cruiseKey = flKeyFor(activeFl);

  // Build Detailed Navigation Log Rows
  let accDist = 0;
  let accTimeMin = 0;
  let accFuelKg = 0;
  let climbNm = 0;
  let climbMin = 0;
  let climbFuelKg = 0;
  let descentNm = 0;
  let descentMin = 0;
  let descentFuelKg = 0;

  const navRows = [];
  for (let i = 0; i < pointsRaw.length; i++) {
    const pt = pointsRaw[i];
    if (i === 0) {
      navRows.push({
        ...pt,
        fl: "",
        isaDev: "",
        gmora: 41,
        cat: 0,
        windStr: "",
        wcStr: "",
        tas: "",
        gs: "",
        mt: "",
        mh: "",
        legDist: 0,
        accDist: 0,
        legTimeMin: 0,
        accTimeMin: 0,
        accTimeStr: "0:00",
        eto: stdStr,
        fuelUsedDisplay: 0,
        minReqDisplay: 0,
        isHeader: true,
      });
      continue;
    }

    const prev = pointsRaw[i - 1];
    const legDist = Math.max(0, Math.round(haversineNm(prev.lat, prev.lon, pt.lat, pt.lon)));
    const trueTrack = Math.round(initialBearingDeg(prev.lat, prev.lon, pt.lat, pt.lon));
    const magVar = estimateMagVarDeg(pt.lat, pt.lon);
    const mt = ((trueTrack - magVar) + 360) % 360;

    const ptWeather = getWeatherAtFrac(pt.frac ?? 0.5);
    const phaseFl = pt.phase === "CLB" ? "CLB" : pt.phase === "DSC" ? "DSC" : String(activeFl);
    const sampleFlKey =
      pt.phase === "CLB" ? "FL180" : pt.phase === "DSC" ? "FL180" : cruiseKey;
    const windObj = ptWeather?.levels?.[sampleFlKey] || { dir: 270, spd: 35, temp: -35 };

    const wc = calcWindComponent(windObj.dir, windObj.spd, trueTrack);
    const tas =
      pt.phase === "CLB"
        ? perf.climbTas
        : pt.phase === "DSC"
        ? perf.descentTas
        : perf.cruiseTas;
    const gs = Math.max(140, tas + wc.tailwind);
    const legTimeMin = legDist > 0 ? Math.max(1, Math.round((legDist / gs) * 60)) : 0;

    const burnPerHr =
      pt.phase === "CLB"
        ? effectiveClimbBurn
        : pt.phase === "DSC"
        ? effectiveDescentBurn
        : effectiveHourlyBurnKg;
    const legFuelKg = (legTimeMin / 60) * burnPerHr;

    accDist += legDist;
    accTimeMin += legTimeMin;
    accFuelKg += legFuelKg;

    if (pt.phase === "CLB") {
      climbNm += legDist;
      climbMin += legTimeMin;
      climbFuelKg += legFuelKg;
    } else if (pt.phase === "DSC" || pt.phase === "ARR") {
      descentNm += legDist;
      descentMin += legTimeMin;
      descentFuelKg += legFuelKg;
    }

    // Wind correction angle for Magnetic Heading
    const crossWind = windObj.spd * Math.sin((windObj.dir - trueTrack) * DEG2RAD);
    const wca = Math.round(Math.atan2(crossWind, tas) * RAD2DEG);
    const mh = ((mt + wca) + 360) % 360;

    const stdTempAtAlt =
      pt.phase === "CLB" || pt.phase === "DSC"
        ? -21
        : 15 - (activeFl * 100 * 1.98) / 1000;
    const isaDev = Math.round((windObj.temp ?? stdTempAtAlt) - stdTempAtAlt);

    navRows.push({
      ...pt,
      fl: phaseFl,
      isaDev: isaDev >= 0 ? `+${isaDev}` : `${isaDev}`,
      gmora: 34 + ((i * 3) % 9),
      cat: pt.phase === "CRZ" ? 6 : 0,
      windDir: windObj.dir,
      windSpd: windObj.spd,
      tempC: windObj.temp,
      windStr: `${String(windObj.dir).padStart(3, "0")}/${String(windObj.spd).padStart(3, "0")}`,
      wcStr: wc.label,
      wcSigned: wc.wcSigned,
      tas,
      gs,
      mt: String(mt).padStart(3, "0"),
      mh: String(mh).padStart(3, "0"),
      legDist,
      accDist,
      legTimeMin,
      accTimeMin,
      accTimeStr: formatMinutesColon(accTimeMin),
      eto: addMinutesToHHMM(stdStr, accTimeMin),
      accFuelKg: Math.round(accFuelKg),
      fuelUsedDisplay: Math.round(accFuelKg * weightFactor),
    });
  }

  // Alternate Leg(s) from DEST -> ALT1
  const altnDistNm = Math.max(
    30,
    Math.round(haversineNm(arrInfo.lat, arrInfo.lon, altnInfo.lat, altnInfo.lon))
  );
  const altnTrack = Math.round(initialBearingDeg(arrInfo.lat, arrInfo.lon, altnInfo.lat, altnInfo.lon));
  const altnWind = getWeatherAtFrac(0.8)?.levels?.FL280 || { dir: 270, spd: 32, temp: -39 };
  const altnWc = calcWindComponent(altnWind.dir, altnWind.spd, altnTrack);
  const altnGs = Math.max(160, perf.cruiseTas + altnWc.tailwind);
  const altnTimeMin = Math.max(12, Math.round((altnDistNm / altnGs) * 60) + 6);
  const altnFuelKg = Math.round((altnTimeMin / 60) * effectiveHourlyBurnKg);

  const altnRows = [];
  if (altnDistNm > 0) {
    const mid = interpolateLatLon(arrInfo.lat, arrInfo.lon, altnInfo.lat, altnInfo.lon, 0.5);
    const leg1Dist = Math.round(altnDistNm * 0.5);
    const leg2Dist = altnDistNm - leg1Dist;
    const leg1Min = Math.round(altnTimeMin * 0.5);
    const leg2Min = altnTimeMin - leg1Min;
    const leg1Fuel = Math.round(altnFuelKg * 0.5);
    const leg2Fuel = altnFuelKg - leg1Fuel;
    const mag = estimateMagVarDeg(mid.lat, mid.lon);
    const mt = String(((altnTrack - mag) + 360) % 360).padStart(3, "0");

    altnRows.push({
      ident: `ALTN1`,
      airway: "DCT",
      lat: mid.lat,
      lon: mid.lon,
      fl: String(Math.max(180, activeFl - 20)),
      windStr: `${String(altnWind.dir).padStart(3, "0")}/${String(altnWind.spd).padStart(3, "0")}`,
      tas: perf.cruiseTas,
      gs: altnGs,
      mt,
      legDist: leg1Dist,
      accDist: accDist + leg1Dist,
      legTimeMin: leg1Min,
      accTimeStr: formatMinutesColon(accTimeMin + leg1Min),
      accFuelKg: Math.round(accFuelKg + leg1Fuel),
      fuelUsedDisplay: Math.round((accFuelKg + leg1Fuel) * weightFactor),
    });
    altnRows.push({
      ident: altnCode,
      airway: "DCT",
      lat: altnInfo.lat,
      lon: altnInfo.lon,
      fl: "DSC",
      windStr: "VAR/VAR",
      tas: perf.descentTas,
      gs: Math.max(160, perf.descentTas + altnWc.tailwind),
      mt,
      legDist: leg2Dist,
      accDist: accDist + altnDistNm,
      legTimeMin: leg2Min,
      accTimeStr: formatMinutesColon(accTimeMin + altnTimeMin),
      accFuelKg: Math.round(accFuelKg + altnFuelKg),
      fuelUsedDisplay: Math.round((accFuelKg + altnFuelKg) * weightFactor),
    });
  }

  // Fuel Calculations (Synced with Loadsheet Engine when user edits, or auto-planned)
  const calcTripFuelKg = Math.max(250, Math.round(accFuelKg));
  const tripTimeMin = Math.max(15, accTimeMin);
  const taxiTimeMin = Number(overrides.taxiTimeMin) || 10;
  const calcTaxiFuelKg = Math.round(taxiTimeMin * effectiveTaxiBurnPerMin);
  const contPct = (Number(perf.contingencyPct) || 5) / 100;
  const contFuelKg = Math.round(calcTripFuelKg * contPct);
  const contTimeMin = Math.max(3, Math.round(tripTimeMin * contPct));
  const fresTimeMin = Number(overrides.reserveMinOverride ?? perf.reserveMin) || 30;
  const fresFuelKg = Math.round((fresTimeMin / 60) * (effectiveHourlyBurnKg * 0.8));
  const additionalFuelKg = Math.max(0, Number(overrides.additionalFuelKg) || 0);
  const companyFuelKg = Math.max(0, Number(overrides.companyFuelKg) || 0);
  const mreqFuelKg = calcTripFuelKg + contFuelKg + altnFuelKg + fresFuelKg + additionalFuelKg + companyFuelKg;
  const mreqTimeMin = tripTimeMin + contTimeMin + altnTimeMin + fresTimeMin;

  // Use live Loadsheet fuel inputs if populated
  const effectiveTaxiKg = Number(wbInput?.taxiFuelKg) > 0 ? Number(wbInput.taxiFuelKg) : calcTaxiFuelKg;
  const effectiveTripKg = Number(wbInput?.tripFuelKg) > 0 ? Number(wbInput.tripFuelKg) : calcTripFuelKg;
  const effectiveBlockKg =
    Number(wbInput?.blockFuelKg) >= mreqFuelKg + effectiveTaxiKg
      ? Number(wbInput.blockFuelKg)
      : Math.max(mreqFuelKg + effectiveTaxiKg, Number(wbInput?.blockFuelKg) || mreqFuelKg + effectiveTaxiKg);
  const extraFuelKg = Math.max(0, effectiveBlockKg - effectiveTaxiKg - mreqFuelKg);
  const extraTimeMin = Math.round((extraFuelKg / Math.max(400, effectiveHourlyBurnKg)) * 60);
  const planTimeMin = mreqTimeMin + extraTimeMin + taxiTimeMin;

  // Populate MIN REQ remaining on each navRow
  const takeoffFuelKg = Math.max(0, effectiveBlockKg - effectiveTaxiKg);
  navRows.forEach((r) => {
    const remKg = Math.max(0, takeoffFuelKg - (r.accFuelKg || 0));
    r.minReqDisplay = Math.round(remKg * weightFactor);
  });
  altnRows.forEach((r) => {
    const remKg = Math.max(0, takeoffFuelKg - (r.accFuelKg || 0));
    r.minReqDisplay = Math.round(remKg * weightFactor);
  });

  // Average Route Wind Component
  const crzRows = navRows.filter((r) => !r.isHeader && r.wcSigned != null);
  const avgWcSigned =
    crzRows.length > 0
      ? Math.round(crzRows.reduce((s, r) => s + r.wcSigned, 0) / crzRows.length)
      : 0;

  // Trip Fuel Correction Table (FL340, FL320, FL300, FL280, FL260)
  const midWeather = getWeatherAtFrac(0.5);
  const overallTrack = Math.round(initialBearingDeg(depInfo.lat, depInfo.lon, arrInfo.lat, arrInfo.lon));
  const tripCorrectionRows = [340, 320, 300, 280, 260].map((fl) => {
    const w = midWeather?.levels?.[`FL${fl}`] || { dir: 270, spd: 40, temp: -40 };
    const wc = calcWindComponent(w.dir, w.spd, overallTrack);
    const flFactor = 1 + (300 - fl) * 0.0011; // Lower FL burns slightly more
    const tasAtFl = perf.cruiseTas + (fl >= 300 ? 4 : -6);
    const gsAtFl = Math.max(150, tasAtFl + wc.tailwind);
    const tMin = Math.round((accDist / gsAtFl) * 60 + 8);
    const fKg = Math.round(((tMin / 60) * effectiveHourlyBurnKg) * flFactor);
    const plus10Kt = Math.round(fKg * (10 / Math.max(180, gsAtFl)));
    const plus1Ton = Math.round(fKg * 0.022);
    return {
      fl,
      isActive: Math.abs(fl - activeFl) <= 10,
      wc: wc.wcSigned,
      tripTimeMin: tMin.toFixed(1),
      tripFuelDisplay: Math.round(fKg * weightFactor),
      plus10Kt: Math.round(plus10Kt * weightFactor),
      plus1Ton: Math.round(plus1Ton * weightFactor),
    };
  });

  // Enroute Winds Matrix (FL260..FL340) & Descent Winds (FL300..FL050)
  const destWeather = getWeatherAtFrac(0.95);
  const descentWinds = ["FL300", "FL240", "FL180", "FL100", "FL050"].map((flk) => {
    const w = destWeather?.levels?.[flk] || { dir: 275, spd: 25 };
    return {
      fl: flk,
      wind: `${String(w.dir).padStart(3, "0")}/${String(w.spd).padStart(3, "0")}`,
    };
  });

  const enrouteWinds = navRows
    .filter((r) => !r.isHeader && r.phase !== "ARR")
    .map((r) => {
      const ptW = getWeatherAtFrac(r.frac ?? 0.5);
      const cols = ["FL260", "FL280", "FL300", "FL320", "FL340"].map((flk) => {
        const w = ptW?.levels?.[flk] || { dir: 270, spd: 40, temp: -40 };
        return {
          fl: flk,
          wv: `${String(w.dir).padStart(3, "0")}/${String(w.spd).padStart(3, "0")}`,
          temp: w.temp,
        };
      });
      return { ident: r.ident, cols };
    });

  // Crew Resolution (with Dispatch Workbench Crew Overrides)
  const baseCrew = resolveSectorCrew(sector, crewList);
  const co = overrides.crewOverrides || {};
  const resolvedCrew = {
    ...baseCrew,
    pic: co.pic?.name ? { ...baseCrew.pic, ...co.pic, name: String(co.pic.name).toUpperCase(), code: String(co.pic.code || baseCrew.pic.code).toUpperCase() } : baseCrew.pic,
    fo: co.fo?.name ? { ...baseCrew.fo, ...co.fo, name: String(co.fo.name).toUpperCase(), code: String(co.fo.code || baseCrew.fo.code).toUpperCase() } : baseCrew.fo,
    cabin: (co.fwdCa?.name || co.aftCa?.name)
      ? [
          ...(co.fwdCa?.name ? [{ id: co.fwdCa.id || "fwd", code: co.fwdCa.code || "CA1", name: String(co.fwdCa.name).toUpperCase(), pos: "FWD CA", gsm: co.fwdCa.gsm || "" }] : []),
          ...(co.aftCa?.name ? [{ id: co.aftCa.id || "aft", code: co.aftCa.code || "CA2", name: String(co.aftCa.name).toUpperCase(), pos: "AFT CA", gsm: co.aftCa.gsm || "" }] : []),
        ]
      : baseCrew.cabin,
    acm: co.acm?.name ? { ...co.acm, name: String(co.acm.name).toUpperCase() } : null,
  };

  // ATC Route String (proper ICAO Item 15 format without -TOC- or repeated airways)
  const atcRoute =
    overrides.atcRoute ||
    formatIcaoRouteString(
      navRows,
      depCode,
      arrCode,
      `N${String(perf.cruiseTas).padStart(4, "0")}F${activeFl}`
    );

  // Actuals from Journey Log or explicit actualTimesInput
  const act = sector?.actual || {};
  const actualsInputMerged = {
    ...act,
    ...(actualTimesInput || {}),
  };

  // Run Flight Times & Fuel Actuals Engine
  const actualPerformance = calculatePpsActuals({
    plannedStd: stdStr,
    plannedSta: sector?.sta ? String(sector.sta).slice(-5) : addMinutesToHHMM(stdStr, tripTimeMin),
    plannedEetMin: tripTimeMin,
    plannedTripFuelKg: effectiveTripKg,
    actualTimes: actualsInputMerged,
    weightFactor,
    hourlyBurnKg: effectiveHourlyBurnKg,
  });

  const actuals = {
    on: actualPerformance.raw.bloff || "__:__",
    off: actualPerformance.raw.takeoff || "__:__",
    ab: actualPerformance.raw.landing || "__:__",
    ldg: actualPerformance.raw.blon || "__:__",
    ramp: actualPerformance.raw.rampFuel != null ? `${actualPerformance.raw.rampFuel}` : "_____",
    used: actualPerformance.actualAirborneBurn != null ? `${actualPerformance.actualAirborneBurn}` : "_____",
    remain: actualPerformance.raw.blockInFuel != null ? `${actualPerformance.raw.blockInFuel}` : "_____",
  };

  // Run Altitude Optimizer
  const altitudeOptimizer = calculatePpsAltitudeOptimizer({
    depInfo,
    arrInfo,
    routeDistNm: accDist || directDistNm,
    towKg: wbResult?.tow || 18000,
    maxCeilingFl: perf.maxCeilingFl || 370,
    routeWeather,
    perf,
    weightFactor,
    activeFl,
  });

  // Compute Automatic FIR Crossings & Regional Airspace Boundaries
  const firAnalysis = computeRouteFirCrossings(navRows, overrides.std || stdStr, Math.max(15, accTimeMin));

  // Company & Operator
  const operatorName = (
    settings?.companyNameEn ||
    settings?.companyName ||
    settings?.companyNameAr ||
    "GLOBAL AIR FLIGHT OPERATIONS"
  ).toUpperCase();
  const flightNo = (overrides.flightNo || sector?.flightNo || wbInput?.flightNo || "FLT101").toUpperCase();
  const reg = (sector?.acft || aircraft?.reg || wbConfig?.reg || "5A-XXX").toUpperCase();
  const dofStr = overrides.dof || sector?.date || wbInput?.date || new Date().toISOString().slice(0, 10);
  const regNoDash = reg.replace(/[^A-Z0-9]/g, "");
  const staStr = sector?.sta ? String(sector.sta).slice(-5) : addMinutesToHHMM(stdStr, tripTimeMin);

  const flightRules = (overrides.flightRules || "Y").toUpperCase();
  const flightType = (overrides.flightType || "N").toUpperCase();
  const numAircraft = Math.max(1, Number(overrides.numAircraft) || 1);
  const enableEetItem18 = overrides.enableEetItem18 !== false;
  const towEst = Math.round(wbResult?.tow || 18000);
  const eetSuffix = enableEetItem18
    ? ` EET/${firAnalysis.firEetItem18 ? `${firAnalysis.firEetItem18} ` : ""}${arrCode.slice(0, 4)}${formatMinutesHHMM(tripTimeMin)}`
    : "";
  const defaultItem18 = `PBN/${perf.pbn} DOF/${formatDofIcao(dofStr)} REG/${regNoDash} OPR/${operatorName} RMK/TAXI:00${String(taxiTimeMin).padStart(2, "0")} TOW:${towEst}${eetSuffix}`;
  const item18Text = (overrides.otherInfoItem18 && overrides.otherInfoItem18.trim()) || defaultItem18;

  // Official ICAO FPL Block
  const pob = (wbResult?.totalPax || 0) + resolvedCrew.totalCrewCount;
  const fplLines = [
    `(FPL-${flightNo}-${flightRules}${flightType}`,
    `-${numAircraft > 1 ? numAircraft : ""}${perf.icaoType}/${perf.wtc}-${perf.equip}`,
    `-${depCode}${stdStr.replace(":", "")}`,
    `-N${String(perf.cruiseTas).padStart(4, "0")}F${activeFl} ${atcRoute}`,
    `-${arrCode}${formatMinutesHHMM(tripTimeMin)} ${altnCode}${altn2Code ? ` ${altn2Code}` : ""}`,
    `-${item18Text}`,
    `-E/${formatMinutesHHMM(planTimeMin - taxiTimeMin)} P/${String(Math.max(1, pob)).padStart(3, "0")} R/VE S/D J/L`,
    `A/${perf.color}`,
    `C/${resolvedCrew.pic.name})`,
  ];

  // Limiting Mass Factor
  const mzfwMargin = (wbConfig?.mzfw || 999999) - (wbResult?.zfw || 0);
  const mtowMargin = (wbConfig?.mtow || 999999) - (wbResult?.tow || 0);
  const mlwMargin = (wbConfig?.mlw || 999999) - (wbResult?.lw || 0);
  let limitFactor = "MLM";
  if (mzfwMargin <= mtowMargin && mzfwMargin <= mlwMargin) limitFactor = "MZFW";
  else if (mtowMargin <= mlwMargin) limitFactor = "MTOM";

  return {
    logNr: String(Math.abs(String(sector?.flightId || flightNo).split("").reduce((a, c) => a + c.charCodeAt(0) * 17, 6100)) % 9999).padStart(4, "0"),
    flightNo,
    dofStr,
    dofBanner: formatDofBanner(dofStr),
    dofIcao: formatDofIcao(dofStr),
    std: overrides.std || stdStr,
    sta: staStr,
    dep: depInfo,
    dest: arrInfo,
    altn1: altnInfo,
    altn2Code,
    toAltnCode: overrides.toAltnCode || altnCode,
    altn1Fl: Number(overrides.altn1Fl) || Math.max(180, activeFl - 40),
    altn2Fl: Number(overrides.altn2Fl) || 0,
    flightRules,
    flightType,
    numAircraft,
    item18Text,
    enableEetItem18,
    reg,
    regNoDash,
    aircraftTypeFull: perf.fullModel,
    icaoType: perf.icaoType,
    configMaxPax: Number(aircraft?.maxPax) || wbConfig?.zones?.reduce((s, z) => s + (Number(z.maxPax) || 0), 0) || 50,
    cruiseSpeedLabel: overrides.cruiseSpeedMode || perf.cruiseSpeedLabel,
    cruiseFl: activeFl,
    routeDistNm: accDist,
    avgWcSigned,
    avgWcLabel: `${Math.abs(avgWcSigned)} KTS ${avgWcSigned <= 0 ? "HEAD" : "TAIL"}`,
    weightUnit: weightUnitLabel,
    operatorName,
    crew: resolvedCrew,
    actuals,
    actualPerformance,
    altitudeOptimizer,
    perfProfile: perf,
    fuelBiasPct: Number(perf.fuelBiasPct) || 0,
    maxCeilingFl: perf.maxCeilingFl || 370,
    pointsRaw,
    firsCrossed: firAnalysis.firsCrossed,
    firBoundaries: firAnalysis.firBoundaries,
    relevantFirs: firAnalysis.relevantFirs,
    firSummaryStr: firAnalysis.firSummaryStr,
    firEetItem18: firAnalysis.firEetItem18,
    fuelPlan: {
      taxi: { time: formatMinutesColon(taxiTimeMin), wt: Math.round(effectiveTaxiKg * weightFactor), kg: effectiveTaxiKg },
      trip: { time: formatMinutesColon(tripTimeMin), wt: Math.round(effectiveTripKg * weightFactor), kg: effectiveTripKg },
      cont: { time: formatMinutesColon(contTimeMin), wt: Math.round(contFuelKg * weightFactor), kg: contFuelKg },
      altn: { icao: altnCode, time: formatMinutesColon(altnTimeMin), wt: Math.round(altnFuelKg * weightFactor), kg: altnFuelKg },
      fres: { time: formatMinutesColon(fresTimeMin), wt: Math.round(fresFuelKg * weightFactor), kg: fresFuelKg },
      additional: { time: "0:00", wt: Math.round(additionalFuelKg * weightFactor), kg: additionalFuelKg },
      company: { time: "0:00", wt: Math.round(companyFuelKg * weightFactor), kg: companyFuelKg },
      mreq: { time: formatMinutesColon(mreqTimeMin), wt: Math.round(mreqFuelKg * weightFactor), kg: mreqFuelKg },
      xtra: { time: formatMinutesColon(extraTimeMin), wt: Math.round(extraFuelKg * weightFactor), kg: extraFuelKg },
      plan: { time: formatMinutesColon(planTimeMin), wt: Math.round(effectiveBlockKg * weightFactor), kg: effectiveBlockKg },
    },
    massTable: {
      dom: wbResult?.dow || 0,
      paxCount: wbResult?.totalPax || 0,
      paxWt: wbResult?.totalPaxWeight || 0,
      cargoWt: wbResult?.totalCargoWeight || 0,
      zfw: wbResult?.zfw || 0,
      mzfw: wbConfig?.mzfw || 0,
      toFuel: wbResult?.takeoffFuel || Math.round(takeoffFuelKg),
      tow: wbResult?.tow || 0,
      mtow: wbConfig?.mtow || 0,
      tripBurn: wbResult?.tripFuel || Math.round(effectiveTripKg),
      ldm: wbResult?.lw || 0,
      mlw: wbConfig?.mlw || 0,
      underload: wbResult?.underload || 0,
      limitFactor,
      withinLimits: wbResult?.withinLimits ?? true,
    },
    tripCorrectionRows,
    navRows,
    altnRows,
    climbSummary: {
      nm: climbNm,
      time: formatMinutesColon(climbMin),
      fuelDisplay: Math.round(climbFuelKg * weightFactor),
    },
    descentSummary: {
      nm: descentNm,
      time: formatMinutesColon(descentMin),
      fuelDisplay: Math.round(descentFuelKg * weightFactor),
    },
    descentWinds,
    enrouteWinds,
    atcRoute,
    fplMessage: fplLines.join("\n"),
    clearanceNotes: overrides.freetext1 || sector?.permits || sector?.notes || "",
    dispatcher: overrides.dispatcherName || settings?.dispatcherName || "FLIGHT DISPATCH",
    generatedAt: new Date().toISOString(),
    weatherSource: routeWeather?.source || "Open-Meteo Upper-Air Grid",
    sigmets: routeWeather?.sigmets || [],
    weatherPoints,
  };
}

/* ═══ Official 3-Page Operational Flight Plan Printable HTML ═══ */
export function buildOperationalFlightPlanHtml(ofp, settings = {}, withStamp = false) {
  if (!ofp) return "";
  const logoSrc = settings?.logo ? toDisplayImageUrl(settings.logo) : "";
  const stampSrc =
    withStamp && settings?.companyStamp ? toDisplayImageUrl(settings.companyStamp) : "";
  const esc = (v) =>
    String(v ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");

  const runHdr = (pg) => `
    <div style="display:flex;justify-content:space-between;font-size:10px;border-bottom:1px solid #1e293b;padding-bottom:3px;margin-bottom:6px;">
      <span>Log Nr.: <b>${esc(ofp.logNr)}</b> &nbsp; Page ${pg}</span>
      <span><b>${esc(ofp.dep.icao)}-${esc(ofp.dest.icao)}</b> &nbsp; <b>${esc(ofp.flightNo)}</b></span>
    </div>`;

  const page1 = `
  <div class="ofp-page">
    ${runHdr(1)}
    <div style="display:flex;align-items:center;justify-content:center;gap:10px;border-bottom:2px solid #0f172a;padding-bottom:4px;margin-bottom:8px;">
      ${logoSrc ? `<img src="${logoSrc}" style="height:26px;object-fit:contain;" />` : ""}
      <div style="font-size:13px;font-weight:800;letter-spacing:1px;">${esc(ofp.operatorName)} FLIGHT PLAN</div>
    </div>

    <div class="cols2">
      <pre class="mono-block">FLIGHT  : ${esc(ofp.flightNo.padEnd(11))} DOF: ${esc(ofp.dofBanner)}
AIRCRAFT: ${esc(ofp.aircraftTypeFull)}
REG     : ${esc(ofp.reg.padEnd(10))} WEIGHT UNIT: ${esc(ofp.weightUnit)}
PIC     : ${esc(ofp.crew.pic.code.padEnd(4))} ${esc(ofp.crew.pic.name)}
F/O     : ${esc(ofp.crew.fo.code.padEnd(4))} ${esc(ofp.crew.fo.name)}
CPT/CAB : ${esc(ofp.crew.cabin[0] ? `${ofp.crew.cabin[0].code} ${ofp.crew.cabin[0].name}` : "—")}
DEP     : ${esc(ofp.dep.icao)} ${esc(ofp.dep.iata)} ${esc(ofp.dep.name)}
DEST    : ${esc(ofp.dest.icao)} ${esc(ofp.dest.iata)} ${esc(ofp.dest.name)}
ALT1    : ${esc(ofp.altn1.icao)} ${esc(ofp.altn1.iata)} ${esc(ofp.altn1.name)}
ALT2    : ${esc(ofp.altn2Code || "—")}</pre>
      <pre class="mono-block">         ACTUAL TIMES/FUEL
STD   : ${esc(ofp.std)}   STA: ${esc(ofp.sta)}   FUEL

ON    : ${esc(ofp.actuals.on)}   LDG: ${esc(ofp.actuals.ldg)}   REMAIN: ${esc(ofp.actuals.remain)}

OFF   : ${esc(ofp.actuals.off)}   A/B: ${esc(ofp.actuals.ab)}   RAMP  : ${esc(ofp.actuals.ramp)}

TOTAL : ${esc(ofp.actualPerformance?.blockTimeStr && ofp.actualPerformance.blockTimeStr !== "—" ? ofp.actualPerformance.blockTimeStr : "__:__")}   FLT: ${esc(ofp.actualPerformance?.airborneTimeStr && ofp.actualPerformance.airborneTimeStr !== "—" ? ofp.actualPerformance.airborneTimeStr : "__:__")}   USED  : ${esc(ofp.actualPerformance?.actualAirborneBurn != null ? String(ofp.actualPerformance.actualAirborneBurn) : ofp.actuals.used)}

PF: ________    PM: ________</pre>
    </div>

    <div class="cols2" style="margin-top:6px;">
      <pre class="mono-block">T/O ALT        : ${esc(ofp.altn1.icao)}
ERA            : —
AIRCRAFT CONFIG: ${esc(ofp.configMaxPax)} Pax
CRUISE SPEED   : ${esc(ofp.cruiseSpeedLabel)} (FL${ofp.cruiseFl})
ROUTE DIST     : ${ofp.routeDistNm} NM
AVG WIND COMPON: ${esc(ofp.avgWcLabel)}
ELEVATION ${esc(ofp.dep.icao)} : ${ofp.dep.elevationFt ?? "—"} FT
ELEVATION ${esc(ofp.dest.icao)} : ${ofp.dest.elevationFt ?? "—"} FT
ELEVATION ${esc(ofp.altn1.icao)} : ${ofp.altn1.elevationFt ?? "—"} FT</pre>
      <pre class="mono-block">------TRIP FUEL CORRECTION TABLE-------
 FL   WC    TRIP    TRIP   +10KT  +1TON
            TIME    FUEL
${ofp.tripCorrectionRows
  .map((r) => {
    const line = ` ${String(r.fl).padEnd(3)} ${String(r.wc).padStart(3)}   ${String(r.tripTimeMin).padStart(5)}  ${String(r.tripFuelDisplay).padStart(6)}    ${String(r.plus10Kt).padStart(3)}    ${String(r.plus1Ton).padStart(3)}`;
    return r.isActive ? `|${line.slice(1)}|` : line;
  })
  .join("\n")}</pre>
    </div>

    <div class="cols2" style="margin-top:8px;">
      <pre class="mono-block">-------------- FUEL PLAN --------------
FUEL          TIME    ${esc(ofp.weightUnit.padEnd(4))}  TIME     ${esc(ofp.weightUnit)}
TAXI        : ${ofp.fuelPlan.taxi.time.padStart(4)}  ${String(ofp.fuelPlan.taxi.wt).padStart(5)}  _____   _______
TRIP        : ${ofp.fuelPlan.trip.time.padStart(4)}  ${String(ofp.fuelPlan.trip.wt).padStart(5)}  __:__   _______
5%          : ${ofp.fuelPlan.cont.time.padStart(4)}  ${String(ofp.fuelPlan.cont.wt).padStart(5)}  __:__   _______
ALTN ${esc(ofp.fuelPlan.altn.icao.padEnd(4))}   : ${ofp.fuelPlan.altn.time.padStart(4)}  ${String(ofp.fuelPlan.altn.wt).padStart(5)}  __:__   _______
FRES        : ${ofp.fuelPlan.fres.time.padStart(4)}  ${String(ofp.fuelPlan.fres.wt).padStart(5)}  __:__   _______
MREQ        : ${ofp.fuelPlan.mreq.time.padStart(4)}  ${String(ofp.fuelPlan.mreq.wt).padStart(5)}  __:__   _______
XTRA        : ${ofp.fuelPlan.xtra.time.padStart(4)}  ${String(ofp.fuelPlan.xtra.wt).padStart(5)}  __:__   _______
PLAN        : ${ofp.fuelPlan.plan.time.padStart(4)}  ${String(ofp.fuelPlan.plan.wt).padStart(5)}  __:__   _______
RAMP        : __:__ _____  __:__   _______</pre>
      <pre class="mono-block">--------------- MASS (${esc(ofp.weightUnit)}) --------------
ASS          VALUE   LIMIT      LMC
DOM        : ${String(ofp.massTable.dom).padStart(6)}             _______
${String(ofp.massTable.paxCount).padStart(2)} PAX     : ${String(ofp.massTable.paxWt).padStart(6)}             _______
CARGO      : ${String(ofp.massTable.cargoWt).padStart(6)}             _______
ZFM        : ${String(ofp.massTable.zfw).padStart(6)}  ${String(ofp.massTable.mzfw).padStart(6)}    _______
TO FUEL    : ${String(ofp.massTable.toFuel).padStart(6)}
TOM        : ${String(ofp.massTable.tow).padStart(6)}  ${String(ofp.massTable.mtow).padStart(6)}    _______
TRIP       : ${String(ofp.massTable.tripBurn).padStart(6)}
LDM        : ${String(ofp.massTable.ldm).padStart(6)}  ${String(ofp.massTable.mlw).padStart(6)}    _______
U/LOAD     : ${String(ofp.massTable.underload).padStart(6)}  ${esc(ofp.massTable.limitFactor)}</pre>
    </div>

    <div style="border-top:1px solid #0f172a;border-bottom:1px solid #0f172a;padding:6px 0;margin-top:8px;font-size:10px;">
      <b>ATC ROUTE:</b> ${esc(ofp.atcRoute)}
    </div>
    <div style="border-bottom:1px solid #94a3b8;padding:8px 0;font-size:10px;min-height:42px;">
      <b>CLEARANCE:</b>
    </div>
    <div style="border-bottom:1px solid #94a3b8;padding:8px 0;font-size:10px;min-height:42px;">
      <b>NOTES:</b> ${esc(ofp.clearanceNotes)}
    </div>
    <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-top:14px;font-size:10px;">
      <div>DISPATCHER: <b>${esc(ofp.dispatcher)}</b></div>
      ${stampSrc ? `<img src="${stampSrc}" style="height:46px;object-fit:contain;" />` : ""}
      <div style="text-align:end;">
        <div>PIC: <b>${esc(ofp.crew.pic.name)}</b></div>
        <div style="margin-top:10px;">CAPT SIGNATURE: ________________________</div>
      </div>
    </div>
  </div>`;

  const renderNavRow = (r) => {
    const coord = `${formatCoordDms(r.lat, true)} ${formatCoordDms(r.lon, false)}`;
    if (r.isHeader) {
      return `<tr>
        <td><b>${esc(r.ident)}</b> ${r.elevFt != null ? `${r.elevFt}ft` : ""}<br/><span class="sm">${coord}</span></td>
        <td colspan="6" class="sm">DEPARTURE AERODROME</td>
        <td>0<br/>0</td>
        <td>0<br/>0:00</td>
        <td>${esc(r.eto)}<br/>____</td>
        <td>0<br/>—</td>
        <td>_______</td>
      </tr>`;
    }
    return `<tr>
      <td><b>${esc(r.ident)}</b> ${esc(r.freq)} ${esc(r.airway)}<br/><span class="sm">${coord}</span></td>
      <td>${esc(r.fl)}<br/>${esc(r.isaDev)}</td>
      <td>${r.gmora}<br/>${r.cat}</td>
      <td>${esc(r.windStr)}<br/>${esc(r.wcStr)}</td>
      <td>${r.tas}<br/>${r.gs}</td>
      <td>${esc(r.mt)}<br/>${esc(r.mh)}</td>
      <td>${r.legDist}<br/>${r.accDist}</td>
      <td>${r.legTimeMin}<br/>${esc(r.accTimeStr)}</td>
      <td>${esc(r.eto)}<br/>____</td>
      <td>${r.fuelUsedDisplay}<br/>${r.minReqDisplay}</td>
      <td>_______<br/>_______</td>
    </tr>`;
  };

  const page2 = `
  <div class="ofp-page">
    ${runHdr(2)}
    <table class="nav-table">
      <thead>
        <tr>
          <th>IDENT / FREQ / AIRW</th>
          <th>FL / ISA</th>
          <th>GMORA / CAT</th>
          <th>W/C / WC</th>
          <th>TAS / GS</th>
          <th>MT / MH</th>
          <th>DIST / ACC</th>
          <th>TIME / ACC</th>
          <th>ETO / ATO</th>
          <th>USED / MINREQ</th>
          <th>ACT / REM</th>
        </tr>
      </thead>
      <tbody>
        ${ofp.navRows.map(renderNavRow).join("")}
        <tr><td colspan="11" style="background:#f1f5f9;font-weight:700;">RVSM: ALT DIFF LH ______ FT / SB ______ FT / RH ______ FT</td></tr>
        <tr><td colspan="11" style="background:#e2e8f0;font-weight:700;">Alternate ${esc(ofp.altn1.icao)} DCT</td></tr>
        ${ofp.altnRows
          .map(
            (r) => `<tr>
          <td><b>${esc(r.ident)}</b> ${esc(r.airway)}<br/><span class="sm">${formatCoordDms(r.lat, true)} ${formatCoordDms(r.lon, false)}</span></td>
          <td>${esc(r.fl)}</td>
          <td>34</td>
          <td>${esc(r.windStr)}</td>
          <td>${r.tas}<br/>${r.gs}</td>
          <td>${esc(r.mt)}</td>
          <td>${r.legDist}<br/>${r.accDist}</td>
          <td>${r.legTimeMin}<br/>${esc(r.accTimeStr)}</td>
          <td>____</td>
          <td>${r.fuelUsedDisplay}<br/>${r.minReqDisplay}</td>
          <td>_______</td>
        </tr>`
          )
          .join("")}
      </tbody>
    </table>
    <div style="margin-top:8px;font-size:10px;border-top:1px solid #0f172a;padding-top:4px;">
      <b>Climb:</b> ${ofp.climbSummary.nm} NM in ${ofp.climbSummary.time} hrs · ${ofp.climbSummary.fuelDisplay} ${esc(ofp.weightUnit)}
      &nbsp;&nbsp;&nbsp;
      <b>Descent:</b> ${ofp.descentSummary.nm} NM in ${ofp.descentSummary.time} hrs · ${ofp.descentSummary.fuelDisplay} ${esc(ofp.weightUnit)}
    </div>
    <div style="margin-top:18px;font-size:9px;color:#64748b;">Log Nr.: ${esc(ofp.logNr)} Page 2 — Continued next page...</div>
  </div>`;

  const page3 = `
  <div class="ofp-page">
    ${runHdr(3)}
    <div style="border:1px solid #0f172a;padding:6px;margin-bottom:8px;">
      <div style="font-weight:700;text-align:center;margin-bottom:4px;">DESCENT WINDS (${esc(ofp.dest.icao)})</div>
      <div style="display:flex;justify-content:space-around;font-size:10px;">
        ${ofp.descentWinds.map((d) => `<span><b>${d.fl}</b> ${d.wind}</span>`).join("")}
      </div>
    </div>

    <div style="border:1px solid #0f172a;padding:6px;margin-bottom:10px;">
      <div style="font-weight:700;text-align:center;margin-bottom:4px;">ENROUTE WINDS</div>
      <table class="nav-table">
        <thead>
          <tr>
            <th>IDENT</th>
            <th>FL 260 (W/V · TMP)</th>
            <th>FL 280 (W/V · TMP)</th>
            <th>FL 300 (W/V · TMP)</th>
            <th>FL 320 (W/V · TMP)</th>
            <th>FL 340 (W/V · TMP)</th>
          </tr>
        </thead>
        <tbody>
          ${ofp.enrouteWinds
            .map(
              (row) => `<tr>
            <td><b>${esc(row.ident)}</b></td>
            ${row.cols.map((c) => `<td>${c.wv} &nbsp; ${c.temp}°C</td>`).join("")}
          </tr>`
            )
            .join("")}
        </tbody>
      </table>
    </div>

    <div style="border:1px solid #0f172a;padding:8px;background:#f8fafc;">
      <div style="font-weight:700;margin-bottom:4px;">ICAO ATC FLIGHT PLAN</div>
      <pre style="margin:0;font-size:10.5px;line-height:1.45;">${esc(ofp.fplMessage)}</pre>
    </div>

    <div style="margin-top:14px;display:flex;justify-content:space-between;font-size:10px;font-weight:700;border-top:1px solid #0f172a;padding-top:6px;">
      <span>END OF OPERATIONAL FLIGHT LOG ${esc(ofp.flightNo)}</span>
      <span>DATE: ${esc(ofp.dofStr)} &nbsp; TIME: ${new Date().toISOString().slice(11, 19)}Z</span>
    </div>
  </div>`;

  return `<!DOCTYPE html>
<html dir="ltr" lang="en">
<head>
  <meta charset="utf-8" />
  <title>OFP ${esc(ofp.flightNo)} ${esc(ofp.dep.icao)}-${esc(ofp.dest.icao)}</title>
  <style>
    @page { size: A4 portrait; margin: 10mm; }
    * { box-sizing: border-box; font-family: "Courier New", Courier, monospace; }
    body { margin: 0; color: #0f172a; background: #fff; font-size: 10px; line-height: 1.3; }
    .ofp-page { page-break-after: always; padding: 6px 2px; }
    .ofp-page:last-child { page-break-after: auto; }
    .cols2 { display: grid; grid-template-columns: 1.05fr 0.95fr; gap: 10px; }
    .mono-block { margin: 0; padding: 6px; border: 1px solid #cbd5e1; background: #f8fafc; font-size: 9.8px; line-height: 1.38; white-space: pre; overflow: hidden; }
    .nav-table { width: 100%; border-collapse: collapse; font-size: 9.2px; }
    .nav-table th, .nav-table td { border: 1px solid #94a3b8; padding: 3px 4px; text-align: left; vertical-align: top; }
    .nav-table th { background: #e2e8f0; font-weight: 700; font-size: 8.5px; }
    .sm { font-size: 8.2px; color: #475569; }
  </style>
</head>
<body>
  ${page1}
  ${page2}
  ${page3}
</body>
</html>`;
}

/* ═══ Per-Flight Uploaded Documents Store ═══ */
export function readFlightPlanDocs() {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(LS_FP_DOCS_STORAGE);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function saveFlightPlanDocs(map) {
  const clean = map && typeof map === "object" ? map : {};
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(LS_FP_DOCS_STORAGE, JSON.stringify(clean));
    } catch {}
  }
  appConfigAPI.set(FLIGHT_PLAN_DOCS_KEY, clean).catch(() => {});
  return clean;
}

export async function hydrateFlightPlanDocsFromSheet() {
  try {
    const remote = await appConfigAPI.get(FLIGHT_PLAN_DOCS_KEY).catch(() => null);
    if (remote && typeof remote === "object" && !Array.isArray(remote) && typeof window !== "undefined") {
      window.localStorage.setItem(LS_FP_DOCS_STORAGE, JSON.stringify(remote));
      return remote;
    }
  } catch {}
  return readFlightPlanDocs();
}
