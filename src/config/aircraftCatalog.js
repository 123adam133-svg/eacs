/* ═══════════════════════════════════════════════════════════
 * AIRCRAFT MANUFACTURER & MODEL TECHNICAL CATALOG
 * Single source of truth for auto-initializing Flight Plan
 * performance, Weight & Balance (Loadsheet) and RTOW profiles
 * when adding or updating an aircraft in Settings -> Fleet.
 * ═══════════════════════════════════════════════════════════ */
import { AIRCRAFT_FP_PRESETS } from "../utils/flightPlanService";
import { AIRCRAFT_WB_PRESETS } from "../utils/loadsheetService";
import { AIRCRAFT_RTOW_PRESETS } from "../utils/rtowPerformanceService";

export const AIRCRAFT_CATALOG = [
  // ── Embraer ──
  {
    id: "E135LR",
    manufacturer: "Embraer",
    type: "ERJ-135LR",
    icaoCode: "E135",
    maxPax: 37,
    mtowKg: 20000,
    rangeNm: 1750,
    fuelCapacity: "4187 kg",
    cruiseSpeed: "447 kts / M0.78",
    fpPresetKey: "E145",
    wbPresetKey: "E145",
    rtowPresetKey: "E145",
    fpOverrides: { icaoType: "E135", fullModel: "EMBRAER ERJ-135LR", cruiseTas: 447, hourlyBurnKg: 1080, climbBurnPerHr: 1750, descentBurnPerHr: 560, defaultFl: 310, maxCeilingFl: 370 },
    wbOverrides: { bew: 11500, mzfw: 16000, mtow: 20000, mlw: 18500, mrw: 20100, maxFuelKg: 4187 },
    rtowOverrides: { tireLimitKg: 20000, brakeEnergyLimitKg: 20000, refToraM: 2050, refTodrSlM: 1880 },
  },
  {
    id: "E145LR",
    manufacturer: "Embraer",
    type: "ERJ-145LR",
    icaoCode: "E145",
    maxPax: 50,
    mtowKg: 22600,
    rangeNm: 1550,
    fuelCapacity: "5187 kg",
    cruiseSpeed: "452 kts / M0.78",
    fpPresetKey: "E145",
    wbPresetKey: "E145",
    rtowPresetKey: "E145",
  },
  {
    id: "E145XR",
    manufacturer: "Embraer",
    type: "ERJ-145XR",
    icaoCode: "E145",
    maxPax: 50,
    mtowKg: 24100,
    rangeNm: 2000,
    fuelCapacity: "5973 kg",
    cruiseSpeed: "458 kts / M0.80",
    fpPresetKey: "E145",
    wbPresetKey: "E145",
    rtowPresetKey: "E145",
    fpOverrides: { fullModel: "EMBRAER ERJ-145XR", cruiseTas: 458, hourlyBurnKg: 1260, defaultFl: 320, maxCeilingFl: 370 },
    wbOverrides: { bew: 13200, mzfw: 18600, mtow: 24100, mlw: 20500, mrw: 24200, maxFuelKg: 5973 },
    rtowOverrides: { tireLimitKg: 24100, brakeEnergyLimitKg: 24100, refToraM: 2350, refTodrSlM: 2120 },
  },
  {
    id: "E170",
    manufacturer: "Embraer",
    type: "E170-100LR",
    icaoCode: "E170",
    maxPax: 76,
    mtowKg: 37200,
    rangeNm: 2100,
    fuelCapacity: "9335 kg",
    cruiseSpeed: "455 kts / M0.78",
    fpPresetKey: "CRJ9",
    wbPresetKey: "CRJ9",
    rtowPresetKey: "CRJ9",
    fpOverrides: { icaoType: "E170", fullModel: "EMBRAER E170-100LR", cruiseTas: 455, hourlyBurnKg: 1520, climbBurnPerHr: 2300, defaultFl: 340, maxCeilingFl: 410 },
    wbOverrides: { bew: 21140, mzfw: 30140, mtow: 37200, mlw: 32800, mrw: 37400, maxFuelKg: 9335 },
    rtowOverrides: { tireLimitKg: 37200, brakeEnergyLimitKg: 37000, refToraM: 2100 },
  },
  {
    id: "E190",
    manufacturer: "Embraer",
    type: "E190-100LR",
    icaoCode: "E190",
    maxPax: 100,
    mtowKg: 51800,
    rangeNm: 2450,
    fuelCapacity: "12971 kg",
    cruiseSpeed: "460 kts / M0.80",
    fpPresetKey: "CRJ9",
    wbPresetKey: "CRJ9",
    rtowPresetKey: "CRJ9",
    fpOverrides: { icaoType: "E190", fullModel: "EMBRAER E190-100LR", cruiseTas: 460, hourlyBurnKg: 1850, climbBurnPerHr: 2750, descentBurnPerHr: 780, taxiBurnPerMin: 10.0, defaultFl: 360, maxCeilingFl: 410 },
    wbOverrides: { bew: 28080, mzfw: 40900, mtow: 51800, mlw: 44000, mrw: 52000, maxFuelKg: 12971 },
    rtowOverrides: { tireLimitKg: 51800, brakeEnergyLimitKg: 51500, refToraM: 2250, refTodrSlM: 2050 },
  },

  // ── Bombardier ──
  {
    id: "CRJ200",
    manufacturer: "Bombardier",
    type: "CRJ-200LR",
    icaoCode: "CRJ2",
    maxPax: 50,
    mtowKg: 24040,
    rangeNm: 1700,
    fuelCapacity: "6489 kg",
    cruiseSpeed: "447 kts / M0.78",
    fpPresetKey: "CRJ9",
    wbPresetKey: "E145",
    rtowPresetKey: "E145",
    fpOverrides: { icaoType: "CRJ2", fullModel: "BOMBARDIER CRJ-200LR", cruiseTas: 447, hourlyBurnKg: 1210, climbBurnPerHr: 1850, defaultFl: 330, maxCeilingFl: 410 },
    wbOverrides: { bew: 13835, mzfw: 19958, mtow: 24040, mlw: 21319, mrw: 24154, maxFuelKg: 6489 },
    rtowOverrides: { tireLimitKg: 24040, brakeEnergyLimitKg: 24000, refToraM: 2200 },
  },
  {
    id: "CRJ700",
    manufacturer: "Bombardier",
    type: "CRJ-700ER",
    icaoCode: "CRJ7",
    maxPax: 70,
    mtowKg: 34019,
    rangeNm: 1730,
    fuelCapacity: "8888 kg",
    cruiseSpeed: "448 kts / M0.78",
    fpPresetKey: "CRJ9",
    wbPresetKey: "CRJ9",
    rtowPresetKey: "CRJ9",
    fpOverrides: { icaoType: "CRJ7", fullModel: "BOMBARDIER CRJ-700ER", cruiseTas: 448, hourlyBurnKg: 1380, defaultFl: 340, maxCeilingFl: 410 },
    wbOverrides: { bew: 20069, mzfw: 28259, mtow: 34019, mlw: 30390, mrw: 34133, maxFuelKg: 8888 },
    rtowOverrides: { tireLimitKg: 34019, brakeEnergyLimitKg: 33800, refToraM: 2080 },
  },
  {
    id: "CRJ900",
    manufacturer: "Bombardier",
    type: "CRJ-900",
    icaoCode: "CRJ9",
    maxPax: 90,
    mtowKg: 38329,
    rangeNm: 1550,
    fuelCapacity: "8888 kg",
    cruiseSpeed: "448 kts / M0.78",
    fpPresetKey: "CRJ9",
    wbPresetKey: "CRJ9",
    rtowPresetKey: "CRJ9",
  },
  {
    id: "CL604",
    manufacturer: "Bombardier",
    type: "Challenger 604",
    icaoCode: "CL60",
    maxPax: 12,
    mtowKg: 21863,
    rangeNm: 4000,
    fuelCapacity: "9072 kg",
    cruiseSpeed: "460 kts / M0.80",
    fpPresetKey: "CL60",
    wbPresetKey: "CL60",
    rtowPresetKey: "CL60",
    fpOverrides: { fullModel: "BOMBARDIER CHALLENGER 604" },
  },
  {
    id: "CL605",
    manufacturer: "Bombardier",
    type: "Challenger 605",
    icaoCode: "CL60",
    maxPax: 12,
    mtowKg: 21863,
    rangeNm: 4045,
    fuelCapacity: "9072 kg",
    cruiseSpeed: "460 kts / M0.80",
    fpPresetKey: "CL60",
    wbPresetKey: "CL60",
    rtowPresetKey: "CL60",
  },
  {
    id: "GLEX6000",
    manufacturer: "Bombardier",
    type: "Global 6000",
    icaoCode: "GLEX",
    maxPax: 14,
    mtowKg: 45132,
    rangeNm: 6000,
    fuelCapacity: "20434 kg",
    cruiseSpeed: "488 kts / M0.85",
    fpPresetKey: "G550",
    wbPresetKey: "CL60",
    rtowPresetKey: "CL60",
    fpOverrides: { icaoType: "GLEX", fullModel: "BOMBARDIER GLOBAL 6000", cruiseTas: 488, hourlyBurnKg: 1750, maxCeilingFl: 510 },
    wbOverrides: { bew: 23678, mzfw: 26308, mtow: 45132, mlw: 35652, mrw: 45246, maxFuelKg: 20434 },
    rtowOverrides: { tireLimitKg: 45132, brakeEnergyLimitKg: 45000, refToraM: 2150 },
  },

  // ── Boeing ──
  {
    id: "B733",
    manufacturer: "Boeing",
    type: "737-300",
    icaoCode: "B733",
    maxPax: 149,
    mtowKg: 62820,
    rangeNm: 2255,
    fuelCapacity: "16080 kg",
    cruiseSpeed: "435 kts / M0.74",
    fpPresetKey: "B738",
    wbPresetKey: "B738",
    rtowPresetKey: "B738",
    fpOverrides: { icaoType: "B733", fullModel: "BOEING 737-300", cruiseTas: 435, hourlyBurnKg: 2250, defaultFl: 330, maxCeilingFl: 370 },
    wbOverrides: { bew: 32800, mzfw: 49710, mtow: 62820, mlw: 51710, mrw: 63050, maxFuelKg: 16080 },
    rtowOverrides: { tireLimitKg: 62820, brakeEnergyLimitKg: 62500, refToraM: 2300 },
  },
  {
    id: "B735",
    manufacturer: "Boeing",
    type: "737-500",
    icaoCode: "B735",
    maxPax: 132,
    mtowKg: 60550,
    rangeNm: 2375,
    fuelCapacity: "16080 kg",
    cruiseSpeed: "435 kts / M0.74",
    fpPresetKey: "B738",
    wbPresetKey: "B738",
    rtowPresetKey: "B738",
    fpOverrides: { icaoType: "B735", fullModel: "BOEING 737-500", cruiseTas: 435, hourlyBurnKg: 2150, defaultFl: 330, maxCeilingFl: 370 },
    wbOverrides: { bew: 31310, mzfw: 46720, mtow: 60550, mlw: 49895, mrw: 60780, maxFuelKg: 16080 },
    rtowOverrides: { tireLimitKg: 60550, brakeEnergyLimitKg: 60000, refToraM: 2250 },
  },
  {
    id: "B737",
    manufacturer: "Boeing",
    type: "737-700",
    icaoCode: "B737",
    maxPax: 149,
    mtowKg: 70080,
    rangeNm: 3010,
    fuelCapacity: "20894 kg",
    cruiseSpeed: "450 kts / M0.78",
    fpPresetKey: "B738",
    wbPresetKey: "B738",
    rtowPresetKey: "B738",
    fpOverrides: { icaoType: "B737", fullModel: "BOEING 737-700", cruiseTas: 450, hourlyBurnKg: 2280, defaultFl: 360, maxCeilingFl: 410 },
    wbOverrides: { bew: 38147, mzfw: 55202, mtow: 70080, mlw: 58604, mrw: 70307, maxFuelKg: 20894 },
    rtowOverrides: { tireLimitKg: 70080, brakeEnergyLimitKg: 69500, refToraM: 2200 },
  },
  {
    id: "B738",
    manufacturer: "Boeing",
    type: "737-800",
    icaoCode: "B738",
    maxPax: 189,
    mtowKg: 79016,
    rangeNm: 2935,
    fuelCapacity: "20894 kg",
    cruiseSpeed: "455 kts / M0.79",
    fpPresetKey: "B738",
    wbPresetKey: "B738",
    rtowPresetKey: "B738",
  },
  {
    id: "B38M",
    manufacturer: "Boeing",
    type: "737 MAX 8",
    icaoCode: "B38M",
    maxPax: 189,
    mtowKg: 82190,
    rangeNm: 3550,
    fuelCapacity: "20730 kg",
    cruiseSpeed: "453 kts / M0.79",
    fpPresetKey: "B738",
    wbPresetKey: "B738",
    rtowPresetKey: "B738",
    fpOverrides: { icaoType: "B38M", fullModel: "BOEING 737 MAX 8", hourlyBurnKg: 2100, defaultFl: 370, maxCeilingFl: 410 },
    wbOverrides: { bew: 45070, mzfw: 65952, mtow: 82190, mlw: 69308, mrw: 82417, maxFuelKg: 20730 },
    rtowOverrides: { tireLimitKg: 82190, brakeEnergyLimitKg: 81500, refToraM: 2450 },
  },

  // ── Airbus ──
  {
    id: "A319",
    manufacturer: "Airbus",
    type: "A319-100",
    icaoCode: "A319",
    maxPax: 156,
    mtowKg: 75500,
    rangeNm: 3750,
    fuelCapacity: "19000 kg",
    cruiseSpeed: "447 kts / M0.78",
    fpPresetKey: "A320",
    wbPresetKey: "A320",
    rtowPresetKey: "A320",
    fpOverrides: { icaoType: "A319", fullModel: "AIRBUS A319-100", hourlyBurnKg: 2180, defaultFl: 360, maxCeilingFl: 390 },
    wbOverrides: { bew: 40800, mzfw: 58500, mtow: 75500, mlw: 62500, mrw: 75900, maxFuelKg: 19000 },
    rtowOverrides: { tireLimitKg: 75500, brakeEnergyLimitKg: 75000, refToraM: 2160 },
  },
  {
    id: "A320",
    manufacturer: "Airbus",
    type: "A320-200",
    icaoCode: "A320",
    maxPax: 180,
    mtowKg: 78000,
    rangeNm: 3300,
    fuelCapacity: "19000 kg",
    cruiseSpeed: "450 kts / M0.78",
    fpPresetKey: "A320",
    wbPresetKey: "A320",
    rtowPresetKey: "A320",
  },
  {
    id: "A20N",
    manufacturer: "Airbus",
    type: "A320neo",
    icaoCode: "A20N",
    maxPax: 186,
    mtowKg: 79000,
    rangeNm: 3400,
    fuelCapacity: "19000 kg",
    cruiseSpeed: "450 kts / M0.78",
    fpPresetKey: "A320",
    wbPresetKey: "A320",
    rtowPresetKey: "A320",
    fpOverrides: { icaoType: "A20N", fullModel: "AIRBUS A320NEO", hourlyBurnKg: 2020, defaultFl: 370, maxCeilingFl: 398 },
    wbOverrides: { bew: 44300, mzfw: 64300, mtow: 79000, mlw: 67400, mrw: 79400, maxFuelKg: 19000 },
    rtowOverrides: { tireLimitKg: 79000, brakeEnergyLimitKg: 78500, refToraM: 2250 },
  },
  {
    id: "A321",
    manufacturer: "Airbus",
    type: "A321-200",
    icaoCode: "A321",
    maxPax: 220,
    mtowKg: 93500,
    rangeNm: 3200,
    fuelCapacity: "23800 kg",
    cruiseSpeed: "450 kts / M0.78",
    fpPresetKey: "A320",
    wbPresetKey: "A320",
    rtowPresetKey: "A320",
    fpOverrides: { icaoType: "A321", fullModel: "AIRBUS A321-200", hourlyBurnKg: 2720, climbBurnPerHr: 3950, defaultFl: 350, maxCeilingFl: 390 },
    wbOverrides: { bew: 48500, mzfw: 73800, mtow: 93500, mlw: 77800, mrw: 93900, maxFuelKg: 23800 },
    rtowOverrides: { tireLimitKg: 93500, brakeEnergyLimitKg: 92800, refToraM: 2600 },
  },

  // ── ATR ──
  {
    id: "AT45",
    manufacturer: "ATR",
    type: "ATR 42-500",
    icaoCode: "AT45",
    maxPax: 48,
    mtowKg: 18600,
    rangeNm: 800,
    fuelCapacity: "4500 kg",
    cruiseSpeed: "295 kts",
    fpPresetKey: "AT72",
    wbPresetKey: "GENERIC",
    rtowPresetKey: "GENERIC",
    fpOverrides: { icaoType: "AT45", fullModel: "ATR 42-500", cruiseTas: 295, hourlyBurnKg: 580, defaultFl: 200, maxCeilingFl: 250 },
    wbOverrides: { bew: 11250, mzfw: 16700, mtow: 18600, mlw: 18300, mrw: 18770, maxFuelKg: 4500 },
    rtowOverrides: { tireLimitKg: 18600, brakeEnergyLimitKg: 18600, refToraM: 1200, refTodrSlM: 1150, refLdrSlM: 960, v1BaseKt: 108, vrBaseKt: 112, v2BaseKt: 118, vrefBaseKt: 104 },
  },
  {
    id: "AT72",
    manufacturer: "ATR",
    type: "ATR 72-500",
    icaoCode: "AT72",
    maxPax: 72,
    mtowKg: 22800,
    rangeNm: 825,
    fuelCapacity: "5000 kg",
    cruiseSpeed: "280 kts",
    fpPresetKey: "AT72",
    wbPresetKey: "GENERIC",
    rtowPresetKey: "GENERIC",
    wbOverrides: { bew: 12950, mzfw: 20500, mtow: 22800, mlw: 22350, mrw: 22970, maxFuelKg: 5000 },
    rtowOverrides: { tireLimitKg: 22800, brakeEnergyLimitKg: 22800, refToraM: 1360, refTodrSlM: 1290, refLdrSlM: 1060, v1BaseKt: 112, vrBaseKt: 116, v2BaseKt: 122, vrefBaseKt: 108 },
  },
  {
    id: "AT76",
    manufacturer: "ATR",
    type: "ATR 72-600",
    icaoCode: "AT76",
    maxPax: 74,
    mtowKg: 23000,
    rangeNm: 825,
    fuelCapacity: "5000 kg",
    cruiseSpeed: "275 kts",
    fpPresetKey: "AT72",
    wbPresetKey: "GENERIC",
    rtowPresetKey: "GENERIC",
    fpOverrides: { icaoType: "AT76", fullModel: "ATR 72-600", cruiseTas: 275, hourlyBurnKg: 660, defaultFl: 200, maxCeilingFl: 250 },
    wbOverrides: { bew: 13311, mzfw: 20800, mtow: 23000, mlw: 22350, mrw: 23170, maxFuelKg: 5000 },
    rtowOverrides: { tireLimitKg: 23000, brakeEnergyLimitKg: 23000, refToraM: 1380, refTodrSlM: 1310, refLdrSlM: 1080, v1BaseKt: 113, vrBaseKt: 117, v2BaseKt: 123, vrefBaseKt: 109 },
  },

  // ── Gulfstream ──
  {
    id: "G450",
    manufacturer: "Gulfstream",
    type: "G450",
    icaoCode: "GLF4",
    maxPax: 14,
    mtowKg: 33838,
    rangeNm: 4350,
    fuelCapacity: "13381 kg",
    cruiseSpeed: "476 kts / M0.80",
    fpPresetKey: "G550",
    wbPresetKey: "CL60",
    rtowPresetKey: "CL60",
    fpOverrides: { icaoType: "GLF4", fullModel: "GULFSTREAM G450", cruiseTas: 476, hourlyBurnKg: 1480, maxCeilingFl: 450 },
    wbOverrides: { bew: 19505, mzfw: 22226, mtow: 33838, mlw: 29937, mrw: 34019, maxFuelKg: 13381 },
    rtowOverrides: { tireLimitKg: 33838, brakeEnergyLimitKg: 33838, refToraM: 1850 },
  },
  {
    id: "G550",
    manufacturer: "Gulfstream",
    type: "G550",
    icaoCode: "GLF5",
    maxPax: 16,
    mtowKg: 41277,
    rangeNm: 6750,
    fuelCapacity: "18733 kg",
    cruiseSpeed: "488 kts / M0.85",
    fpPresetKey: "G550",
    wbPresetKey: "CL60",
    rtowPresetKey: "CL60",
    wbOverrides: { bew: 21909, mzfw: 24721, mtow: 41277, mlw: 34156, mrw: 41459, maxFuelKg: 18733 },
    rtowOverrides: { tireLimitKg: 41277, brakeEnergyLimitKg: 41277, refToraM: 1920 },
  },
  {
    id: "G650",
    manufacturer: "Gulfstream",
    type: "G650",
    icaoCode: "GLF6",
    maxPax: 16,
    mtowKg: 45178,
    rangeNm: 7000,
    fuelCapacity: "20049 kg",
    cruiseSpeed: "516 kts / M0.90",
    fpPresetKey: "G550",
    wbPresetKey: "CL60",
    rtowPresetKey: "CL60",
    fpOverrides: { icaoType: "GLF6", fullModel: "GULFSTREAM G650", cruiseTas: 516, cruiseSpeedLabel: "M0.90", hourlyBurnKg: 1820, maxCeilingFl: 510 },
    wbOverrides: { bew: 24494, mzfw: 27442, mtow: 45178, mlw: 37875, mrw: 45359, maxFuelKg: 20049 },
    rtowOverrides: { tireLimitKg: 45178, brakeEnergyLimitKg: 45178, refToraM: 1980 },
  },

  // ── Dassault ──
  {
    id: "F900",
    manufacturer: "Dassault",
    type: "Falcon 900EX",
    icaoCode: "F900",
    maxPax: 12,
    mtowKg: 21909,
    rangeNm: 4500,
    fuelCapacity: "9525 kg",
    cruiseSpeed: "465 kts / M0.80",
    fpPresetKey: "CL60",
    wbPresetKey: "CL60",
    rtowPresetKey: "CL60",
    fpOverrides: { icaoType: "F900", fullModel: "DASSAULT FALCON 900EX", cruiseTas: 465, hourlyBurnKg: 1120, defaultFl: 390, maxCeilingFl: 510 },
    wbOverrides: { bew: 11113, mzfw: 14500, mtow: 21909, mlw: 19050, mrw: 22000, maxFuelKg: 9525 },
    rtowOverrides: { tireLimitKg: 21909, brakeEnergyLimitKg: 21909, refToraM: 1700 },
  },
  {
    id: "F2TH",
    manufacturer: "Dassault",
    type: "Falcon 2000LX",
    icaoCode: "F2TH",
    maxPax: 10,
    mtowKg: 19414,
    rangeNm: 4000,
    fuelCapacity: "7557 kg",
    cruiseSpeed: "460 kts / M0.80",
    fpPresetKey: "CL60",
    wbPresetKey: "CL60",
    rtowPresetKey: "CL60",
    fpOverrides: { icaoType: "F2TH", fullModel: "DASSAULT FALCON 2000LX", cruiseTas: 460, hourlyBurnKg: 940, defaultFl: 390, maxCeilingFl: 470 },
    wbOverrides: { bew: 10300, mzfw: 13600, mtow: 19414, mlw: 17826, mrw: 19504, maxFuelKg: 7557 },
    rtowOverrides: { tireLimitKg: 19414, brakeEnergyLimitKg: 19414, refToraM: 1650 },
  },

  // ── Cessna ──
  {
    id: "C56X",
    manufacturer: "Cessna",
    type: "Citation XLS+",
    icaoCode: "C56X",
    maxPax: 9,
    mtowKg: 9163,
    rangeNm: 2100,
    fuelCapacity: "3057 kg",
    cruiseSpeed: "441 kts / M0.75",
    fpPresetKey: "CL60",
    wbPresetKey: "CL60",
    rtowPresetKey: "CL60",
    fpOverrides: { icaoType: "C56X", fullModel: "CESSNA CITATION XLS+", cruiseTas: 441, hourlyBurnKg: 590, climbBurnPerHr: 920, descentBurnPerHr: 320, taxiBurnPerMin: 3.5, defaultFl: 370, maxCeilingFl: 450 },
    wbOverrides: { bew: 5806, mzfw: 6849, mtow: 9163, mlw: 8482, mrw: 9208, maxFuelKg: 3057 },
    rtowOverrides: { tireLimitKg: 9163, brakeEnergyLimitKg: 9163, refToraM: 1150, refTodrSlM: 1080, refLdrSlM: 960, v1BaseKt: 106, vrBaseKt: 110, v2BaseKt: 118, vrefBaseKt: 102 },
  },
  {
    id: "C680",
    manufacturer: "Cessna",
    type: "Citation Sovereign",
    icaoCode: "C680",
    maxPax: 12,
    mtowKg: 13744,
    rangeNm: 3200,
    fuelCapacity: "5166 kg",
    cruiseSpeed: "458 kts / M0.78",
    fpPresetKey: "CL60",
    wbPresetKey: "CL60",
    rtowPresetKey: "CL60",
    fpOverrides: { icaoType: "C680", fullModel: "CESSNA CITATION SOVEREIGN", cruiseTas: 458, hourlyBurnKg: 760, climbBurnPerHr: 1200, defaultFl: 390, maxCeilingFl: 470 },
    wbOverrides: { bew: 8029, mzfw: 9435, mtow: 13744, mlw: 12292, mrw: 13835, maxFuelKg: 5166 },
    rtowOverrides: { tireLimitKg: 13744, brakeEnergyLimitKg: 13744, refToraM: 1250 },
  },

  // ── De Havilland ──
  {
    id: "DH8D",
    manufacturer: "De Havilland",
    type: "Dash 8-400 (Q400)",
    icaoCode: "DH8D",
    maxPax: 78,
    mtowKg: 29574,
    rangeNm: 1100,
    fuelCapacity: "5318 kg",
    cruiseSpeed: "360 kts",
    fpPresetKey: "AT72",
    wbPresetKey: "GENERIC",
    rtowPresetKey: "GENERIC",
    fpOverrides: { icaoType: "DH8D", fullModel: "DE HAVILLAND DASH 8-400", cruiseTas: 360, cruiseSpeedLabel: "360KT", hourlyBurnKg: 1050, climbBurnPerHr: 1450, descentBurnPerHr: 520, defaultFl: 220, maxCeilingFl: 250 },
    wbOverrides: { bew: 17185, mzfw: 25855, mtow: 29574, mlw: 28009, mrw: 29665, maxFuelKg: 5318 },
    rtowOverrides: { tireLimitKg: 29574, brakeEnergyLimitKg: 29574, refToraM: 1450, refTodrSlM: 1400, refLdrSlM: 1280, v1BaseKt: 120, vrBaseKt: 124, v2BaseKt: 130, vrefBaseKt: 116 },
  },
];

export const AIRCRAFT_MANUFACTURERS = Array.from(
  new Set(AIRCRAFT_CATALOG.map((m) => m.manufacturer))
);

export function getModelsByManufacturer(manufacturer) {
  const m = String(manufacturer || "").trim().toLowerCase();
  if (!m) return AIRCRAFT_CATALOG;
  return AIRCRAFT_CATALOG.filter((item) => item.manufacturer.toLowerCase() === m);
}

export function findCatalogModel(idOrType, manufacturer = "") {
  const needle = String(idOrType || "").trim().toLowerCase();
  if (!needle) return null;
  const byId = AIRCRAFT_CATALOG.find((x) => x.id.toLowerCase() === needle);
  if (byId) return byId;
  const mLow = String(manufacturer || "").trim().toLowerCase();
  return (
    AIRCRAFT_CATALOG.find(
      (x) =>
        (!mLow || x.manufacturer.toLowerCase() === mLow) &&
        (x.type.toLowerCase() === needle || x.icaoCode.toLowerCase() === needle)
    ) || null
  );
}

/**
 * Generates initialized Flight Plan, Weight & Balance (Loadsheet) and RTOW
 * technical configurations for a given catalog entry and tail registration.
 */
export function buildTechnicalProfilesFromCatalog(entry, reg = "") {
  if (!entry) return null;
  const cleanReg = String(reg || "").toUpperCase().trim();
  const fpBase = AIRCRAFT_FP_PRESETS[entry.fpPresetKey] || AIRCRAFT_FP_PRESETS.E145;
  const wbBase = AIRCRAFT_WB_PRESETS[entry.wbPresetKey] || AIRCRAFT_WB_PRESETS.GENERIC;
  const rtowBase = AIRCRAFT_RTOW_PRESETS[entry.rtowPresetKey] || AIRCRAFT_RTOW_PRESETS.GENERIC;
  const nowIso = new Date().toISOString();

  const rtowSpec = {
    ...rtowBase,
    ...(entry.rtowOverrides || {}),
    flapsOptions: Array.isArray(rtowBase.flapsOptions) ? [...rtowBase.flapsOptions] : ["FLAPS 5", "FLAPS 15"],
  };

  const fpProfile = {
    ...fpBase,
    ...(entry.fpOverrides || {}),
    icaoType: entry.icaoCode || fpBase.icaoType,
    fullModel: `${entry.manufacturer} ${entry.type}`.toUpperCase(),
    rtow: rtowSpec,
    catalogModelId: entry.id,
    updatedAt: nowIso,
  };

  // Scale passenger cabin zones cleanly to match the selected model's maxPax
  const totalBasePax = wbBase.zones.reduce((s, z) => s + (Number(z.maxPax) || 0), 0) || 1;
  const targetPax = Number(entry.maxPax) || totalBasePax;
  let assigned = 0;
  const scaledZones = wbBase.zones.map((z, idx) => {
    const isLast = idx === wbBase.zones.length - 1;
    const share = isLast
      ? Math.max(1, targetPax - assigned)
      : Math.max(1, Math.round(((Number(z.maxPax) || 1) / totalBasePax) * targetPax));
    assigned += share;
    return { ...z, maxPax: share };
  });

  const wbOv = entry.wbOverrides || {};
  const wbConfig = {
    ...wbBase,
    ...wbOv,
    reg: cleanReg,
    presetKey: entry.wbPresetKey || wbBase.id,
    zones: scaledZones,
    holds: wbBase.holds.map((h) => ({ ...h })),
    envelope: wbBase.envelope.map((pt) => {
      if (!wbOv.mtow || !wbBase.mtow || wbOv.mtow === wbBase.mtow) return { ...pt };
      const ratio = wbOv.mtow / wbBase.mtow;
      return { ...pt, weight: Math.round(pt.weight * ratio) };
    }),
    catalogModelId: entry.id,
    updatedAt: nowIso,
  };

  return { fpProfile, wbConfig, rtowSpec };
}
