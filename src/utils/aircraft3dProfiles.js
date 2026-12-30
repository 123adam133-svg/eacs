import { AIRCRAFT_CATALOG, findCatalogModel } from "../config/aircraftCatalog";
import { toDisplayImageUrl } from "../api";
import { normalizeReg } from "./fleetCamoSync";
import { normalizeServiceRounds, summarizeServiceFromRounds } from "./groundHandlingSheet";

export const AIRCRAFT_3D_FAMILIES = {
  NARROWBODY_AIRLINER: "NARROWBODY_AIRLINER",
  EJET_TWIN: "EJET_TWIN",
  REGIONAL_T_TAIL: "REGIONAL_T_TAIL",
  BUSINESS_JET: "BUSINESS_JET",
  TURBOPROP_HIGHWING: "TURBOPROP_HIGHWING",
};

const FAMILY_BASE_DIMS = {
  NARROWBODY_AIRLINER: {
    length: 37.5,
    radius: 1.88,
    wingSpan: 35.8,
    wingChord: 4.4,
    wingSweep: 25,
    wingZ: -0.8,
    wingY: 1.35,
    tailHeight: 11.7,
    gearY: 0,
    fuselageBottomY: 1.55,
    noseZ: 18.7,
    tailZ: -17.5,
    l1Door: { x: -1.78, y: 2.85, z: 12.6 },
    aftDoor: { x: -1.75, y: 2.85, z: -11.5 },
    cargoDoor: { x: 1.78, y: 2.05, z: 6.2 },
    aftCargoDoor: { x: 1.78, y: 2.05, z: -7.5 },
    wingFuelPos: { x: 6.8, y: 1.4, z: -0.5 },
    gpuPos: { x: 1.35, y: 1.85, z: 14.8 },
    lavPos: { x: 1.25, y: 1.95, z: -13.2 },
    waterPos: { x: -1.25, y: 1.95, z: -13.2 },
    noseGearZ: 13.8,
    mainGearZ: -1.4,
    mainGearTrack: 3.4,
  },
  EJET_TWIN: {
    length: 33.2,
    radius: 1.52,
    wingSpan: 28.7,
    wingChord: 3.6,
    wingSweep: 23,
    wingZ: -0.5,
    wingY: 1.15,
    tailHeight: 9.8,
    gearY: 0,
    fuselageBottomY: 1.32,
    noseZ: 16.6,
    tailZ: -15.6,
    l1Door: { x: -1.46, y: 2.45, z: 10.8 },
    aftDoor: { x: -1.44, y: 2.45, z: -9.8 },
    cargoDoor: { x: 1.45, y: 1.75, z: 5.4 },
    aftCargoDoor: { x: 1.45, y: 1.75, z: -6.4 },
    wingFuelPos: { x: 5.5, y: 1.2, z: -0.3 },
    gpuPos: { x: 1.15, y: 1.6, z: 13.2 },
    lavPos: { x: 1.05, y: 1.7, z: -11.4 },
    waterPos: { x: -1.05, y: 1.7, z: -11.4 },
    noseGearZ: 12.2,
    mainGearZ: -1.1,
    mainGearTrack: 2.8,
  },
  REGIONAL_T_TAIL: {
    length: 31.8,
    radius: 1.32,
    wingSpan: 23.4,
    wingChord: 3.1,
    wingSweep: 22,
    wingZ: -0.4,
    wingY: 1.05,
    tailHeight: 7.9,
    gearY: 0,
    fuselageBottomY: 1.15,
    noseZ: 15.9,
    tailZ: -14.8,
    l1Door: { x: -1.25, y: 2.15, z: 10.4 },
    aftDoor: { x: -1.22, y: 2.15, z: -7.5 },
    cargoDoor: { x: 1.24, y: 1.62, z: 4.5 },
    aftCargoDoor: { x: 1.24, y: 1.62, z: -7.2 },
    wingFuelPos: { x: 4.7, y: 1.1, z: -0.2 },
    gpuPos: { x: 1.02, y: 1.4, z: 12.5 },
    lavPos: { x: 0.95, y: 1.5, z: -10.4 },
    waterPos: { x: -0.95, y: 1.5, z: -10.4 },
    noseGearZ: 11.6,
    mainGearZ: -0.9,
    mainGearTrack: 2.45,
  },
  BUSINESS_JET: {
    length: 23.5,
    radius: 1.15,
    wingSpan: 21.8,
    wingChord: 2.9,
    wingSweep: 26,
    wingZ: -0.6,
    wingY: 0.95,
    tailHeight: 6.7,
    gearY: 0,
    fuselageBottomY: 1.02,
    noseZ: 11.8,
    tailZ: -10.8,
    l1Door: { x: -1.08, y: 1.88, z: 7.3 },
    aftDoor: { x: -1.06, y: 1.88, z: -5.4 },
    cargoDoor: { x: -1.06, y: 1.72, z: -4.8 },
    aftCargoDoor: { x: 1.06, y: 1.6, z: -4.8 },
    wingFuelPos: { x: 4.2, y: 0.98, z: -0.3 },
    gpuPos: { x: 0.88, y: 1.22, z: 8.9 },
    lavPos: { x: 0.85, y: 1.28, z: -7.6 },
    waterPos: { x: -0.85, y: 1.28, z: -7.6 },
    noseGearZ: 8.4,
    mainGearZ: -0.8,
    mainGearTrack: 2.2,
  },
  TURBOPROP_HIGHWING: {
    length: 27.2,
    radius: 1.38,
    wingSpan: 27.1,
    wingChord: 2.75,
    wingSweep: 4,
    wingZ: 0.6,
    wingY: 3.45,
    tailHeight: 7.7,
    gearY: 0,
    fuselageBottomY: 1.08,
    noseZ: 13.6,
    tailZ: -12.6,
    l1Door: { x: -1.28, y: 2.02, z: -7.8 },
    aftDoor: { x: -1.28, y: 2.02, z: -7.8 },
    cargoDoor: { x: -1.28, y: 2.02, z: 6.8 },
    aftCargoDoor: { x: 1.28, y: 1.8, z: 6.5 },
    wingFuelPos: { x: 5.0, y: 3.15, z: 0.6 },
    gpuPos: { x: 1.08, y: 1.38, z: 10.2 },
    lavPos: { x: 0.98, y: 1.5, z: -9.5 },
    waterPos: { x: -0.98, y: 1.5, z: -9.5 },
    noseGearZ: 9.8,
    mainGearZ: -0.4,
    mainGearTrack: 2.55,
  },
};

function detectFamilyFromCodes(icaoCode, rawType) {
  const code = `${String(icaoCode || "")} ${String(rawType || "")}`.toUpperCase();
  if (/AT4|AT7|ATR|DH8|DHC8|Q400|DASH/.test(code)) {
    return AIRCRAFT_3D_FAMILIES.TURBOPROP_HIGHWING;
  }
  if (/B73|B38|A31|A32|737|319|320|321/.test(code)) {
    return AIRCRAFT_3D_FAMILIES.NARROWBODY_AIRLINER;
  }
  if (/E17|E19|E75|E90|E95|E29/.test(code)) {
    return AIRCRAFT_3D_FAMILIES.EJET_TWIN;
  }
  if (/E13|E14|ERJ|CRJ/.test(code)) {
    return AIRCRAFT_3D_FAMILIES.REGIONAL_T_TAIL;
  }
  if (/CL6|CHALLENGER|GLEX|GLOBAL|GLF|G45|G55|G65|F900|F2TH|FALCON|C56|C68|CITATION|BIZ|JET/.test(code)) {
    return AIRCRAFT_3D_FAMILIES.BUSINESS_JET;
  }
  return AIRCRAFT_3D_FAMILIES.REGIONAL_T_TAIL;
}

function getScaleFactorForModel(icao, family) {
  const c = String(icao || "").toUpperCase();
  if (family === AIRCRAFT_3D_FAMILIES.NARROWBODY_AIRLINER) {
    if (c === "A321") return 1.12;
    if (c === "B735" || c === "B733" || c === "A319") return 0.9;
    return 1.0;
  }
  if (family === AIRCRAFT_3D_FAMILIES.REGIONAL_T_TAIL) {
    if (c === "CRJ9") return 1.12;
    if (c === "CRJ7") return 1.0;
    if (c === "E135" || c === "CRJ2") return 0.86;
    return 0.94;
  }
  if (family === AIRCRAFT_3D_FAMILIES.BUSINESS_JET) {
    if (c === "GLEX" || c === "GLF6" || c === "GLF5") return 1.18;
    if (c === "C56X") return 0.78;
    if (c === "C680") return 0.86;
    return 0.95;
  }
  if (family === AIRCRAFT_3D_FAMILIES.TURBOPROP_HIGHWING) {
    if (c === "AT45") return 0.84;
    if (c === "DH8D") return 1.12;
    return 1.0;
  }
  if (family === AIRCRAFT_3D_FAMILIES.EJET_TWIN) {
    if (c === "E190") return 1.08;
    return 0.92;
  }
  return 1.0;
}

function scaleDimensions(base, k) {
  const sPt = (p) => ({ x: p.x * k, y: p.y * k, z: p.z * k });
  return {
    length: base.length * k,
    radius: base.radius * k,
    wingSpan: base.wingSpan * k,
    wingChord: base.wingChord * k,
    wingSweep: base.wingSweep,
    wingZ: base.wingZ * k,
    wingY: base.wingY * k,
    tailHeight: base.tailHeight * k,
    gearY: 0,
    fuselageBottomY: base.fuselageBottomY * k,
    noseZ: base.noseZ * k,
    tailZ: base.tailZ * k,
    l1Door: sPt(base.l1Door),
    aftDoor: sPt(base.aftDoor),
    cargoDoor: sPt(base.cargoDoor),
    aftCargoDoor: sPt(base.aftCargoDoor),
    wingFuelPos: sPt(base.wingFuelPos),
    gpuPos: sPt(base.gpuPos),
    lavPos: sPt(base.lavPos),
    waterPos: sPt(base.waterPos),
    noseGearZ: base.noseGearZ * k,
    mainGearZ: base.mainGearZ * k,
    mainGearTrack: base.mainGearTrack * k,
    scale: k,
  };
}

export function resolveAircraft3dProfile(record, fleet = [], settings = {}) {
  const flight = record?.flight || {};
  const rawReg = String(record?.reg || flight?.acft || "ACFT").trim().toUpperCase();
  const normReg = normalizeReg(rawReg);

  const fleetItem = Array.isArray(fleet)
    ? fleet.find((f) => normalizeReg(f?.reg) === normReg) ||
      fleet.find((f) => String(f?.reg || "").trim().toUpperCase() === rawReg)
    : null;

  const rawTypeHint =
    fleetItem?.icaoCode ||
    fleetItem?.type ||
    flight?.acftType ||
    flight?.aircraftType ||
    "";

  const catalogMatch =
    findCatalogModel(fleetItem?.catalogModelId || "") ||
    findCatalogModel(fleetItem?.icaoCode || "", fleetItem?.manufacturer || "") ||
    findCatalogModel(fleetItem?.type || "", fleetItem?.manufacturer || "") ||
    findCatalogModel(rawTypeHint) ||
    AIRCRAFT_CATALOG.find(
      (c) =>
        rawTypeHint &&
        (String(rawTypeHint).toUpperCase().includes(c.icaoCode) ||
          c.type.toUpperCase().includes(String(rawTypeHint).toUpperCase()))
    ) ||
    null;

  const icaoCode =
    String(
      fleetItem?.icaoCode ||
        catalogMatch?.icaoCode ||
        flight?.acftType ||
        "E145"
    )
      .trim()
      .toUpperCase();

  const typeLabel =
    [fleetItem?.manufacturer || catalogMatch?.manufacturer, fleetItem?.type || catalogMatch?.type || rawTypeHint || icaoCode]
      .filter(Boolean)
      .join(" ")
      .trim() || icaoCode;

  const family = detectFamilyFromCodes(icaoCode, typeLabel);
  const scaleFactor = getScaleFactorForModel(icaoCode, family);
  const dimensions = scaleDimensions(FAMILY_BASE_DIMS[family], scaleFactor);

  // Determine livery color accent from operator / family
  let accentColor = "#0ea5e9"; // aviation sky blue
  let secondaryColor = "#16325c"; // deep navy
  if (family === AIRCRAFT_3D_FAMILIES.BUSINESS_JET) {
    accentColor = "#c29243"; // champagne gold trim
    secondaryColor = "#1e293b";
  } else if (family === AIRCRAFT_3D_FAMILIES.TURBOPROP_HIGHWING) {
    accentColor = "#0284c7";
    secondaryColor = "#0f766e";
  } else if (family === AIRCRAFT_3D_FAMILIES.NARROWBODY_AIRLINER) {
    accentColor = "#0284c7";
    secondaryColor = "#0f172a";
  }

  const rawLogo = settings?.logo || settings?.portalWatermarkLogo || "";
  const companyLogo = rawLogo ? toDisplayImageUrl(rawLogo) || String(rawLogo) : "";
  const companyName = String(
    settings?.companyName ||
      fleetItem?.operatorName ||
      flight?.operator ||
      flight?.airline ||
      ""
  ).trim();

  return {
    family,
    icaoCode,
    isTriEngine: icaoCode === "F900",
    reg: rawReg || "—",
    flightNo: String(record?.flightNo || flight?.flightNo || "FLT").trim().toUpperCase(),
    dep: String(record?.dep || flight?.dep || "---").trim().toUpperCase(),
    arr: String(record?.arr || flight?.arr || "---").trim().toUpperCase(),
    typeLabel,
    companyLogo,
    companyName,
    operatorName: companyName || "AIR OPERATIONS",
    dimensions,
    palette: {
      fuselage: "#f4f7fb",
      belly: "#dce4ef",
      accent: accentColor,
      secondary: secondaryColor,
      wing: "#e4ebf3",
      engineInner: "#1f2937",
      chrome: "#cbd5e1",
    },
  };
}

function clamp01(v) {
  return Math.max(0, Math.min(1, Number(v) || 0));
}

function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / Math.max(0.0001, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function getServiceMapStatus(record, serviceDefs = []) {
  const map = {};
  const svcs = record?.services || record?.flight?.groundServices?.services || {};

  for (const def of serviceDefs) {
    const s = svcs[def.key] || {};
    const rounds = normalizeServiceRounds(s);
    const summary = summarizeServiceFromRounds(rounds, s.status);
    map[def.key] = summary.status || "IDLE";
  }

  // Fueling handled similarly
  const fueling = record?.fueling || record?.flight?.groundServices?.fueling || {};
  const fuelRounds = normalizeServiceRounds(fueling);
  const fuelSummary = summarizeServiceFromRounds(fuelRounds, fueling.status);
  map.fueling = fuelSummary.status || "IDLE";

  return map;
}

export const SIM_PHASES = {
  ARR_APPROACH: "ARR_APPROACH",
  ARR_LANDING: "ARR_LANDING",
  ARR_TAXI: "ARR_TAXI",
  APRON_IDLE: "APRON_IDLE",
  APRON_SERVICES: "APRON_SERVICES",
  DEP_DOOR_CLOSE: "DEP_DOOR_CLOSE",
  DEP_CHOCKS_OFF: "DEP_CHOCKS_OFF",
  DEP_PUSHBACK: "DEP_PUSHBACK",
  DEP_TAXI: "DEP_TAXI",
  DEP_TAKEOFF: "DEP_TAKEOFF",
};

export const PHASE_LABELS = {
  ARR_APPROACH: { ar: "اقتراب للهبوط", en: "Final Approach" },
  ARR_LANDING: { ar: "ملامسة المدرج (Touchdown)", en: "Runway Touchdown" },
  ARR_TAXI: { ar: "التاكسي نحو الموقف", en: "Taxi to Stand" },
  APRON_IDLE: { ar: "على الموقف — بانتظار الخدمات", en: "On Stand — Standby" },
  APRON_SERVICES: { ar: "تنفيذ الخدمات الأرضية", en: "Ground Handling Active" },
  DEP_DOOR_CLOSE: { ar: "إغلاق الأبواب وسحب المعدات", en: "Doors Closed · GSE Clear" },
  DEP_CHOCKS_OFF: { ar: "إزالة الصدّادات (Chocks Off)", en: "Chocks Removed" },
  DEP_PUSHBACK: { ar: "الدفع الخلفي (Pushback)", en: "Pushback in Progress" },
  DEP_TAXI: { ar: "التاكسي للإقلاع", en: "Taxi for Takeoff" },
  DEP_TAKEOFF: { ar: "الإقلاع والصعود (Airborne)", en: "Takeoff & Climb" },
};

const ALL_GSE_KEYS = [
  "fueling",
  "cleaning",
  "stairs",
  "crewBus",
  "bagBelt",
  "lavatoryCart",
  "waterCart",
  "towBar",
  "gpu",
];

/**
 * Derives deterministic 3D simulation targets for aircraft kinematics, doors, lights,
 * chocks, and each ground service vehicle.
 *
 * Coordinate system in the 3D airport scene:
 * - Stand center at (0, 0, 0), aircraft nose pointing +Z when parked on apron!
 * - Runway runs parallel along Z at x = -68 (arrival touches down at z = -95 -> +25, takeoff rolls z = -70 -> +160).
 */
export function deriveSimulationState({
  record,
  serviceDefs = [],
  mode = "LIVE", // LIVE | REPLAY_ARRIVAL | REPLAY_TURNAROUND | REPLAY_DEPARTURE | REPLAY_FULL
  progress = 0, // 0..1 for replay modes
  liveCycleT = 0, // continuous looping 0..1 for live moving phases like Pushback/Airborne/Approach
}) {
  const gs = record?.flight?.groundServices || {};
  const mov = record?.movement || gs.movement || {};
  const sheetStatus = String(record?.sheetStatus || gs.sheetStatus || "").toUpperCase();
  const liveSvcStatus = getServiceMapStatus(record, serviceDefs);

  const gse = {};
  for (const k of ALL_GSE_KEYS) {
    gse[k] = { status: "IDLE", dock: 0, active: false };
  }

  let phase = SIM_PHASES.APRON_IDLE;
  let aircraft = {
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    pitch: 0,
    roll: 0,
    gearExtend: 1,
    l1DoorOpen: 0,
    cargoDoorOpen: 0,
    chocksOn: true,
    beaconOn: false,
    navOn: true,
    landingLights: false,
    enginePower: 0.08,
    smokeIntensity: 0,
    towAttached: false,
  };

  if (mode === "LIVE") {
    const hasTouchdown = Boolean(mov.touchdown);
    const hasChocksOn = Boolean(mov.chocksOn || record?.ata);
    const hasDoorClose = Boolean(mov.doorClose);
    const hasChocksOff = Boolean(mov.chocksOff);
    const hasPushback = Boolean(mov.pushBack);
    const hasTaxi = Boolean(mov.taxi);
    const hasAirborne = Boolean(mov.airborne || record?.atd);

    const anyActiveOrRequestedOrDone = ALL_GSE_KEYS.some(
      (k) => liveSvcStatus[k] && liveSvcStatus[k] !== "IDLE"
    );

    // Determine exact live phase from entered movement & service records
    if (sheetStatus === "ARR_COMPLETED" || (hasChocksOn && !hasDoorClose) || (hasChocksOn && sheetStatus === "SAVED")) {
      phase = anyActiveOrRequestedOrDone ? SIM_PHASES.APRON_SERVICES : SIM_PHASES.APRON_IDLE;
    } else if (hasAirborne && !hasTouchdown) {
      phase = SIM_PHASES.DEP_TAKEOFF;
    } else if (hasTaxi && !hasTouchdown && !hasAirborne) {
      phase = SIM_PHASES.DEP_TAXI;
    } else if (hasPushback && !hasTouchdown && !hasTaxi) {
      phase = SIM_PHASES.DEP_PUSHBACK;
    } else if (hasChocksOff && !hasTouchdown && !hasPushback) {
      phase = SIM_PHASES.DEP_CHOCKS_OFF;
    } else if (hasDoorClose && !hasTouchdown && !hasChocksOff) {
      phase = SIM_PHASES.DEP_DOOR_CLOSE;
    } else if (hasTouchdown && !hasChocksOn) {
      phase = SIM_PHASES.ARR_LANDING;
    } else if (anyActiveOrRequestedOrDone) {
      phase = SIM_PHASES.APRON_SERVICES;
    } else {
      phase = SIM_PHASES.APRON_IDLE;
    }

    // Apply GSE statuses directly from Flight Services entries.
    // Requested & In-Progress equipment visibly approach/dock simultaneously
    // until Door Close / Chocks Off / Pushback / Taxi / Airborne are entered.
    const isDepartingOrClosed =
      phase === SIM_PHASES.DEP_DOOR_CLOSE ||
      phase === SIM_PHASES.DEP_CHOCKS_OFF ||
      phase === SIM_PHASES.DEP_PUSHBACK ||
      phase === SIM_PHASES.DEP_TAXI ||
      phase === SIM_PHASES.DEP_TAKEOFF;

    for (const k of ALL_GSE_KEYS) {
      const st = liveSvcStatus[k] || "IDLE";
      let dockVal = 0;
      let active = false;
      if (st === "IN_PROGRESS") {
        dockVal = 1;
        active = true;
      } else if (st === "REQUESTED") {
        // Bring requested equipment close enough to clearly represent on-stand readiness
        dockVal = k === "stairs" || k === "gpu" || k === "cleaning" ? 0.92 : 0.78;
        active = false;
      } else if (st === "COMPLETED" && !isDepartingOrClosed && (k === "stairs" || k === "gpu")) {
        // Keep stairs & GPU connected on stand while aircraft has not closed its doors yet
        dockVal = 1;
        active = false;
      }
      gse[k] = {
        status: st,
        dock: dockVal,
        active,
      };
      if (isDepartingOrClosed && k !== "towBar") {
        gse[k].dock = 0;
        gse[k].active = false;
      }
    }

    // Doors respond directly to stairs/cleaning/crewBus/belt/doorClose
    const cabinServicing =
      gse.stairs.dock > 0.5 ||
      gse.cleaning.dock > 0.5 ||
      gse.crewBus.dock > 0.5;
    const anyOnStandService = ALL_GSE_KEYS.some((k) => gse[k].dock > 0.35);
    const cargoServicing = gse.bagBelt.dock > 0.5;

    if (phase === SIM_PHASES.APRON_IDLE) {
      aircraft.chocksOn = true;
      aircraft.l1DoorOpen = 0.25;
      aircraft.beaconOn = false;
    } else if (phase === SIM_PHASES.APRON_SERVICES) {
      aircraft.chocksOn = true;
      aircraft.l1DoorOpen = cabinServicing || anyOnStandService ? 1 : 0.4;
      aircraft.cargoDoorOpen = cargoServicing ? 1 : 0;
      aircraft.beaconOn = false;
    } else if (phase === SIM_PHASES.DEP_DOOR_CLOSE) {
      aircraft.chocksOn = true;
      aircraft.l1DoorOpen = 0;
      aircraft.cargoDoorOpen = 0;
      aircraft.beaconOn = true;
      aircraft.enginePower = 0.25;
    } else if (phase === SIM_PHASES.DEP_CHOCKS_OFF) {
      aircraft.chocksOn = false;
      aircraft.l1DoorOpen = 0;
      aircraft.cargoDoorOpen = 0;
      aircraft.beaconOn = true;
      aircraft.enginePower = 0.3;
      aircraft.towAttached = true;
      gse.towBar = { status: liveSvcStatus.towBar !== "IDLE" ? liveSvcStatus.towBar : "IN_PROGRESS", dock: 1, active: true };
    } else if (phase === SIM_PHASES.DEP_PUSHBACK) {
      const t = smoothstep(0, 0.85, liveCycleT);
      aircraft.chocksOn = false;
      aircraft.beaconOn = true;
      aircraft.enginePower = 0.4;
      aircraft.towAttached = true;
      aircraft.z = -t * 28;
      aircraft.x = -Math.pow(t, 1.6) * 18;
      aircraft.yaw = t * 1.15;
      gse.towBar = { status: "IN_PROGRESS", dock: 1, active: true };
    } else if (phase === SIM_PHASES.DEP_TAXI) {
      const t = liveCycleT;
      aircraft.chocksOn = false;
      aircraft.beaconOn = true;
      aircraft.landingLights = true;
      aircraft.enginePower = 0.58;
      aircraft.x = -18 - t * 48;
      aircraft.z = -28 - t * 32;
      aircraft.yaw = 0.85 * (1 - t);
    } else if (phase === SIM_PHASES.DEP_TAKEOFF) {
      const t = liveCycleT;
      aircraft.chocksOn = false;
      aircraft.beaconOn = true;
      aircraft.landingLights = true;
      aircraft.enginePower = 1.0;
      if (t < 0.42) {
        const r = t / 0.42;
        aircraft.x = -68;
        aircraft.z = -72 + r * 85;
        aircraft.pitch = 0;
        aircraft.y = 0;
        aircraft.gearExtend = 1;
      } else {
        const c = (t - 0.42) / 0.58;
        aircraft.x = -68;
        aircraft.z = 13 + c * 155;
        aircraft.y = Math.pow(c, 1.35) * 42;
        aircraft.pitch = -0.22 * smoothstep(0, 0.25, c); // nose up
        aircraft.gearExtend = 1 - smoothstep(0.18, 0.5, c);
      }
    } else if (phase === SIM_PHASES.ARR_LANDING) {
      const t = liveCycleT;
      aircraft.chocksOn = false;
      aircraft.beaconOn = true;
      aircraft.landingLights = true;
      aircraft.enginePower = 0.65;
      if (t < 0.45) {
        const a = t / 0.45;
        aircraft.x = -68;
        aircraft.z = -170 + a * 110;
        aircraft.y = Math.pow(1 - a, 1.35) * 32;
        aircraft.pitch = -0.09 * (1 - a);
        aircraft.smokeIntensity = a > 0.88 ? 1 : 0;
      } else if (t < 0.75) {
        const r = (t - 0.45) / 0.3;
        aircraft.x = -68;
        aircraft.z = -60 + r * 65;
        aircraft.y = 0;
        aircraft.pitch = 0;
        aircraft.smokeIntensity = r < 0.22 ? 1 - r / 0.22 : 0;
      } else {
        const tx = (t - 0.75) / 0.25;
        aircraft.x = -68 * (1 - tx);
        aircraft.z = 5 * (1 - tx);
        aircraft.yaw = -Math.PI * 0.42 * Math.sin(tx * Math.PI);
        aircraft.y = 0;
      }
    }

    return { phase, aircraft, gse, liveSvcStatus };
  }

  // ── Replay Modes ──
  const p = clamp01(progress);

  if (mode === "REPLAY_ARRIVAL") {
    if (p < 0.28) {
      phase = SIM_PHASES.ARR_APPROACH;
      const a = p / 0.28;
      aircraft.x = -68;
      aircraft.z = -175 + a * 105;
      aircraft.y = (1 - a) * 36;
      aircraft.pitch = -0.09;
      aircraft.chocksOn = false;
      aircraft.beaconOn = true;
      aircraft.landingLights = true;
      aircraft.enginePower = 0.62;
    } else if (p < 0.5) {
      phase = SIM_PHASES.ARR_LANDING;
      const r = (p - 0.28) / 0.22;
      aircraft.x = -68;
      aircraft.z = -70 + r * 72;
      aircraft.y = 0;
      aircraft.pitch = -0.08 * Math.max(0, 1 - r * 3);
      aircraft.smokeIntensity = r < 0.35 ? Math.sin((r / 0.35) * Math.PI) : 0;
      aircraft.chocksOn = false;
      aircraft.beaconOn = true;
      aircraft.landingLights = true;
      aircraft.enginePower = 0.5;
    } else if (p < 0.72) {
      phase = SIM_PHASES.ARR_TAXI;
      const tx = (p - 0.5) / 0.22;
      const curve = smoothstep(0, 1, tx);
      aircraft.x = -68 * (1 - curve);
      aircraft.z = 2 - Math.sin(curve * Math.PI) * 18;
      aircraft.yaw = -Math.PI * 0.48 * Math.sin(curve * Math.PI);
      aircraft.chocksOn = false;
      aircraft.beaconOn = true;
      aircraft.landingLights = true;
      aircraft.enginePower = 0.32;
    } else {
      phase = SIM_PHASES.APRON_SERVICES;
      const sv = smoothstep(0.72, 0.96, p);
      aircraft.chocksOn = true;
      aircraft.beaconOn = false;
      aircraft.landingLights = false;
      aircraft.enginePower = 0.05;
      aircraft.l1DoorOpen = smoothstep(0.78, 0.9, p);
      aircraft.cargoDoorOpen = smoothstep(0.8, 0.92, p);
      ["gpu", "stairs", "crewBus", "bagBelt", "cleaning", "lavatoryCart", "waterCart", "fueling"].forEach((k, i) => {
        const d = clamp01(sv * 1.4 - i * 0.08);
        gse[k] = { status: d > 0.65 ? "IN_PROGRESS" : d > 0.05 ? "REQUESTED" : "IDLE", dock: d, active: d > 0.65 };
      });
    }
    return { phase, aircraft, gse, liveSvcStatus };
  }

  if (mode === "REPLAY_TURNAROUND") {
    if (p < 0.14) {
      phase = SIM_PHASES.APRON_IDLE;
      aircraft.chocksOn = true;
      aircraft.l1DoorOpen = smoothstep(0.04, 0.14, p) * 0.5;
      gse.gpu = { status: "REQUESTED", dock: smoothstep(0.02, 0.14, p) * 0.5, active: false };
    } else if (p < 0.82) {
      phase = SIM_PHASES.APRON_SERVICES;
      aircraft.chocksOn = true;
      aircraft.l1DoorOpen = 1;
      aircraft.cargoDoorOpen = smoothstep(0.16, 0.28, p);
      const dockPhase = smoothstep(0.14, 0.36, p);
      const departPhase = smoothstep(0.68, 0.82, p);
      const d = dockPhase * (1 - departPhase);
      ["gpu", "stairs", "crewBus", "bagBelt", "fueling", "cleaning", "lavatoryCart", "waterCart"].forEach((k, idx) => {
        const localDock = clamp01(dockPhase * 1.3 - idx * 0.07) * (1 - departPhase);
        const st = departPhase > 0.85 ? "COMPLETED" : localDock > 0.65 ? "IN_PROGRESS" : localDock > 0.05 ? "REQUESTED" : "IDLE";
        gse[k] = { status: st, dock: k === "gpu" ? clamp01(d + 0.15 * (1 - departPhase)) : localDock, active: st === "IN_PROGRESS" };
      });
    } else {
      phase = SIM_PHASES.DEP_DOOR_CLOSE;
      aircraft.chocksOn = true;
      aircraft.l1DoorOpen = 1 - smoothstep(0.82, 0.94, p);
      aircraft.cargoDoorOpen = 1 - smoothstep(0.82, 0.92, p);
      aircraft.beaconOn = p > 0.92;
      ALL_GSE_KEYS.forEach((k) => {
        gse[k] = { status: "COMPLETED", dock: 0, active: false };
      });
    }
    return { phase, aircraft, gse, liveSvcStatus };
  }

  if (mode === "REPLAY_DEPARTURE") {
    if (p < 0.16) {
      phase = SIM_PHASES.DEP_DOOR_CLOSE;
      aircraft.chocksOn = true;
      aircraft.l1DoorOpen = 1 - smoothstep(0, 0.12, p);
      aircraft.cargoDoorOpen = 1 - smoothstep(0, 0.1, p);
      aircraft.beaconOn = p > 0.08;
      gse.gpu = { status: "COMPLETED", dock: Math.max(0, 1 - p / 0.1), active: false };
      gse.stairs = { status: "COMPLETED", dock: Math.max(0, 1 - p / 0.1), active: false };
    } else if (p < 0.28) {
      phase = SIM_PHASES.DEP_CHOCKS_OFF;
      aircraft.chocksOn = false;
      aircraft.beaconOn = true;
      aircraft.enginePower = 0.28;
      const attach = smoothstep(0.16, 0.26, p);
      aircraft.towAttached = attach > 0.6;
      gse.towBar = { status: "IN_PROGRESS", dock: attach, active: true };
    } else if (p < 0.56) {
      phase = SIM_PHASES.DEP_PUSHBACK;
      const pb = smoothstep(0.28, 0.56, p);
      aircraft.chocksOn = false;
      aircraft.beaconOn = true;
      aircraft.enginePower = 0.42;
      aircraft.towAttached = true;
      aircraft.z = -pb * 32;
      aircraft.x = -Math.pow(pb, 1.55) * 20;
      aircraft.yaw = pb * 1.25;
      gse.towBar = { status: "IN_PROGRESS", dock: 1, active: true };
    } else if (p < 0.72) {
      phase = SIM_PHASES.DEP_TAXI;
      const tx = smoothstep(0.56, 0.72, p);
      aircraft.chocksOn = false;
      aircraft.beaconOn = true;
      aircraft.landingLights = true;
      aircraft.enginePower = 0.6;
      aircraft.towAttached = false;
      gse.towBar = { status: "COMPLETED", dock: Math.max(0, 1 - tx * 2.5), active: false };
      aircraft.x = -20 - tx * 48;
      aircraft.z = -32 - tx * 40;
      aircraft.yaw = 1.25 * (1 - tx);
    } else {
      phase = SIM_PHASES.DEP_TAKEOFF;
      const to = smoothstep(0.72, 1.0, p);
      aircraft.chocksOn = false;
      aircraft.beaconOn = true;
      aircraft.landingLights = true;
      aircraft.enginePower = 1.0;
      if (to < 0.45) {
        const r = to / 0.45;
        aircraft.x = -68;
        aircraft.z = -72 + r * 88;
        aircraft.y = 0;
        aircraft.pitch = 0;
      } else {
        const c = (to - 0.45) / 0.55;
        aircraft.x = -68;
        aircraft.z = 16 + c * 155;
        aircraft.y = Math.pow(c, 1.35) * 44;
        aircraft.pitch = -0.22 * smoothstep(0, 0.25, c);
        aircraft.gearExtend = 1 - smoothstep(0.18, 0.52, c);
      }
    }
    return { phase, aircraft, gse, liveSvcStatus };
  }

  // REPLAY_FULL: 0..0.28 Arrival | 0.28..0.68 Ground Services | 0.68..1.0 Pushback & Takeoff
  if (p < 0.28) {
    return deriveSimulationState({
      record,
      serviceDefs,
      mode: "REPLAY_ARRIVAL",
      progress: (p / 0.28) * 0.72,
      liveCycleT,
    });
  }
  if (p < 0.68) {
    return deriveSimulationState({
      record,
      serviceDefs,
      mode: "REPLAY_TURNAROUND",
      progress: (p - 0.28) / 0.4,
      liveCycleT,
    });
  }
  return deriveSimulationState({
    record,
    serviceDefs,
    mode: "REPLAY_DEPARTURE",
    progress: (p - 0.68) / 0.32,
    liveCycleT,
  });
}
