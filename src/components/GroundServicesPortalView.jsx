import React, { useState, useMemo, useEffect, useRef } from "react";
import {
  Wrench,
  Clock,
  User,
  FileText,
  Plane,
  PlaneLanding,
  PlaneTakeoff,
  ShieldCheck,
  Building2,
  Lock,
  RefreshCw,
  Search,
  Check,
  RotateCcw,
  ArrowLeftRight,
  Printer,
  Download,
  Eye,
  X,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Fuel,
  BarChart3,
  Save,
  Plus,
  Trash2,
  Send,
  Copy,
  Navigation,
  Share2,
  Users,
} from "lucide-react";
import { GroundServicesManagerDashboard } from "./GroundServicesManagerDashboard";
import { safeArray, todayISO } from "../utils/helpers";
import { showToast, confirmAction } from "../utils/dialog";
import { notifyGroundServiceEvent } from "../utils/notifications";
import { flightsAPI, groundServicesLogAPI } from "../api";
import {
  getMergedGroundServiceDefs,
  buildEmptyGroundServicesMap,
  normalizeServiceRounds,
  deriveRoundStatus,
  summarizeServiceFromRounds,
  isFlightHandlingCompleted,
  buildGroundHandlingSheetHtml,
  printGroundHandlingSheet,
  downloadGroundHandlingSheetHtml,
} from "../utils/groundHandlingSheet";
import { findAirportDetails } from "../utils/airportDatabase";
import { getUserPermissions } from "../config/permissions";
import { biText, normalizeLangMode, getSystemLangMode } from "../utils/langMode";

const GS_LANG_KEY = "aeroops_gs_lang";
const GS_SYS_LANG_KEY = "aeroops.groundServices.lang";

const EMPTY_FUELING = {
  status: "IDLE",
  requestTime: "",
  startTime: "",
  endTime: "",
  quantity: "",
  rounds: [],
};

const shiftDateIso = (iso, days) => {
  const base = iso && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso : todayISO();
  const d = new Date(base + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

const nowUtcHM = () => new Date().toISOString().slice(11, 16);

const normalizeHMInput = (val) => {
  const clean = String(val || "").replace(/[^\d:]/g, "").trim();
  if (/^\d{4}$/.test(clean)) return `${clean.slice(0, 2)}:${clean.slice(2, 4)}`;
  return clean.slice(0, 5);
};

const EMPTY_MOVEMENT = {
  doorClose: "",
  chocksOff: "",
  pushBack: "",
  taxi: "",
  airborne: "",
  touchdown: "",
  chocksOn: "",
  mvtMessage: "",
  mvtGeneratedAt: "",
};

const hmToTotalMin = (hm) => {
  const clean = normalizeHMInput(hm);
  const m = clean.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
};

const addMinutesToHM = (hm, deltaMin) => {
  const base = hmToTotalMin(hm);
  if (base === null || deltaMin === null || !Number.isFinite(deltaMin)) return "";
  const total = (((base + Math.round(deltaMin)) % 1440) + 1440) % 1440;
  const hh = String(Math.floor(total / 60)).padStart(2, "0");
  const mm = String(total % 60).padStart(2, "0");
  return `${hh}:${mm}`;
};

const calcScheduledDurationMin = (flight) => {
  if (!flight) return null;
  const stdStr = String(flight.std || "").trim();
  const staStr = String(flight.sta || "").trim();
  if (!stdStr || !staStr) return null;
  const t1 = Date.parse(stdStr);
  const t2 = Date.parse(staStr);
  if (Number.isFinite(t1) && Number.isFinite(t2) && t2 > t1) {
    const mins = Math.round((t2 - t1) / 60000);
    if (mins > 0 && mins <= 1440) return mins;
  }
  const m1 = hmToTotalMin(stdStr.length >= 16 ? stdStr.slice(11, 16) : stdStr);
  const m2 = hmToTotalMin(staStr.length >= 16 ? staStr.slice(11, 16) : staStr);
  if (m1 !== null && m2 !== null) {
    let diff = m2 - m1;
    if (diff <= 0) diff += 1440;
    if (diff > 0 && diff < 1440) return diff;
  }
  return null;
};

const resolveAirportIata = (code) => {
  const raw = String(code || "").trim().toUpperCase();
  if (!raw) return "";
  const info = findAirportDetails(raw);
  if (info?.iata && info.iata !== "—" && /^[A-Z]{3}$/.test(info.iata)) {
    return info.iata;
  }
  return raw.slice(0, 3);
};

const computeEstimatedArrivalHM = ({ flight, movement = {}, depAtd = "" }) => {
  if (!flight) return "";
  const baseTakeoff = normalizeHMInput(
    movement.airborne || depAtd || movement.chocksOff || ""
  );
  const schedDur = calcScheduledDurationMin(flight);
  if (baseTakeoff && schedDur !== null) {
    return addMinutesToHM(baseTakeoff, schedDur);
  }
  const schedStd = String(flight.std || "").slice(11, 16);
  if (schedStd && schedDur !== null) {
    return addMinutesToHM(schedStd, schedDur);
  }
  return String(flight.sta || "").slice(11, 16);
};

const GS_DEPT_ROLE_REGEX =
  /خدمات\s*(ال)?طيران|ground\s*service|flight\s*service|ground\s*handling|handling|مناولة|مناوله/i;

const isAssignedToFlightServices = (userObj) => {
  if (!userObj || userObj.disabled === true || userObj.active === false) return false;
  const dept = String(userObj.department || "").trim();
  const roleStr = String(userObj.role || userObj.position || "").trim();
  if (GS_DEPT_ROLE_REGEX.test(dept) || GS_DEPT_ROLE_REGEX.test(roleStr)) {
    return true;
  }
  // Check explicit Ground Services permissions (excluding global "*" super-admin wildcard)
  const directPerms = Array.isArray(userObj.permissions) ? userObj.permissions : [];
  if (
    directPerms.some(
      (p) =>
        p === "portal.ground_services" ||
        p === "portal.ground_services_manage" ||
        p === "portal.ground_services_manager"
    )
  ) {
    return true;
  }
  try {
    const effective = getUserPermissions(userObj) || [];
    if (
      !effective.includes("*") &&
      effective.some(
        (p) =>
          p === "portal.ground_services" ||
          p === "portal.ground_services_manage" ||
          p === "portal.ground_services_manager"
      )
    ) {
      return true;
    }
  } catch {
    // ignore permission resolution errors
  }
  return false;
};

const buildIataMvtMessage = ({
  flight,
  operationType = "DEP",
  movement = {},
  depStation = "",
  arrStation = "",
  depAtd = "",
  arrAta = "",
  paxOut = "",
  paxIn = "",
}) => {
  if (!flight) return "";
  const flt = String(flight.flightNo || "FLT").replace(/\s+/g, "").toUpperCase();
  const day = String(
    (operationType === "ARR" ? flight.sta : flight.std) ||
      flight.std ||
      todayISO()
  )
    .slice(8, 10)
    .padStart(2, "0");
  const reg = String(flight.acft || "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  const depIata = resolveAirportIata(depStation || flight.dep || "");
  const arrIata = resolveAirportIata(arrStation || flight.arr || "");

  if (operationType === "ARR") {
    const tdnRaw = normalizeHMInput(movement.touchdown || arrAta || "").replace(":", "");
    const onRaw = normalizeHMInput(movement.chocksOn || arrAta || movement.touchdown || "").replace(":", "");
    const lines = [
      "MVT",
      `${flt}/${day}.${reg}.${arrIata}`,
      `AA${tdnRaw || "----"}/${onRaw || "----"}`,
    ];
    const isFerryArr = /\bferry\b/i.test(String(paxIn || ""));
    const pxDigits = String(paxIn || "").replace(/[^\d]/g, "");
    if (isFerryArr) lines.push("SI FERRY");
    else if (pxDigits) lines.push(`PX${pxDigits}`);
    return lines.join("\n");
  }

  const offRaw = normalizeHMInput(movement.chocksOff || depAtd || movement.pushBack || "").replace(":", "");
  const airRaw = normalizeHMInput(movement.airborne || depAtd || "").replace(":", "");
  const computedEta = computeEstimatedArrivalHM({ flight, movement, depAtd });
  const etaRaw = normalizeHMInput(computedEta).replace(":", "");
  const doorRaw = normalizeHMInput(movement.doorClose || "").replace(":", "");
  const pbRaw = normalizeHMInput(movement.pushBack || "").replace(":", "");
  const taxiRaw = normalizeHMInput(movement.taxi || "").replace(":", "");
  const lines = [
    "MVT",
    `${flt}/${day}.${reg}.${depIata}`,
    `AD${offRaw || "----"}/${airRaw || "----"} EA${etaRaw || "----"} ${arrIata}`,
  ];
  const isFerryDep = /\bferry\b/i.test(String(paxOut || ""));
  const pxDigits = String(paxOut || "").replace(/[^\d]/g, "");
  if (!isFerryDep && pxDigits) lines.push(`PX${pxDigits}`);
  const siParts = [];
  if (isFerryDep) siParts.push("FERRY");
  if (doorRaw) siParts.push(`DOOR ${doorRaw}Z`);
  if (pbRaw) siParts.push(`PB ${pbRaw}Z`);
  if (taxiRaw) siParts.push(`TAXI ${taxiRaw}Z`);
  if (siParts.length > 0) lines.push(`SI ${siParts.join(" / ")}`);
  return lines.join("\n");
};

function TimeSlotField({
  label,
  nowLabel = "الآن",
  value,
  disabled,
  accentClass = "text-sky-600 dark:text-sky-400",
  onChange,
  onBlur,
  onStampNow,
  stampTitle,
  THEME,
}) {
  return (
    <div className="flex flex-col gap-1 min-w-0">
      <div className="flex items-center justify-between gap-1 min-w-0">
        <span className={`text-[11px] font-bold truncate ${accentClass}`}>
          {label}
        </span>
        <button
          type="button"
          disabled={disabled}
          onClick={onStampNow}
          title={stampTitle}
          className="px-2 py-1 sm:py-0.5 rounded-md border text-[10px] font-bold inline-flex items-center gap-0.5 transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 hover:bg-sky-500/15 active:scale-95 text-sky-600 dark:text-sky-400 shrink-0 min-h-[28px] sm:min-h-0"
          style={{ borderColor: "rgba(2,132,199,0.4)" }}
        >
          <Clock className="w-3 h-3 shrink-0" />
          <span>{nowLabel}</span>
        </button>
      </div>
      <input
        type="text"
        value={value || ""}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        onBlur={(e) => onBlur(normalizeHMInput(e.target.value))}
        placeholder="HH:MM"
        maxLength={5}
        inputMode="numeric"
        className="w-full px-2 py-2.5 sm:py-2 rounded-lg border font-mono font-bold text-sm sm:text-xs text-center focus:outline-none focus:ring-2 focus:ring-sky-500 disabled:opacity-50 tabular-nums"
        style={{
          backgroundColor: THEME.card,
          borderColor: THEME.borderLight,
          color: THEME.text,
        }}
      />
    </div>
  );
}

export function GroundServicesPortalView({
  flights = [],
  setFlights,
  reloadFlights,
  fleet = [],
  settings = {},
  setSettings,
  users = [],
  crew = [],
  myCrewData = {},
  targetUser = {},
  canManage = false,
  canViewDashboard,
  canReceiveNotify = false,
  handlingOnly = false,
  initialSection = "handling",
  THEME,
}) {
  const showDashboardTab =
    !handlingOnly &&
    (typeof canViewDashboard === "boolean" ? canViewDashboard : Boolean(canManage));

  // Per-module language switcher (supports "ar" | "bi" | "en", synced with system language changes)
  const [gsLang, setGsLang] = useState(() => {
    try {
      const sysSaved = localStorage.getItem(GS_SYS_LANG_KEY);
      if (sysSaved === "en" || sysSaved === "ar" || sysSaved === "bi") return sysSaved;
      const saved = localStorage.getItem(GS_LANG_KEY);
      if (saved === "en" || saved === "ar" || saved === "bi") return saved;
    } catch {
      // ignore storage errors
    }
    return getSystemLangMode();
  });

  useEffect(() => {
    const applyExternalLang = (rawMode) => {
      if (!rawMode) return;
      const next = normalizeLangMode(rawMode);
      setGsLang(next);
      try {
        localStorage.setItem(GS_LANG_KEY, next);
        localStorage.setItem(GS_SYS_LANG_KEY, next);
      } catch {
        // ignore storage errors
      }
    };
    const onLangChanged = (ev) => applyExternalLang(ev?.detail);
    const onStorage = (ev) => {
      if (
        ev?.key === "aeroops.lang" ||
        ev?.key === GS_SYS_LANG_KEY ||
        ev?.key === GS_LANG_KEY
      ) {
        applyExternalLang(ev.newValue);
      }
    };
    window.addEventListener("aeroops:langModeChanged", onLangChanged);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("aeroops:langModeChanged", onLangChanged);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const lbl = (ar, en) => biText(gsLang, ar, en);

  // Dynamic service catalog (8 defaults + custom services added from Manager Dashboard)
  const serviceDefs = useMemo(
    () => getMergedGroundServiceDefs(settings),
    [settings]
  );

  // 1. Date -> 2. Flight -> 3. ARR/DEP -> 4. Start (Claim) -> 5. Services -> Save or Handover
  const [selectedDate, setSelectedDate] = useState(() => todayISO());
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedFlightId, setSelectedFlightId] = useState("");
  const [operationType, setOperationType] = useState(""); // "" | "ARR" | "DEP"

  // Dedicated per-operation editable state
  const [arrStation, setArrStation] = useState("");
  const [arrAta, setArrAta] = useState("");
  const [arrPaxIn, setArrPaxIn] = useState("");
  const [arrNotes, setArrNotes] = useState("");

  const [depStation, setDepStation] = useState("");
  const [depAtd, setDepAtd] = useState("");
  const [depPaxOut, setDepPaxOut] = useState("");
  const [depNotes, setDepNotes] = useState("");
  const [localMovement, setLocalMovement] = useState(() => ({ ...EMPTY_MOVEMENT }));
  const [mvtModalOpen, setMvtModalOpen] = useState(false);
  const [mvtDraftText, setMvtDraftText] = useState("");

  const [localServices, setLocalServices] = useState(() =>
    buildEmptyGroundServicesMap(getMergedGroundServiceDefs(settings))
  );
  const [localFueling, setLocalFueling] = useState(() => ({ ...EMPTY_FUELING }));
  const [isSaving, setIsSaving] = useState(false);

  // Handover modal state
  const [handoverOpen, setHandoverOpen] = useState(false);
  const [handoverTarget, setHandoverTarget] = useState("");
  const [handoverNote, setHandoverNote] = useState("");

  // Preview & section state
  const [previewOpen, setPreviewOpen] = useState(false);
  const [dashboardPreviewFlight, setDashboardPreviewFlight] = useState(null);
  const [activeSection, setActiveSection] = useState(
    showDashboardTab && initialSection === "dashboard" ? "dashboard" : "handling"
  );

  useEffect(() => {
    if (!showDashboardTab) {
      setActiveSection("handling");
    } else if (initialSection === "dashboard" || initialSection === "handling") {
      setActiveSection(initialSection);
    }
  }, [initialSection, showDashboardTab]);
  // Active session & hydration guards (session stays active until explicit Save)
  const hydratedFlightKeyRef = useRef("");
  const [gsHydrated, setGsHydrated] = useState(false);
  const [gsRecordsMap, setGsRecordsMap] = useState({});

  useEffect(() => {
    let alive = true;
    const pullLatest = (force = true) => {
      groundServicesLogAPI
        .getAll({ force })
        .then((recordsMap) => {
          if (!alive || !recordsMap || typeof recordsMap !== "object") return;
          setGsRecordsMap(recordsMap);
          setGsHydrated(true);
          if (typeof setFlights === "function" && Object.keys(recordsMap).length > 0) {
            setFlights((prev = []) =>
              groundServicesLogAPI.mergeIntoFlights(prev, recordsMap)
            );
          }
        })
        .catch(() => {
          if (alive) setGsHydrated(true);
        });
    };
    pullLatest(true);

    const onCacheUpdated = (ev) => {
      if (ev?.detail?.sheetName === "GroundServicesLog") {
        try {
          const raw = window.localStorage.getItem("aeroops.sheetCache.GroundServicesLog");
          if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === "object") {
              setGsRecordsMap(parsed);
            }
          }
        } catch {
          // ignore
        }
      }
    };
    window.addEventListener("aeroops:sheetCacheUpdated", onCacheUpdated);
    return () => {
      alive = false;
      window.removeEventListener("aeroops:sheetCacheUpdated", onCacheUpdated);
    };
  }, []);

  useEffect(() => {
    if (initialSection === "dashboard" && showDashboardTab) {
      setActiveSection("dashboard");
    } else if (initialSection === "handling") {
      setActiveSection("handling");
    }
  }, [initialSection, showDashboardTab]);

  const supervisorName = useMemo(() => {
    return (
      myCrewData?.fullName ||
      targetUser?.fullName ||
      targetUser?.username ||
      "Ground Supervisor"
    );
  }, [myCrewData, targetUser]);

  // Strictly ONLY users assigned to Flight Services appear in Handover dropdown
  const handoverCandidates = useMemo(() => {
    const map = new Map();
    const addCandidate = (rawName, roleLabel = "", deptLabel = "") => {
      const name = String(rawName || "").trim();
      if (!name) return;
      const key = name.toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          name,
          role: String(roleLabel || "").trim(),
          department: String(deptLabel || "").trim(),
        });
      } else if (deptLabel && !map.get(key).department) {
        map.get(key).department = String(deptLabel).trim();
      }
    };
    for (const u of safeArray(users)) {
      if (!isAssignedToFlightServices(u)) continue;
      addCandidate(u.fullName || u.name || u.username, u.role || u.position || "", u.department || "");
    }
    for (const c of safeArray(crew)) {
      if (!c) continue;
      const dept = String(c.department || "").trim();
      const pos = String(c.position || c.rank || "").trim();
      if (!GS_DEPT_ROLE_REGEX.test(dept) && !GS_DEPT_ROLE_REGEX.test(pos)) continue;
      addCandidate(c.fullName || c.name, pos, dept);
    }
    return Array.from(map.values()).sort((a, b) =>
      a.name.localeCompare(b.name, "ar")
    );
  }, [users, crew]);

  const handoverTargetsExcludingMe = useMemo(
    () =>
      handoverCandidates.filter(
        (c) => c.name.toLowerCase() !== supervisorName.toLowerCase()
      ),
    [handoverCandidates, supervisorName]
  );

  const nonCancelledFlights = useMemo(
    () =>
      safeArray(flights).filter(
        (f) => f && f.status !== "CANCELLED" && !f?.actual?.cancelled
      ),
    [flights]
  );

  // All flights matching the chosen date (deduplicated)
  const flightsOnDate = useMemo(() => {
    const seen = new Set();
    const list = [];
    for (const f of nonCancelledFlights) {
      const stdDate = String(f.std || f.actual?.std || "").slice(0, 10);
      const staDate = String(f.sta || f.actual?.sta || stdDate).slice(0, 10);
      if (stdDate === selectedDate || staDate === selectedDate) {
        if (seen.has(String(f.id))) continue;
        seen.add(String(f.id));
        list.push(f);
      }
    }
    list.sort((a, b) =>
      String(a.std || a.sta || "").localeCompare(String(b.std || b.sta || ""))
    );
    return list;
  }, [nonCancelledFlights, selectedDate]);

  const filteredFlights = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return flightsOnDate;
    return flightsOnDate.filter((f) =>
      [f.flightNo, f.acft, f.dep, f.arr].join(" ").toLowerCase().includes(q)
    );
  }, [flightsOnDate, searchQuery]);

  const nearestAvailableDate = useMemo(() => {
    const dates = new Set();
    for (const f of nonCancelledFlights) {
      const d1 = String(f.std || "").slice(0, 10);
      const d2 = String(f.sta || "").slice(0, 10);
      if (d1) dates.add(d1);
      if (d2) dates.add(d2);
    }
    if (dates.size === 0 || dates.has(selectedDate)) return "";
    const sorted = Array.from(dates).sort();
    return sorted.find((d) => d >= selectedDate) || sorted[sorted.length - 1];
  }, [nonCancelledFlights, selectedDate]);

  const selectedFlight = useMemo(() => {
    if (!selectedFlightId) return null;
    return (
      (flights || []).find((f) => String(f.id) === String(selectedFlightId)) ||
      null
    );
  }, [flights, selectedFlightId]);

  useEffect(() => {
    if (!selectedFlightId) return;
    const stillVisible = flightsOnDate.some(
      (f) => String(f.id) === String(selectedFlightId)
    );
    if (!stillVisible) {
      setSelectedFlightId("");
      setOperationType("");
    }
  }, [selectedDate, flightsOnDate, selectedFlightId]);

  const gs = useMemo(() => {
    const emptyMap = buildEmptyGroundServicesMap(serviceDefs);
    if (!selectedFlight) {
      return {
        supervisorName: "",
        claimedAt: "",
        savedAt: "",
        savedBy: "",
        sheetStatus: "",
        operationType: "",
        services: emptyMap,
        fueling: EMPTY_FUELING,
        handoverLog: [],
        operations: { ARR: {}, DEP: {} },
      };
    }
    const raw =
      selectedFlight.groundServices ||
      gsRecordsMap[groundServicesLogAPI.getKey(selectedFlight)] ||
      gsRecordsMap[String(selectedFlight.id)] ||
      {};
    const mergedSvcs = {};
    for (const def of serviceDefs) {
      const rawSvc = raw.services?.[def.key] || {};
      const rounds = normalizeServiceRounds(rawSvc);
      mergedSvcs[def.key] = {
        ...emptyMap[def.key],
        ...rawSvc,
        rounds,
      };
    }
    return {
      supervisorName: raw.supervisorName || "",
      claimedAt: raw.claimedAt || "",
      savedAt: raw.savedAt || "",
      savedBy: raw.savedBy || "",
      sessionActive: Boolean(raw.sessionActive),
      sheetStatus: raw.sheetStatus || "",
      operationType: raw.operationType || "",
      station: raw.station || "",
      paxIn: raw.paxIn ?? "",
      paxOut: raw.paxOut ?? "",
      ata: raw.ata || "",
      atd: raw.atd || "",
      notes: raw.notes || "",
      fueling: {
        ...EMPTY_FUELING,
        ...(raw.fueling || {}),
        rounds: normalizeServiceRounds(raw.fueling || {}),
      },
      handoverLog: Array.isArray(raw.handoverLog) ? raw.handoverLog : [],
      events: Array.isArray(raw.events) ? raw.events : [],
      movement: { ...EMPTY_MOVEMENT, ...(raw.movement || {}) },
      operations: {
        ARR: raw.operations?.ARR || {},
        DEP: raw.operations?.DEP || {},
      },
      services: mergedSvcs,
    };
  }, [selectedFlight, serviceDefs, gsRecordsMap]);

  // Hydrate local form fields ONLY when switching to a different flight or on initial cloud hydration
  // so an active session's unsaved/in-progress edits are NEVER reset mid-session.
  useEffect(() => {
    if (!selectedFlight) {
      hydratedFlightKeyRef.current = "";
      return;
    }
    const syncKey = `${selectedFlightId}|${gsHydrated ? "1" : "0"}|${gs.savedAt || ""}|${
      gs.supervisorName && !gs.sessionActive ? "locked" : "open"
    }`;
    const switchingFlight = !hydratedFlightKeyRef.current.startsWith(`${selectedFlightId}|`);
    const justHydratedCloud =
      gsHydrated && hydratedFlightKeyRef.current.startsWith(`${selectedFlightId}|0|`);
    if (!switchingFlight && !justHydratedCloud) return;
    hydratedFlightKeyRef.current = syncKey;

    const arrOp = gs.operations?.ARR || {};
    const depOp = gs.operations?.DEP || {};
    const defaultPaxIn =
      String(selectedFlight?.flightNature || "").toUpperCase() === "FERRY"
        ? "FERRY"
        : selectedFlight?.pax !== undefined &&
          selectedFlight?.pax !== null &&
          selectedFlight?.pax !== ""
        ? `PAX ${String(selectedFlight.pax).padStart(2, "0")}`
        : "";

    setArrStation(
      arrOp.station ||
        (gs.operationType === "ARR" ? gs.station : "") ||
        selectedFlight.arr ||
        ""
    );
    setArrAta(arrOp.ata || gs.ata || "");
    setArrPaxIn(
      arrOp.pax !== undefined && arrOp.pax !== ""
        ? String(arrOp.pax)
        : gs.paxIn !== ""
        ? String(gs.paxIn)
        : defaultPaxIn
    );
    setArrNotes(arrOp.notes || "");

    setDepStation(
      depOp.station ||
        (gs.operationType === "DEP" ? gs.station : "") ||
        selectedFlight.dep ||
        ""
    );
    setDepAtd(depOp.atd || gs.atd || "");
    setDepPaxOut(
      depOp.pax !== undefined && depOp.pax !== ""
        ? String(depOp.pax)
        : gs.paxOut !== ""
        ? String(gs.paxOut)
        : ""
    );
    setDepNotes(depOp.notes || "");
    setLocalMovement({ ...EMPTY_MOVEMENT, ...(gs.movement || {}) });

    setLocalServices(gs.services || buildEmptyGroundServicesMap(serviceDefs));
    setLocalFueling(gs.fueling || { ...EMPTY_FUELING });
  }, [
    selectedFlightId,
    gsHydrated,
    selectedFlight,
    serviceDefs,
    gs,
  ]);

  const isClaimedByMe = Boolean(
    gs.supervisorName && gs.supervisorName === supervisorName
  );
  const isClaimedByOther = Boolean(
    gs.supervisorName && gs.supervisorName !== supervisorName
  );
  const canEditControls = Boolean(canManage && isClaimedByMe);

  const buildDraftGsPayload = (extraPatch = {}) => {
    const cleanMovement = {
      doorClose: normalizeHMInput(localMovement.doorClose),
      chocksOff: normalizeHMInput(localMovement.chocksOff),
      pushBack: normalizeHMInput(localMovement.pushBack),
      taxi: normalizeHMInput(localMovement.taxi),
      airborne: normalizeHMInput(localMovement.airborne),
      touchdown: normalizeHMInput(localMovement.touchdown),
      chocksOn: normalizeHMInput(localMovement.chocksOn),
      mvtMessage: String(localMovement.mvtMessage || ""),
      mvtGeneratedAt: String(localMovement.mvtGeneratedAt || ""),
    };
    const cleanAta = normalizeHMInput(arrAta) || cleanMovement.chocksOn || cleanMovement.touchdown || "";
    const cleanAtd = normalizeHMInput(depAtd) || cleanMovement.airborne || cleanMovement.chocksOff || "";
    const cleanArrStn = arrStation.trim().toUpperCase();
    const cleanDepStn = depStation.trim().toUpperCase();
    const combinedNotes = [
      arrNotes.trim() ? `ARR: ${arrNotes.trim()}` : "",
      depNotes.trim() ? `DEP: ${depNotes.trim()}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    const activeStation =
      operationType === "DEP"
        ? cleanDepStn || gs.station
        : cleanArrStn || gs.station;

    return {
      ...gs,
      operationType: operationType || gs.operationType || "",
      station: activeStation,
      paxIn: arrPaxIn.trim(),
      paxOut: depPaxOut.trim(),
      ata: cleanAta,
      atd: cleanAtd,
      notes: combinedNotes || gs.notes || "",
      services: localServices,
      fueling: localFueling,
      movement: cleanMovement,
      operations: {
        ARR: {
          ...(gs.operations?.ARR || {}),
          station: cleanArrStn,
          ata: cleanAta,
          pax: arrPaxIn.trim(),
          notes: arrNotes.trim(),
        },
        DEP: {
          ...(gs.operations?.DEP || {}),
          station: cleanDepStn,
          atd: cleanAtd,
          pax: depPaxOut.trim(),
          notes: depNotes.trim(),
        },
      },
      updatedBy: supervisorName,
      updatedAt: new Date().toISOString(),
      ...extraPatch,
    };
  };

  const appendEvent = (action, textAr, textEn, type = "info") => {
    const nowIso = new Date().toISOString();
    const existing = Array.isArray(gs.events) ? gs.events : [];
    const entry = {
      id: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      action,
      by: supervisorName,
      textAr,
      textEn,
      at: nowIso,
      type,
    };
    if (canReceiveNotify || canManage) {
      notifyGroundServiceEvent({
        flightNo: selectedFlight?.flightNo || "",
        titleAr: `خدمات الطيران · ${selectedFlight?.flightNo || ""}`,
        titleEn: `Flight Services · ${selectedFlight?.flightNo || ""}`,
        bodyAr: textAr,
        bodyEn: textEn,
        action,
        canNotify: Boolean(canReceiveNotify),
        type,
      });
    }
    return [entry, ...existing].slice(0, 25);
  };

  const previewFlight = useMemo(() => {
    if (!selectedFlight) return null;
    return {
      ...selectedFlight,
      groundServices: buildDraftGsPayload(),
    };
  }, [
    selectedFlight,
    gs,
    operationType,
    arrStation,
    arrAta,
    arrPaxIn,
    arrNotes,
    depStation,
    depAtd,
    depPaxOut,
    depNotes,
    localMovement,
    localServices,
    localFueling,
    supervisorName,
  ]);

  const activePreviewFlight = dashboardPreviewFlight || previewFlight;

  const previewHtml = useMemo(() => {
    if (!previewOpen || !activePreviewFlight) return "";
    return buildGroundHandlingSheetHtml({
      flight: activePreviewFlight,
      fleet,
      settings,
      inlinePreview: true,
    });
  }, [previewOpen, activePreviewFlight, fleet, settings]);

  const persistGroundServices = async (
    updatedGs,
    targetFlight = selectedFlight,
    { syncCloud = true } = {}
  ) => {
    if (!targetFlight || !canManage) return false;
    const flightPayload = {
      ...targetFlight,
      groundServices: updatedGs,
    };
    // Update local React state and saved records map immediately (no reloadFlights wipe!)
    const recKey = groundServicesLogAPI.getKey(targetFlight);
    if (recKey) {
      setGsRecordsMap((prev) => ({ ...prev, [recKey]: updatedGs }));
    }
    if (typeof setFlights === "function") {
      setFlights((prev = []) =>
        prev.map((f) =>
          String(f.id) === String(targetFlight.id) ? flightPayload : f
        )
      );
    }
    if (!syncCloud) return true;
    try {
      const tasks = [groundServicesLogAPI.saveRecord(targetFlight, updatedGs)];
      if (
        targetFlight.id &&
        !String(targetFlight.id).startsWith("flight_virtual_")
      ) {
        tasks.push(
          flightsAPI.update(targetFlight.id, {
            ...targetFlight,
            groundServices: updatedGs,
          })
        );
      }
      const results = await Promise.allSettled(tasks);
      const anySuccess = results.some(
        (r) => r.status === "fulfilled" && r.value !== false
      );
      if (!anySuccess) {
        showToast(
          lbl("تعذر حفظ التحديث في قوقل شيت", "Could not save to Google Sheets"),
          "warning"
        );
        return false;
      }
      return true;
    } catch {
      showToast(
        lbl("تعذر حفظ التحديث في قوقل شيت", "Could not save to Google Sheets"),
        "warning"
      );
      return false;
    }
  };

  const handleSelectFlight = (flight) => {
    setSelectedFlightId(flight.id);
    const fGs = flight?.groundServices || {};
    const depSaved = Boolean(fGs.operations?.DEP?.savedAt || fGs.sheetStatus === "DEP_SAVED" || fGs.sheetStatus === "SAVED");
    // Show Departure first; once Departure is saved, reveal Arrival automatically when entering
    setOperationType(depSaved ? "ARR" : "DEP");
  };

  const handleOpenFlightFromDashboard = (flight) => {
    if (!flight) return;
    const gsOp = flight.groundServices?.operationType;
    const targetDate = String(
      (gsOp === "ARR" ? flight.sta : flight.std) ||
        flight.std ||
        flight.sta ||
        todayISO()
    ).slice(0, 10);
    const derivedOp =
      gsOp === "ARR" || gsOp === "DEP"
        ? gsOp
        : String(flight.sta || "").slice(0, 10) === targetDate
        ? "ARR"
        : "DEP";
    setSelectedDate(targetDate);
    setSearchQuery("");
    setSelectedFlightId(flight.id);
    setOperationType(derivedOp);
    setActiveSection("handling");
  };

  const closePreviewModal = () => {
    setPreviewOpen(false);
    setDashboardPreviewFlight(null);
  };

  const ensureCanModify = () => {
    if (!selectedFlight) return false;
    if (!canManage) {
      showToast(
        lbl(
          "صلاحية العرض فقط — يتطلب صلاحية مشرف خدمات الطيران",
          "View-only access"
        ),
        "warning"
      );
      return false;
    }
    if (!gs.supervisorName) {
      showToast(
        lbl(
          "الرجاء الضغط على «بدء المتابعة» أولاً",
          "Please click 'Start Handling' first"
        ),
        "warning"
      );
      return false;
    }
    if (isClaimedByOther) {
      showToast(
        lbl(
          `التعديل مقفل — الرحلة مستلمة بواسطة (${gs.supervisorName})`,
          `Locked — claimed by (${gs.supervisorName})`
        ),
        "warning"
      );
      return false;
    }
    return true;
  };

  const handleStartTracking = async () => {
    if (!selectedFlight || !canManage) return;
    const currentSup = gs.supervisorName;
    const nowIso = new Date().toISOString();
    const timeStr = nowIso.slice(11, 16) + " UTC";
    const nextLog = Array.isArray(gs.handoverLog) ? [...gs.handoverLog] : [];

    if (currentSup && currentSup !== supervisorName) {
      const ok = await confirmAction(
        lbl(
          `هذه الرحلة مستلمة حالياً بواسطة (${currentSup}). هل تريد استلامها الآن؟`,
          `This flight is currently claimed by (${currentSup}). Take over now?`
        )
      );
      if (!ok) return;
      nextLog.unshift({
        type: "HANDOVER",
        from: currentSup,
        to: supervisorName,
        opType: operationType || "",
        note: "",
        at: nowIso,
      });
    } else if (!currentSup) {
      nextLog.unshift({
        type: "CLAIM",
        from: "",
        to: supervisorName,
        opType: operationType || "",
        at: nowIso,
      });
    }

    const updatedGs = buildDraftGsPayload({
      supervisorName,
      claimedAt: nowIso,
      sessionActive: true,
      sheetStatus: gs.sheetStatus === "SAVED" ? "SAVED" : "IN_PROGRESS",
      handoverLog: nextLog.slice(0, 30),
      events: appendEvent(
        "start",
        `بدء جلسة خدمات الرحلة بواسطة ${supervisorName} (${timeStr})`,
        `Handling session started by ${supervisorName} (${timeStr})`
      ),
    });

    const ok = await persistGroundServices(updatedGs);
    if (ok) {
      showToast(
        lbl(
          `تم بدء الجلسة باسم ${supervisorName} (${timeStr}) — تبقى مفتوحة حتى الحفظ`,
          `Session active under ${supervisorName} (${timeStr}) — stays open until Save`
        ),
        "success"
      );
    }
  };

  const handleSaveSheet = async () => {
    if (!ensureCanModify()) return;
    setIsSaving(true);
    const nowIso = new Date().toISOString();
    const isDepPhase = operationType === "DEP";
    const updatedOps = {
      ARR: {
        ...(gs.operations?.ARR || {}),
        station: arrStation.trim().toUpperCase(),
        ata: normalizeHMInput(arrAta),
        pax: arrPaxIn.trim(),
        notes: arrNotes.trim(),
        ...(operationType === "ARR" ? { savedAt: nowIso, savedBy: supervisorName } : {}),
      },
      DEP: {
        ...(gs.operations?.DEP || {}),
        station: depStation.trim().toUpperCase(),
        atd: normalizeHMInput(depAtd) || normalizeHMInput(localMovement.airborne) || normalizeHMInput(localMovement.chocksOff),
        pax: depPaxOut.trim(),
        notes: depNotes.trim(),
        ...(isDepPhase ? { savedAt: nowIso, savedBy: supervisorName } : {}),
      },
    };
    const nextStatus = isDepPhase && !gs.operations?.ARR?.savedAt ? "DEP_SAVED" : "SAVED";
    const updatedGs = buildDraftGsPayload({
      savedAt: nowIso,
      savedBy: supervisorName,
      sessionActive: nextStatus !== "SAVED",
      sheetStatus: nextStatus,
      operations: updatedOps,
      events: appendEvent(
        "save",
        isDepPhase
          ? `تم حفظ إقلاع الرحلة في قوقل شيت وفتح الهبوط بواسطة ${supervisorName}`
          : `تم حفظ السجل النهائي في قوقل شيت بواسطة ${supervisorName}`,
        isDepPhase
          ? `Departure saved to Google Sheets & Arrival unlocked by ${supervisorName}`
          : `Final handling sheet saved to Google Sheets by ${supervisorName}`,
        "success"
      ),
    });
    const ok = await persistGroundServices(updatedGs);
    setIsSaving(false);
    if (ok) {
      if (isDepPhase) {
        setOperationType("ARR");
        showToast(
          lbl(
            "تم حفظ الإقلاع في قوقل شيت — الجلسة مفتوحة وتم فتح الهبوط",
            "Departure saved to Google Sheets — session active & Arrival unlocked"
          ),
          "success"
        );
      } else {
        showToast(
          lbl(
            "تم حفظ السجل والتخزين في قوقل شيت بنجاح",
            "Record saved and stored in Google Sheets"
          ),
          "success"
        );
      }
    }
  };

  // Movement timings & IATA MVT handlers
  const commitMovement = async (patch, labelText, stampedTime) => {
    if (!ensureCanModify()) return;
    const nextMov = { ...localMovement, ...patch };
    setLocalMovement(nextMov);
    const nextAtd = nextMov.airborne || nextMov.chocksOff || depAtd;
    const nextAta = nextMov.chocksOn || nextMov.touchdown || arrAta;
    if (patch.airborne && !depAtd) setDepAtd(patch.airborne);
    if (patch.chocksOn && !arrAta) setArrAta(patch.chocksOn);
    else if (patch.touchdown && !arrAta && !nextMov.chocksOn) setArrAta(patch.touchdown);
    const updatedGs = buildDraftGsPayload({
      movement: nextMov,
      atd: nextAtd,
      ata: nextAta,
      events: stampedTime
        ? appendEvent(
            "movement",
            `حركة الطائرة — ${labelText}: ${stampedTime} UTC`,
            `Movement — ${labelText}: ${stampedTime} UTC`
          )
        : gs.events,
    });
    await persistGroundServices(updatedGs);
    if (stampedTime) {
      showToast(`${labelText}: ${stampedTime} UTC`, "success");
    }
  };

  const handleMovementStampNow = (field, labelText) => {
    const t = nowUtcHM();
    commitMovement({ [field]: t }, labelText, t);
  };

  const handleOpenMvtModal = () => {
    if (!selectedFlight) return;
    const msg = buildIataMvtMessage({
      flight: selectedFlight,
      operationType: operationType || "DEP",
      movement: localMovement,
      depStation,
      arrStation,
      depAtd,
      arrAta,
      paxOut: depPaxOut,
      paxIn: arrPaxIn,
    });
    setMvtDraftText(msg);
    setMvtModalOpen(true);
  };

  const handleCopyMvt = async () => {
    try {
      await navigator.clipboard.writeText(mvtDraftText);
      showToast(lbl("تم نسخ رسالة MVT", "MVT message copied"), "success");
    } catch {
      showToast(lbl("حدد النص للنسخ يدوياً", "Select text to copy"), "info");
    }
  };

  const handleSaveMvtToFlight = async () => {
    if (!ensureCanModify()) return;
    const nowIso = new Date().toISOString();
    const nextMov = {
      ...localMovement,
      mvtMessage: mvtDraftText.trim(),
      mvtGeneratedAt: nowIso,
    };
    setLocalMovement(nextMov);
    const updatedGs = buildDraftGsPayload({
      movement: nextMov,
      events: appendEvent(
        "mvt",
        `تم توليد رسالة الحركة (MVT) للرحلة ${selectedFlight?.flightNo || ""}`,
        `MVT movement message generated for ${selectedFlight?.flightNo || ""}`,
        "success"
      ),
    });
    const ok = await persistGroundServices(updatedGs);
    if (ok) {
      showToast(lbl("تم حفظ رسالة MVT في سجل الرحلة", "MVT saved to flight record"), "success");
    }
  };

  const handleOpenHandoverModal = () => {
    if (!ensureCanModify()) return;
    setHandoverTarget(handoverTargetsExcludingMe[0]?.name || "");
    setHandoverNote("");
    setHandoverOpen(true);
  };

  const handleConfirmHandover = async () => {
    if (!ensureCanModify()) return;
    const targetName = String(handoverTarget || "").trim();
    if (!targetName) {
      showToast(
        lbl("يرجى اختيار المستخدم المستلم", "Please select a recipient user"),
        "warning"
      );
      return;
    }
    setIsSaving(true);
    const nowIso = new Date().toISOString();
    const nextLog = Array.isArray(gs.handoverLog) ? [...gs.handoverLog] : [];
    nextLog.unshift({
      type: "HANDOVER",
      from: supervisorName,
      to: targetName,
      opType: operationType || "",
      note: handoverNote.trim(),
      at: nowIso,
    });
    const updatedGs = buildDraftGsPayload({
      supervisorName: targetName,
      claimedAt: nowIso,
      savedAt: nowIso,
      savedBy: supervisorName,
      sheetStatus: "HANDED_OVER",
      handoverLog: nextLog.slice(0, 30),
      events: appendEvent(
        "handover",
        `تسليم وردية (Handover) من ${supervisorName} إلى ${targetName}`,
        `Handover from ${supervisorName} to ${targetName}`,
        "warning"
      ),
    });
    const ok = await persistGroundServices(updatedGs);
    setIsSaving(false);
    if (ok) {
      setHandoverOpen(false);
      setHandoverNote("");
      showToast(
        lbl(`تم التسليم (Handover) إلى ${targetName}`, `Handed over to ${targetName}`),
        "success"
      );
    }
  };

  // Multi-round Service handlers
  const updateServiceRoundsDraft = (key, updater) => {
    setLocalServices((prev) => {
      const cur = prev[key] || { status: "IDLE", requestTime: "", startTime: "", endTime: "", rounds: [] };
      const rounds = normalizeServiceRounds(cur);
      const nextRounds = updater(rounds);
      const summary = summarizeServiceFromRounds(nextRounds, cur.status);
      return {
        ...prev,
        [key]: {
          ...cur,
          ...summary,
        },
      };
    });
  };

  const commitServiceRounds = async (key, nextRounds, fallbackStatus, toastMsg) => {
    if (!ensureCanModify()) return;
    const cur = localServices[key] || gs.services?.[key] || {};
    const summary = summarizeServiceFromRounds(nextRounds, fallbackStatus ?? cur.status);
    const nextSvc = {
      ...cur,
      ...summary,
      updatedBy: supervisorName,
      updatedAt: new Date().toISOString(),
    };
    const nextServices = { ...localServices, [key]: nextSvc };
    setLocalServices(nextServices);
    await persistGroundServices(
      buildDraftGsPayload({
        services: nextServices,
        ...(toastMsg
          ? { events: appendEvent("service", toastMsg, toastMsg) }
          : {}),
      })
    );
    if (toastMsg) showToast(toastMsg, "success");
  };

  const handleRoundFieldChange = (key, rIdx, field, val) => {
    updateServiceRoundsDraft(key, (rounds) =>
      rounds.map((r, i) => (i === rIdx ? { ...r, [field]: val } : r))
    );
  };

  const handleRoundFieldBlur = (key, rIdx, field, val) => {
    const clean = normalizeHMInput(val);
    const curRounds = normalizeServiceRounds(localServices[key] || gs.services?.[key] || {});
    const nextRounds = curRounds.map((r, i) =>
      i === rIdx
        ? { ...r, [field]: clean, updatedBy: supervisorName, updatedAt: new Date().toISOString() }
        : r
    );
    commitServiceRounds(key, nextRounds);
  };

  const handleRoundStampNow = (key, rIdx, field, titleLabel, fieldLabel) => {
    const t = nowUtcHM();
    const curRounds = normalizeServiceRounds(localServices[key] || gs.services?.[key] || {});
    const nextRounds = curRounds.map((r, i) =>
      i === rIdx
        ? { ...r, [field]: t, updatedBy: supervisorName, updatedAt: new Date().toISOString() }
        : r
    );
    commitServiceRounds(key, nextRounds, undefined, `${titleLabel} #${rIdx + 1} — ${fieldLabel}: ${t} UTC`);
  };

  const handleAddServiceRound = (key, titleLabel) => {
    if (!ensureCanModify()) return;
    const curRounds = normalizeServiceRounds(localServices[key] || gs.services?.[key] || {});
    const nextRounds = [
      ...curRounds,
      {
        id: `r_${Date.now()}_${curRounds.length + 1}`,
        requestTime: nowUtcHM(),
        startTime: "",
        endTime: "",
        note: "",
        updatedBy: supervisorName,
        updatedAt: new Date().toISOString(),
      },
    ];
    commitServiceRounds(
      key,
      nextRounds,
      "REQUESTED",
      lbl(
        `تمت إضافة طلب جديد (#${nextRounds.length}) لخدمة ${titleLabel}`,
        `Added request #${nextRounds.length} for ${titleLabel}`
      )
    );
  };

  const handleRemoveServiceRound = (key, rIdx) => {
    if (!ensureCanModify()) return;
    const curRounds = normalizeServiceRounds(localServices[key] || gs.services?.[key] || {});
    if (curRounds.length <= 1) return;
    const nextRounds = curRounds.filter((_, i) => i !== rIdx);
    commitServiceRounds(key, nextRounds);
  };

  const handleServiceQuickTick = (key, titleLabel) => {
    const curRounds = normalizeServiceRounds(localServices[key] || gs.services?.[key] || {});
    commitServiceRounds(key, curRounds, "COMPLETED", lbl(`تم تأكيد ${titleLabel}`, `Marked ${titleLabel} done`));
  };

  const handleServiceReset = (key, titleLabel) => {
    const fresh = [{ id: "r_1", requestTime: "", startTime: "", endTime: "", note: "" }];
    commitServiceRounds(key, fresh, "IDLE", lbl(`إعادة ضبط ${titleLabel}`, `Reset ${titleLabel}`));
  };

  // Fueling helpers (multi-round aware)
  const commitFueling = async (nextFuelObj, toastMsg) => {
    if (!ensureCanModify()) return;
    const nextFuel = {
      ...nextFuelObj,
      updatedBy: supervisorName,
      updatedAt: new Date().toISOString(),
    };
    setLocalFueling(nextFuel);
    await persistGroundServices(
      buildDraftGsPayload({
        fueling: nextFuel,
        ...(toastMsg
          ? { events: appendEvent("fueling", toastMsg, toastMsg) }
          : {}),
      })
    );
    if (toastMsg) showToast(toastMsg, "success");
  };

  const fuelRounds = normalizeServiceRounds(localFueling);

  const handleFuelRoundChange = (rIdx, field, val) => {
    const nextRounds = fuelRounds.map((r, i) => (i === rIdx ? { ...r, [field]: val } : r));
    const sum = summarizeServiceFromRounds(nextRounds, localFueling.status);
    setLocalFueling((prev) => ({ ...prev, ...sum }));
  };

  const handleFuelRoundBlur = (rIdx, field, val) => {
    const clean = normalizeHMInput(val);
    const nextRounds = fuelRounds.map((r, i) =>
      i === rIdx ? { ...r, [field]: clean, updatedBy: supervisorName, updatedAt: new Date().toISOString() } : r
    );
    commitFueling({ ...localFueling, ...summarizeServiceFromRounds(nextRounds, localFueling.status) });
  };

  const handleFuelRoundStampNow = (rIdx, field, fieldLabel) => {
    const t = nowUtcHM();
    const nextRounds = fuelRounds.map((r, i) =>
      i === rIdx ? { ...r, [field]: t, updatedBy: supervisorName, updatedAt: new Date().toISOString() } : r
    );
    commitFueling(
      { ...localFueling, ...summarizeServiceFromRounds(nextRounds, localFueling.status) },
      `${lbl("الوقود", "Fueling")} #${rIdx + 1} — ${fieldLabel}: ${t} UTC`
    );
  };

  const handleAddFuelRound = () => {
    if (!ensureCanModify()) return;
    const nextRounds = [
      ...fuelRounds,
      { id: `f_${Date.now()}`, requestTime: nowUtcHM(), startTime: "", endTime: "", note: "", updatedBy: supervisorName, updatedAt: new Date().toISOString() },
    ];
    commitFueling(
      { ...localFueling, ...summarizeServiceFromRounds(nextRounds, "REQUESTED") },
      lbl(`تمت إضافة طلب وقود #${nextRounds.length}`, `Added fueling request #${nextRounds.length}`)
    );
  };

  const handleRemoveFuelRound = (rIdx) => {
    if (!ensureCanModify() || fuelRounds.length <= 1) return;
    const nextRounds = fuelRounds.filter((_, i) => i !== rIdx);
    commitFueling({ ...localFueling, ...summarizeServiceFromRounds(nextRounds, localFueling.status) });
  };

  const handleFuelQtyBlur = (val) => {
    const clean = String(val || "").trim();
    if (clean === String(gs.fueling?.quantity || "")) return;
    commitFueling({ ...localFueling, quantity: clean });
  };

  const handleFuelReset = () => {
    commitFueling(
      { status: "IDLE", requestTime: "", startTime: "", endTime: "", quantity: "", rounds: [{ id: "r_1", requestTime: "", startTime: "", endTime: "" }] },
      lbl("تمت إعادة ضبط أوقات الوقود", "Fueling reset")
    );
  };

  const commitPaxValue = async (cleanVal) => {
    if (!ensureCanModify()) return;
    const isArr = operationType === "ARR";
    if (isArr) {
      setArrPaxIn(cleanVal);
      await persistGroundServices(
        buildDraftGsPayload({
          paxIn: cleanVal,
          operations: {
            ...gs.operations,
            ARR: { ...(gs.operations?.ARR || {}), pax: cleanVal },
          },
        })
      );
    } else {
      setDepPaxOut(cleanVal);
      await persistGroundServices(
        buildDraftGsPayload({
          paxOut: cleanVal,
          operations: {
            ...gs.operations,
            DEP: { ...(gs.operations?.DEP || {}), pax: cleanVal },
          },
        })
      );
    }
  };

  const handlePaxBlur = async (rawVal) => {
    if (!ensureCanModify()) return;
    const clean = String(rawVal || "").trim();
    const isArr = operationType === "ARR";
    const prevVal = isArr ? String(gs.paxIn ?? "") : String(gs.paxOut ?? "");
    if (clean === prevVal) return;
    await commitPaxValue(clean);
  };

  const handleToggleFerry = async () => {
    if (!ensureCanModify()) return;
    const curVal = operationType === "ARR" ? arrPaxIn : depPaxOut;
    const isFerry = /\bferry\b/i.test(String(curVal || "").trim());
    const nextVal = isFerry ? "" : "FERRY";
    await commitPaxValue(nextVal);
  };

  const handleNotesBlur = async (rawVal) => {
    if (!ensureCanModify()) return;
    const clean = String(rawVal || "").trim();
    const isArr = operationType === "ARR";
    const prevVal = String(isArr ? gs.operations?.ARR?.notes || "" : gs.operations?.DEP?.notes || "");
    if (clean === prevVal) return;
    await persistGroundServices(
      buildDraftGsPayload({
        operations: {
          ...gs.operations,
          [isArr ? "ARR" : "DEP"]: {
            ...(gs.operations?.[isArr ? "ARR" : "DEP"] || {}),
            notes: clean,
          },
        },
      })
    );
  };

  const doneCount = serviceDefs.filter(
    (d) => localServices[d.key]?.status === "COMPLETED"
  ).length;
  const totalServicesCount = serviceDefs.length;
  const fuelStatus = localFueling.status || "IDLE";

  const currentStep = !selectedFlight
    ? 1
    : !operationType
    ? 3
    : !isClaimedByMe
    ? 4
    : 5;

  const isDepSaved = Boolean(
    gs.operations?.DEP?.savedAt ||
      gs.sheetStatus === "DEP_SAVED" ||
      gs.sheetStatus === "SAVED"
  );
  const hasArrData = Boolean(arrAta || arrNotes || gs.operations?.ARR?.ata || gs.operations?.ARR?.savedAt);
  const hasDepData = Boolean(
    isDepSaved ||
      depAtd ||
      depNotes ||
      gs.operations?.DEP?.atd ||
      localMovement.doorClose ||
      localMovement.chocksOff ||
      localMovement.airborne ||
      localFueling.startTime ||
      localFueling.requestTime
  );
  const canGenerateMvt =
    operationType === "ARR"
      ? Boolean(localMovement.touchdown || localMovement.chocksOn || arrAta || gs.ata)
      : Boolean(localMovement.airborne || localMovement.chocksOff || depAtd || gs.atd);
  const computedMvtEta = useMemo(
    () =>
      computeEstimatedArrivalHM({
        flight: selectedFlight,
        movement: localMovement,
        depAtd,
      }),
    [selectedFlight, localMovement, depAtd]
  );
  const schedDurationMin = useMemo(
    () => calcScheduledDurationMin(selectedFlight),
    [selectedFlight]
  );

  const renderPaxFerryField = (embedded = false) => {
    const paxValue = operationType === "ARR" ? arrPaxIn : depPaxOut;
    const isFerryActive = /\bferry\b/i.test(String(paxValue || "").trim());
    return (
      <div
        className={
          embedded
            ? "space-y-1.5 pt-2 border-t"
            : "rounded-xl border p-3.5 space-y-2"
        }
        style={
          embedded
            ? { borderColor: THEME.borderLight }
            : { backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight }
        }
      >
        <label
          htmlFor="gs-pax-count-input"
          className="text-[11px] font-bold flex items-center gap-1.5"
          style={{ color: THEME.text }}
        >
          <Users className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
          <span>
            {operationType === "ARR"
              ? lbl("عدد الركاب (قادمين / PAX IN)", "Passengers (PAX IN)")
              : lbl("عدد الركاب (مغادرين / PAX OUT)", "Passengers (PAX OUT)")}
          </span>
        </label>
        <div className="flex items-stretch gap-2">
          <input
            id="gs-pax-count-input"
            type="text"
            value={paxValue}
            disabled={!canEditControls}
            onChange={(e) =>
              operationType === "ARR"
                ? setArrPaxIn(e.target.value)
                : setDepPaxOut(e.target.value)
            }
            onBlur={(e) => handlePaxBlur(e.target.value)}
            inputMode="numeric"
            placeholder={lbl("مثال: 12", "e.g. 12")}
            className="flex-1 min-w-0 px-3 py-2.5 sm:py-2 rounded-lg border font-mono font-bold text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-55"
            style={{
              backgroundColor: THEME.card,
              borderColor: THEME.borderLight,
              color: THEME.text,
            }}
          />
          <button
            type="button"
            disabled={!canEditControls}
            onClick={handleToggleFerry}
            aria-pressed={isFerryActive}
            className={`px-3.5 py-2 rounded-lg border font-bold text-xs inline-flex items-center justify-center gap-1.5 shrink-0 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
              isFerryActive
                ? "bg-amber-500/15 border-amber-500 text-amber-700 dark:text-amber-300 shadow-xs"
                : "hover:bg-black/5 dark:hover:bg-white/5"
            }`}
            style={
              isFerryActive
                ? undefined
                : {
                    backgroundColor: THEME.card,
                    borderColor: THEME.borderLight,
                    color: THEME.text,
                  }
            }
            title={lbl("رحلة بدون ركاب (فيري)", "Ferry flight (no passengers)")}
          >
            <Plane className="w-3.5 h-3.5 shrink-0" />
            <span>{lbl("فيري", "FERRY")}</span>
          </button>
        </div>
      </div>
    );
  };

  const renderAircraftMovementCard = () => (
    <div
      className="rounded-xl border p-3.5 space-y-3"
      style={{
        backgroundColor: THEME.surfaceSubtle,
        borderColor: THEME.borderLight,
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          className={`text-xs font-bold flex items-center gap-1.5 ${
            operationType === "ARR"
              ? "text-emerald-700 dark:text-emerald-400"
              : "text-sky-700 dark:text-sky-400"
          }`}
        >
          <Navigation className="w-4 h-4" />
          <span>
            {operationType === "ARR"
              ? lbl("حركة الطائرة (الهبوط)", "Aircraft Movement (Arrival)")
              : lbl("حركة الطائرة (الإقلاع)", "Aircraft Movement (Departure)")}
          </span>
        </span>
        <span className="font-mono text-[10.5px]" style={{ color: THEME.textMuted }}>
          {operationType === "ARR"
            ? `IATA: ${resolveAirportIata(arrStation || selectedFlight.arr)}`
            : `${resolveAirportIata(depStation || selectedFlight.dep)} → ${resolveAirportIata(arrStation || selectedFlight.arr)}${
                computedMvtEta ? ` · ETA ${computedMvtEta}Z` : ""
              }${
                schedDurationMin !== null
                  ? ` (${Math.floor(schedDurationMin / 60)}h${String(schedDurationMin % 60).padStart(2, "0")}m)`
                  : ""
              }`}
        </span>
      </div>

      {operationType === "ARR" ? (
        <div className="grid grid-cols-2 gap-2.5">
          <TimeSlotField
            label={lbl("هبوط / Touchdown", "Touchdown (LDG)")}
            nowLabel={lbl("الآن", "Now")}
            value={localMovement.touchdown}
            disabled={!canEditControls}
            accentClass="text-sky-600 dark:text-sky-400"
            onChange={(v) =>
              setLocalMovement((p) => ({ ...p, touchdown: v }))
            }
            onBlur={(v) =>
              commitMovement({ touchdown: v }, lbl("هبوط", "Touchdown"))
            }
            onStampNow={() =>
              handleMovementStampNow("touchdown", lbl("هبوط", "Touchdown"))
            }
            stampTitle={lbl("تسجيل وقت الهبوط الآن UTC", "Stamp Touchdown UTC now")}
            THEME={THEME}
          />
          <TimeSlotField
            label={lbl("تشوكس أون / Chocks On", "Chocks On")}
            nowLabel={lbl("الآن", "Now")}
            value={localMovement.chocksOn}
            disabled={!canEditControls}
            accentClass="text-emerald-600 dark:text-emerald-400"
            onChange={(v) =>
              setLocalMovement((p) => ({ ...p, chocksOn: v }))
            }
            onBlur={(v) =>
              commitMovement({ chocksOn: v }, lbl("تشوكس أون", "Chocks On"))
            }
            onStampNow={() =>
              handleMovementStampNow("chocksOn", lbl("تشوكس أون", "Chocks On"))
            }
            stampTitle={lbl("تسجيل وقت تشوكس أون الآن UTC", "Stamp Chocks On UTC now")}
            THEME={THEME}
          />
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          <TimeSlotField
            label={lbl("إغلاق الباب", "Door Close")}
            nowLabel={lbl("الآن", "Now")}
            value={localMovement.doorClose}
            disabled={!canEditControls}
            accentClass="text-rose-600 dark:text-rose-400"
            onChange={(v) =>
              setLocalMovement((p) => ({ ...p, doorClose: v }))
            }
            onBlur={(v) =>
              commitMovement({ doorClose: v }, lbl("إغلاق الباب", "Door Close"))
            }
            onStampNow={() =>
              handleMovementStampNow("doorClose", lbl("إغلاق الباب", "Door Close"))
            }
            stampTitle={lbl("تسجيل وقت إغلاق الباب الآن UTC", "Stamp Door Close UTC now")}
            THEME={THEME}
          />
          <TimeSlotField
            label={lbl("شوكس أوف", "Chocks Off")}
            nowLabel={lbl("الآن", "Now")}
            value={localMovement.chocksOff}
            disabled={!canEditControls}
            accentClass="text-sky-600 dark:text-sky-400"
            onChange={(v) =>
              setLocalMovement((p) => ({ ...p, chocksOff: v }))
            }
            onBlur={(v) =>
              commitMovement({ chocksOff: v }, lbl("شوكس أوف", "Chocks Off"))
            }
            onStampNow={() =>
              handleMovementStampNow("chocksOff", lbl("شوكس أوف", "Chocks Off"))
            }
            stampTitle={lbl("تسجيل وقت شوكس أوف الآن UTC", "Stamp Chocks Off UTC now")}
            THEME={THEME}
          />
          <TimeSlotField
            label={lbl("بوش باك", "Push Back")}
            nowLabel={lbl("الآن", "Now")}
            value={localMovement.pushBack}
            disabled={!canEditControls}
            accentClass="text-amber-600 dark:text-amber-400"
            onChange={(v) =>
              setLocalMovement((p) => ({ ...p, pushBack: v }))
            }
            onBlur={(v) =>
              commitMovement({ pushBack: v }, lbl("بوش باك", "Push Back"))
            }
            onStampNow={() =>
              handleMovementStampNow("pushBack", lbl("بوش باك", "Push Back"))
            }
            stampTitle={lbl("تسجيل وقت بوش باك الآن UTC", "Stamp Push Back UTC now")}
            THEME={THEME}
          />
          <TimeSlotField
            label={lbl("تاكسي", "Taxi")}
            nowLabel={lbl("الآن", "Now")}
            value={localMovement.taxi}
            disabled={!canEditControls}
            accentClass="text-indigo-600 dark:text-indigo-400"
            onChange={(v) =>
              setLocalMovement((p) => ({ ...p, taxi: v }))
            }
            onBlur={(v) =>
              commitMovement({ taxi: v }, lbl("تاكسي", "Taxi"))
            }
            onStampNow={() =>
              handleMovementStampNow("taxi", lbl("تاكسي", "Taxi"))
            }
            stampTitle={lbl("تسجيل وقت التاكسي الآن UTC", "Stamp Taxi UTC now")}
            THEME={THEME}
          />
          <TimeSlotField
            label={lbl("إقلاع / Airborne", "Airborne / T/O")}
            nowLabel={lbl("الآن", "Now")}
            value={localMovement.airborne}
            disabled={!canEditControls}
            accentClass="text-emerald-600 dark:text-emerald-400"
            onChange={(v) =>
              setLocalMovement((p) => ({ ...p, airborne: v }))
            }
            onBlur={(v) =>
              commitMovement({ airborne: v }, lbl("إقلاع", "Airborne"))
            }
            onStampNow={() =>
              handleMovementStampNow("airborne", lbl("إقلاع", "Airborne"))
            }
            stampTitle={lbl("تسجيل وقت الإقلاع الآن UTC", "Stamp Airborne UTC now")}
            THEME={THEME}
          />
        </div>
      )}

      {operationType === "DEP" && renderPaxFerryField(true)}

      <div className="space-y-1 pt-1">
        <label
          className="text-[11px] font-semibold flex items-center gap-1"
          style={{ color: THEME.textMuted }}
        >
          <FileText className="w-3 h-3 text-amber-500" />
          <span>{lbl("ملاحظات (اختياري)", "Notes (optional)")}</span>
        </label>
        <input
          type="text"
          value={operationType === "ARR" ? arrNotes : depNotes}
          disabled={!canEditControls}
          onChange={(e) =>
            operationType === "ARR"
              ? setArrNotes(e.target.value)
              : setDepNotes(e.target.value)
          }
          onBlur={(e) => handleNotesBlur(e.target.value)}
          placeholder={lbl("موقف، تأخير، ملاحظة سريعة...", "Stand, delay, quick note...")}
          className="w-full px-3 py-2 sm:py-1.5 rounded-lg border text-xs disabled:opacity-55"
          style={{
            backgroundColor: THEME.card,
            borderColor: THEME.borderLight,
            color: THEME.text,
          }}
        />
      </div>
    </div>
  );

  const isDashboardView = showDashboardTab && activeSection === "dashboard";

  return (
    <div
      dir={gsLang === "en" ? "ltr" : "rtl"}
      className={
        isDashboardView
          ? "max-w-6xl mx-auto py-0 px-0 space-y-2.5 text-xs"
          : "max-w-6xl mx-auto py-1.5 px-1.5 sm:px-0 space-y-3 text-xs"
      }
    >
      {/* Clean Compact Header (shown only for Supervisor Handling Card; Handling Dashboard has its own unified header) */}
      {!isDashboardView && (
      <div
        className="rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-2.5"
        style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
            style={{ background: THEME.gradient, color: "white" }}
          >
            <Building2 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3
              className="text-sm font-bold flex flex-wrap items-center gap-2 truncate"
              style={{ color: THEME.text }}
            >
              <span className="truncate">
                {lbl("خدمات الطيران", "Flight Services")}
              </span>
              {!canManage && (
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                  <Lock className="w-3 h-3" />
                  {lbl("عرض فقط", "View Only")}
                </span>
              )}
            </h3>
            <p
              className="text-[11px] truncate"
              style={{ color: THEME.textMuted }}
            >
              {supervisorName}
            </p>
          </div>
        </div>

        {/* Refresh */}
        <button
          type="button"
          onClick={() => reloadFlights?.()}
          className="p-2 rounded-lg border hover:bg-black/5 dark:hover:bg-white/5 transition cursor-pointer min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-[38px] flex items-center justify-center shrink-0"
          style={{ borderColor: THEME.borderLight, color: THEME.text }}
          title={lbl("تحديث", "Refresh")}
          aria-label={lbl("تحديث", "Refresh")}
        >
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>
      )}

      {isDashboardView ? (
        <GroundServicesManagerDashboard
          flights={flights}
          setFlights={setFlights}
          fleet={fleet}
          settings={settings}
          setSettings={setSettings}
          users={handoverCandidates}
          currentSupervisor={supervisorName}
          canManage={canManage}
          reloadFlights={reloadFlights}
          gsLang={gsLang}
          onPreviewFlight={(flight) => {
            setDashboardPreviewFlight(flight);
            setPreviewOpen(true);
          }}
          onOpenFlightInHandling={null}
          onSwitchToHandling={null}
          THEME={THEME}
        />
      ) : (
        <div className="space-y-3">
          {/* Compact Stepper (desktop) */}
          <div
            className="hidden sm:flex rounded-xl border px-3 py-2 flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px]"
            style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}
          >
            {[
              { n: 1, label: lbl("التاريخ", "Date"), done: Boolean(selectedDate) },
              { n: 2, label: lbl("الرحلة", "Flight"), done: Boolean(selectedFlight) },
              { n: 3, label: lbl("إقلاع / هبوط", "DEP / ARR"), done: Boolean(operationType) },
              { n: 4, label: lbl("بدء المتابعة", "Start"), done: isClaimedByMe },
              {
                n: 5,
                label: lbl("الخدمات والحفظ", "Services & Save"),
                done: gs.sheetStatus === "SAVED" || gs.sheetStatus === "HANDED_OVER",
              },
            ].map((s, i) => {
              const active = currentStep === s.n;
              return (
                <div
                  key={s.n}
                  className="flex items-center gap-1.5 whitespace-nowrap"
                  style={{
                    color: s.done
                      ? "#059669"
                      : active
                      ? "var(--brand-primary, #0284c7)"
                      : THEME.textMuted,
                  }}
                >
                  <span
                    className={`w-4 h-4 rounded-full inline-flex items-center justify-center text-[10px] font-bold font-mono ${
                      s.done
                        ? "bg-emerald-600 text-white"
                        : active
                        ? "bg-sky-600 text-white"
                        : "bg-slate-500/15"
                    }`}
                  >
                    {s.done ? "✓" : s.n}
                  </span>
                  <span className={active || s.done ? "font-semibold" : ""}>
                    {s.label}
                  </span>
                  {i < 4 && (
                    <span className="ms-2 opacity-30" aria-hidden="true">
                      /
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          {/* Mobile Back-to-Flights Bar (when flight is selected on small screen) */}
          {selectedFlight && (
            <button
              type="button"
              onClick={() => {
                setSelectedFlightId("");
                setOperationType("");
              }}
              className="lg:hidden w-full py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 cursor-pointer"
              style={{
                backgroundColor: THEME.card,
                borderColor: THEME.borderLight,
                color: THEME.text,
              }}
            >
              <span className="flex items-center gap-1.5 text-sky-600 dark:text-sky-400">
                <ChevronRight className={`w-4 h-4 ${gsLang === "en" ? "rotate-180" : ""}`} />
                {lbl("تغيير الرحلة أو التاريخ", "Change Flight / Date")}
              </span>
              <span className="font-mono text-[11px]" style={{ color: THEME.textMuted }}>
                {selectedFlight.flightNo} · {selectedDate}
              </span>
            </button>
          )}

          {/* Main Grid: LEFT (Date + Flights) | RIGHT (Flight Workspace) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* LEFT PANEL (hidden on mobile once a flight is picked for zero-clutter field use) */}
            <div
              className={`lg:col-span-4 rounded-xl border p-3.5 space-y-3 ${
                selectedFlight ? "hidden lg:block" : "block"
              }`}
              style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span
                    className="font-bold text-xs flex items-center gap-1.5"
                    style={{ color: THEME.text }}
                  >
                    <Calendar className="w-3.5 h-3.5 text-sky-500" />
                    {lbl("1. اختر التاريخ", "1. Select Date")}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedDate(todayISO())}
                    className="text-[11px] font-bold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                  >
                    {lbl("اليوم", "Today")}
                  </button>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedDate((d) => shiftDateIso(d, -1))}
                    className="p-2.5 sm:p-2 rounded-lg border hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer shrink-0 min-h-[42px] min-w-[42px] sm:min-h-0 sm:min-w-0 flex items-center justify-center"
                    style={{
                      borderColor: THEME.borderLight,
                      backgroundColor: THEME.surfaceSubtle,
                      color: THEME.text,
                    }}
                    title={lbl("اليوم السابق", "Previous Day")}
                  >
                    <ChevronRight className={`w-4 h-4 ${gsLang === "en" ? "rotate-180" : ""}`} />
                  </button>
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value || todayISO())}
                    className="flex-1 px-2.5 py-2 sm:py-1.5 rounded-lg border font-mono font-bold text-xs text-center focus:outline-none focus:ring-1 focus:ring-sky-500 min-h-[42px] sm:min-h-0"
                    style={{
                      backgroundColor: THEME.surfaceSubtle,
                      borderColor: THEME.borderLight,
                      color: THEME.text,
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setSelectedDate((d) => shiftDateIso(d, 1))}
                    className="p-2.5 sm:p-2 rounded-lg border hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer shrink-0 min-h-[42px] min-w-[42px] sm:min-h-0 sm:min-w-0 flex items-center justify-center"
                    style={{
                      borderColor: THEME.borderLight,
                      backgroundColor: THEME.surfaceSubtle,
                      color: THEME.text,
                    }}
                    title={lbl("اليوم التالي", "Next Day")}
                  >
                    <ChevronLeft className={`w-4 h-4 ${gsLang === "en" ? "rotate-180" : ""}`} />
                  </button>
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-xs" style={{ color: THEME.text }}>
                    {lbl("2. اختر الرحلة", "2. Select Flight")}
                  </span>
                  <span
                    className="text-[11px] font-mono tabular-nums"
                    style={{ color: THEME.textMuted }}
                  >
                    {filteredFlights.length} {lbl("رحلة", "flt")}
                  </span>
                </div>

                {flightsOnDate.length > 0 && (
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 absolute start-2.5 top-3 sm:top-2.5 opacity-40" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={lbl("بحث بالرقم أو التسجيل...", "Search flight or reg...")}
                      className="w-full ps-8 pe-3 py-2 sm:py-1.5 rounded-lg border text-xs focus:outline-none focus:ring-1 focus:ring-sky-500 min-h-[40px] sm:min-h-0"
                      style={{
                        backgroundColor: THEME.surfaceSubtle,
                        borderColor: THEME.borderLight,
                        color: THEME.text,
                      }}
                    />
                  </div>
                )}

                <div className="space-y-2 max-h-[500px] overflow-y-auto">
                  {filteredFlights.length === 0 ? (
                    <div
                      className="py-10 text-center space-y-2 text-[11px]"
                      style={{ color: THEME.textMuted }}
                    >
                      <Plane className="w-7 h-7 mx-auto opacity-30" />
                      <div>
                        {lbl("لا توجد رحلات في هذا التاريخ", "No flights on this date")}
                      </div>
                      {nearestAvailableDate && (
                        <button
                          type="button"
                          onClick={() => setSelectedDate(nearestAvailableDate)}
                          className="mt-1 px-3 py-2 rounded-lg border border-dashed text-[11px] font-bold text-sky-600 dark:text-sky-400 hover:bg-sky-500/10 cursor-pointer"
                          style={{ borderColor: "rgba(2,132,199,0.45)" }}
                        >
                          {lbl(
                            `انتقل إلى (${nearestAvailableDate})`,
                            `Jump to (${nearestAvailableDate})`
                          )}
                        </button>
                      )}
                    </div>
                  ) : (
                    filteredFlights.map((f) => {
                      const isSelected = String(f.id) === String(selectedFlightId);
                      const fGs =
                        f.groundServices ||
                        gsRecordsMap[groundServicesLogAPI.getKey(f)] ||
                        gsRecordsMap[String(f.id)] ||
                        {};
                      const sup = fGs.supervisorName;
                      const fDone = serviceDefs.filter(
                        (d) => fGs.services?.[d.key]?.status === "COMPLETED"
                      ).length;
                      const stdHM = String(f.std || "").slice(11, 16) || "—";
                      const staHM = String(f.sta || "").slice(11, 16) || "—";
                      const fStatus = fGs.sheetStatus;

                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => handleSelectFlight(f)}
                          className={`w-full text-start p-3 rounded-xl border transition cursor-pointer flex flex-col gap-1 min-h-[60px] ${
                            isSelected
                              ? "ring-2 ring-sky-500"
                              : "hover:bg-black/5 dark:hover:bg-white/5"
                          }`}
                          style={{
                            backgroundColor: isSelected
                              ? THEME.surfaceSubtle
                              : THEME.card,
                            borderColor: isSelected
                              ? "var(--brand-primary, #0284c7)"
                              : THEME.borderLight,
                          }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono font-bold text-sm sm:text-xs text-sky-600 dark:text-sky-400">
                              {f.flightNo || "FLT"}
                            </span>
                            <span
                              className="font-mono font-bold text-xs sm:text-[11px]"
                              style={{ color: THEME.text }}
                            >
                              {f.acft || "—"}
                            </span>
                          </div>
                          <div
                            className="flex items-center justify-between text-[11px] font-mono tabular-nums"
                            style={{ color: THEME.textMuted }}
                          >
                            <span>
                              <b>{f.dep || "—"}</b> → <b>{f.arr || "—"}</b>
                            </span>
                            <span>
                              {stdHM}Z / {staHM}Z
                            </span>
                          </div>
                          {(sup || fDone > 0 || fStatus) && (
                            <div className="flex items-center justify-between gap-2 pt-0.5 text-[10.5px]">
                              <span
                                className="truncate font-semibold"
                                style={{
                                  color:
                                    fStatus === "HANDED_OVER"
                                      ? "#d97706"
                                      : fStatus === "SAVED"
                                      ? "#059669"
                                      : THEME.textMuted,
                                }}
                              >
                                {sup || lbl("غير مستلمة", "Unclaimed")}
                                {fStatus === "SAVED"
                                  ? ` · ${lbl("محفوظ", "Saved")}`
                                  : fStatus === "HANDED_OVER"
                                  ? ` · ${lbl("مُسلّم", "HO")}`
                                  : ""}
                              </span>
                              {fDone > 0 && (
                                <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums shrink-0">
                                  {fDone}/{totalServicesCount}
                                </span>
                              )}
                            </div>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            {/* RIGHT PANEL */}
            <div
              className={`lg:col-span-8 rounded-xl border p-3.5 sm:p-4 space-y-4 ${
                selectedFlight ? "block" : "hidden lg:block"
              }`}
              style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}
            >
              {!selectedFlight ? (
                <div
                  className="py-24 text-center space-y-2"
                  style={{ color: THEME.textMuted }}
                >
                  <Plane className="w-11 h-11 mx-auto opacity-25 text-sky-500" />
                  <div className="text-sm font-bold" style={{ color: THEME.text }}>
                    {lbl("اختر التاريخ ثم اضغط على الرحلة المطلوبة", "Select a date, then click a flight")}
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Read-only Flight Summary */}
                  <div
                    className="rounded-xl border px-3 py-2.5 flex flex-wrap items-center justify-between gap-2"
                    style={{
                      backgroundColor: THEME.surfaceSubtle,
                      borderColor: THEME.borderLight,
                    }}
                  >
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <span className="font-mono font-bold text-sm text-sky-600 dark:text-sky-400">
                        {selectedFlight.flightNo}
                      </span>
                      <span
                        className="font-mono font-bold text-xs"
                        style={{ color: THEME.text }}
                      >
                        {selectedFlight.dep} → {selectedFlight.arr}
                      </span>
                      <span
                        className="font-mono text-xs"
                        style={{ color: THEME.textMuted }}
                      >
                        · {selectedFlight.acft || "REG"}
                      </span>
                      <span
                        className="font-mono text-[11px] tabular-nums flex items-center gap-1"
                        style={{ color: THEME.textMuted }}
                      >
                        <Lock className="w-2.5 h-2.5" />
                        ETD {String(selectedFlight.std || "").slice(11, 16) || "—"}Z · ETA{" "}
                        {String(selectedFlight.sta || "").slice(11, 16) || "—"}Z
                      </span>
                    </div>
                    <div className="text-[11px]" style={{ color: THEME.textMuted }}>
                      {lbl("المشرف:", "Supervisor:")}{" "}
                      <b style={{ color: THEME.text }}>
                        {gs.supervisorName || lbl("غير مستلمة", "Not claimed")}
                      </b>
                    </div>
                  </div>

                  {/* Step 3: Sequential DEP -> ARR */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-xs" style={{ color: THEME.text }}>
                        {lbl("اختر مرحلة العملية", "Operation Phase")}
                      </span>
                      {!isDepSaved && (
                        <span className="text-[10.5px] font-semibold text-sky-600 dark:text-sky-400">
                          {lbl(
                            "أكمل واحفظ الإقلاع لفتح الهبوط",
                            "Save Departure to unlock Arrival"
                          )}
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setOperationType("DEP")}
                        className={`p-3 rounded-xl border text-start transition cursor-pointer flex items-center justify-between gap-2 min-h-[58px] ${
                          operationType === "DEP"
                            ? "bg-sky-600 text-white border-sky-600"
                            : "hover:bg-sky-500/10"
                        }`}
                        style={
                          operationType === "DEP"
                            ? undefined
                            : {
                                backgroundColor: THEME.surfaceSubtle,
                                borderColor: THEME.borderLight,
                                color: THEME.text,
                              }
                        }
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <PlaneTakeoff className="w-5 h-5 shrink-0" />
                          <div className="min-w-0">
                            <div className="font-bold text-xs truncate">
                              {lbl("1. إقلاع (DEP)", "1. Departure")}
                            </div>
                            <div className="font-mono text-[10.5px] opacity-85 tabular-nums truncate">
                              {selectedFlight.dep || "—"} ·{" "}
                              {String(selectedFlight.std || "").slice(11, 16) || "—"}Z
                            </div>
                          </div>
                        </div>
                        {hasDepData && <Check className="w-4 h-4 shrink-0" />}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (!isDepSaved && !hasArrData && !canManage) {
                            showToast(
                              lbl(
                                "يتم فتح الهبوط بعد حفظ الإقلاع",
                                "Arrival unlocks after saving Departure"
                              ),
                              "info"
                            );
                            return;
                          }
                          setOperationType("ARR");
                        }}
                        className={`p-3 rounded-xl border text-start transition cursor-pointer flex items-center justify-between gap-2 min-h-[58px] ${
                          operationType === "ARR"
                            ? "bg-emerald-600 text-white border-emerald-600"
                            : isDepSaved || hasArrData
                            ? "hover:bg-emerald-500/10"
                            : "opacity-70 hover:bg-emerald-500/5"
                        }`}
                        style={
                          operationType === "ARR"
                            ? undefined
                            : {
                                backgroundColor: THEME.surfaceSubtle,
                                borderColor: THEME.borderLight,
                                color: THEME.text,
                              }
                        }
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <PlaneLanding className="w-5 h-5 shrink-0" />
                          <div className="min-w-0">
                            <div className="font-bold text-xs truncate flex items-center gap-1">
                              <span>{lbl("2. هبوط (ARR)", "2. Arrival")}</span>
                              {!isDepSaved && !hasArrData && <Lock className="w-3 h-3 opacity-60 shrink-0" />}
                            </div>
                            <div className="font-mono text-[10.5px] opacity-85 tabular-nums truncate">
                              {selectedFlight.arr || "—"} ·{" "}
                              {String(selectedFlight.sta || "").slice(11, 16) || "—"}Z
                            </div>
                          </div>
                        </div>
                        {hasArrData && <Check className="w-4 h-4 shrink-0" />}
                      </button>
                    </div>
                  </div>

                  {operationType && (
                    <>
                      {/* Step 4: Start / Claim */}
                      <div
                        className={`rounded-xl border p-3 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 ${
                          isClaimedByMe
                            ? "bg-emerald-500/10 border-emerald-500/35"
                            : isClaimedByOther
                            ? "bg-amber-500/10 border-amber-500/35"
                            : "bg-sky-500/5 border-sky-500/30"
                        }`}
                      >
                        <div className="space-y-0.5">
                          <div
                            className="font-bold text-xs flex items-center gap-1.5"
                            style={{ color: THEME.text }}
                          >
                            <ShieldCheck
                              className={`w-4 h-4 shrink-0 ${
                                isClaimedByMe
                                  ? "text-emerald-600 dark:text-emerald-400"
                                  : isClaimedByOther
                                  ? "text-amber-600 dark:text-amber-400"
                                  : "text-sky-600 dark:text-sky-400"
                              }`}
                            />
                            <span>
                              {isClaimedByMe
                                ? lbl(
                                    gs.sheetStatus === "SAVED"
                                      ? `محفوظ باسمك (${supervisorName}) — يمكنك التعديل والحفظ`
                                      : `الجلسة نشطة باسمك (${supervisorName}) — لا تنتهي إلا عند الحفظ`,
                                    gs.sheetStatus === "SAVED"
                                      ? `Saved by (${supervisorName}) — editable`
                                      : `Session active (${supervisorName}) — stays open until Save`
                                  )
                                : isClaimedByOther
                                ? lbl(
                                    `مستلمة بواسطة (${gs.supervisorName})`,
                                    `Claimed by (${gs.supervisorName})`
                                  )
                                : lbl(
                                    "اضغط «بدء للخدمات» لفتح الجلسة وتفعيل الإدخال",
                                    "Tap 'Start Services' to open session & unlock inputs"
                                  )}
                            </span>
                          </div>
                          {gs.claimedAt && (
                            <div
                              className="text-[10.5px] font-mono tabular-nums"
                              style={{ color: THEME.textMuted }}
                            >
                              {lbl("الاستلام:", "Claimed:")}{" "}
                              {String(gs.claimedAt).slice(11, 16)} UTC
                              {gs.savedAt
                                ? ` · ${lbl("حفظ:", "Saved:")} ${String(gs.savedAt).slice(11, 16)} UTC`
                                : ""}
                            </div>
                          )}
                        </div>

                        {canManage && !isClaimedByMe && (
                          <button
                            type="button"
                            onClick={handleStartTracking}
                            className="px-4 py-2.5 sm:py-2 rounded-lg text-xs font-bold text-white transition flex items-center justify-center gap-2 cursor-pointer shrink-0 min-h-[42px] sm:min-h-0"
                            style={{
                              background: isClaimedByOther
                                ? "#d97706"
                                : THEME.gradient,
                            }}
                          >
                            <ShieldCheck className="w-4 h-4" />
                            <span>
                              {isClaimedByOther
                                ? lbl("استلام بالهاند أوفر", "Take Over")
                                : lbl("بدء للخدمات", "Start Services")}
                            </span>
                          </button>
                        )}
                      </div>

                      {/* Clean Station (View Only) */}
                      <div
                        className="rounded-xl border p-3 flex items-center gap-2.5 min-w-0"
                        style={{
                          backgroundColor: THEME.surfaceSubtle,
                          borderColor: THEME.borderLight,
                        }}
                      >
                        <div
                          className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border"
                          style={{
                            backgroundColor: THEME.card,
                            borderColor: THEME.borderLight,
                          }}
                        >
                          <Building2 className="w-4 h-4 text-sky-500" />
                        </div>
                        <div className="min-w-0">
                          <div
                            className="text-[10.5px] font-semibold flex items-center gap-1"
                            style={{ color: THEME.textMuted }}
                          >
                            <Lock className="w-2.5 h-2.5 shrink-0" />
                            <span>{lbl("المحطة (للمشاهدة فقط)", "Station (View Only)")}</span>
                          </div>
                          <div
                            className="font-mono font-black text-base leading-tight tracking-wide truncate"
                            style={{ color: THEME.text }}
                          >
                            {operationType === "ARR"
                              ? String(arrStation || selectedFlight.arr || "—").toUpperCase()
                              : String(depStation || selectedFlight.dep || "—").toUpperCase()}
                            <span
                              className="ms-2 text-[11px] font-semibold"
                              style={{ color: THEME.textMuted }}
                            >
                              ({resolveAirportIata(operationType === "ARR" ? arrStation || selectedFlight.arr : depStation || selectedFlight.dep)})
                            </span>
                          </div>
                        </div>
                      </div>

                      {operationType === "ARR" && (
                        <>
                          {renderAircraftMovementCard()}
                          {renderPaxFerryField(false)}
                          <button
                            type="button"
                            disabled={!canGenerateMvt}
                            onClick={handleOpenMvtModal}
                            className="w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-xl bg-[#16325c] hover:bg-[#1e4075] disabled:opacity-40 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed transition min-h-[42px] sm:min-h-0"
                            title={lbl(
                              "توليد رسالة الحركة القياسية IATA MVT للوصول",
                              "Generate Arrival IATA MVT message"
                            )}
                          >
                            <Send className="w-4 h-4" />
                            <span>{lbl("توليد MVT الوصول", "Generate Arrival MVT")}</span>
                          </button>
                        </>
                      )}

                      {/* 1. FUEL REQUEST (FIRST AT BEGINNING OF SERVICES) */}
                      <div
                        className={`rounded-xl border p-3.5 space-y-2.5 transition ${
                          fuelStatus === "COMPLETED"
                            ? "bg-emerald-500/10 border-emerald-500/40"
                            : fuelStatus === "IN_PROGRESS"
                            ? "bg-amber-500/10 border-amber-500/40"
                            : fuelStatus === "REQUESTED"
                            ? "bg-sky-500/10 border-sky-500/40"
                            : ""
                        }`}
                        style={
                          fuelStatus === "IDLE"
                            ? {
                                backgroundColor: THEME.surfaceSubtle,
                                borderColor: THEME.borderLight,
                              }
                            : undefined
                        }
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span
                            className="text-xs font-bold flex items-center gap-1.5"
                            style={{ color: THEME.text }}
                          >
                            <Fuel className="w-4 h-4 text-amber-500" />
                            <span>{lbl("طلب الوقود", "Fuel Request")}</span>
                            {fuelRounds.length > 1 && (
                              <span className="font-mono text-amber-600 dark:text-amber-400">
                                · {fuelRounds.length}×
                              </span>
                            )}
                            <span
                              className="text-[10.5px] font-semibold"
                              style={{
                                color:
                                  fuelStatus === "COMPLETED"
                                    ? "#059669"
                                    : fuelStatus === "IN_PROGRESS"
                                    ? "#d97706"
                                    : fuelStatus === "REQUESTED"
                                    ? "#0284c7"
                                    : THEME.textMuted,
                              }}
                            >
                              ·{" "}
                              {fuelStatus === "COMPLETED"
                                ? lbl("تم", "Done")
                                : fuelStatus === "IN_PROGRESS"
                                ? lbl("جاري", "Active")
                                : fuelStatus === "REQUESTED"
                                ? lbl("مطلوب", "Req")
                                : lbl("جاهز", "Ready")}
                            </span>
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={!canEditControls}
                              onClick={handleAddFuelRound}
                              className="px-2.5 py-1.5 sm:py-1 rounded-lg border text-[10.5px] font-bold flex items-center gap-1 text-amber-600 dark:text-amber-400 hover:bg-amber-500/10 disabled:opacity-40 cursor-pointer"
                              style={{ borderColor: THEME.borderLight }}
                            >
                              <Plus className="w-3 h-3" />
                              {lbl("طلب آخر", "Add")}
                            </button>
                            {(fuelStatus !== "IDLE" || localFueling.quantity) && (
                              <button
                                type="button"
                                disabled={!canEditControls}
                                onClick={handleFuelReset}
                                className="p-1.5 sm:p-1 rounded-lg border hover:bg-black/5 disabled:opacity-40 cursor-pointer"
                                style={{
                                  borderColor: THEME.borderLight,
                                  color: THEME.textMuted,
                                }}
                                title={lbl("مسح", "Reset")}
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="space-y-2.5">
                          {fuelRounds.map((fr, rIdx) => (
                            <div key={fr.id || rIdx} className="space-y-1.5">
                              {fuelRounds.length > 1 && (
                                <div
                                  className="flex items-center justify-between text-[10.5px] font-mono pt-1 border-t"
                                  style={{ color: THEME.textMuted, borderColor: THEME.borderLight }}
                                >
                                  <span>{lbl(`طلب رقم ${rIdx + 1}`, `Request #${rIdx + 1}`)}</span>
                                  <button
                                    type="button"
                                    disabled={!canEditControls}
                                    onClick={() => handleRemoveFuelRound(rIdx)}
                                    className="text-rose-500 hover:underline flex items-center gap-0.5 cursor-pointer disabled:opacity-40"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                    {lbl("حذف", "Remove")}
                                  </button>
                                </div>
                              )}
                              <div className="grid grid-cols-3 gap-2">
                                <TimeSlotField
                                  label={lbl("الطلب", "Request")}
                                  value={fr.requestTime}
                                  disabled={!canEditControls}
                                  accentClass="text-sky-600 dark:text-sky-400"
                                  onChange={(v) => handleFuelRoundChange(rIdx, "requestTime", v)}
                                  onBlur={(v) => handleFuelRoundBlur(rIdx, "requestTime", v)}
                                  onStampNow={() => handleFuelRoundStampNow(rIdx, "requestTime", lbl("توقيت الطلب", "Request"))}
                                  stampTitle={lbl("تسجيل الوقت الحالي UTC", "Stamp UTC now")}
                                  nowLabel={lbl("الآن", "Now")}
                                  THEME={THEME}
                                />
                                <TimeSlotField
                                  label={lbl("البدء", "Start")}
                                  value={fr.startTime}
                                  disabled={!canEditControls}
                                  accentClass="text-amber-600 dark:text-amber-400"
                                  onChange={(v) => handleFuelRoundChange(rIdx, "startTime", v)}
                                  onBlur={(v) => handleFuelRoundBlur(rIdx, "startTime", v)}
                                  onStampNow={() => handleFuelRoundStampNow(rIdx, "startTime", lbl("توقيت البدء", "Start"))}
                                  stampTitle={lbl("تسجيل الوقت الحالي UTC", "Stamp UTC now")}
                                  nowLabel={lbl("الآن", "Now")}
                                  THEME={THEME}
                                />
                                <TimeSlotField
                                  label={lbl("الانتهاء", "End")}
                                  value={fr.endTime}
                                  disabled={!canEditControls}
                                  accentClass="text-emerald-600 dark:text-emerald-400"
                                  onChange={(v) => handleFuelRoundChange(rIdx, "endTime", v)}
                                  onBlur={(v) => handleFuelRoundBlur(rIdx, "endTime", v)}
                                  onStampNow={() => handleFuelRoundStampNow(rIdx, "endTime", lbl("توقيت الانتهاء", "End"))}
                                  stampTitle={lbl("تسجيل الوقت الحالي UTC", "Stamp UTC now")}
                                  nowLabel={lbl("الآن", "Now")}
                                  THEME={THEME}
                                />
                              </div>
                            </div>
                          ))}
                          <div className="flex items-center gap-2 pt-1">
                            <label className="text-[11px] font-bold shrink-0" style={{ color: THEME.textMuted }}>
                              {lbl("الكمية (L/KG):", "Qty (L/KG):")}
                            </label>
                            <input
                              type="text"
                              value={localFueling.quantity || ""}
                              disabled={!canEditControls}
                              onChange={(e) => setLocalFueling((p) => ({ ...p, quantity: e.target.value }))}
                              onBlur={(e) => handleFuelQtyBlur(e.target.value)}
                              placeholder="e.g. 5000 L"
                              className="flex-1 max-w-[200px] px-3 py-2 sm:py-1.5 rounded-lg border font-mono font-bold text-xs text-center disabled:opacity-50"
                              style={{
                                backgroundColor: THEME.card,
                                borderColor: THEME.borderLight,
                                color: THEME.text,
                              }}
                            />
                          </div>
                        </div>
                      </div>

                      {/* 2. SERVICES GRID with Multiple Requests (+ Round) Support */}
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span
                            className="font-bold text-xs flex items-center gap-1.5"
                            style={{ color: THEME.text }}
                          >
                            <Wrench className="w-3.5 h-3.5 text-emerald-500" />
                            {lbl("الخدمات الأرضية", "Ground Services")}
                            <span className="font-mono text-emerald-600 dark:text-emerald-400 tabular-nums">
                              · {doneCount}/{totalServicesCount}
                            </span>
                          </span>
                          <span
                            className="text-[10.5px]"
                            style={{ color: THEME.textMuted }}
                          >
                            {lbl(
                              "اضغط اسم الوقت للتسجيل الآن · «+» للطلب أكثر من مرة",
                              "Tap time label to stamp now · '+' to request again"
                            )}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {serviceDefs.map((card) => {
                            const st = localServices[card.key] || {
                              status: "IDLE",
                              requestTime: "",
                              startTime: "",
                              endTime: "",
                              rounds: [],
                            };
                            const rounds = normalizeServiceRounds(st);
                            const derived = st.status || "IDLE";
                            const isComplete = derived === "COMPLETED";
                            const isProgress = derived === "IN_PROGRESS";
                            const isRequested = derived === "REQUESTED";
                            const titleLabel = lbl(card.ar, card.en);
                            const hasAnyValue =
                              rounds.some(
                                (r) => r.requestTime || r.startTime || r.endTime
                              ) || derived !== "IDLE";

                            return (
                              <div
                                key={card.key}
                                className={`rounded-xl border p-2.5 space-y-2 transition ${
                                  isComplete
                                    ? "bg-emerald-500/10 border-emerald-500/40"
                                    : isProgress
                                    ? "bg-amber-500/10 border-amber-500/40"
                                    : isRequested
                                    ? "bg-sky-500/10 border-sky-500/40"
                                    : ""
                                }`}
                                style={
                                  !isComplete && !isProgress && !isRequested
                                    ? {
                                        backgroundColor: THEME.surfaceSubtle,
                                        borderColor: THEME.borderLight,
                                      }
                                    : undefined
                                }
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <span
                                      className="font-bold text-xs truncate"
                                      style={{ color: THEME.text }}
                                    >
                                      {titleLabel}
                                    </span>
                                    {rounds.length > 1 && (
                                      <span className="font-mono text-[10px] font-bold text-sky-600 dark:text-sky-400 shrink-0">
                                        {rounds.length}×
                                      </span>
                                    )}
                                    <span
                                      className="text-[10px] font-semibold shrink-0"
                                      style={{
                                        color: isComplete
                                          ? "#059669"
                                          : isProgress
                                          ? "#d97706"
                                          : isRequested
                                          ? "#0284c7"
                                          : THEME.textMuted,
                                      }}
                                    >
                                      ·{" "}
                                      {isComplete
                                        ? lbl("تم", "Done")
                                        : isProgress
                                        ? lbl("جاري", "Active")
                                        : isRequested
                                        ? lbl("مطلوبة", "Req")
                                        : lbl("جاهزة", "Ready")}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                      type="button"
                                      disabled={!canEditControls}
                                      onClick={() =>
                                        handleAddServiceRound(card.key, titleLabel)
                                      }
                                      className="min-h-[34px] sm:min-h-0 px-2 py-1 rounded-lg border text-[10.5px] font-bold flex items-center gap-0.5 text-sky-600 dark:text-sky-400 hover:bg-sky-500/10 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                                      style={{ borderColor: THEME.borderLight }}
                                      title={lbl("طلب الخدمة مرة أخرى", "Request this service again")}
                                    >
                                      <Plus className="w-3.5 h-3.5" />
                                      <span className="hidden sm:inline">{lbl("تكرار", "Add")}</span>
                                    </button>
                                    <button
                                      type="button"
                                      disabled={!canEditControls}
                                      onClick={() =>
                                        handleServiceQuickTick(card.key, titleLabel)
                                      }
                                      className="min-h-[34px] min-w-[34px] sm:min-h-0 sm:min-w-0 p-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white cursor-pointer disabled:cursor-not-allowed flex items-center justify-center"
                                      title={lbl("تأكيد (/)", "Mark done (/)")}
                                    >
                                      <Check className="w-3.5 h-3.5" />
                                    </button>
                                    {hasAnyValue && (
                                      <button
                                        type="button"
                                        disabled={!canEditControls}
                                        onClick={() =>
                                          handleServiceReset(card.key, titleLabel)
                                        }
                                        className="min-h-[34px] min-w-[34px] sm:min-h-0 sm:min-w-0 p-1.5 rounded-lg border hover:bg-black/5 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed flex items-center justify-center"
                                        style={{
                                          borderColor: THEME.borderLight,
                                          color: THEME.textMuted,
                                        }}
                                        title={lbl("مسح", "Reset")}
                                      >
                                        <RotateCcw className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </div>

                                <div className="space-y-2">
                                  {rounds.map((round, rIdx) => (
                                    <div key={round.id || rIdx} className="space-y-1">
                                      {rounds.length > 1 && (
                                        <div
                                          className="flex items-center justify-between text-[10px] font-mono pt-1 border-t"
                                          style={{
                                            color: THEME.textMuted,
                                            borderColor: THEME.borderLight,
                                          }}
                                        >
                                          <span>
                                            {lbl(`طلب #${rIdx + 1}`, `Req #${rIdx + 1}`)}
                                          </span>
                                          <button
                                            type="button"
                                            disabled={!canEditControls}
                                            onClick={() =>
                                              handleRemoveServiceRound(card.key, rIdx)
                                            }
                                            className="text-rose-500 hover:underline flex items-center gap-0.5 cursor-pointer disabled:opacity-40"
                                          >
                                            <Trash2 className="w-2.5 h-2.5" />
                                            {lbl("حذف", "Remove")}
                                          </button>
                                        </div>
                                      )}
                                      <div className="grid grid-cols-3 gap-1.5">
                                        <TimeSlotField
                                          label={lbl("الطلب", "Request")}
                                          value={round.requestTime}
                                          disabled={!canEditControls}
                                          accentClass="text-sky-600 dark:text-sky-400"
                                          onChange={(v) =>
                                            handleRoundFieldChange(
                                              card.key,
                                              rIdx,
                                              "requestTime",
                                              v
                                            )
                                          }
                                          onBlur={(v) =>
                                            handleRoundFieldBlur(
                                              card.key,
                                              rIdx,
                                              "requestTime",
                                              v
                                            )
                                          }
                                          onStampNow={() =>
                                            handleRoundStampNow(
                                              card.key,
                                              rIdx,
                                              "requestTime",
                                              titleLabel,
                                              lbl("الطلب", "Request")
                                            )
                                          }
                                          stampTitle={lbl("تسجيل الوقت الآن UTC", "Stamp UTC now")}
                                          nowLabel={lbl("الآن", "Now")}
                                          THEME={THEME}
                                        />
                                        <TimeSlotField
                                          label={lbl("البدء", "Start")}
                                          value={round.startTime}
                                          disabled={!canEditControls}
                                          accentClass="text-amber-600 dark:text-amber-400"
                                          onChange={(v) =>
                                            handleRoundFieldChange(
                                              card.key,
                                              rIdx,
                                              "startTime",
                                              v
                                            )
                                          }
                                          onBlur={(v) =>
                                            handleRoundFieldBlur(
                                              card.key,
                                              rIdx,
                                              "startTime",
                                              v
                                            )
                                          }
                                          onStampNow={() =>
                                            handleRoundStampNow(
                                              card.key,
                                              rIdx,
                                              "startTime",
                                              titleLabel,
                                              lbl("البدء", "Start")
                                            )
                                          }
                                          stampTitle={lbl("تسجيل الوقت الآن UTC", "Stamp UTC now")}
                                          nowLabel={lbl("الآن", "Now")}
                                          THEME={THEME}
                                        />
                                        <TimeSlotField
                                          label={lbl("الانتهاء", "End")}
                                          value={round.endTime}
                                          disabled={!canEditControls}
                                          accentClass="text-emerald-600 dark:text-emerald-400"
                                          onChange={(v) =>
                                            handleRoundFieldChange(
                                              card.key,
                                              rIdx,
                                              "endTime",
                                              v
                                            )
                                          }
                                          onBlur={(v) =>
                                            handleRoundFieldBlur(
                                              card.key,
                                              rIdx,
                                              "endTime",
                                              v
                                            )
                                          }
                                          onStampNow={() =>
                                            handleRoundStampNow(
                                              card.key,
                                              rIdx,
                                              "endTime",
                                              titleLabel,
                                              lbl("الانتهاء", "End")
                                            )
                                          }
                                          stampTitle={lbl("تسجيل الوقت الآن UTC", "Stamp UTC now")}
                                          nowLabel={lbl("الآن", "Now")}
                                          THEME={THEME}
                                        />
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {operationType !== "ARR" && renderAircraftMovementCard()}

                      {/* FINISH ACTION BAR — Save + Generate MVT + Handover */}
                      <div
                        className="rounded-xl border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                        style={{
                          backgroundColor: THEME.surfaceSubtle,
                          borderColor: THEME.borderLight,
                        }}
                      >
                        <div className="grid grid-cols-2 sm:flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={!canEditControls || isSaving}
                            onClick={handleSaveSheet}
                            className="px-4 py-2.5 sm:py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed transition min-h-[42px] sm:min-h-0"
                          >
                            <Save className="w-4 h-4" />
                            <span>
                              {operationType === "DEP"
                                ? lbl("حفظ الإقلاع وفتح الهبوط", "Save DEP & Unlock ARR")
                                : lbl("حفظ الشيت", "Save Sheet")}
                            </span>
                          </button>

                          {operationType !== "ARR" && (
                            <button
                              type="button"
                              disabled={!canGenerateMvt}
                              onClick={handleOpenMvtModal}
                              className="px-4 py-2.5 sm:py-2 rounded-lg bg-[#16325c] hover:bg-[#1e4075] disabled:opacity-40 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed transition min-h-[42px] sm:min-h-0"
                              title={lbl(
                                "توليد رسالة الحركة القياسية IATA MVT بأكواد IATA وحساب ETA تلقائياً",
                                "Generate IATA MVT with IATA codes & calculated ETA"
                              )}
                            >
                              <Send className="w-4 h-4" />
                              <span>{lbl("توليد MVT", "Generate MVT")}</span>
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={!canEditControls || isSaving}
                            onClick={handleOpenHandoverModal}
                            className={`${
                              operationType === "ARR" ? "col-span-1" : "col-span-2 sm:col-span-1"
                            } px-4 py-2.5 sm:py-2 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-45 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed transition min-h-[42px] sm:min-h-0`}
                          >
                            <ArrowLeftRight className="w-4 h-4" />
                            <span>{lbl("هاند أوفر", "Handover")}</span>
                          </button>
                        </div>

                        {(() => {
                          const isCompletedForReport = isFlightHandlingCompleted(
                            previewFlight || selectedFlight,
                            serviceDefs
                          );
                          if (!isCompletedForReport) {
                            return (
                              <div
                                className="px-3 py-2 rounded-lg border text-[11px] font-semibold flex items-center gap-1.5"
                                style={{
                                  borderColor: "rgba(245,158,11,0.35)",
                                  backgroundColor: "rgba(245,158,11,0.08)",
                                  color: THEME.text,
                                }}
                              >
                                <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                                <span>
                                  {lbl(
                                    "تقرير الخدمات يظهر بعد اكتمال الرحلة عبر تقارير الداشبورد",
                                    "Report unlocks after flight completion in Dashboard Reports"
                                  )}
                                </span>
                              </div>
                            );
                          }
                          if (showDashboardTab) {
                            return (
                              <button
                                type="button"
                                onClick={() => setActiveSection("dashboard")}
                                className="px-3.5 py-2 rounded-lg bg-[#16325c] hover:bg-[#1e4075] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition min-h-[40px] sm:min-h-0"
                              >
                                <BarChart3 className="w-3.5 h-3.5" />
                                <span>{lbl("عرض التقرير في الداشبورد", "Open Report in Dashboard")}</span>
                              </button>
                            );
                          }
                          return (
                            <div
                              className="px-3 py-2 rounded-lg border text-[11px] font-semibold flex items-center gap-1.5"
                              style={{
                                borderColor: "rgba(5,150,105,0.35)",
                                backgroundColor: "rgba(5,150,105,0.08)",
                                color: "#059669",
                              }}
                            >
                              <Check className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                {lbl(
                                  "الرحلة مكتملة — التقرير متاح في تقارير الداشبورد",
                                  "Completed — Report available in Dashboard Reports"
                                )}
                              </span>
                            </div>
                          );
                        })()}
                      </div>

                      {/* Handover Log */}
                      {gs.handoverLog.length > 0 && (
                        <div
                          className="rounded-xl border p-3 space-y-1.5"
                          style={{
                            backgroundColor: THEME.surfaceSubtle,
                            borderColor: THEME.borderLight,
                          }}
                        >
                          <div
                            className="text-[10.5px] font-bold flex items-center gap-1.5"
                            style={{ color: THEME.textMuted }}
                          >
                            <ArrowLeftRight className="w-3 h-3 text-sky-500" />
                            {lbl("سجل الاستلام والهاند أوفر", "Claim & Handover Log")}
                          </div>
                          <div className="space-y-1 max-h-28 overflow-y-auto text-[10.5px] font-mono">
                            {gs.handoverLog.slice(0, 8).map((entry, idx) => (
                              <div
                                key={idx}
                                className="flex items-center justify-between gap-2"
                              >
                                <span className="truncate" style={{ color: THEME.text }}>
                                  {entry.type === "HANDOVER"
                                    ? `${entry.from} → ${entry.to}${entry.note ? ` (${entry.note})` : ""}`
                                    : `${lbl("استلام:", "Claim:")} ${entry.to}`}
                                </span>
                                <span
                                  className="shrink-0 tabular-nums"
                                  style={{ color: THEME.textMuted }}
                                >
                                  {String(entry.at || "").slice(11, 16)} UTC
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Handover Recipient Modal */}
      {handoverOpen && (
        <div
          className="fixed inset-0 z-[1000] bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-3"
          onClick={() => setHandoverOpen(false)}
        >
          <div
            dir={gsLang === "en" ? "ltr" : "rtl"}
            className="w-full max-w-md rounded-2xl border shadow-2xl p-4 space-y-3.5"
            style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h4
                className="text-sm font-bold flex items-center gap-2"
                style={{ color: THEME.text }}
              >
                <ArrowLeftRight className="w-4 h-4 text-amber-500" />
                {lbl("تسليم وردية (Handover)", "Shift Handover")}
              </h4>
              <button
                type="button"
                onClick={() => setHandoverOpen(false)}
                className="p-1.5 rounded hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                style={{ color: THEME.textMuted }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-[11px]" style={{ color: THEME.textMuted }}>
              {lbl(
                `الرحلة ${selectedFlight?.flightNo || ""} — من (${supervisorName}) إلى:`,
                `Flight ${selectedFlight?.flightNo || ""} — from (${supervisorName}) to:`
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold" style={{ color: THEME.text }}>
                {lbl("اختر المستخدم المستلم", "Select Recipient User")}
              </label>
              <select
                value={handoverTarget}
                onChange={(e) => setHandoverTarget(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-amber-500"
                style={{
                  backgroundColor: THEME.surfaceSubtle,
                  borderColor: THEME.borderLight,
                  color: THEME.text,
                }}
              >
                <option value="">
                  {handoverTargetsExcludingMe.length > 0
                    ? lbl("— اختر مستخدم خدمات طيران —", "— Select Flight Services user —")
                    : lbl("— لا يوجد مستخدمون معيّنون كخدمات طيران —", "— No Flight Services users assigned —")}
                </option>
                {handoverTargetsExcludingMe.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                    {c.department ? ` — ${c.department}` : c.role ? ` (${c.role})` : ""}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold" style={{ color: THEME.text }}>
                {lbl("ملاحظة التسليم (اختياري)", "Handover Note (optional)")}
              </label>
              <input
                type="text"
                value={handoverNote}
                onChange={(e) => setHandoverNote(e.target.value)}
                placeholder={lbl(
                  "مثال: بانتظار تعبئة الوقود...",
                  "e.g. Waiting for fueling..."
                )}
                className="w-full px-3 py-2.5 rounded-lg border text-xs focus:outline-none focus:ring-1 focus:ring-amber-500"
                style={{
                  backgroundColor: THEME.surfaceSubtle,
                  borderColor: THEME.borderLight,
                  color: THEME.text,
                }}
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setHandoverOpen(false)}
                className="px-3.5 py-2 rounded-lg border text-xs font-semibold cursor-pointer"
                style={{ borderColor: THEME.borderLight, color: THEME.textMuted }}
              >
                {lbl("إلغاء", "Cancel")}
              </button>
              <button
                type="button"
                disabled={isSaving || !handoverTarget}
                onClick={handleConfirmHandover}
                className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-45 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>{lbl("تأكيد الهاند أوفر", "Confirm Handover")}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MVT Movement Message Generator Modal */}
      {mvtModalOpen && selectedFlight && (
        <div
          className="fixed inset-0 z-[1000] bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-3"
          onClick={() => setMvtModalOpen(false)}
        >
          <div
            dir={gsLang === "en" ? "ltr" : "rtl"}
            className="w-full max-w-md rounded-2xl border shadow-2xl p-4 space-y-3"
            style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h4
                className="text-sm font-bold flex items-center gap-2"
                style={{ color: THEME.text }}
              >
                <Send className="w-4 h-4 text-sky-500" />
                {lbl("رسالة حركة الطائرة (IATA MVT)", "IATA MVT Movement Message")}
              </h4>
              <button
                type="button"
                onClick={() => setMvtModalOpen(false)}
                className="p-1.5 rounded hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                style={{ color: THEME.textMuted }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <textarea
              rows={6}
              dir="ltr"
              value={mvtDraftText}
              onChange={(e) => setMvtDraftText(e.target.value)}
              className="w-full p-3 rounded-xl border font-mono text-xs leading-relaxed focus:outline-none focus:ring-1 focus:ring-sky-500"
              style={{
                backgroundColor: THEME.surfaceSubtle,
                borderColor: THEME.borderLight,
                color: THEME.text,
              }}
            />
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={handleCopyMvt}
                className="px-3 py-2 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                style={{ borderColor: THEME.borderLight, color: THEME.text }}
              >
                <Copy className="w-3.5 h-3.5 text-sky-500" />
                <span>{lbl("نسخ", "Copy")}</span>
              </button>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(mvtDraftText)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>WhatsApp</span>
              </a>
              <button
                type="button"
                disabled={!canEditControls}
                onClick={handleSaveMvtToFlight}
                className="px-3.5 py-2 rounded-lg bg-[#16325c] hover:bg-[#1e4075] disabled:opacity-45 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{lbl("حفظ بالرحلة", "Save")}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Inline Preview Modal for Filled Ground Handling Sheet */}
      {previewOpen && activePreviewFlight && (
        <div
          className="fixed inset-0 z-[999] bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-3"
          onClick={closePreviewModal}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-slate-300 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-3 sm:px-4 py-2.5 bg-slate-100 border-b border-slate-200 flex items-center justify-between gap-2">
              <span className="font-bold text-slate-800 text-xs truncate">
                Ground Handling Sheet — {activePreviewFlight.flightNo} (
                {activePreviewFlight.acft})
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    printGroundHandlingSheet({
                      flight: activePreviewFlight,
                      fleet,
                      settings,
                    })
                  }
                  className="px-3 py-1.5 rounded-lg bg-[#16325c] hover:bg-[#1e4075] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{lbl("طباعة / PDF", "Print / PDF")}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadGroundHandlingSheetHtml({
                      flight: activePreviewFlight,
                      fleet,
                      settings,
                    })
                  }
                  className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{lbl("تحميل", "Download")}</span>
                </button>
                <button
                  type="button"
                  onClick={closePreviewModal}
                  className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="overflow-auto flex-1 bg-slate-200 p-2 sm:p-4">
              <div
                className="shadow-md mx-auto bg-white"
                dangerouslySetInnerHTML={{ __html: previewHtml }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default GroundServicesPortalView;
