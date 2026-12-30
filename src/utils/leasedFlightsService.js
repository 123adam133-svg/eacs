/* ═══════════════════════════════════════════════════════════
 * LEASED / CHARTER FLIGHTS & TEMPLATES SERVICE
 * Separate data store for Leased/Charter flight templates (Settings)
 * and Leased flight commercial/contract records (linked 1:1 by flightId).
 * Persists via localStorage + AppConfig cloud sync + optional LeasedFlights cache.
 * ═══════════════════════════════════════════════════════════ */
import { appConfigAPI, writeSheetCache, readSheetCache } from "../api";

export const LEASE_TEMPLATES_KEY = "aeroops.leaseTemplates.v1";
export const LEASED_FLIGHTS_KEY = "aeroops.leasedFlights.v1";

export const LEASE_TEMPLATES_EVENT = "aeroops:leaseTemplatesChanged";
export const LEASED_FLIGHTS_EVENT = "aeroops:leasedFlightsChanged";

export const LEASE_TYPES = [
  { key: "ACMI", labelAr: "تأجير شامل (ACMI)", labelEn: "ACMI (Aircraft, Crew, Maint, Ins)" },
  { key: "WET_LEASE", labelAr: "تأجير بالطاقم (Wet Lease)", labelEn: "Wet Lease" },
  { key: "DRY_LEASE", labelAr: "تأجير جاف (Dry Lease)", labelEn: "Dry Lease" },
  { key: "AD_HOC_CHARTER", labelAr: "رحلة مؤجرة خاصة (Charter)", labelEn: "Ad-Hoc Charter" },
  { key: "SUB_CHARTER", labelAr: "تأجير فرعي (Sub-Charter)", labelEn: "Sub-Charter" },
];

export const LEASE_BILLING_MODES = [
  { key: "PER_HOUR", labelAr: "بالساعة (Block Hour)", labelEn: "Per Block Hour" },
  { key: "PER_SECTOR", labelAr: "لكل قطاع / رحلة", labelEn: "Per Sector / Flight" },
  { key: "FLAT_DAY", labelAr: "تعريفة يومية ثابتة", labelEn: "Flat Daily Rate" },
  { key: "NONE", labelAr: "بدون تسعير مالي", labelEn: "No Financial Rate" },
];

export const LEASE_COLOR_THEMES = [
  {
    id: "amber",
    labelAr: "كهرماني / ذهبي",
    labelEn: "Amber / Gold",
    rowClass: "bg-amber-500/[0.08] hover:bg-amber-500/[0.14]",
    avionicsRowClass: "bg-amber-500/[0.12] hover:bg-amber-500/[0.20]",
    textClass: "text-amber-700 dark:text-amber-300",
    softBgClass: "bg-amber-500/15",
    borderClass: "border-amber-500/35",
    dotHex: "#d97706",
  },
  {
    id: "purple",
    labelAr: "بنفسجي",
    labelEn: "Purple",
    rowClass: "bg-purple-500/[0.08] hover:bg-purple-500/[0.14]",
    avionicsRowClass: "bg-purple-500/[0.12] hover:bg-purple-500/[0.20]",
    textClass: "text-purple-700 dark:text-purple-300",
    softBgClass: "bg-purple-500/15",
    borderClass: "border-purple-500/35",
    dotHex: "#9333ea",
  },
  {
    id: "indigo",
    labelAr: "نيلي",
    labelEn: "Indigo",
    rowClass: "bg-indigo-500/[0.08] hover:bg-indigo-500/[0.14]",
    avionicsRowClass: "bg-indigo-500/[0.12] hover:bg-indigo-500/[0.20]",
    textClass: "text-indigo-700 dark:text-indigo-300",
    softBgClass: "bg-indigo-500/15",
    borderClass: "border-indigo-500/35",
    dotHex: "#4f46e5",
  },
  {
    id: "teal",
    labelAr: "تركوازي",
    labelEn: "Teal",
    rowClass: "bg-teal-500/[0.08] hover:bg-teal-500/[0.14]",
    avionicsRowClass: "bg-teal-500/[0.12] hover:bg-teal-500/[0.20]",
    textClass: "text-teal-700 dark:text-teal-300",
    softBgClass: "bg-teal-500/15",
    borderClass: "border-teal-500/35",
    dotHex: "#0d9488",
  },
  {
    id: "rose",
    labelAr: "قرمزي",
    labelEn: "Rose",
    rowClass: "bg-rose-500/[0.08] hover:bg-rose-500/[0.14]",
    avionicsRowClass: "bg-rose-500/[0.12] hover:bg-rose-500/[0.20]",
    textClass: "text-rose-700 dark:text-rose-300",
    softBgClass: "bg-rose-500/15",
    borderClass: "border-rose-500/35",
    dotHex: "#e11d48",
  },
  {
    id: "sky",
    labelAr: "سماوي",
    labelEn: "Sky",
    rowClass: "bg-sky-500/[0.08] hover:bg-sky-500/[0.14]",
    avionicsRowClass: "bg-sky-500/[0.12] hover:bg-sky-500/[0.20]",
    textClass: "text-sky-700 dark:text-sky-300",
    softBgClass: "bg-sky-500/15",
    borderClass: "border-sky-500/35",
    dotHex: "#0284c7",
  },
];

export const getLeaseColorTheme = (colorId) =>
  LEASE_COLOR_THEMES.find((c) => c.id === colorId) || LEASE_COLOR_THEMES[0];

export const getLeaseTypeMeta = (leaseType) =>
  LEASE_TYPES.find((t) => t.key === leaseType) || LEASE_TYPES[0];

export const DEFAULT_LEASE_TEMPLATES = [
  {
    id: "tpl_acmi_std",
    code: "ACMI-01",
    nameAr: "نموذج تأجير شامل ACMI",
    nameEn: "Standard ACMI Lease Model",
    leaseType: "ACMI",
    lesseeName: "",
    lesseeContact: "",
    contractRef: "ACMI-2026",
    billingMode: "PER_HOUR",
    rate: 3200,
    currency: "USD",
    defaultFlightType: "CHARTER",
    defaultAcft: "",
    color: "amber",
    includedServices: "Aircraft, Cockpit & Cabin Crew, Line Maintenance, Insurance",
    notes: "شامل الطاقم والصيانة والتأمين؛ الوقود والمناولة على المستأجر",
    active: true,
    isDefault: true,
  },
  {
    id: "tpl_wet_lease",
    code: "WET-01",
    nameAr: "نموذج تأجير بطاقم Wet Lease",
    nameEn: "Wet Lease Operations Model",
    leaseType: "WET_LEASE",
    lesseeName: "",
    lesseeContact: "",
    contractRef: "WET-2026",
    billingMode: "PER_HOUR",
    rate: 3800,
    currency: "USD",
    defaultFlightType: "CHARTER",
    defaultAcft: "",
    color: "purple",
    includedServices: "Aircraft, Crew, Maintenance, Insurance, Catering",
    notes: "تأجير تشغيلي بالطاقم الكامل حسب ساعات الطيران الفعلية",
    active: true,
    isDefault: true,
  },
  {
    id: "tpl_adhoc_charter",
    code: "CHT-VIP",
    nameAr: "نموذج رحلة مؤجرة خاصة (Charter)",
    nameEn: "Ad-Hoc Charter Flight Model",
    leaseType: "AD_HOC_CHARTER",
    lesseeName: "",
    lesseeContact: "",
    contractRef: "CHT-2026",
    billingMode: "PER_SECTOR",
    rate: 8500,
    currency: "USD",
    defaultFlightType: "CHARTER",
    defaultAcft: "",
    color: "indigo",
    includedServices: "Full Charter Package, Ground Handling & Permits",
    notes: "رحلة مؤجرة لقطاع واحد أو رحلة ذهاب وعودة شاملة التصاريح",
    active: true,
    isDefault: true,
  },
];

/* ═══ Templates CRUD & Hydration ═══ */
export function getLeaseTemplatesSync() {
  if (typeof window === "undefined") return [...DEFAULT_LEASE_TEMPLATES];
  try {
    const raw = localStorage.getItem(LEASE_TEMPLATES_KEY);
    if (!raw) return [...DEFAULT_LEASE_TEMPLATES];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
  } catch (err) {
    console.warn("Failed reading lease templates:", err);
  }
  return [...DEFAULT_LEASE_TEMPLATES];
}

export function getActiveLeaseTemplatesSync() {
  return getLeaseTemplatesSync().filter((t) => t && t.active !== false);
}

export function saveAllLeaseTemplates(templates) {
  const list = Array.isArray(templates) ? templates : [];
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(LEASE_TEMPLATES_KEY, JSON.stringify(list));
    } catch {}
    window.dispatchEvent(new CustomEvent(LEASE_TEMPLATES_EVENT, { detail: list }));
  }
  appConfigAPI.set("lease_templates_v1", list).catch(() => {});
  return list;
}

export function saveLeaseTemplate(tpl) {
  if (!tpl) return null;
  const current = getLeaseTemplatesSync();
  const id = String(tpl.id || `tpl_${Date.now()}`).trim();
  const clean = {
    ...tpl,
    id,
    code: String(tpl.code || id.slice(0, 8)).toUpperCase().trim(),
    nameAr: String(tpl.nameAr || tpl.nameEn || tpl.code || "نموذج تأجير").trim(),
    nameEn: String(tpl.nameEn || tpl.nameAr || tpl.code || "Lease Model").trim(),
    leaseType: String(tpl.leaseType || "ACMI").trim(),
    lesseeName: String(tpl.lesseeName || "").trim(),
    lesseeContact: String(tpl.lesseeContact || "").trim(),
    contractRef: String(tpl.contractRef || "").trim(),
    billingMode: String(tpl.billingMode || "PER_HOUR").trim(),
    rate: Number(tpl.rate) || 0,
    currency: String(tpl.currency || "USD").toUpperCase().trim(),
    defaultFlightType: String(tpl.defaultFlightType || "CHARTER").trim(),
    defaultAcft: String(tpl.defaultAcft || "").trim(),
    color: String(tpl.color || "amber").trim(),
    includedServices: String(tpl.includedServices || "").trim(),
    notes: String(tpl.notes || "").trim(),
    active: tpl.active !== false,
    updatedAt: new Date().toISOString(),
  };

  const idx = current.findIndex((x) => String(x.id) === id);
  const next =
    idx >= 0
      ? current.map((x, i) => (i === idx ? clean : x))
      : [...current, clean];
  saveAllLeaseTemplates(next);
  return clean;
}

export function deleteLeaseTemplate(id) {
  if (!id) return [];
  const current = getLeaseTemplatesSync();
  const next = current.filter((x) => String(x.id) !== String(id));
  saveAllLeaseTemplates(next);
  return next;
}

export function resetLeaseTemplatesToDefault() {
  saveAllLeaseTemplates([...DEFAULT_LEASE_TEMPLATES]);
  return [...DEFAULT_LEASE_TEMPLATES];
}

export async function hydrateLeaseTemplatesFromSheet() {
  if (typeof window === "undefined") return null;
  try {
    const cloud = await appConfigAPI.get("lease_templates_v1");
    if (Array.isArray(cloud) && cloud.length > 0) {
      localStorage.setItem(LEASE_TEMPLATES_KEY, JSON.stringify(cloud));
      window.dispatchEvent(new CustomEvent(LEASE_TEMPLATES_EVENT, { detail: cloud }));
      return cloud;
    }
  } catch {}
  return null;
}

/* ═══ Separate Leased Flights Data Store ═══ */
export function computeSectorBlockMinutes(flight) {
  if (!flight) return 0;
  const calcPair = (s, e) => {
    if (!s || !e) return 0;
    const t1 = new Date(s).getTime();
    const t2 = new Date(e).getTime();
    if (!isNaN(t1) && !isNaN(t2) && t2 > t1) {
      return Math.round((t2 - t1) / 60000);
    }
    return 0;
  };
  let total = calcPair(flight.actual?.std || flight.std, flight.actual?.sta || flight.sta);
  if (Array.isArray(flight.legs)) {
    flight.legs.forEach((leg) => {
      total += calcPair(leg.actual?.std || leg.std, leg.actual?.sta || leg.sta);
    });
  }
  return total;
}

export function computeEstimatedLeaseAmount(record, flight) {
  if (!record) return 0;
  const rate = Number(record.rate) || 0;
  if (rate <= 0 || record.billingMode === "NONE") return 0;
  if (record.billingMode === "PER_SECTOR") {
    const sectors = 1 + (Array.isArray(flight?.legs) ? flight.legs.length : 0);
    return Number((rate * sectors).toFixed(2));
  }
  if (record.billingMode === "FLAT_DAY") {
    return Number(rate.toFixed(2));
  }
  // PER_HOUR
  const mins = Number(record.blockMin) || computeSectorBlockMinutes(flight);
  const hours = mins / 60;
  return Number((rate * hours).toFixed(2));
}

export function getLeasedFlightsSync() {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(LEASED_FLIGHTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
    const cached = readSheetCache("LeasedFlights", []);
    if (Array.isArray(cached)) return cached;
  } catch (err) {
    console.warn("Failed reading leased flights:", err);
  }
  return [];
}

export function saveAllLeasedFlights(records) {
  const list = Array.isArray(records) ? records : [];
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(LEASED_FLIGHTS_KEY, JSON.stringify(list));
    } catch {}
    writeSheetCache("LeasedFlights", list);
    window.dispatchEvent(new CustomEvent(LEASED_FLIGHTS_EVENT, { detail: list }));
  }
  appConfigAPI.set("leased_flights_data_v1", list).catch(() => {});
  return list;
}

export function getLeasedFlightByFlightId(flightId, list = null) {
  if (!flightId) return null;
  const source = Array.isArray(list) ? list : getLeasedFlightsSync();
  return source.find((r) => String(r.flightId) === String(flightId)) || null;
}

export function upsertLeasedFlightRecord(record, flight = null) {
  if (!record || !record.flightId) return null;
  const current = getLeasedFlightsSync();
  const tplList = getLeaseTemplatesSync();
  const tpl = tplList.find((t) => String(t.id) === String(record.templateId)) || null;
  const blockMin =
    record.blockMin !== undefined && Number(record.blockMin) > 0
      ? Number(record.blockMin)
      : computeSectorBlockMinutes(flight);

  const merged = {
    id: String(record.id || `lf_${record.flightId}`),
    flightId: String(record.flightId),
    flightNo: String(record.flightNo || flight?.flightNo || "").toUpperCase().trim(),
    date: String(record.date || (flight?.std ? String(flight.std).slice(0, 10) : "")),
    dep: String(record.dep || flight?.dep || "").toUpperCase().trim(),
    arr: String(record.arr || flight?.arr || "").toUpperCase().trim(),
    acft: String(record.acft || flight?.acft || "").trim(),
    std: String(record.std || flight?.std || ""),
    sta: String(record.sta || flight?.sta || ""),
    status: String(record.status || flight?.status || "SCHEDULED"),
    sectorCount: 1 + (Array.isArray(flight?.legs) ? flight.legs.length : Number(record.sectorCount) ? Number(record.sectorCount) - 1 : 0),
    templateId: String(record.templateId || tpl?.id || ""),
    templateCode: String(record.templateCode || tpl?.code || ""),
    templateName: String(record.templateName || tpl?.nameAr || tpl?.nameEn || ""),
    templateNameEn: String(record.templateNameEn || tpl?.nameEn || tpl?.nameAr || ""),
    leaseType: String(record.leaseType || tpl?.leaseType || "ACMI"),
    lesseeName: String(record.lesseeName ?? tpl?.lesseeName ?? "").trim(),
    lesseeContact: String(record.lesseeContact ?? tpl?.lesseeContact ?? "").trim(),
    contractRef: String(record.contractRef ?? tpl?.contractRef ?? "").trim(),
    billingMode: String(record.billingMode || tpl?.billingMode || "PER_HOUR"),
    rate: record.rate !== undefined && record.rate !== "" ? Number(record.rate) || 0 : Number(tpl?.rate) || 0,
    currency: String(record.currency || tpl?.currency || "USD").toUpperCase().trim(),
    color: String(record.color || tpl?.color || "amber"),
    notes: String(record.notes || "").trim(),
    blockMin,
    updatedAt: new Date().toISOString(),
  };

  merged.estimatedAmount =
    record.manualAmount !== undefined && record.manualAmount !== "" && Number(record.manualAmount) > 0
      ? Number(record.manualAmount)
      : computeEstimatedLeaseAmount(merged, flight);

  const idx = current.findIndex((r) => String(r.flightId) === String(merged.flightId));
  if (idx >= 0) {
    merged.createdAt = current[idx].createdAt || merged.updatedAt;
  } else {
    merged.createdAt = merged.updatedAt;
  }

  const next =
    idx >= 0
      ? current.map((r, i) => (i === idx ? merged : r))
      : [...current, merged];
  saveAllLeasedFlights(next);
  return merged;
}

export function deleteLeasedFlightByFlightId(flightId) {
  if (!flightId) return [];
  const current = getLeasedFlightsSync();
  const next = current.filter((r) => String(r.flightId) !== String(flightId));
  if (next.length !== current.length) {
    saveAllLeasedFlights(next);
  }
  return next;
}

export async function hydrateLeasedFlightsFromSheet() {
  if (typeof window === "undefined") return null;
  try {
    const cloud = await appConfigAPI.get("leased_flights_data_v1");
    if (Array.isArray(cloud)) {
      localStorage.setItem(LEASED_FLIGHTS_KEY, JSON.stringify(cloud));
      writeSheetCache("LeasedFlights", cloud);
      window.dispatchEvent(new CustomEvent(LEASED_FLIGHTS_EVENT, { detail: cloud }));
      return cloud;
    }
  } catch {}
  return null;
}
