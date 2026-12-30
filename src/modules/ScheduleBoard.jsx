/* ═══════════════════════════════════════════════════════════
 * SCHEDULE BOARD — Multi-Sector + 24H Time Input
 * v7.7 — Fixed ft.icon Component in TYPE column + Select
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useEffect, useMemo } from "react";
import {
  Plus,
  Trash2,
  Search,
  Save,
  Lock,
  ShieldAlert,
  Table,
  CalendarDays,
  List,
  MoreVertical,
  PlaneTakeoff,
  Plane,
  Edit,
  Loader2,
  RotateCw,
  Users,
  AlertOctagon,
  Copy,
  FileText,
  X,
  Calendar,
  Briefcase,
  ChevronDown,
  Upload,
  Coins,
  ChevronUp,
  Zap,
  ArrowUp,
  ArrowDown,
  Clock,
} from "lucide-react";
import { useT, useAuth, useBiText, useLangMode } from "../contexts";
import { Input } from "../components/ui/Input";
import { Select } from "../components/ui/Select";
import { Modal } from "../components/ui/Modal";
import { Time24Input } from "../components/ui/Time24Input";
import { AirportInput } from "../components/AirportInput";
import { FlightContextMenu } from "../components/FlightContextMenu";
import { PopupMenuCustomizerModal } from "../components/PopupMenuCustomizerModal";
import { FlightNotesModal } from "../components/FlightNotesModal";
import { CompleteFlightModal } from "../components/CompleteFlightModal";
import { OperationalFormFillModal } from "../components/OperationalFormFillModal";
import { FlightCrewAllowanceModal } from "../components/FlightCrewAllowanceModal";
import { GenDecMultiModal } from "../components/GenDecMultiModal";
import { BulkEditLegsModal } from "../components/BulkEditLegsModal";
import { CrewContactCard, getCrewDailyFtlStats } from "../components/CrewContactCard";
import { AirportHoverCard } from "../components/AirportHoverCard";
import { FlightHoverCard, AircraftHoverCard } from "../components/ScheduleHoverCards";
import { FlightOpsDrawer } from "../components/FlightOpsDrawer";
import { ScheduleWhatsAppModal } from "../components/ScheduleWhatsAppModal";
import { Flight2DSimulationModal } from "../components/Flight2DSimulationModal";
import { CalendarView } from "./CalendarView";
import { TimelineView } from "./TimelineView";
import {
  flightsAPI,
  settingsAPI,
  sendFlightEmail,
  checkExpiryAlerts,
  writeSheetCache,
} from "../api";
import { syncFlightHandlersToCatalog } from "../utils/handlingRegistry";
import {
  listOperationalFormsSync,
  JOURNEY_LOG_FORM_ID,
  buildDefaultJourneyLogForm,
  CREW_ALLOWANCE_RECEIPT_FORM_ID,
} from "../utils/operationalFormsService";
import { triggerFlightWhatsAppNotifications } from "../utils/whatsapp";
import { logSafe, buildFlightHistorySnapshot } from "../utils/audit";
import { can as checkPerm } from "../config/permissions";
import { alertSuccess, alertError } from "../utils/sounds";
import { notifyFlightChange, notifyCrewChange } from "../utils/notifications";
import { findAirportDetails, evaluateAirportFlightAlert } from "../utils/airportDatabase";
import {
  DEFAULT_SCHEDULE_DESIGN,
  SCHEDULE_DESIGN_EVENT,
  getScheduleDesign,
} from "../utils/scheduleDesigns";
import { normalizeDelayCode } from "../config/delayCodes";
import {
  fmtTime,
  fmtDateParts,
  todayISO,
  safeArray,
  safeObject,
  daysUntil,
} from "../utils/helpers";
import {
  getAllowedRoles,
  getPositionOptions,
  getAircraftDefaultPositions,
  buildCrewSlotsFromPositions,
  moveArrayItem,
  getFlightStatus,
  MONTHS_AR,
  MONTHS_EN,
  DAYS_AR,
  DAYS_EN,
} from "../config/constants";
import { useFlightTypes, useFlightStatuses } from "../utils/flightSettings";
import { printGenDec } from "../utils/gendecHTML";
import { showToast, confirmAction } from "../utils/dialog";
import {
  getLeaseTemplatesSync,
  getActiveLeaseTemplatesSync,
  getLeasedFlightsSync,
  upsertLeasedFlightRecord,
  deleteLeasedFlightByFlightId,
  getLeaseColorTheme,
  getLeaseTypeMeta,
  computeEstimatedLeaseAmount,
  computeSectorBlockMinutes,
  LEASE_TYPES,
  LEASE_BILLING_MODES,
  LEASE_TEMPLATES_EVENT,
  LEASED_FLIGHTS_EVENT,
} from "../utils/leasedFlightsService";

/* ═══════════════════════════════════════════════════════════
 * HELPERS
 * ═══════════════════════════════════════════════════════════ */
function getCrewAssignedAircrafts(member) {
  if (!member) return [];
  const raw = member.assignedAircraft;
  if (Array.isArray(raw)) return raw.map(String).filter(Boolean);
  if (typeof raw === "string" && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.map(String).filter(Boolean);
    } catch {
      return raw
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }
  return [];
}

function getMemberAllRoles(member) {
  if (!member) return [];
  const roles = new Set();
  if (member.role) roles.add(member.role);
  let sec = member.secondaryRoles;
  if (Array.isArray(sec)) {
    sec.forEach((r) => r && roles.add(r));
  } else if (typeof sec === "string" && sec.trim()) {
    try {
      const parsed = JSON.parse(sec);
      if (Array.isArray(parsed)) parsed.forEach((r) => r && roles.add(r));
    } catch {
      sec.split(",").forEach((r) => r && roles.add(r.trim()));
    }
  }
  return Array.from(roles);
}

function isCrewQualifiedForAircraft(member, aircraftReg) {
  if (!member) return false;
  if (!aircraftReg || !String(aircraftReg).trim()) return true;
  const primaryRole = String(member.role || "")
    .toLowerCase()
    .trim();
  if (primaryRole === "flightdispatcher" || primaryRole === "dispatcher")
    return true;
  const assigned = getCrewAssignedAircrafts(member).map((a) =>
    String(a).trim().toUpperCase()
  );
  if (assigned.length === 0) return false;
  return assigned.includes(String(aircraftReg).trim().toUpperCase());
}

export const computeAutoStatus = (flight) => {
  const actual = flight?.actual || {};
  const hasStd = actual.std && String(actual.std).trim().length > 0;
  const hasSta = actual.sta && String(actual.sta).trim().length > 0;
  const hasJlRef = actual.flightLogRef && String(actual.flightLogRef).trim().length > 0;
  const hasCancel =
    actual.cancelled === true ||
    (actual.reason && String(actual.reason).trim().length > 0);
  if (hasCancel) return "CANCELLED";
  if (flight?.statusManual && flight?.status) return flight.status;
  if (hasJlRef || (hasStd && hasSta)) return "CONFIRMED";
  if (flight?.status && flight.status !== "SCHEDULED") return flight.status;
  if (hasSta) return "ARRIVED";
  if (hasStd) return "DEPARTED";
  return flight?.status || "SCHEDULED";
};

function resolveLegCrewSlots(flight, leg) {
  if (!leg) return safeArray(flight?.crewSlots);
  if (Array.isArray(leg.crewSlots)) return leg.crewSlots;
  return safeArray(flight?.crewSlots);
}

function addMinutesHHMM(hhmm, deltaMinutes) {
  const [h, m] = normalizeHHMM(hhmm, "12:00").split(":").map(Number);
  const total = ((h * 60 + m + deltaMinutes) % 1440 + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(
    total % 60
  ).padStart(2, "0")}`;
}

function extractActualBlockMinutes(actual) {
  if (!actual || actual.cancelled === true) return null;
  const rawStd = actual.std || actual.bloff || "";
  const rawSta = actual.sta || actual.blon || "";
  const sStr = String(rawStd).trim();
  const eStr = String(rawSta).trim();
  if (!sStr || !eStr) return null;

  let mins = null;
  // Prefer full ISO timestamp diff if both contain dates
  if (sStr.includes("T") && eStr.includes("T")) {
    const t0 = Date.parse(sStr);
    const t1 = Date.parse(eStr);
    if (!isNaN(t0) && !isNaN(t1) && t1 > t0) {
      mins = Math.round((t1 - t0) / 60000);
    }
  }
  if (mins === null) {
    const hhmmStart = normalizeHHMM(sStr, "");
    const hhmmEnd = normalizeHHMM(eStr, "");
    if (!hhmmStart || !hhmmEnd) return null;
    const [sh, sm] = hhmmStart.split(":").map(Number);
    const [eh, em] = hhmmEnd.split(":").map(Number);
    let diff = eh * 60 + em - (sh * 60 + sm);
    if (diff <= 0) diff += 1440;
    mins = diff;
  }
  return mins > 0 && mins <= 960 ? mins : null;
}

function formatBlockHHMM(totalMinutes) {
  const m = Math.max(0, Math.round(totalMinutes));
  const hh = Math.floor(m / 60);
  const mm = m % 60;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

function computeHistoricalBlockSuggestion(flightsList, dep, arr, std, acftReg) {
  const cleanDep = String(dep || "").trim().toUpperCase();
  const cleanArr = String(arr || "").trim().toUpperCase();
  if (cleanDep.length < 3 || cleanArr.length < 3 || cleanDep === cleanArr) {
    return null;
  }
  const stdHHMM = normalizeHHMM(std, "");
  if (!stdHHMM) return null;
  const cleanAcft = String(acftReg || "").trim().toUpperCase();

  const sameAcftDurations = [];
  const allRouteDurations = [];

  const collect = (sectorDep, sectorArr, sectorAcft, actual) => {
    if (
      String(sectorDep || "").trim().toUpperCase() !== cleanDep ||
      String(sectorArr || "").trim().toUpperCase() !== cleanArr
    ) {
      return;
    }
    const blk = extractActualBlockMinutes(actual);
    if (blk === null) return;
    allRouteDurations.push(blk);
    if (
      cleanAcft &&
      String(sectorAcft || "").trim().toUpperCase() === cleanAcft
    ) {
      sameAcftDurations.push(blk);
    }
  };

  safeArray(flightsList).forEach((f) => {
    if (!f) return;
    collect(f.dep, f.arr, f.acft, f.actual);
    let legs = [];
    if (Array.isArray(f.legs)) legs = f.legs;
    else if (typeof f.legs === "string" && f.legs.trim()) {
      try {
        const parsed = JSON.parse(f.legs);
        if (Array.isArray(parsed)) legs = parsed;
      } catch {}
    }
    legs.forEach((leg) => {
      if (!leg) return;
      collect(leg.dep, leg.arr, leg.acft || f.acft, leg.actual);
    });
  });

  const matchedAircraft = sameAcftDurations.length > 0;
  const pool = matchedAircraft ? sameAcftDurations : allRouteDurations;
  if (pool.length === 0) return null;

  const sum = pool.reduce((a, b) => a + b, 0);
  const avgMinutes = Math.round(sum / pool.length);
  const minMinutes = Math.min(...pool);
  const maxMinutes = Math.max(...pool);

  return {
    suggestedSta: addMinutesHHMM(stdHHMM, avgMinutes),
    avgMinutes,
    blockHHMM: formatBlockHHMM(avgMinutes),
    minHHMM: formatBlockHHMM(minMinutes),
    maxHHMM: formatBlockHHMM(maxMinutes),
    sampleCount: pool.length,
    matchedAircraft,
  };
}

function getFlightStatusBadgeClasses(statusKey, isDarkSurface = false) {
  switch (String(statusKey || "SCHEDULED").toUpperCase()) {
    case "CONFIRMED":
      return isDarkSurface
        ? "bg-cyan-500/20 text-cyan-300 border-cyan-500/40"
        : "bg-cyan-500/12 text-cyan-700 dark:text-cyan-300 border-cyan-500/35";
    case "BOARDING":
      return isDarkSurface
        ? "bg-amber-500/20 text-amber-300 border-amber-500/40"
        : "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40";
    case "DEPARTED":
      return isDarkSurface
        ? "bg-indigo-500/20 text-indigo-300 border-indigo-500/40"
        : "bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 border-indigo-500/35";
    case "IN_FLIGHT":
      return isDarkSurface
        ? "bg-sky-500/20 text-sky-300 border-sky-500/40"
        : "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/40";
    case "ARRIVED":
      return isDarkSurface
        ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
        : "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/35";
    case "DELAYED":
      return isDarkSurface
        ? "bg-orange-500/20 text-orange-300 border-orange-500/40"
        : "bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/40";
    case "CANCELLED":
      return isDarkSurface
        ? "bg-rose-500/25 text-rose-300 border-rose-500/50"
        : "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/40";
    default:
      return isDarkSurface
        ? "bg-slate-700/60 text-slate-200 border-slate-600"
        : "bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-500/30";
  }
}

function normalizeHHMM(val, fallback = "12:00") {
  if (!val) return fallback;
  const s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s)) {
    return s.slice(11, 16);
  }
  const colonMatch = s.match(/^(\d{1,2}):(\d{1,2})/);
  if (colonMatch) {
    const hh = Math.min(23, Math.max(0, parseInt(colonMatch[1], 10) || 0));
    const mm = Math.min(59, Math.max(0, parseInt(colonMatch[2], 10) || 0));
    return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
  }
  const digits = s.replace(/[^0-9]/g, "");
  if (digits.length >= 3) {
    const hh =
      digits.length === 3
        ? Math.min(23, parseInt(digits.slice(0, 1), 10) || 0)
        : Math.min(23, parseInt(digits.slice(0, 2), 10) || 0);
    const mm =
      digits.length === 3
        ? Math.min(59, parseInt(digits.slice(1, 3), 10) || 0)
        : Math.min(59, parseInt(digits.slice(2, 4), 10) || 0);
    return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
  }
  const d = new Date(s);
  if (!isNaN(d.getTime())) {
    return `${String(d.getUTCHours()).padStart(2, "0")}:${String(
      d.getUTCMinutes()
    ).padStart(2, "0")}`;
  }
  return fallback;
}

function extractIsoDate(val, fallbackDate) {
  if (!val) return fallbackDate;
  const s = String(val).trim();
  const m = s.match(/^(\d{4}-\d{2}-\d{2})/);
  if (m) return m[1];
  const d = new Date(s);
  if (!isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  return fallbackDate;
}

function buildSectorIsoPair(dateStr, rawStd, rawSta) {
  const safeDate = extractIsoDate(dateStr, todayISO());
  const stdHHMM = normalizeHHMM(rawStd, "12:00");
  const staHHMM = normalizeHHMM(rawSta, "13:30");
  const stdIso = `${safeDate}T${stdHHMM}:00.000Z`;

  let staDate = safeDate;
  if (staHHMM < stdHHMM) {
    const nextDay = new Date(`${safeDate}T00:00:00.000Z`);
    if (!isNaN(nextDay.getTime())) {
      nextDay.setUTCDate(nextDay.getUTCDate() + 1);
      staDate = nextDay.toISOString().slice(0, 10);
    }
  }
  const staIso = `${staDate}T${staHHMM}:00.000Z`;
  return { stdIso, staIso, stdHHMM, staHHMM, safeDate };
}

function normalizeLegForEdit(leg, fallbackDate) {
  const date = leg.date
    ? extractIsoDate(leg.date, fallbackDate)
    : extractIsoDate(leg.std, fallbackDate);
  const std = normalizeHHMM(leg.std, "12:00");
  const sta = normalizeHHMM(leg.sta, "13:30");
  const flightNature = leg.flightNature || (Number(leg.pax) > 0 ? "PAX" : "FERRY");
  return {
    ...leg,
    flightNo: leg.flightNo || "",
    flightNature,
    pax: leg.pax !== undefined && leg.pax !== null ? leg.pax : (flightNature === "FERRY" ? 0 : ""),
    date,
    std,
    sta,
    permits: leg.permits || "",
    departurePermit: leg.departurePermit || "",
    landingPermit: leg.landingPermit || "",
    overflightPermit: leg.overflightPermit || "",
  };
}

function calcDuration24(startHHMM, endHHMM) {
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

/* ⭐ v7.7 — عرض أيقونة نوع الرحلة (Component أو Emoji) */
function FlightTypeIcon({ ft, size = "w-3.5 h-3.5" }) {
  if (!ft) return null;
  if (typeof ft.icon === "function") {
    const Icon = ft.icon;
    return <Icon className={size} />;
  }
  if (typeof ft.icon === "string") {
    return <span className="text-[11px] leading-none">{ft.icon}</span>;
  }
  return null;
}

/* ⭐ Select-or-Type Aircraft Combobox (pick from fleet OR type registration directly) */
function AircraftSelectOrInput({
  value = "",
  onChange,
  fleet = [],
  placeholder = "ACFT",
  className = "",
}) {
  const lbl = useBiText();
  const [open, setOpen] = useState(false);
  const wrapRef = React.useRef(null);
  const safeFleet = Array.isArray(fleet) ? fleet : [];

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [open]);

  const query = String(value || "").trim().toUpperCase();
  const filteredFleet = query
    ? safeFleet.filter(
        (a) =>
          String(a.reg || "").toUpperCase().includes(query) ||
          String(a.type || "").toUpperCase().includes(query)
      )
    : safeFleet;
  const listToRender = filteredFleet.length > 0 ? filteredFleet : safeFleet;

  return (
    <div ref={wrapRef} className={`relative ${className}`}>
      <div className="relative flex items-center">
        <input
          type="text"
          value={value || ""}
          onChange={(e) => {
            onChange?.(e.target.value.toUpperCase());
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (e.key === "Escape" || e.key === "Tab") setOpen(false);
          }}
          placeholder={placeholder}
          autoComplete="off"
          className="w-full h-7 ps-2 pe-10 rounded-md border text-[11px] font-mono font-bold uppercase outline-none transition focus:ring-1 focus:ring-sky-500/40 focus:border-sky-500"
          style={{
            backgroundColor: "var(--bg-app)",
            borderColor: "var(--border-default)",
            color: "var(--text-primary)",
          }}
        />
        <div className="absolute end-1 flex items-center gap-0.5">
          {value && (
            <button
              type="button"
              onClick={() => onChange?.("")}
              className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-600 cursor-pointer"
              tabIndex={-1}
              title={lbl("مسح", "Clear")}
            >
              <X className="w-2.5 h-2.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 cursor-pointer"
            tabIndex={-1}
            title={lbl("اختر من الأسطول", "Select from Fleet")}
          >
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
          </button>
        </div>
      </div>

      {open && (
        <div
          className="absolute z-50 mt-1 w-full min-w-[180px] max-h-48 overflow-y-auto rounded-lg border shadow-xl py-1 text-[11px]"
          style={{
            backgroundColor: "var(--bg-card)",
            borderColor: "var(--border-default)",
            color: "var(--text-primary)",
          }}
        >
          {listToRender.length > 0 ? (
            listToRender.map((a) => {
              const isSelected = String(a.reg || "").toUpperCase() === query;
              return (
                <button
                  key={a.id || a.reg}
                  type="button"
                  tabIndex={-1}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    onChange?.(String(a.reg || "").toUpperCase());
                    setOpen(false);
                  }}
                  className={`w-full px-2.5 py-1.5 text-start flex items-center justify-between gap-2 transition cursor-pointer ${
                    isSelected
                      ? "bg-sky-500/15 text-sky-600 dark:text-sky-300 font-bold"
                      : "hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  <span className="font-mono font-bold">{a.reg}</span>
                  {a.type && (
                    <span className="text-[10px] font-medium truncate" style={{ color: "var(--text-muted)" }}>
                      {a.type}
                    </span>
                  )}
                </button>
              );
            })
          ) : (
            <div className="px-2.5 py-1.5 text-[10.5px]" style={{ color: "var(--text-muted)" }}>
              {lbl("لا توجد طائرات بالأسطول — اكتب التسجيل مباشرة", "No fleet aircraft — type registration directly")}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function ScheduleBoard({
  flights,
  setFlights,
  reloadFlights,
  crew,
  fleet,
  camoList = [],
  melList = [],
  settings,
  setSettings,
  onGenDec,
  setSyncStatus,
}) {
  const t = useT();
  const { user } = useAuth();
  const lbl = useBiText();
  const langMode = useLangMode();
  const flightTypes = useFlightTypes();
  const flightStatuses = useFlightStatuses();

  const POSITION_OPTIONS = useMemo(
    () => getPositionOptions(settings),
    [settings]
  );
  const ALL_COLUMN_POSITIONS = useMemo(
    () => POSITION_OPTIONS.map((p) => p.key),
    [POSITION_OPTIONS]
  );
  const POSITION_LABELS = useMemo(() => {
    const map = {};
    POSITION_OPTIONS.forEach((p) => {
      map[p.key] = {
        short: p.short || p.key.toUpperCase(),
        full: p.en || p.key,
      };
    });
    return map;
  }, [POSITION_OPTIONS]);

  const canCreate = checkPerm(user, "schedule.create");
  const canEdit = checkPerm(user, "schedule.edit");
  const canDelete = checkPerm(user, "schedule.delete");
  const canAssignCrew = checkPerm(user, "schedule.assign_crew");
  const canViewForms = checkPerm(user, "forms.view");
  const canViewTripHistory = checkPerm(user, "schedule.trip_history");
  const canEditJl = checkPerm(user, "schedule.jl_edit");

  /* ═══ State ═══ */
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState({});
  const [modalCrewSectorIdx, setModalCrewSectorIdx] = useState(-1);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerInitialTab, setDrawerInitialTab] = useState("flight");
  const [drawerInitialCrewId, setDrawerInitialCrewId] = useState(null);
  const [drawerLegIdx, setDrawerLegIdx] = useState(-1);
  const [viewMode, setViewMode] = useState("table");
  const [selectedDate, setSelectedDate] = useState(todayISO());
  const [airportsTick, setAirportsTick] = useState(0);
  const [scheduleDesign, setScheduleDesign] = useState(() =>
    getScheduleDesign(
      settings?.scheduleDesign ||
        settings?.tabPreferences?.__scheduleDesign ||
        DEFAULT_SCHEDULE_DESIGN
    )
  );
  const [timeMode, setTimeMode] = useState(() => {
    return (
      (settings && settings.timeMode ? String(settings.timeMode).toUpperCase() : null) ||
      (typeof window !== "undefined" && window.__AEROOPS_TIME_MODE) ||
      (typeof window !== "undefined" && window.localStorage?.getItem("aeroops.timeMode")?.toUpperCase()) ||
      "UTC"
    );
  });

  useEffect(() => {
    if (settings?.timeMode) {
      setTimeMode(String(settings.timeMode).toUpperCase());
    }
  }, [settings?.timeMode]);

  useEffect(() => {
    const incoming = settings?.scheduleDesign || settings?.tabPreferences?.__scheduleDesign;
    if (incoming) {
      setScheduleDesign(getScheduleDesign(incoming));
    }
  }, [settings?.scheduleDesign, settings?.tabPreferences?.__scheduleDesign]);

  useEffect(() => {
    const onTmChange = (e) => {
      const next = e?.detail || window.__AEROOPS_TIME_MODE || "UTC";
      setTimeMode(String(next).toUpperCase());
    };
    const onDesignChange = (e) => {
      const next = e?.detail?.design;
      if (next) setScheduleDesign(getScheduleDesign(next));
    };
    const onAirportsChange = () => setAirportsTick((v) => v + 1);
    window.addEventListener("aeroops:timeModeChanged", onTmChange);
    window.addEventListener(SCHEDULE_DESIGN_EVENT, onDesignChange);
    window.addEventListener("aeroops:airportsChanged", onAirportsChange);
    return () => {
      window.removeEventListener("aeroops:timeModeChanged", onTmChange);
      window.removeEventListener(SCHEDULE_DESIGN_EVENT, onDesignChange);
      window.removeEventListener("aeroops:airportsChanged", onAirportsChange);
    };
  }, []);

  const [rangeDays, setRangeDays] = useState(1);
  const [statusFilter, setStatusFilter] = useState("");
  const [acftFilter, setAcftFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [leasedFilter, setLeasedFilter] = useState("all");
  const [leaseTemplates, setLeaseTemplates] = useState(() => getLeaseTemplatesSync());
  const [leasedFlights, setLeasedFlights] = useState(() => getLeasedFlightsSync());

  useEffect(() => {
    const onTpl = () => setLeaseTemplates(getLeaseTemplatesSync());
    const onLeased = () => setLeasedFlights(getLeasedFlightsSync());
    window.addEventListener(LEASE_TEMPLATES_EVENT, onTpl);
    window.addEventListener(LEASED_FLIGHTS_EVENT, onLeased);
    return () => {
      window.removeEventListener(LEASE_TEMPLATES_EVENT, onTpl);
      window.removeEventListener(LEASED_FLIGHTS_EVENT, onLeased);
    };
  }, []);

  const leasedByFlightId = useMemo(() => {
    const map = {};
    (leasedFlights || []).forEach((rec) => {
      if (rec && rec.flightId) {
        map[String(rec.flightId)] = rec;
      }
    });
    return map;
  }, [leasedFlights]);

  const toolbarAircraftOptions = useMemo(() => {
    const seen = new Set();
    const list = [];
    (fleet || []).forEach((a) => {
      const reg = String(a?.reg || "").trim().toUpperCase();
      if (reg && !seen.has(reg)) {
        seen.add(reg);
        list.push({ reg, label: reg });
      }
    });
    (flights || []).forEach((f) => {
      const reg = String(f?.acft || "").trim().toUpperCase();
      if (reg && !seen.has(reg)) {
        seen.add(reg);
        list.push({ reg, label: reg });
      }
    });
    return list;
  }, [fleet, flights]);

  const [selectedRowKeys, setSelectedRowKeys] = useState([]);
  const [contextMenu, setContextMenu] = useState(null);
  const [popupCustomizerOpen, setPopupCustomizerOpen] = useState(false);
  const [completeFlight, setCompleteFlight] = useState(null);
  const [notesModal, setNotesModal] = useState(null);
  const [activeOpFormModal, setActiveOpFormModal] = useState(null);
  const [activeCrewAllowanceModal, setActiveCrewAllowanceModal] = useState(null);
  const [quickDockOpen, setQuickDockOpen] = useState(false);

  // Simple Flight Load Modal
  const [simpleModalOpen, setSimpleModalOpen] = useState(false);
  const [simpleDraft, setSimpleDraft] = useState(null);
  const [simpleSaving, setSimpleSaving] = useState(false);

  // Modals
  const [genDecMultiFlights, setGenDecMultiFlights] = useState(null);
  const [bulkEditLegsFlights, setBulkEditLegsFlights] = useState(null);
  const [whatsappModalFlight, setWhatsappModalFlight] = useState(null);
  const [sim2dTarget, setSim2dTarget] = useState(null);

  /* ═══ Helpers ═══ */
  const now = new Date();
  const getFlightTime = (f) => {
    if (!f?.std) return null;
    const d = new Date(f.std);
    return isNaN(d.getTime()) ? null : d;
  };

  const isCompleted = (target) => {
    const a = target?.actual || {};
    const hasStd = a.std && String(a.std).trim().length > 0;
    const hasSta = a.sta && String(a.sta).trim().length > 0;
    const isCancelled = a.cancelled === true;
    return hasStd && hasSta && !isCancelled;
  };

  const hasJlSaved = (target) => {
    const a = target?.actual || {};
    const statusUp = String(target?.status || "").toUpperCase();
    if (a.cancelled === true || statusUp === "CANCELLED") return false;
    return Boolean(
      (a.std && String(a.std).trim() && a.sta && String(a.sta).trim()) ||
        (a.flightLogRef && String(a.flightLogRef).trim()) ||
        statusUp === "ARRIVED"
    );
  };

  const isUpcoming = (target) => {
    const ft = getFlightTime(target);
    return ft ? ft.getTime() > now.getTime() - 30 * 60 * 1000 : false;
  };

  const isPast = (target) => {
    if (isCompleted(target)) return false;
    const ft = getFlightTime(target);
    return ft ? ft.getTime() <= now.getTime() - 30 * 60 * 1000 : false;
  };

  const getDateRange = () => {
    const anchor = new Date(selectedDate + "T00:00:00Z");
    const safeDays = Math.max(1, Number(rangeDays) || 1);
    const start = new Date(anchor);
    start.setUTCDate(start.getUTCDate() - (safeDays - 1));
    const end = new Date(anchor);
    end.setUTCDate(end.getUTCDate() + 1);
    return { start, end };
  };

  const isInRange = (f) => {
    const ft = getFlightTime(f);
    if (!ft) return false;
    const { start, end } = getDateRange();
    return ft >= start && ft < end;
  };

  const shiftDate = (days) => {
    const d = new Date(selectedDate + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() + days);
    setSelectedDate(d.toISOString().slice(0, 10));
  };
  const goToday = () => setSelectedDate(todayISO());

  /* ═══ Filtering ═══ */
  const filtered = flights
    .filter((f) => {
      if (!isInRange(f)) return false;
      const leaseRec = leasedByFlightId[String(f.id)];
      if (leasedFilter === "leased" && !leaseRec) return false;
      if (leasedFilter === "regular" && leaseRec) return false;
      const legText = safeArray(f.legs)
        .map((l) => `${l.flightNo || ""} ${l.dep || ""} ${l.arr || ""}`)
        .join(" ");
      const leaseText = leaseRec
        ? `${leaseRec.templateCode || ""} ${leaseRec.lesseeName || ""} ${leaseRec.contractRef || ""} ${leaseRec.leaseType || ""}`
        : "";
      const haystack = `${f.flightNo || ""} ${f.dep || ""} ${f.arr || ""} ${
        f.acft || ""
      } ${legText} ${leaseText}`.toLowerCase();
      const matchesSearch = !q || haystack.includes(q.toLowerCase());
      if (!matchesSearch) return false;
      if (statusFilter) {
        const mainMatch = computeAutoStatus(f) === statusFilter;
        const legMatch = safeArray(f.legs).some((l) => computeAutoStatus(l) === statusFilter);
        if (!mainMatch && !legMatch) return false;
      }
      if (
        acftFilter &&
        String(f.acft || "").trim().toUpperCase() !== String(acftFilter).trim().toUpperCase()
      )
        return false;
      if (typeFilter && f.flightType !== typeFilter) return false;
      return true;
    })
    .sort((a, b) => {
      const ta = getFlightTime(a)?.getTime() || 0;
      const tb = getFlightTime(b)?.getTime() || 0;
      return ta - tb;
    });

  /* ═══ Build Independent Sector Rows ═══ */
  const rowsToDisplay = useMemo(() => {
    const rows = [];
    filtered.forEach((f) => {
      const mainNature = f.flightNature || f.nature || (Number(f.pax) > 0 ? "PAX" : "FERRY");
      const mainDate = extractIsoDate(f.std, selectedDate || todayISO());
      let legs = [];
      if (Array.isArray(f.legs)) legs = f.legs;
      else if (typeof f.legs === "string" && f.legs.trim()) {
        try {
          const p = JSON.parse(f.legs);
          if (Array.isArray(p)) legs = p;
        } catch {}
      }

      rows.push({
        key: f.id + "-main",
        flight: f,
        isMain: true,
        legIdx: -1,
        sectorNumber: 1,
        legCount: 1 + legs.length,
        date: mainDate,
        flightNo: f.flightNo,
        flightType: f.flightType || "",
        flightNature: mainNature,
        pax: f.pax,
        dep: f.dep,
        arr: f.arr,
        altn: f.altn || "",
        cargo: f.cargo ?? 0,
        std: f.std,
        sta: f.sta,
        acft: f.acft,
        status: computeAutoStatus(f),
        notes: f.notes || "",
        permits: f.permits || "",
        services: f.services || "",
        actual: safeObject(f.actual),
        crewSlots: safeArray(f.crewSlots),
      });

      legs.forEach((leg, idx) => {
        const legNature = leg.flightNature || mainNature;
        const legDate = extractIsoDate(leg.std || leg.date, mainDate);
        rows.push({
          key: f.id + "-leg-" + idx,
          flight: f,
          isMain: false,
          legIdx: idx,
          sectorNumber: idx + 2,
          legCount: 1 + legs.length,
          date: legDate,
          flightNo: leg.flightNo || f.flightNo,
          flightType: leg.flightType || f.flightType || "",
          flightNature: legNature,
          pax: leg.pax !== undefined ? leg.pax : (legNature === "FERRY" ? 0 : f.pax),
          dep: leg.dep || "",
          arr: leg.arr || "",
          altn: leg.altn || "",
          cargo: leg.cargo ?? 0,
          std: leg.std || "",
          sta: leg.sta || "",
          acft: leg.acft || f.acft || "",
          status: computeAutoStatus(leg),
          notes: leg.notes || "",
          permits: leg.permits || "",
          services: leg.services || "",
          actual: safeObject(leg.actual),
          crewSlots: resolveLegCrewSlots(f, leg),
        });
      });
    });

    rows.sort((a, b) => {
      if (a.date !== b.date) return String(a.date || "").localeCompare(String(b.date || ""));
      const ta = Date.parse(a.std) || 0;
      const tb = Date.parse(b.std) || 0;
      return ta - tb;
    });

    return rows;
  }, [filtered, selectedDate]);

  const { dayRowCounts, distinctDayCount } = useMemo(() => {
    const counts = {};
    rowsToDisplay.forEach((r) => {
      const d = r.date || selectedDate;
      counts[d] = (counts[d] || 0) + 1;
    });
    return {
      dayRowCounts: counts,
      distinctDayCount: Object.keys(counts).length,
    };
  }, [rowsToDisplay, selectedDate]);

  const formatDaySeparatorInfo = (isoDate) => {
    const clean = extractIsoDate(isoDate, selectedDate);
    const dt = new Date(`${clean}T00:00:00Z`);
    if (isNaN(dt.getTime())) {
      return {
        date: clean,
        weekdayAr: "",
        weekdayEn: "",
        prettyDate: clean,
        isSelectedDate: clean === selectedDate,
        count: dayRowCounts[clean] || 0,
      };
    }
    const dow = dt.getUTCDay();
    const mIdx = dt.getUTCMonth();
    const monthLabel = lbl(MONTHS_AR[mIdx], MONTHS_EN[mIdx]);
    const prettyDate = `${dt.getUTCDate()} ${monthLabel} ${dt.getUTCFullYear()}`;
    return {
      date: clean,
      weekdayAr: DAYS_AR[dow],
      weekdayEn: DAYS_EN[dow],
      prettyDate,
      isSelectedDate: clean === selectedDate,
      count: dayRowCounts[clean] || 0,
    };
  };

  /* ═══ Airport NOTAM lookup cache tied to airportsTick ═══ */
  const airportDetailsMap = useMemo(() => {
    const map = {};
    rowsToDisplay.forEach((r) => {
      [r.dep, r.arr].forEach((code) => {
        const up = String(code || "").trim().toUpperCase();
        if (up && !map[up]) {
          map[up] = findAirportDetails(up);
        }
      });
    });
    return map;
  }, [rowsToDisplay, airportsTick]);

  /* ═══ Alert Helpers (Crew Docs / FTL, Aircraft Docs, Airport Restrictions) ═══ */
  const normalizeAcftKey = (reg) =>
    String(reg || "").toUpperCase().replace(/[^A-Z0-9]/g, "");

  const getExpiredDocsFromRecord = (record, fields = []) => {
    if (!record) return [];
    const expired = [];
    fields.forEach(({ key, ar, en }) => {
      const val = record[key];
      if (!val) return;
      const d = daysUntil(val);
      if (Number.isFinite(d) && d < 0) {
        expired.push({ ar, en, expiry: val });
      }
    });
    safeArray(record.attachments).forEach((att) => {
      if (!att || !att.expiry) return;
      const d = daysUntil(att.expiry);
      if (Number.isFinite(d) && d < 0) {
        expired.push({
          ar: att.name || "مرفق منتهي",
          en: att.name || "Expired attachment",
          expiry: att.expiry,
        });
      }
    });
    return expired;
  };

  const getCrewExpiredDocs = (member) =>
    getExpiredDocsFromRecord(member, [
      { key: "medicalExpiry", ar: "الفحص الطبي", en: "Medical" },
      { key: "licenseExpiry", ar: "الرخصة", en: "License" },
      { key: "passportExpiry", ar: "جواز السفر", en: "Passport" },
    ]);

  const aircraftExpiredDocsMap = useMemo(() => {
    const map = {};
    const statFields = [
      { key: "coaExpiry", ar: "شهادة الصلاحية COA", en: "C of A" },
      { key: "insuranceExpiry", ar: "التأمين", en: "Insurance" },
      { key: "arcExpiry", ar: "مراجعة ARC", en: "ARC" },
      { key: "noiseCertExpiry", ar: "شهادة الضوضاء", en: "Noise Cert" },
      { key: "radioLicenseExpiry", ar: "رخصة الراديو", en: "Radio License" },
      { key: "nextCheck", ar: "الفحص الدوري", en: "Next Check" },
    ];
    const seen = new Set();
    [...(fleet || []), ...(camoList || [])].forEach((item) => {
      const key = normalizeAcftKey(item?.reg);
      if (!key || seen.has(key)) return;
      seen.add(key);
      const ac = (fleet || []).find((a) => normalizeAcftKey(a?.reg) === key);
      const cm = (camoList || []).find((c) => normalizeAcftKey(c?.reg) === key);
      const merged = {
        ...(ac || {}),
        ...(cm || {}),
        coaExpiry: cm?.coaExpiry || ac?.coaExpiry,
        insuranceExpiry: cm?.insuranceExpiry || ac?.insuranceExpiry,
        arcExpiry: cm?.arcExpiry || ac?.arcExpiry,
        noiseCertExpiry: cm?.noiseCertExpiry || ac?.noiseCertExpiry,
        radioLicenseExpiry: cm?.radioLicenseExpiry || ac?.radioLicenseExpiry,
        nextCheck: cm?.nextCheck || ac?.nextCheck,
        attachments: [...safeArray(ac?.attachments), ...safeArray(cm?.attachments)],
      };
      map[key] = getExpiredDocsFromRecord(merged, statFields);
    });
    return map;
  }, [fleet, camoList]);

  const getAircraftExpiredDocs = (reg) => {
    const key = normalizeAcftKey(reg);
    return key ? aircraftExpiredDocsMap[key] || [] : [];
  };

  const getCrewAlertInfo = (member, row, pos) => {
    const dailyFtl = getCrewDailyFtlStats(member?.id, row?.std, flights);
    const isExceeded = Boolean(dailyFtl?.isExceeded);
    const expiredDocs = getCrewExpiredDocs(member);
    const hasExpired = expiredDocs.length > 0;
    const hasAlert = isExceeded || hasExpired;
    // Semantic color coding: soft rose = FTL exceeded, soft amber = expired documents
    const severity = isExceeded ? "critical" : hasExpired ? "warning" : "none";
    const parts = [
      `${member?.fullName || ""}${member?.role ? ` (${member.role}${pos && pos !== member.role ? ` @ ${pos}` : ""})` : ""}`,
    ];
    if (isExceeded) {
      parts.push(
        `⚠️ ${lbl("تجاوز الحد اليومي FTL", "Daily FTL limit exceeded")} (${dailyFtl.actualStr} / ${dailyFtl.maxStr})`
      );
    }
    if (hasExpired) {
      const docNames = expiredDocs
        .map((d) => (langMode === "en" ? d.en : d.ar))
        .join(", ");
      parts.push(
        `⚠️ ${lbl("مستندات منتهية", "Expired docs")}: ${docNames}`
      );
    }
    return {
      dailyFtl,
      isExceeded,
      expiredDocs,
      hasExpired,
      hasAlert,
      severity,
      title: parts.join(" — "),
    };
  };

  const getRowAlertSummary = (row) => {
    if (!row) return { hasAlert: false, severity: "none", reasons: [] };
    const reasons = [];
    let hasCritical = false;
    let hasWarning = false;
    const depInfo = airportDetailsMap[String(row.dep || "").trim().toUpperCase()];
    const arrInfo = airportDetailsMap[String(row.arr || "").trim().toUpperCase()];
    const depAlert = evaluateAirportFlightAlert(depInfo, row.std, row.date);
    const arrAlert = evaluateAirportFlightAlert(arrInfo, row.sta, row.date);
    if (depAlert.hasAlert) {
      if (depAlert.notamClosed || depAlert.closedAtTime) hasCritical = true;
      else hasWarning = true;
      reasons.push(
        ...(langMode === "en" ? depAlert.reasonsEn : depAlert.reasonsAr).map(
          (msg) => `${String(row.dep).toUpperCase()}: ${msg}`
        )
      );
    }
    if (arrAlert.hasAlert) {
      if (arrAlert.notamClosed || arrAlert.closedAtTime) hasCritical = true;
      else hasWarning = true;
      reasons.push(
        ...(langMode === "en" ? arrAlert.reasonsEn : arrAlert.reasonsAr).map(
          (msg) => `${String(row.arr).toUpperCase()}: ${msg}`
        )
      );
    }
    const acftExpired = getAircraftExpiredDocs(row.acft);
    if (acftExpired.length > 0) {
      hasWarning = true;
      reasons.push(
        `${row.acft || ""}: ${lbl("مستندات طائرة منتهية", "Expired aircraft docs")} (${acftExpired
          .map((d) => (langMode === "en" ? d.en : d.ar))
          .join(", ")})`
      );
    }
    const seenCrew = new Set();
    ALL_COLUMN_POSITIONS.forEach((pos) => {
      crewByPosDetailed(row, pos).forEach((m) => {
        if (!m?.id || seenCrew.has(m.id)) return;
        seenCrew.add(m.id);
        const info = getCrewAlertInfo(m, row, pos);
        if (info.hasAlert) {
          if (info.isExceeded) hasCritical = true;
          if (info.hasExpired) hasWarning = true;
          reasons.push(info.title);
        }
      });
    });
    return {
      hasAlert: reasons.length > 0,
      severity: hasCritical ? "critical" : hasWarning ? "warning" : "none",
      reasons,
    };
  };

  const POS_ALIAS_MAP = useMemo(() => {
    const base = {
      CPT: "captain",
      CAPTAIN: "captain",
      PIC: "captain",
      FO: "firstOfficer",
      FIRSTOFFICER: "firstOfficer",
      COPILOT: "firstOfficer",
      OBS: "observer",
      OBSERVER: "observer",
      TRI: "tri",
      INS: "tri",
      INSTRUCTOR: "tri",
      SP: "firstOfficer",
      SAFETYPILOT: "firstOfficer",
      UTR: "firstOfficer",
      UNDERTRAINING: "firstOfficer",
      FA1: "fa1",
      FA2: "fa2",
      FA3: "flightAttendant",
      IFA: "flightAttendant",
      FA4: "flightAttendant",
      FLIGHTATTENDANT: "flightAttendant",
      ENG1: "engineer",
      ENG2: "engineer",
      ENGINEER: "engineer",
      ENGINEER2: "engineer",
      SEC: "security",
      SECURITY: "security",
      LMC: "loadmaster",
      LTC: "loadmaster",
      LOADMASTER: "loadmaster",
      FD: "flightDispatcher",
      FLIGHTDISPATCHER: "flightDispatcher",
    };
    (POSITION_OPTIONS || []).forEach((p) => {
      if (!p?.key) return;
      const cleanKey = String(p.key).replace(/[\s_-]+/g, "").toUpperCase();
      if (cleanKey) base[cleanKey] = p.key;
      if (p.short) {
        const cleanShort = String(p.short).replace(/[\s_-]+/g, "").toUpperCase();
        if (cleanShort) base[cleanShort] = p.key;
      }
      if (p.defaultPlace) {
        const cleanPlace = String(p.defaultPlace).replace(/[\s_-]+/g, "").toUpperCase();
        if (cleanPlace && !base[cleanPlace]) base[cleanPlace] = p.key;
      }
    });
    return base;
  }, [POSITION_OPTIONS]);

  const normalizeSchedulePosKey = (pos) => {
    const raw = String(pos || "").trim();
    if (!raw) return "";
    const clean = raw.replace(/[\s_-]+/g, "").toUpperCase();
    return POS_ALIAS_MAP[clean] || raw;
  };

  /* ⭐ الأعمدة النشطة عبر جميع السكترات (مع دعم الوظائف الإضافية المضافة) */
  const positionsToShow = useMemo(() => {
    const activeSet = new Set();
    rowsToDisplay.forEach((row) => {
      safeArray(row.crewSlots).forEach((s) => {
        if (!s?.crewId || !s?.position) return;
        activeSet.add(normalizeSchedulePosKey(s.position));
      });
    });
    const ordered = ALL_COLUMN_POSITIONS.filter((pos) => activeSet.has(pos));
    const customExtras = Array.from(activeSet).filter((pos) => !ALL_COLUMN_POSITIONS.includes(pos));
    const combined = [...ordered, ...customExtras];
    return combined;
  }, [rowsToDisplay, ALL_COLUMN_POSITIONS, POS_ALIAS_MAP]);

  /* ═══ Crew helpers (Per-Sector) ═══ */
  const crewByPosDetailed = (rowOrFlight, pos) => {
    const normTarget = normalizeSchedulePosKey(pos);
    const slots = safeArray(rowOrFlight?.crewSlots).filter(
      (s) => s?.crewId && normalizeSchedulePosKey(s.position) === normTarget
    );
    const seen = new Set();
    return slots
      .map((s) => crew.find((x) => String(x.id) === String(s.crewId)))
      .filter((m) => {
        if (!m || seen.has(String(m.id))) return false;
        seen.add(String(m.id));
        return true;
      });
  };

  const getShortCode = (member) => {
    if (!member) return "—";
    if (member.empNo) return String(member.empNo).slice(-5);
    const fullStr = String(member.fullName || "").trim();
    if (!fullStr) return "—";
    const nameParts = fullStr.split(/\s+/);
    if (nameParts.length === 1) return nameParts[0].slice(0, 3).toUpperCase();
    const first = nameParts[0][0] || "";
    const last = nameParts[nameParts.length - 1].slice(0, 3) || "";
    return `${first}.${last}`.toUpperCase();
  };

  const getShortCodeWithColor = (member, positionKey) => {
    if (!member) return null;
    const code = getShortCode(member);
    const colorMap = {
      captain: "bg-sky-500/20 text-sky-400 border-sky-500/50",
      firstOfficer: "bg-emerald-500/20 text-emerald-400 border-emerald-500/50",
      observer: "bg-indigo-500/20 text-indigo-400 border-indigo-500/50",
      tri: "bg-cyan-500/20 text-cyan-400 border-cyan-500/50",
      flightAttendant: "bg-amber-500/20 text-amber-400 border-amber-500/50",
      fa1: "bg-amber-500/20 text-amber-400 border-amber-500/50",
      fa2: "bg-amber-500/20 text-amber-400 border-amber-500/50",
      engineer: "bg-purple-500/20 text-purple-400 border-purple-500/50",
      security: "bg-rose-500/20 text-rose-400 border-rose-500/50",
      loadmaster: "bg-teal-500/20 text-teal-400 border-teal-500/50",
      flightDispatcher: "bg-violet-500/20 text-violet-400 border-violet-500/50",
    };
    const normKey = normalizeSchedulePosKey(positionKey || member.role);
    return {
      code,
      color: colorMap[normKey] || colorMap[member.role] || "bg-slate-500/20 text-slate-300 border-slate-500/40",
    };
  };

  /* ═══ Per-Sector Selection ═══ */
  const toggleSelect = (rowKey) => {
    setSelectedRowKeys((prev) =>
      prev.includes(rowKey) ? prev.filter((x) => x !== rowKey) : [...prev, rowKey]
    );
  };

  const toggleSelectAll = () => {
    const allKeys = rowsToDisplay.map((r) => r.key);
    if (allKeys.length > 0 && selectedRowKeys.length === allKeys.length) {
      setSelectedRowKeys([]);
    } else {
      setSelectedRowKeys(allKeys);
    }
  };

  const getSelectedSelection = () => {
    const selectedRows = rowsToDisplay.filter((r) =>
      selectedRowKeys.includes(r.key)
    );
    const flightMap = new Map();
    selectedRows.forEach((r) => {
      if (r.flight && !flightMap.has(r.flight.id)) {
        flightMap.set(r.flight.id, r.flight);
      }
    });
    return {
      selectedRows,
      selectedFlights: Array.from(flightMap.values()),
      selectedIds: Array.from(flightMap.keys()),
    };
  };

  /* ═══ Lease Template Helpers ═══ */
  const buildEmptyLeaseDraft = () => ({
    isLeased: false,
    leaseTemplateId: "",
    leaseType: "ACMI",
    lesseeName: "",
    lesseeContact: "",
    contractRef: "",
    billingMode: "PER_HOUR",
    rate: 0,
    currency: "USD",
    leaseColor: "amber",
    leaseNotes: "",
    leaseManualAmount: "",
  });

  const buildLeaseDraftFromFlight = (flightId) => {
    const rec = flightId ? leasedByFlightId[String(flightId)] : null;
    if (!rec) return buildEmptyLeaseDraft();
    return {
      isLeased: true,
      leaseTemplateId: rec.templateId || "",
      leaseType: rec.leaseType || "ACMI",
      lesseeName: rec.lesseeName || "",
      lesseeContact: rec.lesseeContact || "",
      contractRef: rec.contractRef || "",
      billingMode: rec.billingMode || "PER_HOUR",
      rate: rec.rate ?? 0,
      currency: rec.currency || "USD",
      leaseColor: rec.color || "amber",
      leaseNotes: rec.notes || "",
      leaseManualAmount: rec.manualAmount || "",
    };
  };

  const applyLeaseTemplateToDraft = (prevDraft, templateId) => {
    const tpl = leaseTemplates.find((t) => String(t.id) === String(templateId));
    if (!tpl) {
      return {
        ...prevDraft,
        isLeased: true,
        leaseTemplateId: "",
      };
    }
    return {
      ...prevDraft,
      isLeased: true,
      leaseTemplateId: tpl.id,
      leaseType: tpl.leaseType || prevDraft.leaseType || "ACMI",
      lesseeName: tpl.lesseeName || prevDraft.lesseeName || "",
      lesseeContact: tpl.lesseeContact || prevDraft.lesseeContact || "",
      contractRef: tpl.contractRef || prevDraft.contractRef || "",
      billingMode: tpl.billingMode || "PER_HOUR",
      rate: tpl.rate ?? 0,
      currency: tpl.currency || "USD",
      leaseColor: tpl.color || "amber",
      leaseNotes: tpl.notes || prevDraft.leaseNotes || "",
      flightType: tpl.defaultFlightType || prevDraft.flightType || "CHARTER",
      acft: tpl.defaultAcft ? tpl.defaultAcft : prevDraft.acft,
      flightNo:
        tpl.defaultAcft &&
        (!prevDraft.flightNo ||
          String(prevDraft.flightNo).trim().toUpperCase() ===
            String(prevDraft.acft || "").trim().toUpperCase())
          ? String(tpl.defaultAcft).trim().toUpperCase()
          : prevDraft.flightNo,
    };
  };

  /* ═══ CRUD ═══ */
  const openNew = (nature = "PAX", flightType = "", forceLeased = false) => {
    if (!canCreate) return showToast(lbl("⚠️ ليس لديك صلاحية إنشاء رحلات", "⚠️ No permission to create flights"), "warning");
    const initAcft = String(fleet[0]?.reg || "").trim().toUpperCase();
    const initDefaultSlots = buildCrewSlotsFromPositions(
      getAircraftDefaultPositions(initAcft, fleet, settings),
      [],
      settings
    );
    let newDraft = {
      flightNo: initAcft,
      flightNature: nature,
      pax: nature === "FERRY" ? 0 : "",
      dep: "",
      arr: "",
      altn: "",
      altn2: "",
      date: selectedDate || todayISO(),
      std: "12:00",
      sta: "13:30",
      acft: initAcft,
      status: "SCHEDULED",
      flightType: forceLeased ? "CHARTER" : flightType || "",
      notes: "",
      permits: "",
      departurePermit: "",
      landingPermit: "",
      overflightPermit: "",
      services: "",
      cargo: 0,
      baggage: 0,
      crewSlots: initDefaultSlots,
      legs: [],
      actual: {},
      fuel: {},
      wb: {},
      ...buildEmptyLeaseDraft(),
    };
    if (forceLeased) {
      const firstActiveTpl = getActiveLeaseTemplatesSync()[0];
      newDraft = firstActiveTpl
        ? applyLeaseTemplateToDraft(newDraft, firstActiveTpl.id)
        : { ...newDraft, isLeased: true, flightType: "CHARTER" };
    }
    setDraft(newDraft);
    setModalCrewSectorIdx(-1);
    setEditing("new");
    setModalOpen(true);
    setDrawerLegIdx(-1);
    setDrawerInitialTab("flight");
    setDrawerOpen(false);
  };

  const openNewLeased = () => openNew("PAX", "CHARTER", true);

  const buildSimpleFlightBase = (forceLeased = false) => {
    const initAcft = String(fleet[0]?.reg || "").trim().toUpperCase();
    let base = {
      flightNo: initAcft,
      date: selectedDate || todayISO(),
      acft: initAcft,
      dep: "",
      arr: "",
      std: "12:00",
      sta: "13:30",
      flightType: forceLeased ? "CHARTER" : "",
      flightNature: "PAX",
      pax: "",
      status: "SCHEDULED",
      notes: "",
      ...buildEmptyLeaseDraft(),
    };
    if (forceLeased) {
      const firstActiveTpl = getActiveLeaseTemplatesSync()[0];
      base = firstActiveTpl
        ? applyLeaseTemplateToDraft(base, firstActiveTpl.id)
        : { ...base, isLeased: true, flightType: "CHARTER" };
    }
    return base;
  };

  const openSimpleFlight = (forceLeased = false) => {
    if (!canCreate) return showToast(lbl("⚠️ ليس لديك صلاحية إنشاء رحلات", "⚠️ No permission to create flights"), "warning");
    setSimpleDraft(buildSimpleFlightBase(forceLeased));
    setSimpleModalOpen(true);
  };

  const renderStaSuggestion = (dep, arr, std, acft, currentSta, onApply) => {
    const sug = computeHistoricalBlockSuggestion(flights, dep, arr, std, acft);
    if (!sug) return null;
    const isApplied = normalizeHHMM(currentSta, "") === sug.suggestedSta;
    const tip = lbl(
      `متوسط البلوك تايم من ${sug.sampleCount} رحلة سابقة (JL)${sug.matchedAircraft ? " لنفس الطائرة" : ""}: ${sug.blockHHMM} (أقل: ${sug.minHHMM} · أعلى: ${sug.maxHHMM})`,
      `Avg block time from ${sug.sampleCount} previous JL flight(s)${sug.matchedAircraft ? " on same aircraft" : ""}: ${sug.blockHHMM} (min ${sug.minHHMM} · max ${sug.maxHHMM})`
    );
    return (
      <button
        type="button"
        tabIndex={-1}
        onClick={() => onApply(sug.suggestedSta)}
        title={tip}
        className={`mt-1 w-full px-1.5 py-0.5 rounded border text-[9.5px] font-mono tabular-nums flex items-center justify-center gap-1 transition cursor-pointer ${
          isApplied
            ? "bg-emerald-500/12 border-emerald-500/40 text-emerald-700 dark:text-emerald-300"
            : "bg-sky-500/10 border-sky-500/35 text-sky-700 dark:text-sky-300 hover:bg-sky-500/20"
        }`}
      >
        <Clock className="w-2.5 h-2.5 shrink-0" />
        <span className="truncate">
          {lbl("اقتراح", "Est.")} <b>{sug.suggestedSta}</b> · {sug.blockHHMM} ({sug.sampleCount})
        </span>
      </button>
    );
  };

  const saveSimpleFlight = async (keepOpenForNext = false) => {
    if (simpleSaving || !simpleDraft || !canCreate) return;
    const cleanFlightNo = String(simpleDraft.flightNo || "").trim().toUpperCase();
    const cleanDate = extractIsoDate(simpleDraft.date, "");
    if (!cleanFlightNo || !cleanDate) {
      return showToast(lbl("⚠️ رقم الرحلة والتاريخ مطلوبان", "⚠️ Flight number and date are required"), "warning");
    }

    const { stdIso, staIso, safeDate } = buildSectorIsoPair(
      cleanDate,
      simpleDraft.std,
      simpleDraft.sta
    );
    const cleanDep = String(simpleDraft.dep || "").trim().toUpperCase();
    const cleanArr = String(simpleDraft.arr || "").trim().toUpperCase();
    const cleanAcft = String(simpleDraft.acft || "").trim().toUpperCase();
    const nature = simpleDraft.flightNature || "PAX";
    const paxNum =
      nature === "FERRY"
        ? 0
        : simpleDraft.pax !== undefined && simpleDraft.pax !== null && simpleDraft.pax !== ""
        ? Number(simpleDraft.pax)
        : 0;

    const finalFlight = {
      flightNo: cleanFlightNo,
      flightNature: nature,
      pax: paxNum,
      dep: cleanDep,
      arr: cleanArr,
      altn: "",
      altn2: "",
      acft: cleanAcft,
      route: cleanDep && cleanArr ? `${cleanDep}-${cleanArr}` : "",
      flightType: simpleDraft.flightType || "",
      status: simpleDraft.status || "SCHEDULED",
      statusManual: simpleDraft.status && simpleDraft.status !== "SCHEDULED",
      notes: simpleDraft.notes || "",
      permits: "",
      services: "",
      cargo: 0,
      baggage: 0,
      crewSlots: [],
      legs: [],
      actual: {},
      fuel: {},
      wb: {},
      std: stdIso,
      sta: staIso,
    };

    setSimpleSaving(true);
    setSyncStatus?.("syncing");
    try {
      const created = await flightsAPI.create(finalFlight);
      const savedItem = { ...finalFlight, id: String(created.id) };
      setFlights((prev) => {
        const next = [
          ...prev.filter((f) => String(f.id) !== String(savedItem.id)),
          savedItem,
        ];
        writeSheetCache("Flights", next);
        return next;
      });
      logSafe(
        user,
        "CREATE",
        "Flight",
        savedItem.id,
        finalFlight.flightNo,
        buildFlightHistorySnapshot(savedItem, crew)
      );
      notifyFlightChange(finalFlight.flightNo, "create", {
        ar: `تحميل رحلة جديدة (${cleanDep || "—"} → ${cleanArr || "—"}) بتاريخ ${safeDate}`,
        en: `Loaded new flight (${cleanDep || "—"} → ${cleanArr || "—"}) on ${safeDate}`,
      });

      if (savedItem?.id && simpleDraft.isLeased) {
        upsertLeasedFlightRecord(
          {
            flightId: savedItem.id,
            templateId: simpleDraft.leaseTemplateId,
            leaseType: simpleDraft.leaseType,
            lesseeName: simpleDraft.lesseeName,
            lesseeContact: simpleDraft.lesseeContact,
            contractRef: simpleDraft.contractRef,
            billingMode: simpleDraft.billingMode,
            rate: simpleDraft.rate,
            currency: simpleDraft.currency,
            color: simpleDraft.leaseColor,
            notes: simpleDraft.leaseNotes,
            manualAmount: simpleDraft.leaseManualAmount,
          },
          savedItem
        );
      }

      const savedTime = new Date(stdIso);
      const { start, end } = getDateRange();
      if (!isNaN(savedTime.getTime()) && (savedTime < start || savedTime >= end)) {
        setSelectedDate(safeDate);
      }

      setSyncStatus?.("synced");
      alertSuccess();

      if (keepOpenForNext) {
        setSimpleDraft((prev) => ({
          ...prev,
          flightNo: String(prev?.acft || "").trim().toUpperCase(),
          dep: cleanArr || "",
          arr: "",
          notes: "",
          pax: prev?.flightNature === "FERRY" ? 0 : "",
        }));
      } else {
        setSimpleModalOpen(false);
        setSimpleDraft(null);
      }
    } catch (e) {
      showToast(lbl("❌ فشل الحفظ: ", "❌ Save failed: ") + (e?.message || e), "error");
      setSyncStatus?.("error");
      alertError();
    } finally {
      setSimpleSaving(false);
    }
  };

  const switchSimpleToFullModal = () => {
    if (!simpleDraft) return;
    const baseDraft = buildSimpleFlightBase(Boolean(simpleDraft.isLeased));
    const chosenAcft = simpleDraft.acft || baseDraft.acft || "";
    const initDefaultSlots = buildCrewSlotsFromPositions(
      getAircraftDefaultPositions(chosenAcft, fleet, settings),
      [],
      settings
    );
    setDraft({
      ...baseDraft,
      ...simpleDraft,
      flightNo: simpleDraft.flightNo || chosenAcft || "",
      altn: "",
      altn2: "",
      permits: "",
      services: "",
      cargo: 0,
      baggage: 0,
      crewSlots: initDefaultSlots,
      legs: [],
      actual: {},
      fuel: {},
      wb: {},
    });
    setModalCrewSectorIdx(-1);
    setEditing("new");
    setSimpleModalOpen(false);
    setModalOpen(true);
    setDrawerOpen(false);
  };

  const openFlightDrawer = (f, targetLegIdx = -1, tab = "flight", crewMemberId = null) => {
    if (!canEdit) return showToast(lbl("⚠️ ليس لديك صلاحية تعديل الرحلات", "⚠️ No permission to edit flights"), "warning");
    setDrawerInitialCrewId(crewMemberId ? String(crewMemberId) : null);
    const mainDate = extractIsoDate(f.std, selectedDate || todayISO());
    const loadedMainSlots = safeArray(f.crewSlots)
      .filter((s) => s && s.crewId && s.position)
      .map((s) => ({ ...s, crewId: String(s.crewId) }));
    const mainSlots =
      loadedMainSlots.length > 0
        ? loadedMainSlots
        : buildCrewSlotsFromPositions(
            getAircraftDefaultPositions(f.acft, fleet, settings),
            [],
            settings
          );
    const mainSignature = JSON.stringify(loadedMainSlots.map((s) => `${s.position}:${s.crewId}`));
    const mapDrawerLeg = (l) => {
      const norm = normalizeLegForEdit(l, mainDate);
      const rawLegSlots = Array.isArray(l.crewSlots)
        ? l.crewSlots
            .filter((s) => s && s.crewId && s.position)
            .map((s) => ({ ...s, crewId: String(s.crewId) }))
        : [];
      const legSig = JSON.stringify(rawLegSlots.map((s) => `${s.position}:${s.crewId}`));
      const hasCustom = rawLegSlots.length > 0 && legSig !== mainSignature;
      return {
        ...norm,
        _customCrew: hasCustom,
        crewSlots: rawLegSlots.length > 0 ? rawLegSlots : mainSlots.map((s) => ({ ...s })),
      };
    };
    let legs = [];
    if (Array.isArray(f.legs)) {
      legs = f.legs.map(mapDrawerLeg);
    } else if (typeof f.legs === "string" && f.legs.trim()) {
      try {
        const parsed = JSON.parse(f.legs);
        if (Array.isArray(parsed)) legs = parsed.map(mapDrawerLeg);
      } catch {
        legs = [];
      }
    }
    const nature = f.flightNature || f.nature || (Number(f.pax) > 0 ? "PAX" : "FERRY");
    setDraft({
      ...f,
      flightNature: nature,
      pax: f.pax !== undefined && f.pax !== null ? f.pax : (nature === "FERRY" ? 0 : ""),
      targetLegIdx,
      date: mainDate,
      std: normalizeHHMM(f.std, "12:00"),
      sta: normalizeHHMM(f.sta, "13:30"),
      flightType: f.flightType || "",
      notes: f.notes || "",
      permits: f.permits || "",
      departurePermit: f.departurePermit || "",
      landingPermit: f.landingPermit || "",
      overflightPermit: f.overflightPermit || "",
      services: f.services || "",
      cargo: f.cargo || 0,
      baggage: f.baggage || 0,
      depHandling: f.depHandling || "",
      arrHandling: f.arrHandling || "",
      depHandlingInfo: safeObject(f.depHandlingInfo) || null,
      arrHandlingInfo: safeObject(f.arrHandlingInfo) || null,
      flightDocuments: Array.isArray(f.flightDocuments) ? f.flightDocuments : [],
      crewSlots: mainSlots,
      actual: safeObject(f.actual),
      fuel: safeObject(f.fuel),
      wb: safeObject(f.wb),
      legs,
      ...buildLeaseDraftFromFlight(f.id),
    });
    setEditing(f.id);
    setDrawerLegIdx(targetLegIdx);
    setDrawerInitialTab(tab);
    setDrawerOpen(true);
    setModalOpen(false);
  };

  const openEdit = (f, targetLegIdx = -1) => {
    if (!canEdit) return showToast(lbl("⚠️ ليس لديك صلاحية تعديل الرحلات", "⚠️ No permission to edit flights"), "warning");
    const mainDate = extractIsoDate(f.std, selectedDate || todayISO());
    const loadedMainSlots = safeArray(f.crewSlots)
      .filter((s) => s && s.crewId && s.position)
      .map((s) => ({ ...s, crewId: String(s.crewId) }));
    const mainSlots =
      loadedMainSlots.length > 0
        ? loadedMainSlots
        : buildCrewSlotsFromPositions(
            getAircraftDefaultPositions(f.acft, fleet, settings),
            [],
            settings
          );
    const mainSignature = JSON.stringify(loadedMainSlots.map((s) => `${s.position}:${s.crewId}`));
    const mapLoadedLeg = (l) => {
      const norm = normalizeLegForEdit(l, mainDate);
      const rawLegSlots = Array.isArray(l.crewSlots)
        ? l.crewSlots
            .filter((s) => s && s.crewId && s.position)
            .map((s) => ({ ...s, crewId: String(s.crewId) }))
        : [];
      const legSig = JSON.stringify(rawLegSlots.map((s) => `${s.position}:${s.crewId}`));
      const hasCustom = rawLegSlots.length > 0 && legSig !== mainSignature;
      return {
        ...norm,
        _customCrew: hasCustom,
        crewSlots: rawLegSlots.length > 0 ? rawLegSlots : mainSlots.map((s) => ({ ...s })),
      };
    };
    let legs = [];
    if (Array.isArray(f.legs)) {
      legs = f.legs.map(mapLoadedLeg);
    } else if (typeof f.legs === "string" && f.legs.trim()) {
      try {
        const parsed = JSON.parse(f.legs);
        if (Array.isArray(parsed)) legs = parsed.map(mapLoadedLeg);
      } catch {
        legs = [];
      }
    }
    const nature = f.flightNature || f.nature || (Number(f.pax) > 0 ? "PAX" : "FERRY");
    setDraft({
      ...f,
      flightNature: nature,
      pax: f.pax !== undefined && f.pax !== null ? f.pax : (nature === "FERRY" ? 0 : ""),
      targetLegIdx,
      date: mainDate,
      std: normalizeHHMM(f.std, "12:00"),
      sta: normalizeHHMM(f.sta, "13:30"),
      flightType: f.flightType || "",
      notes: f.notes || "",
      permits: f.permits || "",
      departurePermit: f.departurePermit || "",
      landingPermit: f.landingPermit || "",
      overflightPermit: f.overflightPermit || "",
      services: f.services || "",
      cargo: f.cargo || 0,
      baggage: f.baggage || 0,
      depHandling: f.depHandling || "",
      arrHandling: f.arrHandling || "",
      depHandlingInfo: safeObject(f.depHandlingInfo) || null,
      arrHandlingInfo: safeObject(f.arrHandlingInfo) || null,
      flightDocuments: Array.isArray(f.flightDocuments) ? f.flightDocuments : [],
      crewSlots: mainSlots,
      actual: safeObject(f.actual),
      fuel: safeObject(f.fuel),
      wb: safeObject(f.wb),
      legs,
      ...buildLeaseDraftFromFlight(f.id),
    });
    setModalCrewSectorIdx(targetLegIdx >= 0 ? targetLegIdx : -1);
    setEditing(f.id);
    setModalOpen(true);
    setDrawerLegIdx(targetLegIdx);
    setDrawerInitialTab("flight");
    setDrawerOpen(false);
  };

  const enrichCrewSlots = (rawSlots) =>
    safeArray(rawSlots)
      .filter(
        (slot) =>
          slot &&
          String(slot.crewId || "").trim() !== "" &&
          String(slot.position || "").trim() !== ""
      )
      .map((slot) => {
        const member = crew.find((c) => String(c.id) === String(slot.crewId));
        const cleanSlot = {
          ...slot,
          crewId: String(slot.crewId),
          position: String(slot.position),
        };
        return member?.email
          ? { ...cleanSlot, email: String(member.email).trim().toLowerCase() }
          : cleanSlot;
      });

  const save = async () => {
    if (saving) return;
    if (editing === "new" && !canCreate) return;
    if (editing !== "new" && !canEdit) return;

    const cleanFlightNo = String(draft.flightNo || "").trim().toUpperCase();
    const cleanDate = extractIsoDate(draft.date, "");
    if (!cleanFlightNo || !cleanDate) {
      return showToast(lbl("⚠️ رقم الرحلة والتاريخ مطلوبان", "⚠️ Flight number and date are required"), "warning");
    }

    const { stdIso, staIso, safeDate } = buildSectorIsoPair(
      cleanDate,
      draft.std,
      draft.sta
    );

    const isFleetRegistered = (reg) =>
      Boolean(reg) &&
      fleet.some(
        (a) => String(a?.reg || "").trim().toUpperCase() === String(reg || "").trim().toUpperCase()
      );

    const enrichedSlots = enrichCrewSlots(draft.crewSlots);
    if (draft.acft && isFleetRegistered(draft.acft) && enrichedSlots.length > 0) {
      const unqualified = enrichedSlots.filter((slot) => {
        const member = crew.find((c) => String(c.id) === String(slot.crewId));
        return member && !isCrewQualifiedForAircraft(member, draft.acft);
      });
      if (unqualified.length > 0) {
        const names = unqualified
          .map(
            (slot) =>
              crew.find((c) => String(c.id) === String(slot.crewId))
                ?.fullName || slot.crewId
          )
          .join(", ");
        return showToast(
          lbl(
            `⚠️ السكتر 1: الأعضاء غير مؤهلين للطائرة ${draft.acft}:\n${names}`,
            `⚠️ Sector 1: Crew not qualified for ${draft.acft}:\n${names}`
          ),
          "warning"
        );
      }
    }

    const legsIso = [];
    for (let li = 0; li < safeArray(draft.legs).length; li++) {
      const l = safeArray(draft.legs)[li];
      const legPair = buildSectorIsoPair(
        l.date || safeDate,
        l.std || "12:00",
        l.sta || "13:30"
      );
      const legNature = l.flightNature || draft.flightNature || "PAX";
      const legPax =
        legNature === "FERRY"
          ? 0
          : l.pax !== undefined && l.pax !== null && l.pax !== ""
          ? Number(l.pax)
          : 0;
      const legAcft = l.acft || draft.acft || "";
      const legCrew = enrichCrewSlots(l.crewSlots);

      if (legAcft && isFleetRegistered(legAcft) && legCrew.length > 0) {
        const unqualifiedLeg = legCrew.filter((slot) => {
          const member = crew.find((c) => String(c.id) === String(slot.crewId));
          return member && !isCrewQualifiedForAircraft(member, legAcft);
        });
        if (unqualifiedLeg.length > 0) {
          const names = unqualifiedLeg
            .map(
              (slot) =>
                crew.find((c) => String(c.id) === String(slot.crewId))
                  ?.fullName || slot.crewId
            )
            .join(", ");
          return showToast(
            lbl(
              `⚠️ السكتر ${li + 2}: الأعضاء غير مؤهلين للطائرة ${legAcft}:\n${names}`,
              `⚠️ Sector ${li + 2}: Crew not qualified for ${legAcft}:\n${names}`
            ),
            "warning"
          );
        }
      }

      const { _customCrew, ...cleanLegProps } = l;
      legsIso.push({
        ...cleanLegProps,
        flightNo: String(l.flightNo || draft.flightNo || "").trim().toUpperCase(),
        flightType: l.flightType || draft.flightType || "",
        flightNature: legNature,
        pax: legPax,
        date: legPair.safeDate,
        dep: String(l.dep || "").trim().toUpperCase(),
        arr: String(l.arr || "").trim().toUpperCase(),
        altn: String(l.altn || "").trim().toUpperCase(),
        altn2: String(l.altn2 || "").trim().toUpperCase(),
        cargo: Number(l.cargo) || 0,
        notes: l.notes || "",
        permits: l.permits || "",
        departurePermit: l.departurePermit || "",
        landingPermit: l.landingPermit || "",
        overflightPermit: l.overflightPermit || "",
        services: l.services || "",
        depHandling: l.depHandling || "",
        arrHandling: l.arrHandling || "",
        depHandlingInfo: l.depHandlingInfo || undefined,
        arrHandlingInfo: l.arrHandlingInfo || undefined,
        std: legPair.stdIso,
        sta: legPair.staIso,
        acft: legAcft,
        status: computeAutoStatus(l),
        crewSlots: legCrew,
      });
    }

    const autoStatus = computeAutoStatus({
      ...draft,
      std: stdIso,
      sta: staIso,
    });

    const cleanDep = String(draft.dep || "").trim().toUpperCase();
    const cleanArr = String(draft.arr || "").trim().toUpperCase();

    const mainNature = draft.flightNature || (Number(draft.pax) > 0 ? "PAX" : "FERRY");
    const mainPax = mainNature === "FERRY" ? 0 : (draft.pax !== undefined && draft.pax !== null && draft.pax !== "" ? Number(draft.pax) : 0);

    const {
      isLeased: draftIsLeased,
      leaseTemplateId: draftLeaseTemplateId,
      leaseType: draftLeaseType,
      lesseeName: draftLesseeName,
      lesseeContact: draftLesseeContact,
      contractRef: draftContractRef,
      billingMode: draftBillingMode,
      rate: draftRate,
      currency: draftCurrency,
      leaseColor: draftLeaseColor,
      leaseNotes: draftLeaseNotes,
      leaseManualAmount: draftLeaseManualAmount,
      ...cleanOperationalDraft
    } = draft;

    const finalDraft = {
      ...cleanOperationalDraft,
      flightNo: cleanFlightNo,
      flightNature: mainNature,
      pax: mainPax,
      dep: cleanDep,
      arr: cleanArr,
      altn: String(draft.altn || "").trim().toUpperCase(),
      altn2: String(draft.altn2 || "").trim().toUpperCase(),
      cargo: Number(draft.cargo) || 0,
      route: cleanDep && cleanArr ? `${cleanDep}-${cleanArr}` : draft.route || "",
      departurePermit: draft.departurePermit || "",
      landingPermit: draft.landingPermit || "",
      overflightPermit: draft.overflightPermit || "",
      permits: draft.permits || "",
      crewSlots: enrichedSlots,
      std: stdIso,
      sta: staIso,
      legs: legsIso,
      status: autoStatus,
    };

    setSaving(true);
    setSyncStatus?.("syncing");
    try {
      let savedItem;
      if (editing === "new") {
        const created = await flightsAPI.create(finalDraft);
        savedItem = { ...finalDraft, id: String(created.id) };
        setFlights((prev) => {
          const next = [
            ...prev.filter((f) => String(f.id) !== String(savedItem.id)),
            savedItem,
          ];
          writeSheetCache("Flights", next);
          return next;
        });
        logSafe(
          user,
          "CREATE",
          "Flight",
          savedItem.id,
          finalDraft.flightNo,
          buildFlightHistorySnapshot(savedItem, crew)
        );
        notifyFlightChange(finalDraft.flightNo, "create", {
          ar: `جدولة رحلة جديدة (${cleanDep || "—"} → ${cleanArr || "—"}) بتاريخ ${safeDate}`,
          en: `New flight scheduled (${cleanDep || "—"} → ${cleanArr || "—"}) on ${safeDate}`,
        });
        if (enrichedSlots.length > 0) {
          notifyCrewChange(finalDraft.flightNo, "assign", {
            ar: `تم تعيين طاقم الرحلة (${enrichedSlots.length} أفراد) وإشعارهم في بوابة الطاقم`,
            en: `Assigned flight crew (${enrichedSlots.length} members) and notified via Crew Portal`,
          });
        }
        triggerFlightWhatsAppNotifications(savedItem, crew, "ASSIGNED").catch(
          () => {}
        );
      } else {
        const targetId = String(draft.id || editing);
        await flightsAPI.update(targetId, finalDraft);
        savedItem = { ...finalDraft, id: targetId };
        setFlights((prev) => {
          const next = prev.map((f) =>
            String(f.id) === targetId ? savedItem : f
          );
          writeSheetCache("Flights", next);
          return next;
        });
        logSafe(
          user,
          "UPDATE",
          "Flight",
          targetId,
          finalDraft.flightNo,
          buildFlightHistorySnapshot(savedItem, crew)
        );
        notifyFlightChange(finalDraft.flightNo, "update", {
          ar: `تحديث بيانات الرحلة (${cleanDep || "—"} → ${cleanArr || "—"})`,
          en: `Updated flight details (${cleanDep || "—"} → ${cleanArr || "—"})`,
        });
        if (enrichedSlots.length > 0) {
          notifyCrewChange(finalDraft.flightNo, "assign", {
            ar: `تحديث طاقم الرحلة (${enrichedSlots.length} أفراد) وإرسال إشعار لبوابة الطاقم`,
            en: `Updated flight crew (${enrichedSlots.length} members) and notified via Crew Portal`,
          });
        }
        triggerFlightWhatsAppNotifications(savedItem, crew, "UPDATED").catch(
          () => {}
        );
      }

      if (savedItem) {
        syncFlightHandlersToCatalog(savedItem).catch(() => {});
      }

      if (savedItem?.id) {
        if (draftIsLeased) {
          upsertLeasedFlightRecord(
            {
              flightId: savedItem.id,
              templateId: draftLeaseTemplateId,
              leaseType: draftLeaseType,
              lesseeName: draftLesseeName,
              lesseeContact: draftLesseeContact,
              contractRef: draftContractRef,
              billingMode: draftBillingMode,
              rate: draftRate,
              currency: draftCurrency,
              color: draftLeaseColor,
              notes: draftLeaseNotes,
              manualAmount: draftLeaseManualAmount,
            },
            savedItem
          );
        } else {
          deleteLeasedFlightByFlightId(savedItem.id);
        }
      }

      // Ensure the saved flight's date is visible on the board immediately
      const savedTime = new Date(stdIso);
      const { start, end } = getDateRange();
      if (!isNaN(savedTime.getTime()) && (savedTime < start || savedTime >= end)) {
        setSelectedDate(safeDate);
      }

      setEditing(null);
      setModalOpen(false);
      setDrawerOpen(false);
      setSyncStatus?.("synced");
      alertSuccess();
    } catch (e) {
      showToast(lbl("❌ فشل الحفظ: ", "❌ Save failed: ") + (e?.message || e), "error");
      setSyncStatus?.("error");
      alertError();
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id) => {
    if (!canDelete) return;
    const ok = await confirmAction(t.confirmDelete);
    if (!ok) return;
    try {
      const fl = flights.find((f) => f.id === id);
      await flightsAPI.remove(id);
      deleteLeasedFlightByFlightId(id);
      if (fl) {
        logSafe(user, "DELETE", "Flight", id, fl.flightNo || id, buildFlightHistorySnapshot(fl, crew));
      }
      setFlights((prev) => prev.filter((f) => f.id !== id));
      setSelectedRowKeys((prev) => prev.filter((k) => !k.startsWith(id + "-")));
      notifyFlightChange(fl?.flightNo || id, "delete", {
        ar: "تم إلغاء / حذف الرحلة من الجدول",
        en: "Flight cancelled / removed from schedule",
      });
      alertSuccess();
    } catch (e) {
      showToast(lbl("فشل الحذف: ", "Delete failed: ") + e.message, "error");
      alertError();
    }
  };

  const saveNotesAndPermits = async (flightId, data) => {
    if (!canEdit) throw new Error("No permission");
    const flight = flights.find((f) => f.id === flightId);
    if (!flight) return;
    const servicesVal = data.services ?? data.handling ?? "";
    const updatedObj = {
      ...flight,
      notes: data.notes || "",
      permits: data.permits || "",
      services: servicesVal,
    };
    try {
      await flightsAPI.update(flightId, updatedObj);
      logSafe(user, "UPDATE", "Flight", flightId, flight.flightNo, buildFlightHistorySnapshot(updatedObj, crew));
      setFlights((prev) =>
        prev.map((f) =>
          f.id === flightId
            ? updatedObj
            : f
        )
      );
      alertSuccess();
    } catch (e) {
      alertError();
      throw e;
    }
  };

  const handleOpenGenDecMulti = () => {
    const { selectedFlights } = getSelectedSelection();
    if (selectedFlights.length === 0)
      return showToast(lbl("⚠️ لم يتم تحديد أي رحلة", "⚠️ No flight selected"), "warning");
    if (!canEdit) return;
    setGenDecMultiFlights(selectedFlights);
  };

  const handleOpenBulkEditLegs = () => {
    const { selectedFlights } = getSelectedSelection();
    if (selectedFlights.length === 0)
      return showToast(lbl("⚠️ لم يتم تحديد أي رحلة", "⚠️ No flight selected"), "warning");
    if (!canEdit) return;
    setBulkEditLegsFlights(selectedFlights);
  };

  /* ⭐ v7.6 — حفظ التعديل الجماعي للرحلات والقطاعات */
  const saveBulkEditLegs = async (changes) => {
    if (!canEdit) throw new Error("No permission");
    if (!bulkEditLegsFlights) return;

    const scope = changes.scope || "all";

    setSyncStatus?.("syncing");
    try {
      for (const f of bulkEditLegsFlights) {
        let updatedMain = { ...f };
        if (scope === "all" || scope === "main") {
          if (changes.flightNature) {
            updatedMain.flightNature = changes.flightNature;
            if (changes.flightNature === "FERRY") updatedMain.pax = 0;
          }
          if (changes.pax !== undefined && changes.pax !== "") {
            updatedMain.pax = Number(changes.pax) || 0;
          }
          if (changes.date) {
            const datePart = changes.date;
            if (updatedMain.std) {
              updatedMain.std = `${datePart}T${String(updatedMain.std).slice(11, 16)}:00.000Z`;
            }
            if (updatedMain.sta) {
              updatedMain.sta = `${datePart}T${String(updatedMain.sta).slice(11, 16)}:00.000Z`;
            }
          }
          if (changes.std) {
            const flightDate = updatedMain.date || (f.std ? String(f.std).slice(0, 10) : "");
            updatedMain.std = `${flightDate}T${changes.std}:00.000Z`;
          }
          if (changes.sta) {
            const flightDate = updatedMain.date || (f.std ? String(f.std).slice(0, 10) : "");
            updatedMain.sta = `${flightDate}T${changes.sta}:00.000Z`;
          }
          if (changes.acft) updatedMain.acft = changes.acft;
        }

        const legs = Array.isArray(f.legs) ? f.legs : [];
        let updatedLegs = legs;
        if (scope === "all" || scope === "legs") {
          updatedLegs = legs.map((leg) => {
            const newLeg = { ...leg };
            if (changes.flightNature) {
              newLeg.flightNature = changes.flightNature;
              if (changes.flightNature === "FERRY") newLeg.pax = 0;
            }
            if (changes.pax !== undefined && changes.pax !== "") {
              newLeg.pax = Number(changes.pax) || 0;
            }
            if (changes.date) {
              newLeg.date = changes.date;
              if (newLeg.std)
                newLeg.std =
                  changes.date +
                  "T" +
                  String(newLeg.std).slice(11, 16) +
                  ":00.000Z";
              if (newLeg.sta)
                newLeg.sta =
                  changes.date +
                  "T" +
                  String(newLeg.sta).slice(11, 16) +
                  ":00.000Z";
            }
            if (changes.std) {
              const legDate =
                newLeg.date || (f.std ? String(f.std).slice(0, 10) : "");
              newLeg.std = legDate + "T" + changes.std + ":00.000Z";
              newLeg.date = legDate;
            }
            if (changes.sta) {
              const legDate =
                newLeg.date || (f.std ? String(f.std).slice(0, 10) : "");
              newLeg.sta = legDate + "T" + changes.sta + ":00.000Z";
            }
            if (changes.acft) newLeg.acft = changes.acft;
            return newLeg;
          });
        }

        await flightsAPI.update(f.id, { ...updatedMain, legs: updatedLegs });
      }

      setFlights((prev) =>
        prev.map((f) => {
          if (!bulkEditLegsFlights.some((bf) => bf.id === f.id)) return f;
          let updatedMain = { ...f };
          if (scope === "all" || scope === "main") {
            if (changes.flightNature) {
              updatedMain.flightNature = changes.flightNature;
              if (changes.flightNature === "FERRY") updatedMain.pax = 0;
            }
            if (changes.pax !== undefined && changes.pax !== "") {
              updatedMain.pax = Number(changes.pax) || 0;
            }
            if (changes.date) {
              const datePart = changes.date;
              if (updatedMain.std) {
                updatedMain.std = `${datePart}T${String(updatedMain.std).slice(11, 16)}:00.000Z`;
              }
              if (updatedMain.sta) {
                updatedMain.sta = `${datePart}T${String(updatedMain.sta).slice(11, 16)}:00.000Z`;
              }
            }
            if (changes.std) {
              const flightDate = updatedMain.date || (f.std ? String(f.std).slice(0, 10) : "");
              updatedMain.std = `${flightDate}T${changes.std}:00.000Z`;
            }
            if (changes.sta) {
              const flightDate = updatedMain.date || (f.std ? String(f.std).slice(0, 10) : "");
              updatedMain.sta = `${flightDate}T${changes.sta}:00.000Z`;
            }
            if (changes.acft) updatedMain.acft = changes.acft;
          }

          const legs = Array.isArray(f.legs) ? f.legs : [];
          let updatedLegs = legs;
          if (scope === "all" || scope === "legs") {
            updatedLegs = legs.map((leg) => {
              const newLeg = { ...leg };
              if (changes.flightNature) {
                newLeg.flightNature = changes.flightNature;
                if (changes.flightNature === "FERRY") newLeg.pax = 0;
              }
              if (changes.pax !== undefined && changes.pax !== "") {
                newLeg.pax = Number(changes.pax) || 0;
              }
              if (changes.date) {
                newLeg.date = changes.date;
                if (newLeg.std)
                  newLeg.std =
                    changes.date +
                    "T" +
                    String(newLeg.std).slice(11, 16) +
                    ":00.000Z";
                if (newLeg.sta)
                  newLeg.sta =
                    changes.date +
                    "T" +
                    String(newLeg.sta).slice(11, 16) +
                    ":00.000Z";
              }
              if (changes.std) {
                const legDate =
                  newLeg.date || (f.std ? String(f.std).slice(0, 10) : "");
                newLeg.std = legDate + "T" + changes.std + ":00.000Z";
                newLeg.date = legDate;
              }
              if (changes.sta) {
                const legDate =
                  newLeg.date || (f.std ? String(f.std).slice(0, 10) : "");
                newLeg.sta = legDate + "T" + changes.sta + ":00.000Z";
              }
              if (changes.acft) newLeg.acft = changes.acft;
              return newLeg;
            });
          }
          return { ...updatedMain, legs: updatedLegs };
        })
      );

      setBulkEditLegsFlights(null);
      setSelectedRowKeys([]);
      setSyncStatus?.("synced");
      alertSuccess();
    } catch (e) {
      showToast(lbl("❌ فشل التعديل الجماعي: ", "❌ Bulk edit failed: ") + e.message, "error");
      setSyncStatus?.("error");
      alertError();
      throw e;
    }
  };

  const bulkAction = async (action) => {
    const { selectedRows } = getSelectedSelection();
    if (selectedRows.length === 0)
      return showToast(lbl("⚠️ الرجاء تحديد سكتر واحد على الأقل", "⚠️ Please select at least one sector"), "warning");

    // Group selected sector rows by flight ID
    const byFlight = new Map();
    selectedRows.forEach((r) => {
      if (!r?.flight?.id) return;
      if (!byFlight.has(r.flight.id)) {
        byFlight.set(r.flight.id, { flight: r.flight, main: false, legIdxs: [] });
      }
      const entry = byFlight.get(r.flight.id);
      if (r.isMain) entry.main = true;
      else if (r.legIdx >= 0) entry.legIdxs.push(r.legIdx);
    });

    if (action === "delete") {
      if (!canDelete) return;
      const ok = await confirmAction(
        lbl(`حذف ${selectedRows.length}؟`, `Delete ${selectedRows.length}?`)
      );
      if (!ok) return;
      try {
        const deletedFlightIds = new Set();
        const updatedFlightsMap = new Map();

        for (const [fid, entry] of byFlight.entries()) {
          const f = entry.flight;
          const totalLegs = safeArray(f.legs).length;
          if (entry.main || (totalLegs > 0 && entry.legIdxs.length >= totalLegs && !entry.main && totalLegs === 0)) {
            await flightsAPI.remove(fid);
            deleteLeasedFlightByFlightId(fid);
            deletedFlightIds.add(fid);
          } else if (entry.legIdxs.length > 0) {
            const nextLegs = safeArray(f.legs).filter(
              (_, idx) => !entry.legIdxs.includes(idx)
            );
            const nextFlight = { ...f, legs: nextLegs };
            await flightsAPI.update(fid, nextFlight);
            updatedFlightsMap.set(fid, nextFlight);
          }
        }

        setFlights((prev) =>
          prev
            .filter((f) => !deletedFlightIds.has(f.id))
            .map((f) => updatedFlightsMap.get(f.id) || f)
        );
        setSelectedRowKeys([]);
        alertSuccess();
      } catch (e) {
        alertError();
      }
      return;
    }

    if (action === "complete") {
      if (!canEdit) return;
      const updatedMap = new Map();
      for (const [fid, entry] of byFlight.entries()) {
        try {
          const f = entry.flight;
          let nextFlight = { ...f };
          if (entry.main) {
            const nextStatus = computeAutoStatus({ ...f, actual: f.actual || {} });
            nextFlight.status = nextStatus === "SCHEDULED" ? "ARRIVED" : nextStatus;
          }
          if (entry.legIdxs.length > 0) {
            nextFlight.legs = safeArray(f.legs).map((leg, idx) => {
              if (!entry.legIdxs.includes(idx)) return leg;
              const legStatus = computeAutoStatus({ ...leg, actual: leg.actual || {} });
              return {
                ...leg,
                status: legStatus === "SCHEDULED" ? "ARRIVED" : legStatus,
              };
            });
          }
          await flightsAPI.update(fid, nextFlight);
          updatedMap.set(fid, nextFlight);
        } catch (e) {
          console.error(e);
        }
      }
      setFlights((prev) => prev.map((f) => updatedMap.get(f.id) || f));
      setSelectedRowKeys([]);
      alertSuccess();
      return;
    }
  };

  /* ═══ Add / Update / Remove Chained Independent Sectors ═══ */
  const addLeg = () => {
    const currentLegs = draft.legs || [];
    const lastLeg =
      currentLegs.length > 0
        ? currentLegs[currentLegs.length - 1]
        : { arr: draft.arr, sta: draft.sta, date: draft.date };
    const nextStd = addMinutesHHMM(lastLeg.sta || "12:00", 45);
    const nextSta = addMinutesHHMM(nextStd, 90);
    const copiedS1Crew = safeArray(draft.crewSlots).map((s) => ({ ...s }));

    setDraft({
      ...draft,
      legs: [
        ...currentLegs,
        {
          flightNo: draft.flightNo || "",
          date: lastLeg.date || draft.date,
          dep: lastLeg.arr || "",
          arr: "",
          std: nextStd,
          sta: nextSta,
          acft: draft.acft || "",
          flightType: draft.flightType || "",
          flightNature: draft.flightNature || "PAX",
          pax: draft.flightNature === "FERRY" ? 0 : "",
          status: "SCHEDULED",
          altn: "",
          cargo: 0,
          notes: "",
          permits: "",
          departurePermit: "",
          landingPermit: "",
          overflightPermit: "",
          services: "",
          _customCrew: false,
          crewSlots: copiedS1Crew,
        },
      ],
    });
    setModalCrewSectorIdx(currentLegs.length);
  };

  const updateLeg = (idx, patch) => {
    const newLegs = [...(draft.legs || [])];
    const prevArr = newLegs[idx]?.arr;
    newLegs[idx] = { ...newLegs[idx], ...patch };
    if (
      patch.arr !== undefined &&
      newLegs[idx + 1] &&
      (!newLegs[idx + 1].dep || newLegs[idx + 1].dep === prevArr)
    ) {
      newLegs[idx + 1] = { ...newLegs[idx + 1], dep: patch.arr };
    }
    setDraft({ ...draft, legs: newLegs });
  };

  const removeLeg = (idx) => {
    setDraft({ ...draft, legs: (draft.legs || []).filter((_, i) => i !== idx) });
    setModalCrewSectorIdx((cur) => (cur === idx ? -1 : cur > idx ? cur - 1 : cur));
  };

  /* ═══ Crew Slots inside Edit Modal (S1 auto-propagates to non-custom legs) ═══ */
  const activeModalCrewSlots =
    modalCrewSectorIdx === -1
      ? safeArray(draft.crewSlots)
      : safeArray(draft.legs?.[modalCrewSectorIdx]?.crewSlots);

  const setActiveModalCrewSlots = (nextSlots) => {
    if (modalCrewSectorIdx === -1) {
      setDraft((prev) => ({
        ...prev,
        crewSlots: nextSlots,
        legs: (prev.legs || []).map((leg) =>
          leg && leg._customCrew
            ? leg
            : { ...leg, crewSlots: nextSlots.map((s) => ({ ...s })) }
        ),
      }));
    } else {
      setDraft((prev) => {
        const nextLegs = [...(prev.legs || [])];
        if (nextLegs[modalCrewSectorIdx]) {
          nextLegs[modalCrewSectorIdx] = {
            ...nextLegs[modalCrewSectorIdx],
            _customCrew: true,
            crewSlots: nextSlots,
          };
        }
        return { ...prev, legs: nextLegs };
      });
    }
  };

  const addSlot = () => {
    if (!canAssignCrew && !canEdit) return;
    const usedPositions = activeModalCrewSlots
      .map((s) => s.position)
      .filter(Boolean);
    const firstAvailable = POSITION_OPTIONS.find(
      (p) => !usedPositions.includes(p.key)
    );
    if (!firstAvailable)
      return showToast(lbl("⚠️ كل الوظائف معيّنة بالفعل لهذا السكتر", "⚠️ All positions already assigned"), "warning");
    setActiveModalCrewSlots([
      ...activeModalCrewSlots,
      { crewId: "", position: firstAvailable.key },
    ]);
  };

  const updateSlot = (i, patch) => {
    const list = [...activeModalCrewSlots];
    if (patch.crewId) {
      const alreadyAssigned = list.some(
        (s, idx) => idx !== i && String(s.crewId) === String(patch.crewId)
      );
      if (alreadyAssigned) {
        showToast(lbl("⚠️ لا يمكن تعيين نفس العضو لأكثر من وظيفة في نفس السكتر", "⚠️ Same crew cannot be assigned to multiple roles in one sector"), "warning");
        return;
      }
    }
    list[i] = { ...list[i], ...patch };
    if (patch.position && list[i].crewId) {
      const member = crew.find((c) => String(c.id) === String(list[i].crewId));
      const allowed = getAllowedRoles(patch.position);
      const memberRoles = getMemberAllRoles(member);
      const hasMatch = memberRoles.some((r) => allowed.includes(r));
      if (member && !hasMatch) list[i].crewId = "";
    }
    setActiveModalCrewSlots(list);
  };

  const removeSlot = (i) =>
    setActiveModalCrewSlots(activeModalCrewSlots.filter((_, idx) => idx !== i));

  const moveSlot = (i, delta) => {
    setActiveModalCrewSlots(moveArrayItem(activeModalCrewSlots, i, delta));
  };

  const applyAircraftDefaultsToModalSector = () => {
    const targetAcft = modalCrewSectorIdx >= 0
      ? (draft.legs?.[modalCrewSectorIdx]?.acft || draft.acft || "")
      : (draft.acft || "");
    const defKeys = getAircraftDefaultPositions(targetAcft, fleet, settings);
    const rebuilt = buildCrewSlotsFromPositions(defKeys, activeModalCrewSlots, settings);
    setActiveModalCrewSlots(rebuilt);
    showToast(
      lbl(
        `✅ تم تحميل الوظائف الافتراضية للطائرة ${targetAcft || "العامة"}`,
        `✅ Loaded default positions for ${targetAcft || "aircraft"}`
      ),
      "success"
    );
  };

  const copySector1CrewToActiveModalLeg = () => {
    if (modalCrewSectorIdx < 0) return;
    const copied = safeArray(draft.crewSlots).map((s) => ({ ...s }));
    setDraft((prev) => {
      const nextLegs = [...(prev.legs || [])];
      if (nextLegs[modalCrewSectorIdx]) {
        nextLegs[modalCrewSectorIdx] = {
          ...nextLegs[modalCrewSectorIdx],
          _customCrew: false,
          crewSlots: copied,
        };
      }
      return { ...prev, legs: nextLegs };
    });
    showToast(
      lbl(
        `✅ تم نسخ طاقم السكتر 1 إلى السكتر ${modalCrewSectorIdx + 2}`,
        `✅ Copied S1 crew to S${modalCrewSectorIdx + 2}`
      ),
      "success"
    );
  };

  const syncSector1CrewToAllLegs = () => {
    const copied = safeArray(draft.crewSlots).map((s) => ({ ...s }));
    setDraft((prev) => ({
      ...prev,
      legs: (prev.legs || []).map((leg) => ({
        ...leg,
        _customCrew: false,
        crewSlots: copied.map((s) => ({ ...s })),
      })),
    }));
    showToast(
      lbl("✅ تم تعميم طاقم السكتر 1 على جميع السكترات", "✅ Synced S1 crew across all sectors"),
      "success"
    );
  };

  /* ⭐ Complete Flight */
  const saveCompleteFlight = async (updatedFlight) => {
    if (!canEdit) throw new Error("No permission");
    const autoStatus = computeAutoStatus(updatedFlight);
    const nextLegs = Array.isArray(updatedFlight.legs)
      ? updatedFlight.legs.map((leg) => {
          const la = leg?.actual || {};
          const legHasJl =
            Boolean(la.std && String(la.std).trim() && la.sta && String(la.sta).trim()) ||
            Boolean(la.flightLogRef && String(la.flightLogRef).trim());
          return legHasJl && la.cancelled !== true && !leg.statusManual
            ? { ...leg, status: "CONFIRMED" }
            : leg;
        })
      : updatedFlight.legs;
    const finalFlight = {
      ...updatedFlight,
      legs: nextLegs,
      status: autoStatus,
      actual: { ...(updatedFlight.actual || {}) },
    };
    setSyncStatus?.("syncing");
    try {
      const apiResponse = await flightsAPI.update(finalFlight.id, finalFlight);
      const savedFlight = {
        ...finalFlight,
        ...(apiResponse || {}),
        id: finalFlight.id,
        actual: { ...(apiResponse?.actual || {}), ...finalFlight.actual },
      };
      logSafe(
        user,
        "UPDATE",
        "Flight",
        savedFlight.id,
        savedFlight.flightNo,
        buildFlightHistorySnapshot(savedFlight, crew)
      );
      setFlights((prev) => {
        const next = prev.map((f) =>
          String(f.id) === String(savedFlight.id) ? savedFlight : f
        );
        writeSheetCache("Flights", next);
        return next;
      });
      const existingLease = leasedByFlightId[String(savedFlight.id)];
      if (existingLease) {
        upsertLeasedFlightRecord(
          { ...existingLease, blockMin: computeSectorBlockMinutes(savedFlight), status: savedFlight.status },
          savedFlight
        );
      }
      setSyncStatus?.("synced");
      alertSuccess();
      if (typeof reloadFlights === "function") {
        setTimeout(() => {
          reloadFlights().catch((e) =>
            console.warn("reloadFlights failed:", e)
          );
        }, 400);
      }
    } catch (e) {
      setSyncStatus?.("error");
      alertError();
      throw e;
    }
  };

  const openJourneyLogFormForFlight = (targetFlight, legIdx = -1) => {
    const allForms = listOperationalFormsSync();
    const jlForm =
      allForms.find((f) => String(f.id) === JOURNEY_LOG_FORM_ID) ||
      buildDefaultJourneyLogForm(true);
    const liveMatch =
      targetFlight?.id
        ? (flights || []).find((f) => String(f.id) === String(targetFlight.id))
        : null;
    const mergedFlight = liveMatch
      ? {
          ...liveMatch,
          ...targetFlight,
          actual: { ...(liveMatch.actual || {}), ...(targetFlight?.actual || {}) },
          legs: Array.isArray(targetFlight?.legs) ? targetFlight.legs : liveMatch.legs,
        }
      : targetFlight;
    if (!mergedFlight) return;
    setActiveOpFormModal({
      form: jlForm,
      flight: mergedFlight,
      selectedFlights: [mergedFlight],
      initialTargetCountry: "",
      initialLegIdx: typeof legIdx === "number" ? legIdx : -1,
    });
  };

  const handleSendFlightEmail = async (flight) => {
    if (!flight) return;
    const ok = await confirmAction(
      lbl(
        `إرسال تفاصيل الرحلة ${flight.flightNo} إلى الطاقم؟`,
        `Send flight ${flight.flightNo} details to crew?`
      )
    );
    if (!ok) return;
    try {
      setSyncStatus?.("syncing");
      const result = await sendFlightEmail(flight, crew);
      if (result && result.ok !== false)
        showToast(
          lbl(
            `✅ تم إرسال ${result.sent ?? "?"} من ${result.total ?? "?"}`,
            `✅ Sent ${result.sent ?? "?"} of ${result.total ?? "?"}`
          ),
          "success"
        );
      else throw new Error(result?.error || lbl("فشل الإرسال", "Send failed"));
      setSyncStatus?.("synced");
    } catch (e) {
      showToast(lbl("❌ فشل: ", "❌ Failed: ") + e.message, "error");
      setSyncStatus?.("error");
    }
  };

  const handleSendExpiryAlerts = async () => {
    const ok = await confirmAction(
      lbl("إرسال تنبيهات الوثائق لكل الطاقم؟", "Send document expiry alerts to all crew?")
    );
    if (!ok) return;
    try {
      setSyncStatus?.("syncing");
      const result = await checkExpiryAlerts();
      if (result && result.ok !== false)
        showToast(
          lbl(
            `✅ تم إرسال ${result.sent ?? "?"} تنبيه`,
            `✅ Sent ${result.sent ?? "?"} alerts`
          ),
          "success"
        );
      setSyncStatus?.("synced");
    } catch (e) {
      showToast(lbl("❌ فشل: ", "❌ Failed: ") + e.message, "error");
      setSyncStatus?.("error");
    }
  };

  /* ⭐ Context Menu */
  const handleContextMenu = (e, flight, legIdx = -1, rowKey = null) => {
    e.preventDefault();
    const hasAnyPerm = canEdit || canDelete || canViewForms;
    if (!hasAnyPerm) return;
    const isBulkTarget =
      rowKey && selectedRowKeys.includes(rowKey) && selectedRowKeys.length > 0;
    if (isBulkTarget) {
      const { selectedIds } = getSelectedSelection();
      setContextMenu({
        bulk: true,
        rowKeys: selectedRowKeys,
        ids: selectedIds,
        x: e.clientX,
        y: e.clientY,
      });
    } else {
      setContextMenu({ flight, legIdx, x: e.clientX, y: e.clientY });
    }
  };

  const handleContextAction = (action, flightPayload, actionLegIdx) => {
    const flight = flightPayload || contextMenu?.flight;
    const targetLegIdx =
      typeof actionLegIdx === "number" ? actionLegIdx : contextMenu?.legIdx ?? -1;
    if (typeof action === "string" && action.startsWith("open_op_form:")) {
      const rawPayload = action.slice("open_op_form:".length);
      const [formId, encodedCountry = ""] = rawPayload.split("::");
      const initialTargetCountry = encodedCountry ? decodeURIComponent(encodedCountry) : "";
      const foundForm = listOperationalFormsSync().find((f) => String(f.id) === String(formId));
      if (foundForm) {
        const isBulk =
          flightPayload?.bulk === true ||
          (contextMenu?.bulk && (contextMenu?.ids?.length || 0) > 1);
        const { selectedIds: activeSelIds } = getSelectedSelection();
        const targetIds = isBulk
          ? flightPayload?.ids || contextMenu?.ids || activeSelIds || []
          : [];
        const liveSingle =
          flight && !flight.bulk
            ? (flights || []).find((f) => String(f.id) === String(flight.id)) || flight
            : null;
        const targetFlights =
          targetIds.length > 0
            ? targetIds
                .map((id) => (flights || []).find((f) => String(f.id) === String(id)))
                .filter(Boolean)
            : liveSingle
            ? [liveSingle]
            : [];

        if (String(formId) === CREW_ALLOWANCE_RECEIPT_FORM_ID) {
          setActiveCrewAllowanceModal({
            flight: targetFlights[0] || (flightPayload?.bulk ? null : liveSingle || flight),
            selectedFlights: targetFlights,
          });
          return;
        }

        setActiveOpFormModal({
          form: foundForm,
          flight: targetFlights[0] || (flightPayload?.bulk ? null : liveSingle || flight),
          selectedFlights: targetFlights,
          initialTargetCountry,
          initialLegIdx: targetLegIdx,
        });
      }
      return;
    }
    if (action === "open_crew_allowance") {
      const liveSingle =
        flight && !flight.bulk
          ? (flights || []).find((f) => String(f.id) === String(flight.id)) || flight
          : flight;
      setActiveCrewAllowanceModal({ flight: liveSingle });
      return;
    }
    if (action === "open_notes_modal") setNotesModal(flight);
    else if (action === "customize_popup") setPopupCustomizerOpen(true);
    else if (action === "edit") openEdit(flight, targetLegIdx);
    else if (action === "delete") remove(flight?.id);
    else if (action === "complete_flight")
      setCompleteFlight({ flight, legIdx: targetLegIdx });
    else if (action === "simulate_2d") {
      const liveSingle =
        flight && !flight.bulk
          ? (flights || []).find((f) => String(f.id) === String(flight.id)) || flight
          : flight;
      setSim2dTarget({ flight: liveSingle, legIdx: targetLegIdx });
    }
    else if (action === "gendec") onGenDec(flight);
    else if (action === "print_gendec_stamped")
      printGenDec(flight, crew, settings, { showStamp: true });
    else if (action === "print_gendec_nostamp")
      printGenDec(flight, crew, settings, { showStamp: false });
    else if (action === "send_flight_email") handleSendFlightEmail(flight);
    else if (action === "send_flight_whatsapp") {
      const liveSingle =
        flight && !flight.bulk
          ? (flights || []).find((f) => String(f.id) === String(flight.id)) || flight
          : flight;
      setWhatsappModalFlight(liveSingle);
    }
    else if (action === "send_expiry_alerts") handleSendExpiryAlerts();
    else if (action === "bulk_complete") bulkAction("complete");
    else if (action === "bulk_gendec") handleOpenGenDecMulti();
    else if (action === "bulk_delete") bulkAction("delete");
    else if (action === "bulk_edit_legs") handleOpenBulkEditLegs();
  };

  /* ⭐ Date Label & Range Span */
  const { start: activeRangeStart } = getDateRange();
  const selectedDateObj = new Date(selectedDate + "T00:00:00Z");
  const endMonthLabel = lbl(
    MONTHS_AR[selectedDateObj.getUTCMonth()],
    MONTHS_EN[selectedDateObj.getUTCMonth()]
  );
  const startMonthLabel = lbl(
    MONTHS_AR[activeRangeStart.getUTCMonth()],
    MONTHS_EN[activeRangeStart.getUTCMonth()]
  );
  const endDateShort = `${selectedDateObj.getUTCDate()} ${endMonthLabel}`;
  const startDateShort = `${activeRangeStart.getUTCDate()} ${startMonthLabel}`;
  const dateLabel =
    rangeDays > 1
      ? `${startDateShort} → ${endDateShort} ${selectedDateObj.getUTCFullYear()}`
      : `${endDateShort} ${selectedDateObj.getUTCFullYear()}`;

  const modalActiveAcft =
    modalCrewSectorIdx === -1
      ? draft.acft
      : draft.legs?.[modalCrewSectorIdx]?.acft || draft.acft;
  const aircraftHasCrewAssigned =
    !modalActiveAcft || crew.some((c) => isCrewQualifiedForAircraft(c, modalActiveAcft));

  return (
    <div
      dir={langMode === "en" ? "ltr" : "rtl"}
      className="flex-1 min-h-0 flex flex-col h-full overflow-hidden p-1 space-y-1.5 fade-in"
      style={{
        fontSize: "12px",
      }}
    >
      {/* ═══ SINGLE-ROW MODERN TOOLBAR & FILTER BAR ═══ */}
      <div
        className="rounded-2xl border shadow-2xs theme-transition px-2.5 py-2 mb-1 text-[11px]"
        style={{
          backgroundColor: "var(--bg-card)",
          borderColor: "var(--border-default)",
        }}
      >
        <div className="flex items-center gap-1.5 flex-nowrap overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {/* View Mode Segmented Switcher */}
          <div
            className="flex items-center rounded-xl border p-0.5 font-semibold text-[10.5px] shrink-0"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-default)",
            }}
          >
            <button
              onClick={() => setViewMode("table")}
              className={`flex items-center gap-1 px-2 py-1 rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                viewMode === "table"
                  ? "bg-white dark:bg-slate-800 text-sky-600 dark:text-sky-300 shadow-2xs"
                  : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
              title={lbl("جدول", "Table")}
            >
              <Table className="w-3.5 h-3.5" />
              <span className="hidden 2xl:inline">{lbl("جدول", "Table")}</span>
            </button>
            <button
              onClick={() => setViewMode("calendar")}
              className={`flex items-center gap-1 px-2 py-1 rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                viewMode === "calendar"
                  ? "bg-white dark:bg-slate-800 text-sky-600 dark:text-sky-300 shadow-2xs"
                  : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
              title={lbl("تقويم", "Calendar")}
            >
              <CalendarDays className="w-3.5 h-3.5" />
              <span className="hidden 2xl:inline">{lbl("تقويم", "Calendar")}</span>
            </button>
            <button
              onClick={() => setViewMode("timeline")}
              className={`flex items-center gap-1 px-2 py-1 rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                viewMode === "timeline"
                  ? "bg-white dark:bg-slate-800 text-sky-600 dark:text-sky-300 shadow-2xs"
                  : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
              title={lbl("خط زمني", "Timeline")}
            >
              <List className="w-3.5 h-3.5" />
              <span className="hidden 2xl:inline">{lbl("خط زمني", "Timeline")}</span>
            </button>
          </div>

          {/* Date Stepper */}
          <div
            className="h-8 flex items-center rounded-xl border font-semibold text-[10.5px] overflow-hidden shrink-0"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-default)",
            }}
          >
            <button
              onClick={() => shiftDate(-rangeDays)}
              className="px-2 h-full border-e hover:bg-black/5 dark:hover:bg-white/5 transition cursor-pointer"
              style={{ borderColor: "var(--border-default)", color: "var(--text-muted)" }}
              title={lbl("السابق", "Previous")}
            >
              ←
            </button>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="bg-transparent text-[10.5px] font-semibold outline-none cursor-pointer px-1.5 font-mono tabular-nums"
              style={{ color: "var(--text-primary)" }}
            />
            <button
              onClick={goToday}
              className="px-2 h-full text-sky-600 dark:text-sky-400 font-bold hover:bg-sky-500/10 whitespace-nowrap border-s border-e transition cursor-pointer"
              style={{ borderColor: "var(--border-default)" }}
            >
              {lbl("اليوم", "Today")}
            </button>
            <button
              onClick={() => shiftDate(rangeDays)}
              className="px-2 h-full hover:bg-black/5 dark:hover:bg-white/5 transition cursor-pointer"
              style={{ color: "var(--text-muted)" }}
              title={lbl("التالي", "Next")}
            >
              →
            </button>
          </div>

          {/* Range & Timezone */}
          <select
            value={rangeDays}
            onChange={(e) => setRangeDays(+e.target.value)}
            className="h-8 px-2 rounded-xl border text-[10.5px] font-mono font-semibold outline-none cursor-pointer transition shrink-0"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-default)",
              color: "var(--text-primary)",
            }}
            title={lbl("المدة الزمنية", "Duration range")}
          >
            <option value={1}>1d</option>
            <option value={3}>3d</option>
            <option value={7}>7d</option>
            <option value={14}>14d</option>
            <option value={30}>30d</option>
          </select>

          <select
            value={timeMode}
            onChange={(e) => setTimeMode(e.target.value)}
            className="h-8 px-2 rounded-xl border text-[10.5px] font-mono font-semibold outline-none cursor-pointer transition shrink-0"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-default)",
              color: "var(--text-primary)",
            }}
          >
            <option value="UTC">UTC</option>
            <option value="LOCAL">LT</option>
          </select>

          <button
            onClick={() => reloadFlights?.()}
            className="h-8 w-8 flex items-center justify-center rounded-xl border hover:bg-black/5 dark:hover:bg-white/5 transition cursor-pointer shrink-0"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-default)",
              color: "var(--text-muted)",
            }}
            title={lbl("تحديث البيانات", "Refresh data")}
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>

          {/* Subtle Divider */}
          <span
            className="h-5 w-px mx-0.5 shrink-0 opacity-70"
            style={{ backgroundColor: "var(--border-default)" }}
          />

          {/* Search Input (fluid in same row) */}
          <div
            className="h-8 flex-1 min-w-[140px] flex items-center rounded-xl border px-2.5 text-[11px] transition focus-within:ring-1 focus-within:ring-sky-500/35 focus-within:border-sky-500/50"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-default)",
            }}
          >
            <Search className="w-3.5 h-3.5 opacity-45 me-1.5 shrink-0" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={lbl("بحث رحلة، طائرة، مطار، طاقم...", "Search flight, tail, airport, crew...")}
              className="bg-transparent outline-none w-full font-medium min-w-0"
              style={{ color: "var(--text-primary)" }}
            />
            {q && (
              <button
                onClick={() => setQ("")}
                className="opacity-50 hover:opacity-100 ms-1 cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Filter Dropdowns */}
          <div
            className={`h-8 flex items-center gap-1 rounded-xl border px-2 font-semibold text-[10.5px] transition shrink-0 ${
              acftFilter
                ? "border-sky-500/45 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                : ""
            }`}
            style={
              acftFilter
                ? undefined
                : {
                    backgroundColor: "var(--bg-app)",
                    borderColor: "var(--border-default)",
                    color: "var(--text-primary)",
                  }
            }
          >
            <Plane className="w-3 h-3 opacity-55 shrink-0" />
            <select
              value={acftFilter}
              onChange={(e) => setAcftFilter(e.target.value)}
              className="bg-transparent text-[10.5px] font-semibold outline-none cursor-pointer max-w-[110px]"
            >
              <option value="">{lbl("الطائرات", "Aircraft")}</option>
              {toolbarAircraftOptions.map((a) => (
                <option key={a.reg} value={a.reg}>
                  {a.label}
                </option>
              ))}
            </select>
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className={`h-8 px-2 rounded-xl border text-[10.5px] font-semibold outline-none cursor-pointer transition shrink-0 max-w-[110px] ${
              statusFilter
                ? "border-sky-500/45 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                : ""
            }`}
            style={
              statusFilter
                ? undefined
                : {
                    backgroundColor: "var(--bg-app)",
                    borderColor: "var(--border-default)",
                    color: "var(--text-primary)",
                  }
            }
          >
            <option value="">{lbl("الحالة", "Status")}</option>
            {flightStatuses.map((st) => (
              <option key={st.key} value={st.key}>
                {lbl(st.ar, st.en)}
              </option>
            ))}
          </select>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className={`h-8 px-2 rounded-xl border text-[10.5px] font-semibold outline-none cursor-pointer transition shrink-0 max-w-[100px] ${
              typeFilter
                ? "border-sky-500/45 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                : ""
            }`}
            style={
              typeFilter
                ? undefined
                : {
                    backgroundColor: "var(--bg-app)",
                    borderColor: "var(--border-default)",
                    color: "var(--text-primary)",
                  }
            }
          >
            <option value="">{lbl("النوع", "Type")}</option>
            {flightTypes.map((ft) => (
              <option key={ft.key} value={ft.key}>
                {lbl(ft.ar, ft.key)}
              </option>
            ))}
          </select>

          {(q || statusFilter || acftFilter || typeFilter) && (
            <button
              type="button"
              onClick={() => {
                setQ("");
                setStatusFilter("");
                setAcftFilter("");
                setTypeFilter("");
                setLeasedFilter("all");
              }}
              className="h-8 inline-flex items-center gap-1 px-2 rounded-xl text-[10.5px] font-semibold bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/18 border border-rose-500/25 transition shrink-0 whitespace-nowrap cursor-pointer"
              title={lbl("مسح جميع الفلاتر", "Clear all filters")}
            >
              <X className="w-3 h-3" />
              <span className="font-mono tabular-nums">
                {(q ? 1 : 0) + (statusFilter ? 1 : 0) + (acftFilter ? 1 : 0) + (typeFilter ? 1 : 0)}
              </span>
            </button>
          )}

          {/* Selected Actions */}
          {selectedRowKeys.length > 0 && (
            <>
              <span className="h-8 inline-flex items-center px-2 rounded-xl border border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300 font-mono tabular-nums font-bold text-[10.5px] whitespace-nowrap shrink-0">
                {selectedRowKeys.length} ✓
              </span>
              {canViewForms && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const { selectedIds } = getSelectedSelection();
                      const pickedFlights = selectedIds
                        .map((id) => (flights || []).find((f) => String(f.id) === String(id)))
                        .filter(Boolean);
                      if (pickedFlights.length > 0) {
                        const allForms = listOperationalFormsSync();
                        const jlForm =
                          allForms.find((f) => String(f.id) === JOURNEY_LOG_FORM_ID) ||
                          buildDefaultJourneyLogForm(true);
                        setActiveOpFormModal({
                          form: jlForm,
                          flight: pickedFlights[0],
                          selectedFlights: pickedFlights,
                          initialTargetCountry: "",
                        });
                      }
                    }}
                    className="h-8 inline-flex items-center gap-1 px-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10.5px] whitespace-nowrap transition cursor-pointer shrink-0"
                    title={lbl("عرض نموذج Journey Log للرحلة المحددة", "Open Journey Log Form for selected flight")}
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>JL</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const { selectedIds } = getSelectedSelection();
                      const pickedFlights = selectedIds
                        .map((id) => (flights || []).find((f) => String(f.id) === String(id)))
                        .filter(Boolean);
                      if (pickedFlights.length > 0) {
                        setActiveCrewAllowanceModal({
                          flight: pickedFlights[0],
                          selectedFlights: pickedFlights,
                        });
                      }
                    }}
                    className="h-8 inline-flex items-center gap-1 px-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-[10.5px] whitespace-nowrap transition cursor-pointer shrink-0"
                    title={lbl("عرض إيصال علاوة سفر ومبيت طاقم جوّي", "Open Flight Crew Allowance Receipt")}
                  >
                    <Coins className="w-3.5 h-3.5" />
                    <span>{lbl("علاوة", "Per Diem")}</span>
                  </button>
                </>
              )}
            </>
          )}

          {canCreate && (
            <button
              onClick={() => openNew()}
              className="h-8 px-3 flex items-center gap-1.5 text-white rounded-xl font-bold text-[11px] shadow-2xs hover:opacity-95 transition-all shrink-0 whitespace-nowrap cursor-pointer"
              style={{ background: "var(--brand-gradient)" }}
              title={lbl("إضافة رحلة جديدة", "New Flight")}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{lbl("رحلة جديدة", "New Flight")}</span>
            </button>
          )}
        </div>
      </div>

      {/* ═══ SCHEDULE MAIN VIEW — 5 SWITCHABLE EXECUTIVE DESIGNS ═══ */}
      {viewMode === "table" && (() => {
        const renderAirportCell = (code, row, darkSurface = false, isArrival = false) => {
          const clean = String(code || "").trim().toUpperCase();
          const info = clean ? airportDetailsMap[clean] : null;
          if (!clean) {
            return <span className="opacity-40">—</span>;
          }
          const scheduledTime = isArrival ? row.sta : row.std;
          const aptAlert = evaluateAirportFlightAlert(info, scheduledTime, row.date);
          const hasAlert = aptAlert.hasAlert;
          const isCritical = aptAlert.notamClosed || aptAlert.closedAtTime;
          const reasonsText = (langMode === "en" ? aptAlert.reasonsEn : aptAlert.reasonsAr).join(" · ");

          return (
            <AirportHoverCard
              code={clean}
              flightDate={row.date}
              scheduledTime={scheduledTime}
              inlineAlert={false}
            >
              <span
                className={`inline-flex items-center gap-1 rounded-full font-mono font-bold cursor-pointer hover:underline transition-colors ${
                  hasAlert
                    ? isCritical
                      ? darkSurface
                        ? "px-2 py-0.5 bg-rose-500/14 text-rose-300 border border-rose-500/25"
                        : "px-2 py-0.5 bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/22"
                      : darkSurface
                      ? "px-2 py-0.5 bg-amber-500/14 text-amber-300 border border-amber-500/25"
                      : "px-2 py-0.5 bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-500/22"
                    : ""
                }`}
                style={
                  hasAlert
                    ? undefined
                    : { color: darkSurface ? "#e2e8f0" : "var(--text-primary)" }
                }
                title={
                  hasAlert
                    ? reasonsText
                    : `${langMode === "en" ? (info?.name || info?.nameAr || clean) : (info?.nameAr || info?.name || clean)}`
                }
              >
                {hasAlert && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      isCritical ? "bg-rose-500" : "bg-amber-500"
                    }`}
                  />
                )}
                <span>{clean}</span>
                {hasAlert && (
                  <span
                    className={`text-[8.5px] font-bold tracking-tight uppercase opacity-90 ${
                      isCritical
                        ? "text-rose-600 dark:text-rose-300"
                        : "text-amber-700 dark:text-amber-300"
                    }`}
                  >
                    {aptAlert.tags.join("/")}
                  </span>
                )}
              </span>
            </AirportHoverCard>
          );
        };

        const renderAircraftCell = (reg, darkSurface = false) => {
          const clean = String(reg || "").trim();
          if (!clean) return <span className="opacity-40">—</span>;
          const expiredDocs = getAircraftExpiredDocs(clean);
          const hasExpired = expiredDocs.length > 0;
          const titleText = hasExpired
            ? `⚠️ ${lbl("مستندات الطائرة منتهية", "Expired aircraft docs")}: ${expiredDocs
                .map((d) => (langMode === "en" ? d.en : d.ar))
                .join(", ")}`
            : clean;
          return (
            <AircraftHoverCard reg={clean} fleet={fleet} camoList={camoList} melList={melList}>
              <span
                className={`inline-flex items-center gap-1 font-mono font-bold cursor-default transition-colors ${
                  hasExpired
                    ? darkSurface
                      ? "px-2 py-0.5 rounded-full bg-amber-500/14 text-amber-300 border border-amber-500/25"
                      : "px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-500/22"
                    : ""
                }`}
                style={
                  hasExpired
                    ? undefined
                    : { color: darkSurface ? "#e2e8f0" : "var(--text-primary)" }
                }
                title={titleText}
              >
                {hasExpired && <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />}
                <span>{clean}</span>
              </span>
            </AircraftHoverCard>
          );
        };

        const renderFlightStatusControl = (row, darkSurface = false) => {
          const statusKey = String(row.status || "SCHEDULED").toUpperCase().trim();
          const stObj =
            flightStatuses.find((s) => String(s.key).toUpperCase() === statusKey) ||
            getFlightStatus(statusKey);
          const dCode = normalizeDelayCode(row.actual?.delayCode);
          const dMin = Number(row.actual?.delayMinutes) || 0;
          return (
            <div className="inline-flex flex-col items-center gap-0.5">
              <span
                className="inline-flex items-center text-[10px] font-bold whitespace-nowrap"
                style={{ color: darkSurface ? "#cbd5e1" : "var(--text-primary)" }}
                title={lbl("عرض فقط — التعديل من نافذة تفاصيل الرحلة", "Display only — edit inside flight details")}
              >
                {lbl(stObj.ar, stObj.en)}
              </span>
              {dCode && (
                <span className="font-mono tabular-nums text-[8.5px] font-bold text-amber-600 dark:text-amber-400 whitespace-nowrap">
                  DLY {dCode}{dMin > 0 ? ` · ${dMin}m` : ""}
                </span>
              )}
            </div>
          );
        };

        const renderSectorDot = (row, darkSurface = false) => {
          const f = row.flight;
          const isLeg = !row.isMain;
          const cancelled =
            String(row.status || "").toUpperCase() === "CANCELLED" ||
            row.actual?.cancelled === true;
          const completed =
            !cancelled &&
            (isCompleted(row) ||
              Boolean(row.actual?.flightLogRef && String(row.actual.flightLogRef).trim()));
          const dotColor = cancelled
            ? "bg-red-500 ring-red-500/35"
            : completed
            ? "bg-emerald-500 ring-emerald-500/35"
            : darkSurface
            ? "bg-white border border-white/90 ring-white/30"
            : "bg-white border border-slate-400/90 ring-slate-300/50";
          const dotTitle = cancelled
            ? lbl("رحلة ملغية — اضغط لفتح سجل الرحلة (Journey Log)", "Cancelled flight — click to open Journey Log")
            : completed
            ? lbl("سجل الرحلة مكتمل (Journey Log) — اضغط للعرض أو التعديل", "Journey Log completed — click to view or edit")
            : lbl("لم يتم إدخال سجل الرحلة بعد — اضغط للإدخال (Journey Log)", "No Journey Log entered yet — click to open");
          return (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openFlightDrawer(f, isLeg ? row.legIdx : -1, "jl");
              }}
              className="inline-flex items-center gap-1 group cursor-pointer"
              title={dotTitle}
            >
              <span
                className={`w-2.5 h-2.5 rounded-full ring-2 transition-transform group-hover:scale-125 shrink-0 ${dotColor}`}
              />
              <span
                className={`text-[9.5px] font-mono font-bold ${
                  darkSurface
                    ? "text-slate-300"
                    : isLeg
                    ? "text-purple-600 dark:text-purple-400"
                    : "text-slate-600 dark:text-slate-300"
                }`}
              >
                {isLeg ? `↳${row.sectorNumber}` : "S1"}
              </span>
            </button>
          );
        };

        const renderNotesCellContent = (row, darkSurface = false) => {
          const f = row.flight;
          const isLeg = !row.isMain;
          const hasAnyPerm = canEdit || canDelete || canViewForms;
          const hasPrivate = Boolean(f?.privateNotes && String(f.privateNotes).trim());
          return (
            <div className="flex items-center justify-between gap-1.5 min-w-0">
              <div
                onClick={(e) => {
                  e.stopPropagation();
                  openFlightDrawer(f, isLeg ? row.legIdx : -1, "trip");
                }}
                className="flex items-center gap-1 min-w-0 flex-1 cursor-pointer group"
                title={
                  row.notes || hasPrivate
                    ? `${row.notes || ""}${hasPrivate ? `\n🔒 ${lbl("ملاحظات خاصة", "Private notes")}: ${f.privateNotes}` : ""}`
                    : lbl("إضافة أو عرض ملاحظات الرحلة", "View or edit flight notes")
                }
              >
                {hasPrivate && (
                  <Lock
                    className="w-3 h-3 text-amber-500 shrink-0"
                    title={lbl("توجد ملاحظات خاصة للرحلة", "Private notes available")}
                  />
                )}
                {row.notes ? (
                  <span
                    className="text-[10px] truncate max-w-[140px] group-hover:underline"
                    style={{ color: darkSurface ? "#cbd5e1" : "var(--text-muted)" }}
                  >
                    {row.notes}
                  </span>
                ) : hasPrivate ? (
                  <span className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold truncate">
                    {lbl("ملاحظة خاصة", "Private note")}
                  </span>
                ) : (
                  <span className="text-[10px] italic opacity-35">—</span>
                )}
                {row.services && (
                  <span
                    className="text-[9px] font-bold shrink-0"
                    style={{ color: darkSurface ? "#cbd5e1" : "var(--text-muted)" }}
                  >
                    S
                  </span>
                )}
              </div>

              {hasAnyPerm && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    const rect = e.currentTarget.getBoundingClientRect();
                    setContextMenu({
                      flight: f,
                      legIdx: isLeg ? row.legIdx : -1,
                      x: rect.left,
                      y: rect.bottom + 4,
                    });
                  }}
                  className={`p-1 rounded transition border shrink-0 cursor-pointer ${
                    darkSurface
                      ? "bg-slate-800/80 text-slate-300 hover:bg-slate-700 border-slate-700"
                      : "bg-slate-50 text-slate-600 hover:bg-slate-200 border-slate-200 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300"
                  }`}
                  title={lbl("القائمة المنسدلة للرحلة", "Flight Options Menu")}
                >
                  <MoreVertical className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          );
        };

        /* ── DESIGN 2: EXECUTIVE FLIGHT STRIPS (Rotation-Grouped Cards) ── */
        if (scheduleDesign === "executive_strips") {
          const showDaySeparators = rangeDays > 1 || distinctDayCount > 1;
          let prevStripDate = null;
          return (
            <div className="flex-1 min-h-0 overflow-auto p-1 space-y-2.5">
              {filtered.length === 0 ? (
                <div
                  className="p-12 rounded-xl border text-center text-sm"
                  style={{
                    backgroundColor: "var(--bg-card)",
                    borderColor: "var(--border-default)",
                    color: "var(--text-muted)",
                  }}
                >
                  {t.noFlights} — {dateLabel}
                </div>
              ) : (
                filtered.map((f) => {
                  const sectorRows = rowsToDisplay.filter((r) => r.flight.id === f.id);
                  const anySectorSelected = sectorRows.some((r) =>
                    selectedRowKeys.includes(r.key)
                  );
                  const stripDate = extractIsoDate(f.std, selectedDate);
                  const needsSeparator = showDaySeparators && stripDate !== prevStripDate;
                  prevStripDate = stripDate;
                  const sepInfo = needsSeparator ? formatDaySeparatorInfo(stripDate) : null;

                  return (
                    <React.Fragment key={f.id}>
                      {sepInfo && (
                        <div
                          className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg border text-xs font-mono tabular-nums"
                          style={{
                            backgroundColor: sepInfo.isSelectedDate
                              ? "rgba(14, 165, 233, 0.08)"
                              : "var(--bg-app)",
                            borderColor: sepInfo.isSelectedDate
                              ? "rgba(14, 165, 233, 0.35)"
                              : "var(--border-default)",
                            color: "var(--text-primary)",
                          }}
                        >
                          <div className="flex items-center gap-2">
                            <Calendar className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                            <span className="font-bold">{lbl(sepInfo.weekdayAr, sepInfo.weekdayEn)}</span>
                            <span>{sepInfo.prettyDate}</span>
                            <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                              ({sepInfo.date})
                            </span>
                            {sepInfo.isSelectedDate && (
                              <span className="text-[10px] font-bold text-sky-600 dark:text-sky-400">
                                · {lbl("التاريخ المحدد", "Selected")}
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] font-bold" style={{ color: "var(--text-muted)" }}>
                            {sepInfo.count} {lbl("قطاع", "sectors")}
                          </span>
                        </div>
                      )}
                      {(() => {
                        const stripLease = leasedByFlightId[String(f.id)];
                        const stripLeaseTheme = stripLease ? getLeaseColorTheme(stripLease.color) : null;
                        const stripHasJl = sectorRows.some((r) => hasJlSaved(r));
                        const stripAlert = (() => {
                          const allReasons = [];
                          let hasCrit = false;
                          let hasWarn = false;
                          sectorRows.forEach((r) => {
                            const res = getRowAlertSummary(r);
                            if (res.hasAlert) {
                              allReasons.push(...res.reasons);
                              if (res.severity === "critical") hasCrit = true;
                              else if (res.severity === "warning") hasWarn = true;
                            }
                          });
                          return {
                            hasAlert: allReasons.length > 0,
                            severity: hasCrit ? "critical" : hasWarn ? "warning" : "none",
                            reasons: Array.from(new Set(allReasons)),
                          };
                        })();
                        return (
                          <div
                            className={`rounded-2xl border transition-all duration-150 overflow-hidden shadow-2xs hover:shadow-xs ${
                              anySectorSelected
                                ? "ring-1 ring-sky-500/60"
                                : stripAlert.hasAlert
                                ? stripAlert.severity === "critical"
                                  ? "hover:border-rose-500/40"
                                  : "hover:border-amber-500/40"
                                : "hover:border-sky-500/35"
                            }`}
                            style={{
                              backgroundColor: "var(--bg-card)",
                              borderColor: stripAlert.hasAlert
                                ? stripAlert.severity === "critical"
                                  ? "rgba(244, 63, 94, 0.25)"
                                  : "rgba(245, 158, 11, 0.25)"
                                : "var(--border-default)",
                            }}
                          >
                            {/* Rotation Strip Header */}
                            <div
                              className="px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 text-xs"
                              style={{
                                backgroundColor: "transparent",
                                borderColor: "var(--border-default)",
                              }}
                            >
                              <div className="flex items-center gap-2 flex-wrap">
                                <FlightHoverCard
                                  flight={f}
                                  row={sectorRows[0]}
                                  timeMode={timeMode}
                                  sectorCount={sectorRows.length}
                                >
                                  <button
                                    type="button"
                                    onClick={() => openFlightDrawer(f, -1, "flight")}
                                    className="font-mono font-bold text-sm hover:underline cursor-pointer tracking-tight"
                                    style={{ color: "var(--text-primary)" }}
                                  >
                                    {f.flightNo}
                                  </button>
                                </FlightHoverCard>
                                <span aria-hidden="true" className="opacity-30">·</span>
                                {renderAircraftCell(f.acft, false)}
                                {stripLease && stripLeaseTheme && (
                                  <span
                                    className="inline-flex items-center gap-1 text-[10.5px] font-mono font-medium"
                                    style={{ color: "var(--text-muted)" }}
                                  >
                                    <span aria-hidden="true">·</span>
                                    <span>
                                      {lbl("مؤجرة", "Leased")} · {stripLease.templateCode || stripLease.leaseType}
                                    </span>
                                    {stripLease.lesseeName && (
                                      <span className="font-sans">· {stripLease.lesseeName}</span>
                                    )}
                                  </span>
                                )}
                                <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                                  · {sectorRows.length} {lbl(sectorRows.length > 1 ? "قطاعات" : "قطاع", sectorRows.length > 1 ? "sectors" : "sector")}
                                </span>
                              </div>
                              {stripAlert.hasAlert && (
                                <span
                                  className={`inline-flex items-center gap-1.5 text-[10.5px] font-semibold ${
                                    stripAlert.severity === "critical"
                                      ? "text-rose-600 dark:text-rose-400"
                                      : "text-amber-700 dark:text-amber-300"
                                  }`}
                                  title={stripAlert.reasons.join(" | ")}
                                >
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                      stripAlert.severity === "critical" ? "bg-rose-500" : "bg-amber-500"
                                    }`}
                                  />
                                  <span>
                                    {stripAlert.reasons.length}{" "}
                                    {lbl(stripAlert.reasons.length > 1 ? "تنبيهات" : "تنبيه", stripAlert.reasons.length > 1 ? "alerts" : "alert")}
                                  </span>
                                </span>
                              )}
                            </div>

                            {/* Chained Independent Sector Rows */}
                            <div className="divide-y" style={{ borderColor: "var(--border-default)" }}>
                              {sectorRows.map((row) => {
                                const { day, date } = fmtDateParts(row.std, timeMode);
                                const isLeg = !row.isMain;
                                const isRowSel = selectedRowKeys.includes(row.key);
                                const crewMembersList = [];
                                ALL_COLUMN_POSITIONS.forEach((pos) => {
                                  crewByPosDetailed(row, pos).forEach((m) => {
                                    crewMembersList.push({ pos, m });
                                  });
                                });
                                const rowHasJl = hasJlSaved(row);
                                void rowHasJl;
                                return (
                                  <div
                                    key={row.key}
                                    onContextMenu={(e) =>
                                      handleContextMenu(e, f, isLeg ? row.legIdx : -1, row.key)
                                    }
                                    className={`px-3 py-2.5 flex flex-wrap items-center justify-between gap-3 transition ${
                                      isRowSel
                                        ? "ring-1 ring-inset ring-sky-500"
                                        : "hover:bg-slate-50/50 dark:hover:bg-slate-800/30"
                                    }`}
                                  >
                                {/* Per-Sector Dot (JL) + Checkbox + Time/Route */}
                                <div className="flex items-center gap-2.5 min-w-[270px]">
                                  <input
                                    type="checkbox"
                                    checked={isRowSel}
                                    onChange={() => toggleSelect(row.key)}
                                    className="w-3.5 h-3.5 cursor-pointer"
                                  />
                                  {renderSectorDot(row)}

                                  <div>
                                    <div className="flex items-center gap-2 font-mono text-xs font-bold">
                                      <span>{fmtTime(row.std, timeMode)}</span>
                                      {renderAirportCell(row.dep, row, false, false)}
                                      <span style={{ color: "var(--text-muted)" }}>→</span>
                                      {renderAirportCell(row.arr, row, false, true)}
                                      <span>{fmtTime(row.sta, timeMode)}</span>
                                    </div>
                                    <div className="text-[11px] font-mono" style={{ color: "var(--text-muted)" }}>
                                      {row.flightNo} · {day} {date} · {row.flightNature === "FERRY" ? "FERRY" : `PAX (${row.pax ?? 0})`}
                                      {row.altn ? ` · ALTN ${row.altn}` : ""}
                                    </div>
                                  </div>
                                </div>

                                {/* Per-Sector Crew */}
                                <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[180px]">
                                  {crewMembersList.length === 0 ? (
                                    <button
                                      type="button"
                                      onClick={() => openFlightDrawer(f, isLeg ? row.legIdx : -1, "crew")}
                                      className="text-[11px] italic hover:underline cursor-pointer"
                                      style={{ color: "var(--text-muted)" }}
                                    >
                                      {lbl("+ تعيين طاقم لهذا السكتر", "+ Assign sector crew")}
                                    </button>
                                  ) : (
                                    crewMembersList.map(({ pos, m }, ci) => {
                                      const sc = getShortCodeWithColor(m, pos);
                                      const crewAlert = getCrewAlertInfo(m, row, pos);
                                      return (
                                        <CrewContactCard
                                          key={ci}
                                          member={m}
                                          dateStr={row.std}
                                          flights={flights}
                                          inlineAlert={false}
                                          expiredDocs={crewAlert.expiredDocs}
                                        >
                                          <span
                                            onClick={() => openFlightDrawer(f, isLeg ? row.legIdx : -1, "crew", m.id)}
                                            className={`text-[10.5px] font-mono cursor-pointer inline-flex items-center gap-1.5 transition-all ${
                                              crewAlert.hasAlert
                                                ? crewAlert.isExceeded
                                                  ? "px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/22 font-semibold"
                                                  : "px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-500/22 font-semibold"
                                                : "font-semibold hover:underline"
                                            }`}
                                            style={
                                              crewAlert.hasAlert
                                                ? undefined
                                                : { color: "var(--text-primary)" }
                                            }
                                            title={crewAlert.title}
                                          >
                                            {crewAlert.isExceeded && (
                                              <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />
                                            )}
                                            {crewAlert.hasExpired && (
                                              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                                            )}
                                            {POSITION_LABELS[pos]?.short || pos}: {m.empNo || sc.code}
                                          </span>
                                        </CrewContactCard>
                                      );
                                    })
                                  )}
                                </div>

                                {/* Flight Status + Notes + Dropdown Trigger */}
                                <div className="flex items-center gap-2.5 shrink-0 min-w-[200px] justify-end">
                                  {renderFlightStatusControl(row)}
                                  <div className="min-w-[130px]">
                                    {renderNotesCellContent(row)}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                        );
                      })()}
                    </React.Fragment>
                  );
                })
              )}
            </div>
          );
        }

        /* ── DESIGN 5: AIRPORT FIDS EXECUTIVE BOARD ── */
        if (scheduleDesign === "fids_board") {
          const showDaySeparators = rangeDays > 1 || distinctDayCount > 1;
          let prevFidsDate = null;
          return (
            <div className="flex-1 min-h-0 flex flex-col rounded-xl border border-slate-800 bg-slate-950 text-slate-100 shadow-sm overflow-hidden">
              <div className="flex-1 overflow-auto">
                <table className="w-full text-xs border-collapse font-mono tabular-nums">
                  <thead className="sticky top-0 z-20 bg-black text-amber-400 text-[11px] uppercase tracking-wider border-b border-slate-800">
                    <tr>
                      <th className="px-2 py-2.5 text-center w-14">{lbl("سجل", "JL")}</th>
                      <th className="px-2 py-2.5 text-center w-8">
                        <input
                          type="checkbox"
                          className="w-3.5 h-3.5 cursor-pointer"
                          checked={
                            rowsToDisplay.length > 0 &&
                            selectedRowKeys.length === rowsToDisplay.length
                          }
                          onChange={toggleSelectAll}
                        />
                      </th>
                      <th className="px-3 py-2.5 text-start">{lbl("الرحلة", "FLIGHT")}</th>
                      <th className="px-3 py-2.5 text-center">STD</th>
                      <th className="px-3 py-2.5 text-start">{lbl("الإقلاع", "ORIGIN (ADEP)")}</th>
                      <th className="px-3 py-2.5 text-start">{lbl("الوصول", "DESTINATION (ADES)")}</th>
                      <th className="px-3 py-2.5 text-center">STA</th>
                      <th className="px-3 py-2.5 text-center">{lbl("الطائرة", "ACFT")}</th>
                      <th className="px-3 py-2.5 text-start">{lbl("الطاقم", "CREW")}</th>
                      <th className="px-3 py-2.5 text-center">{lbl("الركاب", "PAX")}</th>
                      <th className="px-2 py-2.5 text-center">{lbl("الحالة", "STATUS")}</th>
                      <th className="px-3 py-2.5 text-start">{lbl("ملاحظات", "NOTES")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80">
                    {rowsToDisplay.length === 0 ? (
                      <tr>
                        <td colSpan={12} className="p-12 text-center text-slate-400">
                          {t.noFlights} — {dateLabel}
                        </td>
                      </tr>
                    ) : (
                      rowsToDisplay.map((row) => {
                        const f = row.flight;
                        const isLeg = !row.isMain;
                        const isRowSel = selectedRowKeys.includes(row.key);
                        const depInfo = airportDetailsMap[String(row.dep || "").toUpperCase()];
                        const arrInfo = airportDetailsMap[String(row.arr || "").toUpperCase()];
                        const crewShortList = [];
                        ALL_COLUMN_POSITIONS.forEach((pos) => {
                          crewByPosDetailed(row, pos).forEach((m) => {
                            crewShortList.push({ pos, m });
                          });
                        });
                        const rowDate = row.date || selectedDate;
                        const needsSep = showDaySeparators && rowDate !== prevFidsDate;
                        prevFidsDate = rowDate;
                        const sepInfo = needsSep ? formatDaySeparatorInfo(rowDate) : null;
                        const rowLease = leasedByFlightId[String(f.id)];
                        const rowLeaseTheme = rowLease ? getLeaseColorTheme(rowLease.color) : null;

                        return (
                          <React.Fragment key={row.key}>
                            {sepInfo && (
                              <tr className="bg-slate-900/95 border-y border-slate-700/80">
                                <td colSpan={12} className="px-3 py-1.5">
                                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                                    <div className="flex items-center gap-2">
                                      <Calendar className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                      <span className="font-bold text-amber-300">
                                        {lbl(sepInfo.weekdayAr, sepInfo.weekdayEn)}
                                      </span>
                                      <span className="text-slate-200 font-bold">{sepInfo.prettyDate}</span>
                                      <span className="text-slate-400">({sepInfo.date})</span>
                                      {sepInfo.isSelectedDate && (
                                        <span className="text-sky-400 font-bold">
                                          · {lbl("التاريخ المحدد", "Selected")}
                                        </span>
                                      )}
                                    </div>
                                    <span className="text-slate-400 font-bold">
                                      {sepInfo.count} {lbl("قطاع", "sectors")}
                                    </span>
                                  </div>
                                </td>
                              </tr>
                            )}
                            <tr
                              onContextMenu={(e) =>
                                handleContextMenu(e, f, isLeg ? row.legIdx : -1, row.key)
                              }
                              onDoubleClick={() => canEdit && openEdit(f, isLeg ? row.legIdx : -1)}
                              className={`transition ${
                                isRowSel
                                  ? "ring-1 ring-inset ring-sky-400"
                                  : "hover:bg-slate-900/60"
                              }`}
                            >
                              <td className="px-2 py-2.5 text-center">
                                {renderSectorDot(row, true)}
                              </td>
                              <td className="px-2 py-2.5 text-center">
                                <input
                                  type="checkbox"
                                  checked={isRowSel}
                                  onChange={() => toggleSelect(row.key)}
                                  className="w-3.5 h-3.5 cursor-pointer"
                                />
                              </td>
                              <td className="px-3 py-2.5 font-black text-sm text-slate-100">
                                <div className="flex flex-col items-start gap-0.5">
                                  <FlightHoverCard
                                    row={row}
                                    flight={f}
                                    timeMode={timeMode}
                                    sectorCount={row.legCount || 1}
                                  >
                                    <button
                                      type="button"
                                      onClick={() => openFlightDrawer(f, isLeg ? row.legIdx : -1, "flight")}
                                      className="hover:underline cursor-pointer"
                                    >
                                      {row.flightNo}
                                    </button>
                                  </FlightHoverCard>
                                  {rowLease && rowLeaseTheme && (
                                    <span className="inline-flex items-center gap-1 text-[9px] font-bold text-slate-400">
                                      {lbl("مؤجرة", "LEASED")} · {rowLease.templateCode || rowLease.leaseType}
                                      {rowLease.lesseeName ? ` · ${rowLease.lesseeName}` : ""}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="px-3 py-2.5 text-center font-bold text-sm text-white">
                                {fmtTime(row.std, timeMode)}
                              </td>
                              <td className="px-3 py-2.5">
                                <div className="flex items-center gap-2">
                                  {renderAirportCell(row.dep, row, true, false)}
                                  {depInfo?.city && (
                                    <span className="text-[11px] text-slate-400 truncate max-w-[110px]">
                                      {depInfo.city}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="px-3 py-2.5">
                                <div className="flex items-center gap-2">
                                  {renderAirportCell(row.arr, row, true, true)}
                                  {arrInfo?.city && (
                                    <span className="text-[11px] text-slate-400 truncate max-w-[110px]">
                                      {arrInfo.city}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="px-3 py-2.5 text-center font-bold text-sm text-slate-300">
                                {fmtTime(row.sta, timeMode)}
                              </td>
                              <td className="px-3 py-2.5 text-center font-bold">
                                {renderAircraftCell(row.acft, true)}
                              </td>
                              <td className="px-3 py-2.5">
                                <div className="flex flex-wrap gap-1.5 max-w-[220px]">
                                  {crewShortList.length === 0 ? (
                                    <span className="text-slate-600">—</span>
                                  ) : (
                                    crewShortList.slice(0, 4).map(({ pos, m }, ci) => {
                                      const crewAlert = getCrewAlertInfo(m, row, pos);
                                      return (
                                        <CrewContactCard
                                          key={ci}
                                          member={m}
                                          dateStr={row.std}
                                          flights={flights}
                                          inlineAlert={false}
                                          expiredDocs={crewAlert.expiredDocs}
                                        >
                                          <span
                                            onClick={() => openFlightDrawer(f, isLeg ? row.legIdx : -1, "crew", m.id)}
                                            className={`text-[9.5px] cursor-pointer inline-flex items-center gap-1 transition-all ${
                                              crewAlert.hasAlert
                                                ? crewAlert.isExceeded
                                                  ? "px-2 py-0.5 rounded-full bg-rose-500/14 text-rose-300 border border-rose-500/25 font-semibold"
                                                  : "px-2 py-0.5 rounded-full bg-amber-500/14 text-amber-300 border border-amber-500/25 font-semibold"
                                                : "font-semibold text-slate-200 hover:underline"
                                            }`}
                                            title={crewAlert.title}
                                          >
                                            {crewAlert.isExceeded && (
                                              <span className="w-1.5 h-1.5 rounded-full bg-rose-400 shrink-0" />
                                            )}
                                            {crewAlert.hasExpired && (
                                              <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
                                            )}
                                            {POSITION_LABELS[pos]?.short || pos}:{m.empNo || getShortCode(m)}
                                          </span>
                                        </CrewContactCard>
                                      );
                                    })
                                  )}
                                </div>
                              </td>
                              <td className="px-3 py-2.5 text-center text-slate-300">
                                {row.flightNature === "FERRY" ? "FERRY" : `${row.pax ?? 0}`}
                              </td>
                              <td className="px-2 py-2.5 text-center">
                                {renderFlightStatusControl(row, true)}
                              </td>
                              <td className="px-3 py-2.5 min-w-[150px]">
                                {renderNotesCellContent(row, true)}
                              </td>
                            </tr>
                          </React.Fragment>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          );
        }

        /* ── DESIGNS 1, 3, 4: STRUCTURED TABLE VARIATIONS (dispatch_grid | avionics_cockpit | compact_matrix) ── */
        const isAvionics = scheduleDesign === "avionics_cockpit";
        const isCompact = scheduleDesign === "compact_matrix";

        return (
          <div
            className={`flex-1 min-h-0 flex flex-col rounded-2xl border shadow-2xs overflow-hidden ${
              isAvionics ? "bg-[#070d18] text-slate-100 border-slate-800" : ""
            }`}
            style={
              isAvionics
                ? undefined
                : {
                    backgroundColor: "var(--bg-card)",
                    borderColor: "var(--border-default)",
                  }
            }
          >
            <div className="flex-1 overflow-auto">
              <table
                className={`w-full border-collapse font-mono tabular-nums ${
                  isCompact ? "text-[11px]" : "text-xs"
                }`}
              >
                <thead
                  className={`text-[11px] uppercase tracking-wider sticky top-0 z-20 shadow-xs ${
                    isAvionics
                      ? "bg-[#020617] text-cyan-400 border-b border-slate-800"
                      : "backdrop-blur-md"
                  }`}
                  style={
                    isAvionics
                      ? undefined
                      : {
                          backgroundColor: "var(--bg-card)",
                          color: "var(--text-muted)",
                        }
                  }
                >
                  <tr>
                    <th
                      className="px-2 py-2 border-r w-8"
                      style={{ borderColor: isAvionics ? "#1e293b" : "var(--border-default)" }}
                    ></th>
                    <th
                      className="px-2 py-2 border-r w-8 text-center"
                      style={{ borderColor: isAvionics ? "#1e293b" : "var(--border-default)" }}
                    >
                      <input
                        type="checkbox"
                        className="w-3.5 h-3.5 cursor-pointer"
                        checked={
                          rowsToDisplay.length > 0 &&
                          selectedRowKeys.length === rowsToDisplay.length
                        }
                        onChange={toggleSelectAll}
                      />
                    </th>
                    <th
                      className="px-2 py-2 border-r text-start font-bold"
                      style={{ borderColor: isAvionics ? "#1e293b" : "var(--border-default)" }}
                    >
                      {t.flightNo}
                    </th>
                    <th
                      className="px-2 py-2 border-r text-center font-bold"
                      style={{ borderColor: isAvionics ? "#1e293b" : "var(--border-default)" }}
                    >
                      {lbl("اليوم", "DAY")}
                    </th>
                    <th
                      className="px-2 py-2 border-r text-start font-bold"
                      style={{ borderColor: isAvionics ? "#1e293b" : "var(--border-default)" }}
                    >
                      {lbl("التاريخ", "DATE")}
                    </th>
                    <th
                      className="px-2 py-2 border-r text-center font-bold"
                      style={{ borderColor: isAvionics ? "#1e293b" : "var(--border-default)" }}
                    >
                      STD
                    </th>
                    <th
                      className="px-2 py-2 border-r text-start font-bold"
                      style={{ borderColor: isAvionics ? "#1e293b" : "var(--border-default)" }}
                    >
                      {lbl("المغادرة", "ADEP")}
                    </th>
                    <th
                      className="px-2 py-2 border-r text-start font-bold"
                      style={{ borderColor: isAvionics ? "#1e293b" : "var(--border-default)" }}
                    >
                      {lbl("الوصول", "ADES")}
                    </th>
                    <th
                      className="px-2 py-2 border-r text-center font-bold"
                      style={{ borderColor: isAvionics ? "#1e293b" : "var(--border-default)" }}
                    >
                      STA
                    </th>
                    <th
                      className="px-2 py-2 border-r text-center font-bold"
                      style={{ borderColor: isAvionics ? "#1e293b" : "var(--border-default)" }}
                    >
                      {lbl("الطائرة", "ACFT")}
                    </th>
                    {positionsToShow.map((pos) => (
                      <th
                        key={pos}
                        className="px-2 py-2 border-r text-center font-bold"
                        style={{ borderColor: isAvionics ? "#1e293b" : "var(--border-default)" }}
                      >
                        {POSITION_LABELS[pos]?.short || pos.toUpperCase()}
                      </th>
                    ))}
                    <th
                      className="px-2 py-2 border-r text-center font-bold whitespace-nowrap text-[10px]"
                      style={{ borderColor: isAvionics ? "#1e293b" : "var(--border-default)" }}
                    >
                      {lbl("ركاب / فارغة", "PAX / FERRY")}
                    </th>
                    <th
                      className="px-1.5 py-2 border-r text-center font-bold whitespace-nowrap text-[10px]"
                      style={{ borderColor: isAvionics ? "#1e293b" : "var(--border-default)" }}
                    >
                      {lbl("الحالة", "STATUS")}
                    </th>
                    <th className="px-2 py-2 text-start font-bold">{lbl("ملاحظات", "NOTES")}</th>
                  </tr>
                </thead>
                <tbody>
                  {rowsToDisplay.length === 0 ? (
                    <tr>
                      <td
                        colSpan={13 + positionsToShow.length}
                        className="p-10 text-center text-sm"
                        style={{ color: isAvionics ? "#94a3b8" : "var(--text-muted)" }}
                      >
                        <div className="flex flex-col items-center gap-2">
                          <span>
                            {t.noFlights} — {dateLabel}
                          </span>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    rowsToDisplay.map((row, rowIdx) => {
                      const f = row.flight;
                      const completed = isCompleted(row);
                      const { day, date } = fmtDateParts(row.std, timeMode);
                      const isSelected = selectedRowKeys.includes(row.key);
                      const isLeg = !row.isMain;
                      const cellPy = isCompact ? "py-1" : "py-1.5";
                      const bdrColor = isAvionics ? "#1e293b" : "var(--border-default)";
                      const rowDate = row.date || selectedDate;
                      const prevRowDate = rowIdx > 0 ? (rowsToDisplay[rowIdx - 1].date || selectedDate) : null;
                      const showDaySeparators = rangeDays > 1 || distinctDayCount > 1;
                      const sepInfo =
                        showDaySeparators && rowDate !== prevRowDate
                          ? formatDaySeparatorInfo(rowDate)
                          : null;

                      return (
                        <React.Fragment key={row.key}>
                          {sepInfo && (
                            <tr
                              className={`border-y ${
                                isAvionics
                                  ? "bg-[#0c162b] border-slate-800"
                                  : sepInfo.isSelectedDate
                                  ? "bg-sky-50/80 dark:bg-sky-950/35"
                                  : "bg-slate-100/85 dark:bg-slate-900/75"
                              }`}
                              style={{ borderColor: bdrColor }}
                            >
                              <td colSpan={13 + positionsToShow.length} className="px-3 py-1">
                                <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                                  <div className="flex items-center gap-2">
                                    <Calendar
                                      className={`w-3.5 h-3.5 shrink-0 ${
                                        isAvionics ? "text-cyan-400" : "text-sky-600 dark:text-sky-400"
                                      }`}
                                    />
                                    <span
                                      className="font-bold"
                                      style={{ color: isAvionics ? "#67e8f9" : "var(--text-primary)" }}
                                    >
                                      {lbl(sepInfo.weekdayAr, sepInfo.weekdayEn)}
                                    </span>
                                    <span
                                      className="font-bold"
                                      style={{ color: isAvionics ? "#f1f5f9" : "var(--text-primary)" }}
                                    >
                                      {sepInfo.prettyDate}
                                    </span>
                                    <span style={{ color: isAvionics ? "#94a3b8" : "var(--text-muted)" }}>
                                      ({sepInfo.date})
                                    </span>
                                    {sepInfo.isSelectedDate && (
                                      <span className="text-[10px] font-bold text-sky-600 dark:text-sky-400">
                                        · {lbl("التاريخ المحدد", "Selected")}
                                      </span>
                                    )}
                                  </div>
                                  <span
                                    className="font-bold"
                                    style={{ color: isAvionics ? "#94a3b8" : "var(--text-muted)" }}
                                  >
                                    {sepInfo.count} {lbl("قطاع", "sectors")}
                                  </span>
                                </div>
                              </td>
                            </tr>
                          )}
                          {(() => {
                            const rowLease = leasedByFlightId[String(f.id)];
                            const rowLeaseTheme = rowLease ? getLeaseColorTheme(rowLease.color) : null;
                            const rowHasJl = hasJlSaved(row);
                            return (
                          <tr
                            onContextMenu={(e) =>
                              handleContextMenu(e, f, isLeg ? row.legIdx : -1, row.key)
                            }
                            onDoubleClick={() => {
                              if (canEdit) openEdit(f, isLeg ? row.legIdx : -1);
                            }}
                          className={`cursor-context-menu transition-colors border-b ${
                            isAvionics
                              ? isSelected
                                ? "ring-1 ring-inset ring-cyan-400"
                                : "hover:bg-[#0f1a2e]"
                              : isSelected
                              ? "ring-1 ring-inset ring-sky-500"
                              : "hover:bg-slate-50/50 dark:hover:bg-slate-800/30"
                          }`}
                          style={{ borderColor: bdrColor }}
                        >
                          <td
                            className={`px-2 ${cellPy} border-r cursor-pointer select-none text-center`}
                            style={{ borderColor: bdrColor }}
                            onClick={(e) => {
                              e.stopPropagation();
                              openFlightDrawer(f, isLeg ? row.legIdx : -1, "jl");
                            }}
                            title={lbl(
                              "اضغط لفتح الرحلة المكتملة وسجل الرحلة (Journey Log)",
                              "Click to open Completed Flight & Journey Log (JL)"
                            )}
                          >
                            <div className="flex items-center justify-center">
                              {renderSectorDot(row, isAvionics)}
                            </div>
                          </td>
                          <td
                            className={`px-2 ${cellPy} border-r text-center`}
                            style={{ borderColor: bdrColor }}
                          >
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleSelect(row.key)}
                              className="w-3.5 h-3.5 cursor-pointer"
                            />
                          </td>
                          <td
                            className={`px-2 ${cellPy} border-r text-center font-bold font-mono cursor-pointer hover:underline ${
                              isAvionics ? "text-cyan-300" : "hover:text-sky-600 dark:hover:text-sky-400"
                            }`}
                            style={{
                              borderColor: bdrColor,
                              color: isAvionics ? undefined : "var(--text-primary)",
                            }}
                            onClick={(e) => {
                              e.stopPropagation();
                              openFlightDrawer(f, isLeg ? row.legIdx : -1, "flight");
                            }}
                          >
                            <div className="flex flex-col items-center gap-0.5">
                              <FlightHoverCard
                                row={row}
                                flight={f}
                                timeMode={timeMode}
                                sectorCount={row.legCount || 1}
                              >
                                <span>
                                  {row.flightNo || f.flightNo}
                                  {completed && (
                                    <span className="ms-1 text-[9px] text-emerald-500">✓</span>
                                  )}
                                </span>
                              </FlightHoverCard>
                              {rowLease && rowLeaseTheme && (
                                <span
                                  className="inline-flex items-center gap-1 text-[8.5px] font-bold whitespace-nowrap"
                                  style={{ color: isAvionics ? "#94a3b8" : "var(--text-muted)" }}
                                >
                                  <span>{lbl("مؤجرة", "LSE")} · {rowLease.templateCode || rowLease.leaseType}</span>
                                </span>
                              )}
                            </div>
                          </td>
                          <td
                            className={`px-2 ${cellPy} border-r text-center`}
                            style={{ borderColor: bdrColor, color: isAvionics ? "#94a3b8" : "var(--text-muted)" }}
                          >
                            {day}
                          </td>
                          <td
                            className={`px-2 ${cellPy} border-r whitespace-nowrap`}
                            style={{ borderColor: bdrColor, color: isAvionics ? "#94a3b8" : "var(--text-muted)" }}
                          >
                            {date}
                          </td>
                          <td
                            className={`px-2 ${cellPy} border-r text-center font-mono font-bold`}
                            style={{ borderColor: bdrColor, color: isAvionics ? "#f8fafc" : "var(--text-primary)" }}
                          >
                            {fmtTime(row.std, timeMode)}
                          </td>
                          <td
                            className={`px-2 ${cellPy} border-r font-mono font-bold`}
                            style={{ borderColor: bdrColor }}
                          >
                            {renderAirportCell(row.dep, row, isAvionics, false)}
                          </td>
                          <td
                            className={`px-2 ${cellPy} border-r text-center font-mono font-bold`}
                            style={{ borderColor: bdrColor }}
                          >
                            {renderAirportCell(row.arr, row, isAvionics, true)}
                          </td>
                          <td
                            className={`px-2 ${cellPy} border-r text-center font-mono`}
                            style={{ borderColor: bdrColor, color: isAvionics ? "#cbd5e1" : "var(--text-muted)" }}
                          >
                            {fmtTime(row.sta, timeMode)}
                          </td>
                          <td
                            className={`px-2 ${cellPy} border-r text-center font-mono font-bold`}
                            style={{
                              borderColor: bdrColor,
                              color: isAvionics ? "#e2e8f0" : "var(--text-primary)",
                            }}
                          >
                            {renderAircraftCell(row.acft, isAvionics)}
                          </td>
                          {positionsToShow.map((pos) => {
                            const members = crewByPosDetailed(row, pos);
                            return (
                              <td
                                key={pos}
                                className={`px-2 ${cellPy} border-r text-center`}
                                style={{ borderColor: bdrColor }}
                              >
                                {members.length > 0 ? (
                                  <div className="flex flex-col items-center gap-0.5">
                                    {members.map((m, idx) => {
                                      const sc = getShortCodeWithColor(m, pos);
                                      const crewAlert = getCrewAlertInfo(m, row, pos);
                                      return (
                                        <CrewContactCard
                                          key={idx}
                                          member={m}
                                          dateStr={row.std}
                                          flights={flights}
                                          inlineAlert={false}
                                          expiredDocs={crewAlert.expiredDocs}
                                        >
                                          <span
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              openFlightDrawer(f, isLeg ? row.legIdx : -1, "crew", m.id);
                                            }}
                                            className={`inline-flex items-center gap-1 text-[10px] font-mono transition-all cursor-pointer ${
                                              crewAlert.hasAlert
                                                ? crewAlert.isExceeded
                                                  ? isAvionics
                                                    ? "px-2 py-0.5 rounded-full bg-rose-500/14 text-rose-300 border border-rose-500/25 font-semibold"
                                                    : "px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/22 font-semibold"
                                                  : isAvionics
                                                  ? "px-2 py-0.5 rounded-full bg-amber-500/14 text-amber-300 border border-amber-500/25 font-semibold"
                                                  : "px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-500/22 font-semibold"
                                                : "font-semibold hover:underline"
                                            }`}
                                            style={
                                              crewAlert.hasAlert
                                                ? undefined
                                                : { color: isAvionics ? "#e2e8f0" : "var(--text-primary)" }
                                            }
                                            title={crewAlert.title}
                                          >
                                            {crewAlert.isExceeded && (
                                              <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />
                                            )}
                                            {crewAlert.hasExpired && (
                                              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                                            )}
                                            {m.empNo || sc.code}
                                          </span>
                                        </CrewContactCard>
                                      );
                                    })}
                                  </div>
                                ) : (
                                  <span className="opacity-35">—</span>
                                )}
                              </td>
                            );
                          })}
                          {/* PAX / FERRY Column */}
                          <td
                            className={`px-2 ${cellPy} border-r text-center whitespace-nowrap`}
                            style={{ borderColor: bdrColor }}
                          >
                            {row.flightNature === "FERRY" ? (
                              <span
                                className="text-[10px] font-bold"
                                style={{ color: isAvionics ? "#e2e8f0" : "var(--text-primary)" }}
                              >
                                FERRY
                              </span>
                            ) : (
                              <span
                                className="text-[10px] font-bold"
                                style={{ color: isAvionics ? "#e2e8f0" : "var(--text-primary)" }}
                              >
                                PAX{row.pax !== undefined && row.pax !== null && row.pax !== "" ? ` · ${row.pax}` : ""}
                              </span>
                            )}
                          </td>

                          {/* FLIGHT STATUS Column (Per-Sector) */}
                          <td
                            className={`px-1.5 ${cellPy} border-r text-center whitespace-nowrap`}
                            style={{ borderColor: bdrColor }}
                          >
                            {renderFlightStatusControl(row, isAvionics)}
                          </td>

                          <td className={`px-2 ${cellPy} min-w-[175px]`}>
                            {renderNotesCellContent(row, isAvionics)}
                          </td>
                        </tr>
                            );
                          })()}
                        </React.Fragment>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        );
      })()}

      {/* ═══ CALENDAR VIEW ═══ */}
      {viewMode === "calendar" && (
        <CalendarView
          flights={flights}
          selectedDate={selectedDate}
          setSelectedDate={setSelectedDate}
          timeMode={timeMode}
          isPast={isPast}
          crew={crew}
          onSelectFlight={(flight) => setNotesModal(flight)}
        />
      )}

      {/* ═══ TIMELINE VIEW ═══ */}
      {viewMode === "timeline" && (
        <TimelineView
          flights={filtered}
          timeMode={timeMode}
          isPast={isPast}
          getFlightAlert={(f) => {
            const flightRows = rowsToDisplay.filter((r) => r.flight.id === f.id);
            const allReasons = [];
            let isCritical = false;
            let isWarning = false;
            flightRows.forEach((r) => {
              const res = getRowAlertSummary(r);
              if (res.hasAlert) {
                allReasons.push(...res.reasons);
                if (res.severity === "critical") isCritical = true;
                else if (res.severity === "warning") isWarning = true;
              }
            });
            return {
              hasAlert: allReasons.length > 0,
              severity: isCritical ? "critical" : isWarning ? "warning" : "none",
              reasons: Array.from(new Set(allReasons)),
            };
          }}
        />
      )}

      {/* ═══ Context Menu ═══ */}
      {contextMenu && (
        <FlightContextMenu
          flight={
            contextMenu.bulk
              ? {
                  bulk: true,
                  ids: contextMenu.ids,
                  rowKeys: contextMenu.rowKeys,
                }
              : contextMenu.flight
          }
          legIdx={contextMenu.legIdx ?? -1}
          x={contextMenu.x}
          y={contextMenu.y}
          user={user}
          onClose={() => setContextMenu(null)}
          onAction={handleContextAction}
        />
      )}

      {popupCustomizerOpen && (
        <PopupMenuCustomizerModal onClose={() => setPopupCustomizerOpen(false)} />
      )}

      {/* Modals */}
      {notesModal && (
        <FlightNotesModal
          flight={notesModal}
          onClose={() => setNotesModal(null)}
          onSave={saveNotesAndPermits}
        />
      )}

      {completeFlight && (
        <CompleteFlightModal
          flight={completeFlight.flight || completeFlight}
          initialLegIdx={completeFlight.legIdx ?? -1}
          fleet={fleet}
          crew={crew}
          onClose={() => setCompleteFlight(null)}
          onSave={saveCompleteFlight}
          onOpenJourneyLogForm={canViewForms ? openJourneyLogFormForFlight : undefined}
        />
      )}

      {sim2dTarget?.flight && (
        <Flight2DSimulationModal
          flight={sim2dTarget.flight}
          legIdx={sim2dTarget.legIdx ?? -1}
          onClose={() => setSim2dTarget(null)}
        />
      )}

      {activeOpFormModal && (
        <OperationalFormFillModal
          form={activeOpFormModal.form}
          flight={activeOpFormModal.flight}
          selectedFlights={activeOpFormModal.selectedFlights || []}
          initialTargetCountry={activeOpFormModal.initialTargetCountry || ""}
          flights={flights}
          fleet={fleet}
          camoList={camoList}
          crew={crew}
          settings={settings}
          user={user}
          onClose={() => setActiveOpFormModal(null)}
        />
      )}

      {/* ═══ FLIGHT CREW ALLOWANCE RECEIPT MODAL ═══ */}
      {activeCrewAllowanceModal && (
        <FlightCrewAllowanceModal
          flight={activeCrewAllowanceModal.flight}
          flights={flights}
          fleet={fleet}
          crew={crew}
          settings={settings}
          user={user}
          onClose={() => setActiveCrewAllowanceModal(null)}
        />
      )}

      {/* ⭐ v7.6 — GenDec Multi Modal (Pagination) */}
      {genDecMultiFlights && (
        <GenDecMultiModal
          flights={genDecMultiFlights}
          crew={crew}
          settings={settings}
          user={user}
          onClose={() => setGenDecMultiFlights(null)}
        />
      )}

      {/* ⭐ v7.6 — Bulk Edit Legs Modal */}
      {bulkEditLegsFlights && (
        <BulkEditLegsModal
          flights={bulkEditLegsFlights}
          fleet={fleet}
          onClose={() => setBulkEditLegsFlights(null)}
          onSave={saveBulkEditLegs}
        />
      )}

      <ScheduleWhatsAppModal
        isOpen={Boolean(whatsappModalFlight)}
        onClose={() => setWhatsappModalFlight(null)}
        flightData={whatsappModalFlight}
        fleet={fleet}
        crew={crew}
      />

      {/* ═══ Flight Ops Side Drawer (كما في الصور 2 و 3 و 4) ═══ */}
      {drawerOpen && draft && (
        <FlightOpsDrawer
          isOpen={drawerOpen}
          onClose={() => {
            setDrawerOpen(false);
            setEditing(null);
            setModalOpen(false);
          }}
          draft={draft}
          setDraft={setDraft}
          onSave={save}
          onDelete={remove}
          saving={saving}
          fleet={fleet}
          crew={crew}
          flights={flights}
          canEdit={canEdit}
          canDelete={canDelete}
          canAssignCrew={canAssignCrew}
          canViewTripHistory={canViewTripHistory}
          canEditJl={canEditJl}
          initialTab={drawerInitialTab}
          initialCrewId={drawerInitialCrewId}
          targetLegIdx={drawerLegIdx}
          onChangeTargetLegIdx={(idx) => setDrawerLegIdx(idx)}
          onOpenJourneyLogForm={canViewForms ? openJourneyLogFormForFlight : undefined}
          onQuickPatchFlight={async (flightId, patch) => {
            if (!flightId || !patch) return;
            await flightsAPI.update(flightId, patch);
            setFlights((prev) => {
              const next = prev.map((fl) =>
                String(fl.id) === String(flightId) ? { ...fl, ...patch } : fl
              );
              writeSheetCache("Flights", next);
              const updated = next.find((fl) => String(fl.id) === String(flightId));
              if (updated) syncFlightHandlersToCatalog(updated).catch(() => {});
              return next;
            });
          }}
          settings={settings}
          lang={langMode}
        />
      )}

      {/* ═══ Simple Flight Load Modal (واجهة تحميل رحلة بسيطة) ═══ */}
      {simpleModalOpen && simpleDraft && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-slate-950/60 backdrop-blur-xs"
          onClick={() => !simpleSaving && setSimpleModalOpen(false)}
        >
          <div
            dir={langMode === "en" ? "ltr" : "rtl"}
            className="w-full max-w-xl rounded-xl border shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
            style={{
              backgroundColor: "var(--bg-card)",
              borderColor: "var(--border-default)",
              color: "var(--text-primary)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div
              className="px-4 py-2.5 border-b flex items-center justify-between gap-2"
              style={{
                backgroundColor: "var(--bg-app)",
                borderColor: "var(--border-default)",
              }}
            >
              <div className="flex items-center gap-2 min-w-0">
                <div
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-white shrink-0"
                  style={{ background: "var(--brand-gradient)" }}
                >
                  <Plus className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-xs sm:text-sm font-bold truncate">
                    {lbl("كويك نيو فلايت", "Quick New Flight")}
                  </h3>
                  <p className="text-[10px] truncate" style={{ color: "var(--text-muted)" }}>
                    {lbl("إدخال سريع للرحلة واختيار أو كتابة الطائرة مباشرة", "Quick flight entry — select or type aircraft directly")}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={switchSimpleToFullModal}
                  className="h-7 px-2 rounded-md border text-[10.5px] font-bold hover:border-sky-500 transition cursor-pointer"
                  style={{
                    borderColor: "var(--border-default)",
                    color: "var(--brand-primary)",
                    backgroundColor: "var(--bg-card)",
                  }}
                >
                  {lbl("المحرر الكامل", "Full Editor")}
                </button>
                <button
                  type="button"
                  disabled={simpleSaving}
                  onClick={() => setSimpleModalOpen(false)}
                  className="h-7 w-7 rounded-md border flex items-center justify-center hover:opacity-80 cursor-pointer"
                  style={{ borderColor: "var(--border-default)", color: "var(--text-muted)" }}
                  title={lbl("إغلاق", "Close")}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="p-3.5 space-y-2.5 overflow-y-auto text-xs">

              {/* Leased Template & Client Config (if Leased is active) */}
              {simpleDraft.isLeased && (
                <div
                  className={`rounded-lg border p-2.5 space-y-2 transition ${
                    getLeaseColorTheme(simpleDraft.leaseColor).rowClass
                  }`}
                  style={{ borderColor: "rgba(245, 158, 11, 0.45)" }}
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-[11px] font-bold text-amber-700 dark:text-amber-300 flex items-center gap-1">
                      <Briefcase className="w-3.5 h-3.5" />
                      <span>{lbl("بيانات التأجير والنموذج التجاري", "Lease & Commercial Details")}</span>
                    </span>
                    {simpleDraft.rate > 0 && (
                      <span className="text-[10.5px] font-mono tabular-nums font-bold text-amber-700 dark:text-amber-300">
                        {Number(simpleDraft.rate).toLocaleString()} {simpleDraft.currency || "USD"}{" "}
                        ({simpleDraft.billingMode === "PER_HOUR" ? lbl("ساعة", "/hr") : simpleDraft.billingMode === "PER_SECTOR" ? lbl("قطاع", "/sector") : simpleDraft.billingMode})
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                    <div>
                      <label className="text-[10px] font-bold uppercase block mb-0.5 text-amber-800 dark:text-amber-300">
                        {lbl("نموذج التأجير (من الإعدادات)", "LEASE TEMPLATE")}
                      </label>
                      <Select
                        value={simpleDraft.leaseTemplateId || ""}
                        onChange={(e) =>
                          setSimpleDraft((prev) => applyLeaseTemplateToDraft(prev, e.target.value))
                        }
                        className="h-7 py-0 px-2 text-[11px] font-semibold border-amber-500/40"
                      >
                        <option value="">{lbl("— بدون نموذج (تخصيص يدوي) —", "— Custom (No Template) —")}</option>
                        {leaseTemplates
                          .filter((t) => t.active !== false || String(t.id) === String(simpleDraft.leaseTemplateId))
                          .map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.code} — {lbl(t.nameAr, t.nameEn)} ({t.leaseType})
                            </option>
                          ))}
                      </Select>
                    </div>
                    <div>
                      <label className="text-[10px] font-bold uppercase block mb-0.5 text-amber-800 dark:text-amber-300">
                        {lbl("الجهة المستأجرة / العميل", "LESSEE / CLIENT")}
                      </label>
                      <Input
                        value={simpleDraft.lesseeName || ""}
                        onChange={(e) => setSimpleDraft({ ...simpleDraft, lesseeName: e.target.value })}
                        placeholder={lbl("اسم الشركة أو المستأجر...", "Client or operator...")}
                        className="h-7 px-2 text-[11px] border-amber-500/40"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold uppercase block mb-0.5 text-amber-800 dark:text-amber-300">
                        {lbl("رقم العقد / المرجع", "CONTRACT REF")}
                      </label>
                      <Input
                        value={simpleDraft.contractRef || ""}
                        onChange={(e) => setSimpleDraft({ ...simpleDraft, contractRef: e.target.value })}
                        placeholder="ACMI-2026-01"
                        className="h-7 px-2 text-[11px] font-mono border-amber-500/40"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Row 1: Flight No | Date | Type */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label className="text-[10px] font-bold uppercase block mb-0.5" style={{ color: "var(--text-muted)" }}>
                    {lbl("رقم الرحلة *", "FLT NO *")}
                  </label>
                  <Input
                    autoFocus
                    value={simpleDraft.flightNo || ""}
                    onChange={(e) =>
                      setSimpleDraft({ ...simpleDraft, flightNo: e.target.value.toUpperCase() })
                    }
                    placeholder="GAK881"
                    autoComplete="off"
                    className="h-7 px-2 text-[11px] font-mono font-bold uppercase"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase block mb-0.5" style={{ color: "var(--text-muted)" }}>
                    {lbl("التاريخ *", "DATE *")}
                  </label>
                  <Input
                    type="date"
                    value={simpleDraft.date || ""}
                    onChange={(e) => setSimpleDraft({ ...simpleDraft, date: e.target.value })}
                    className="h-7 px-2 text-[11px] font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase block mb-0.5" style={{ color: "var(--text-muted)" }}>
                    {lbl("نوع الرحلة", "TYPE")}
                  </label>
                  <Select
                    value={simpleDraft.flightType || ""}
                    onChange={(e) => setSimpleDraft({ ...simpleDraft, flightType: e.target.value })}
                    className="h-7 py-0 px-2 text-[11px] font-semibold"
                  >
                    <option value="">{lbl("— غير محدد —", "— Not assigned —")}</option>
                    {flightTypes.map((ft) => (
                      <option key={ft.key} value={ft.key}>
                        {lbl(ft.ar, ft.key)}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>

              {/* Row 2: Aircraft (Select from Fleet OR Type Directly) */}
              <div
                className="rounded-lg border p-2 space-y-1.5"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: "var(--border-default)",
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[10px] font-bold uppercase flex items-center gap-1" style={{ color: "var(--text-muted)" }}>
                    <Plane className="w-3 h-3 text-sky-500" />
                    <span>{lbl("الطائرة (اختر من القائمة أو اكتبها مباشرة)", "AIRCRAFT (SELECT OR TYPE DIRECTLY)")}</span>
                  </label>
                  {simpleDraft.acft && !fleet.some((a) => String(a.reg || "").toUpperCase() === String(simpleDraft.acft || "").toUpperCase()) && (
                    <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400">
                      {lbl("تسجيل مكتوب يدوياً", "Typed Tail")}
                    </span>
                  )}
                </div>
                <AircraftSelectOrInput
                  value={simpleDraft.acft || ""}
                  onChange={(val) => {
                    setSimpleDraft((prev) => {
                      const nextAcft = String(val || "").trim().toUpperCase();
                      const prevAcft = String(prev?.acft || "").trim().toUpperCase();
                      const prevFlt = String(prev?.flightNo || "").trim().toUpperCase();
                      const shouldSync = !prevFlt || prevFlt === prevAcft;
                      return {
                        ...prev,
                        acft: val,
                        flightNo: shouldSync ? nextAcft : prev.flightNo,
                      };
                    });
                  }}
                  fleet={fleet}
                  placeholder={lbl("اكتب تسجيل الطائرة مثلاً 5A-XYZ أو اختر من السهم", "Type e.g. 5A-XYZ or pick from dropdown")}
                />
                {fleet.length > 0 && (
                  <div className="flex items-center gap-1 flex-wrap pt-0.5">
                    {fleet.slice(0, 8).map((a) => {
                      const active = String(simpleDraft.acft || "").toUpperCase() === String(a.reg || "").toUpperCase();
                      return (
                        <button
                          key={a.id || a.reg}
                          type="button"
                          tabIndex={-1}
                          onClick={() => {
                            const nextAcft = String(a.reg || "").trim().toUpperCase();
                            setSimpleDraft((prev) => {
                              const prevAcft = String(prev?.acft || "").trim().toUpperCase();
                              const prevFlt = String(prev?.flightNo || "").trim().toUpperCase();
                              const shouldSync = !prevFlt || prevFlt === prevAcft;
                              return {
                                ...prev,
                                acft: nextAcft,
                                flightNo: shouldSync ? nextAcft : prev.flightNo,
                              };
                            });
                          }}
                          className={`px-1.5 py-0.5 rounded border text-[10px] font-mono font-bold transition cursor-pointer ${
                            active
                              ? "border-sky-500 bg-sky-500/15 text-sky-600 dark:text-sky-300"
                              : "hover:border-sky-500/50"
                          }`}
                          style={
                            active
                              ? undefined
                              : {
                                  backgroundColor: "var(--bg-card)",
                                  borderColor: "var(--border-default)",
                                  color: "var(--text-primary)",
                                }
                          }
                        >
                          {a.reg}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Row 3: DEP | ARR | STD | STA */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div>
                  <label className="text-[10px] font-bold uppercase block mb-0.5" style={{ color: "var(--text-muted)" }}>
                    {lbl("الإقلاع (DEP)", "DEP")}
                  </label>
                  <AirportInput
                    compact
                    value={simpleDraft.dep || ""}
                    onChange={(v) => setSimpleDraft({ ...simpleDraft, dep: v })}
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase block mb-0.5" style={{ color: "var(--text-muted)" }}>
                    {lbl("الوصول (ARR)", "ARR")}
                  </label>
                  <AirportInput
                    compact
                    value={simpleDraft.arr || ""}
                    onChange={(v) => setSimpleDraft({ ...simpleDraft, arr: v })}
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase block mb-0.5" style={{ color: "var(--text-muted)" }}>
                    {lbl("موعد الإقلاع (STD)", "STD (4D)")}
                  </label>
                  <Time24Input
                    value={simpleDraft.std || ""}
                    onChange={(val) => setSimpleDraft({ ...simpleDraft, std: val })}
                    compact={true}
                    placeholder="1200"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase block mb-0.5" style={{ color: "var(--text-muted)" }}>
                    {lbl("موعد الوصول (STA)", "STA (4D)")}
                  </label>
                  <Time24Input
                    value={simpleDraft.sta || ""}
                    onChange={(val) => setSimpleDraft({ ...simpleDraft, sta: val })}
                    compact={true}
                    placeholder="1330"
                  />
                  {renderStaSuggestion(
                    simpleDraft.dep,
                    simpleDraft.arr,
                    simpleDraft.std,
                    simpleDraft.acft,
                    simpleDraft.sta,
                    (nextSta) => setSimpleDraft((prev) => ({ ...prev, sta: nextSta }))
                  )}
                </div>
              </div>

              {/* Row 4: Nature | PAX | Status | Notes */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div>
                  <label className="text-[10px] font-bold uppercase block mb-0.5" style={{ color: "var(--text-muted)" }}>
                    {lbl("الطبيعة", "NATURE")}
                  </label>
                  <div className="h-7 inline-flex w-full p-0.5 rounded-md border" style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}>
                    <button
                      type="button"
                      onClick={() => setSimpleDraft({ ...simpleDraft, flightNature: "PAX" })}
                      className={`flex-1 rounded text-[10px] font-bold transition cursor-pointer ${
                        (simpleDraft.flightNature || "PAX") === "PAX"
                          ? "bg-sky-600 text-white"
                          : "text-slate-500"
                      }`}
                    >
                      {lbl("ركاب", "PAX")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSimpleDraft({ ...simpleDraft, flightNature: "FERRY", pax: 0 })}
                      className={`flex-1 rounded text-[10px] font-bold transition cursor-pointer ${
                        simpleDraft.flightNature === "FERRY"
                          ? "bg-amber-600 text-white"
                          : "text-slate-500"
                      }`}
                    >
                      {lbl("فارغة", "FERRY")}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase block mb-0.5" style={{ color: "var(--text-muted)" }}>
                    {lbl("الركاب", "PAX")}
                  </label>
                  {simpleDraft.flightNature === "FERRY" ? (
                    <div className="h-7 rounded-md bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 text-[10.5px] font-bold flex items-center justify-center font-mono">
                      {lbl("فارغة", "FERRY")}
                    </div>
                  ) : (
                    <Input
                      type="number"
                      min="0"
                      value={simpleDraft.pax !== undefined && simpleDraft.pax !== null ? simpleDraft.pax : ""}
                      onChange={(e) => setSimpleDraft({ ...simpleDraft, pax: e.target.value })}
                      placeholder="0"
                      className="h-7 px-2 text-[11px] font-mono"
                    />
                  )}
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase block mb-0.5" style={{ color: "var(--text-muted)" }}>
                    {lbl("الحالة", "STATUS")}
                  </label>
                  <Select
                    value={simpleDraft.status || "SCHEDULED"}
                    onChange={(e) => setSimpleDraft({ ...simpleDraft, status: e.target.value })}
                    className="h-7 py-0 px-2 text-[11px] font-semibold"
                  >
                    {flightStatuses.map((st) => (
                      <option key={st.key} value={st.key}>
                        {lbl(st.ar, st.en)}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase block mb-0.5" style={{ color: "var(--text-muted)" }}>
                    {lbl("ملاحظات", "NOTES")}
                  </label>
                  <Input
                    value={simpleDraft.notes || ""}
                    onChange={(e) => setSimpleDraft({ ...simpleDraft, notes: e.target.value })}
                    placeholder={lbl("ملاحظة سريعة...", "Notes...")}
                    className="h-7 px-2 text-[11px]"
                  />
                </div>
              </div>
            </div>

            {/* Footer */}
            <div
              className="px-4 py-2.5 border-t flex items-center justify-between gap-2 flex-wrap"
              style={{
                backgroundColor: "var(--bg-app)",
                borderColor: "var(--border-default)",
              }}
            >
              <button
                type="button"
                disabled={simpleSaving}
                onClick={() => {
                  setSimpleModalOpen(false);
                  setSimpleDraft(null);
                }}
                className="h-7 px-3 rounded-md border text-[11px] font-bold cursor-pointer"
                style={{
                  borderColor: "var(--border-default)",
                  color: "var(--text-muted)",
                  backgroundColor: "var(--bg-card)",
                }}
              >
                {t.cancel || lbl("إلغاء", "Cancel")}
              </button>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={simpleSaving}
                  onClick={() => saveSimpleFlight(true)}
                  className="h-7 px-2.5 rounded-md border text-[11px] font-bold hover:border-sky-500 transition cursor-pointer disabled:opacity-50"
                  style={{
                    borderColor: "var(--border-default)",
                    backgroundColor: "var(--bg-card)",
                    color: "var(--text-primary)",
                  }}
                >
                  {lbl("حفظ + رحلة أخرى", "Save & Next")}
                </button>
                <button
                  type="button"
                  disabled={simpleSaving}
                  onClick={() => saveSimpleFlight(false)}
                  className="h-7 px-3.5 rounded-md text-[11px] font-bold text-white flex items-center gap-1 shadow-2xs disabled:opacity-60 cursor-pointer"
                  style={{ background: "var(--brand-gradient)" }}
                >
                  {simpleSaving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>{simpleSaving ? lbl("جاري الحفظ...", "Saving...") : lbl("حفظ الرحلة", "Save Flight")}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ═══ Full-Page Compact Flight Workspace (Add / Edit) ═══ */}
      {modalOpen && !drawerOpen && (
        <div
          dir={langMode === "en" ? "ltr" : "rtl"}
          className="fixed inset-0 z-50 w-screen h-screen flex flex-col overflow-hidden"
          style={{ backgroundColor: "var(--bg-app)", color: "var(--text-primary)" }}
        >
          {/* Compact Top Header Bar */}
          <div
            className="h-11 px-4 border-b flex items-center justify-between gap-3 shrink-0"
            style={{
              backgroundColor: "var(--bg-card)",
              borderColor: "var(--border-default)",
            }}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className="w-7 h-7 rounded-lg flex items-center justify-center text-white shrink-0"
                style={{ background: "var(--brand-gradient)" }}
              >
                <PlaneTakeoff className="w-4 h-4" />
              </div>
              <div className="flex items-center gap-2 min-w-0 flex-wrap">
                <h2 className="text-xs sm:text-sm font-bold truncate" style={{ color: "var(--text-primary)" }}>
                  {editing === "new" ? lbl("إضافة رحلة جديدة", "NEW FLIGHT") : lbl("تعديل بيانات الرحلة", "EDIT FLIGHT")}
                </h2>
                <span
                  className="text-[11px] font-mono tabular-nums truncate hidden sm:inline"
                  style={{ color: "var(--text-muted)" }}
                >
                  · {draft.flightNo || "NEW"}{draft.flightType ? ` · ${draft.flightType}` : ""} · {draft.date || todayISO()}
                  {draft.acft ? ` · ${draft.acft}` : ""} · {1 + (draft.legs?.length || 0)} {lbl("قطاع", "sectors")}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={addLeg}
                className="h-7 px-2.5 rounded-md border border-dashed text-[11px] font-bold flex items-center gap-1 transition text-sky-600 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/40 whitespace-nowrap shrink-0 cursor-pointer"
                style={{ borderColor: "var(--brand-primary)" }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{lbl("إضافة قطاع", "ADD SECTOR")}</span>
              </button>

              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  setModalOpen(false);
                  setEditing(null);
                }}
                className="h-7 px-3 rounded-md text-[11px] font-bold border disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                style={{
                  borderColor: "var(--border-default)",
                  color: "var(--text-muted)",
                  backgroundColor: "var(--bg-app)",
                }}
              >
                {t.cancel || lbl("إلغاء", "Cancel")}
              </button>

              <button
                type="button"
                disabled={saving}
                onClick={save}
                className="h-7 px-3.5 rounded-md text-[11px] font-bold text-white flex items-center gap-1 shadow-2xs disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                style={{ background: "var(--brand-gradient)" }}
              >
                {saving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                <span>{saving ? lbl("جاري الحفظ...", "Saving...") : (t.save || lbl("حفظ", "SAVE"))}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setModalOpen(false);
                  setEditing(null);
                }}
                className="h-7 w-7 rounded-md border flex items-center justify-center transition hover:opacity-80 cursor-pointer shrink-0"
                style={{
                  borderColor: "var(--border-default)",
                  color: "var(--text-muted)",
                }}
                title={lbl("إغلاق", "Close")}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Full-Viewport Two-Pane Compact Body */}
          <div className="flex-1 min-h-0 overflow-hidden grid grid-cols-1 lg:grid-cols-12">
            {/* LEFT / MAIN PANE: Core Info + Dispatch + All Sectors */}
            <div className="lg:col-span-8 min-h-0 overflow-y-auto p-3 space-y-2 text-xs">
              {/* 1. Main Flight Info */}
              <div
                className="rounded-lg border p-2.5"
                style={{
                  backgroundColor: "var(--bg-card)",
                  borderColor: "var(--border-default)",
                }}
              >
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div>
                    <label className="text-[10px] font-bold uppercase block mb-0.5" style={{ color: "var(--text-muted)" }}>
                      {lbl("رقم الرحلة", "FLT NO")}
                    </label>
                    <Input
                      autoFocus
                      value={draft.flightNo || ""}
                      onChange={(e) => setDraft({ ...draft, flightNo: e.target.value.toUpperCase() })}
                      placeholder="GAK881"
                      autoComplete="off"
                      className="text-[11px] h-7 px-2 uppercase font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold uppercase block mb-0.5" style={{ color: "var(--text-muted)" }}>
                      {lbl("النوع", "TYPE")}
                    </label>
                    <Select
                      value={draft.flightType || ""}
                      onChange={(e) => setDraft({ ...draft, flightType: e.target.value })}
                      className="text-[11px] h-7 py-0 px-2 font-semibold"
                    >
                      <option value="">{lbl("— غير محدد —", "— Not assigned —")}</option>
                      {flightTypes.map((ft) => (
                        <option key={ft.key} value={ft.key}>
                          {lbl(ft.ar, ft.key)}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <label className="text-[10px] font-bold uppercase block mb-0.5" style={{ color: "var(--text-muted)" }}>
                      {lbl("التاريخ", "DATE")}
                    </label>
                    <Input
                      type="date"
                      value={draft.date || ""}
                      onChange={(e) => setDraft({ ...draft, date: e.target.value })}
                      className="text-[11px] h-7 px-2 font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold uppercase block mb-0.5" style={{ color: "var(--text-muted)" }}>
                      {lbl("الطائرة", "ACFT")}
                    </label>
                    <AircraftSelectOrInput
                      value={draft.acft || ""}
                      onChange={(val) => {
                        const defKeys = getAircraftDefaultPositions(val, fleet, settings);
                        setDraft((prev) => {
                          const nextSlots = buildCrewSlotsFromPositions(defKeys, prev.crewSlots, settings);
                          const nextAcft = String(val || "").trim().toUpperCase();
                          const prevAcft = String(prev.acft || "").trim().toUpperCase();
                          const prevFlt = String(prev.flightNo || "").trim().toUpperCase();
                          const shouldSyncFlightNo =
                            editing === "new" && (!prevFlt || prevFlt === prevAcft);
                          const nextFlightNo = shouldSyncFlightNo ? nextAcft : prev.flightNo;
                          return {
                            ...prev,
                            acft: val,
                            flightNo: nextFlightNo,
                            crewSlots: nextSlots,
                            legs: (prev.legs || []).map((leg) => {
                              const legFlt = String(leg?.flightNo || "").trim().toUpperCase();
                              const syncedLegFlightNo =
                                shouldSyncFlightNo && (!legFlt || legFlt === prevFlt || legFlt === prevAcft)
                                  ? nextAcft
                                  : leg.flightNo;
                              return leg && leg._customCrew
                                ? { ...leg, flightNo: syncedLegFlightNo }
                                : { ...leg, flightNo: syncedLegFlightNo, crewSlots: nextSlots.map((s) => ({ ...s })) };
                            }),
                          };
                        });
                      }}
                      fleet={fleet}
                      placeholder={lbl("اختر أو اكتب", "Select / Type")}
                    />
                  </div>
                </div>
              </div>

              {/* 1b. Leased Flight & Settings Template Link (Separate Data Store) */}
              <div
                className={`rounded-lg border p-2.5 space-y-2 transition ${
                  draft.isLeased ? getLeaseColorTheme(draft.leaseColor).rowClass : ""
                }`}
                style={{
                  backgroundColor: draft.isLeased ? undefined : "var(--bg-card)",
                  borderColor: draft.isLeased ? "rgba(245, 158, 11, 0.45)" : "var(--border-default)",
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={Boolean(draft.isLeased)}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        if (checked) {
                          const firstTpl = getActiveLeaseTemplatesSync()[0];
                          setDraft((prev) =>
                            prev.leaseTemplateId
                              ? { ...prev, isLeased: true }
                              : firstTpl
                              ? applyLeaseTemplateToDraft(prev, firstTpl.id)
                              : { ...prev, isLeased: true, flightType: !prev.flightType || prev.flightType === "SCHEDULED" ? "CHARTER" : prev.flightType }
                          );
                        } else {
                          setDraft((prev) => ({ ...prev, isLeased: false }));
                        }
                      }}
                      className="w-3.5 h-3.5 accent-amber-600 cursor-pointer"
                    />
                    <Briefcase className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    <span className="text-[11px] font-bold" style={{ color: "var(--text-primary)" }}>
                      {lbl(
                        "رحلة مؤجرة / تشغيل للغير (ربط بنموذج الإعدادات وحفظ في داتا منفصلة)",
                        "Leased / Charter Flight (Link Settings Model & Save in Separate Store)"
                      )}
                    </span>
                  </label>

                  {draft.isLeased && (() => {
                    const estPair = buildSectorIsoPair(
                      extractIsoDate(draft.date, todayISO()),
                      draft.std || "12:00",
                      draft.sta || "13:30"
                    );
                    const estFlight = {
                      std: estPair.stdIso,
                      sta: estPair.staIso,
                      legs: (draft.legs || []).map((l) => {
                        const lp = buildSectorIsoPair(l.date || estPair.safeDate, l.std || "12:00", l.sta || "13:30");
                        return { std: lp.stdIso, sta: lp.staIso };
                      }),
                    };
                    const estAmount =
                      draft.leaseManualAmount !== "" && Number(draft.leaseManualAmount) > 0
                        ? Number(draft.leaseManualAmount)
                        : computeEstimatedLeaseAmount(
                            { billingMode: draft.billingMode, rate: draft.rate },
                            estFlight
                          );
                    return (
                      <span className="text-[10.5px] font-mono tabular-nums font-bold text-amber-700 dark:text-amber-300">
                        {draft.billingMode === "NONE"
                          ? lbl("بدون تسعير", "No Billing")
                          : `${lbl("القيمة التقديرية:", "Est:")} ${estAmount.toLocaleString()} ${draft.currency || "USD"}`}
                      </span>
                    );
                  })()}
                </div>

                {draft.isLeased && (
                  <div className="space-y-1.5 pt-1.5 border-t" style={{ borderColor: "var(--border-default)" }}>
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-1.5">
                      <div className="sm:col-span-2">
                        <label className="text-[10px] font-bold uppercase block mb-0.5" style={{ color: "var(--text-muted)" }}>
                          {lbl("نموذج التأجير (من الإعدادات)", "LEASE TEMPLATE (SETTINGS)")}
                        </label>
                        <Select
                          value={draft.leaseTemplateId || ""}
                          onChange={(e) =>
                            setDraft((prev) => applyLeaseTemplateToDraft(prev, e.target.value))
                          }
                          className="text-[11px] h-7 py-0 px-2 font-semibold"
                        >
                          <option value="">{lbl("— تخصيص يدوي بدون نموذج —", "— Custom (No Template) —")}</option>
                          {leaseTemplates
                            .filter((t) => t.active !== false || String(t.id) === String(draft.leaseTemplateId))
                            .map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.code} — {lbl(t.nameAr, t.nameEn)} ({t.leaseType})
                              </option>
                            ))}
                        </Select>
                      </div>

                      <div>
                        <label className="text-[10px] font-bold uppercase block mb-0.5" style={{ color: "var(--text-muted)" }}>
                          {lbl("نوع التأجير", "LEASE TYPE")}
                        </label>
                        <Select
                          value={draft.leaseType || "ACMI"}
                          onChange={(e) => setDraft({ ...draft, leaseType: e.target.value })}
                          className="text-[11px] h-7 py-0 px-2 font-semibold"
                        >
                          {LEASE_TYPES.map((lt) => (
                            <option key={lt.key} value={lt.key}>
                              {lbl(lt.labelAr, lt.labelEn)}
                            </option>
                          ))}
                        </Select>
                      </div>

                      <div>
                        <label className="text-[10px] font-bold uppercase block mb-0.5" style={{ color: "var(--text-muted)" }}>
                          {lbl("رقم العقد", "CONTRACT REF")}
                        </label>
                        <Input
                          value={draft.contractRef || ""}
                          onChange={(e) => setDraft({ ...draft, contractRef: e.target.value })}
                          placeholder="ACMI-2026-01"
                          className="h-7 px-2 text-[11px] font-mono"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-5 gap-1.5">
                      <div className="sm:col-span-2">
                        <label className="text-[10px] font-bold uppercase block mb-0.5" style={{ color: "var(--text-muted)" }}>
                          {lbl("الجهة المستأجرة / العميل", "LESSEE / CLIENT")}
                        </label>
                        <Input
                          value={draft.lesseeName || ""}
                          onChange={(e) => setDraft({ ...draft, lesseeName: e.target.value })}
                          placeholder={lbl("اسم الشركة أو الجهة المستأجرة...", "Client or operator name...")}
                          className="h-7 px-2 text-[11px]"
                        />
                      </div>

                      <div>
                        <label className="text-[10px] font-bold uppercase block mb-0.5" style={{ color: "var(--text-muted)" }}>
                          {lbl("آلية الاحتساب", "BILLING")}
                        </label>
                        <Select
                          value={draft.billingMode || "PER_HOUR"}
                          onChange={(e) => setDraft({ ...draft, billingMode: e.target.value })}
                          className="text-[11px] h-7 py-0 px-2"
                        >
                          {LEASE_BILLING_MODES.map((bm) => (
                            <option key={bm.key} value={bm.key}>
                              {lbl(bm.labelAr, bm.labelEn)}
                            </option>
                          ))}
                        </Select>
                      </div>

                      <div>
                        <label className="text-[10px] font-bold uppercase block mb-0.5" style={{ color: "var(--text-muted)" }}>
                          {lbl("التعريفة", "RATE")}
                        </label>
                        <Input
                          type="number"
                          min="0"
                          step="0.01"
                          disabled={draft.billingMode === "NONE"}
                          value={draft.rate ?? 0}
                          onChange={(e) => setDraft({ ...draft, rate: e.target.value })}
                          className="h-7 px-2 text-[11px] font-mono tabular-nums"
                        />
                      </div>

                      <div>
                        <label className="text-[10px] font-bold uppercase block mb-0.5" style={{ color: "var(--text-muted)" }}>
                          {lbl("العملة", "CURR")}
                        </label>
                        <Select
                          value={draft.currency || "USD"}
                          disabled={draft.billingMode === "NONE"}
                          onChange={(e) => setDraft({ ...draft, currency: e.target.value })}
                          className="text-[11px] h-7 py-0 px-2 font-mono"
                        >
                          {["USD", "EUR", "GBP", "LYD", "AED", "SAR", "EGP"].map((cur) => (
                            <option key={cur} value={cur}>
                              {cur}
                            </option>
                          ))}
                        </Select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                      <div>
                        <label className="text-[10px] font-bold uppercase block mb-0.5" style={{ color: "var(--text-muted)" }}>
                          {lbl("تواصل المستأجر", "LESSEE CONTACT")}
                        </label>
                        <Input
                          value={draft.lesseeContact || ""}
                          onChange={(e) => setDraft({ ...draft, lesseeContact: e.target.value })}
                          placeholder="ops@client.aero / +218..."
                          className="h-7 px-2 text-[11px]"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="text-[10px] font-bold uppercase block mb-0.5" style={{ color: "var(--text-muted)" }}>
                          {lbl("ملاحظات التأجير (تحفظ في السجل المنفصل)", "LEASE NOTES (SEPARATE RECORD)")}
                        </label>
                        <Input
                          value={draft.leaseNotes || ""}
                          onChange={(e) => setDraft({ ...draft, leaseNotes: e.target.value })}
                          placeholder={lbl("بنود خاصة أو تفاصيل الفوترة والتأجير...", "Contract terms or billing notes...")}
                          className="h-7 px-2 text-[11px]"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* 2. Sector 1 (Main Sector) */}
              <div
                className="rounded-lg border p-2 space-y-1.5"
                style={{
                  backgroundColor: "var(--bg-card)",
                  borderColor: "var(--border-default)",
                }}
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold flex items-center gap-1" style={{ color: "var(--text-primary)" }}>
                      <PlaneTakeoff className="w-3.5 h-3.5 text-sky-500" />
                      <span>{lbl("القطاع 1 (الرئيسي)", "SECTOR 1 (MAIN)")}</span>
                    </span>
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={() => setModalCrewSectorIdx(-1)}
                      className={`text-[10.5px] font-bold hover:underline cursor-pointer ${
                        modalCrewSectorIdx === -1 ? "text-sky-600 dark:text-sky-400" : ""
                      }`}
                      style={modalCrewSectorIdx === -1 ? undefined : { color: "var(--text-muted)" }}
                    >
                      · {safeArray(draft.crewSlots).filter((s) => s.crewId).length} {lbl("طاقم", "crew")}
                    </button>
                  </div>

                  {/* PAX / FERRY */}
                  <div className="inline-flex p-0.5 rounded-md border bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700">
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={() => setDraft({ ...draft, flightNature: "PAX" })}
                      className={`px-2 py-0.5 rounded text-[10.5px] font-bold transition cursor-pointer ${
                        (draft.flightNature || "PAX") === "PAX"
                          ? "bg-sky-600 text-white shadow-2xs"
                          : "text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      {lbl("ركاب", "PAX")}
                    </button>
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={() => setDraft({ ...draft, flightNature: "FERRY", pax: 0 })}
                      className={`px-2 py-0.5 rounded text-[10.5px] font-bold transition cursor-pointer ${
                        draft.flightNature === "FERRY"
                          ? "bg-amber-600 text-white shadow-2xs"
                          : "text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      {lbl("فارغة", "FERRY")}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                  <div>
                    <label className="text-[10px] font-bold uppercase block mb-0.5" style={{ color: "var(--text-muted)" }}>
                      {lbl("الإقلاع (DEP)", "DEP")}
                    </label>
                    <AirportInput
                      compact
                      value={draft.dep || ""}
                      onChange={(v) => setDraft({ ...draft, dep: v })}
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold uppercase block mb-0.5" style={{ color: "var(--text-muted)" }}>
                      {lbl("الوصول (ARR)", "ARR")}
                    </label>
                    <AirportInput
                      compact
                      value={draft.arr || ""}
                      onChange={(v) => setDraft({ ...draft, arr: v })}
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold uppercase block mb-0.5" style={{ color: "var(--text-muted)" }}>
                      {lbl("موعد الإقلاع (STD)", "STD (4D)")}
                    </label>
                    <Time24Input
                      value={draft.std || ""}
                      onChange={(val) => setDraft({ ...draft, std: val })}
                      compact={true}
                      placeholder="1200"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold uppercase block mb-0.5" style={{ color: "var(--text-muted)" }}>
                      {lbl("موعد الوصول (STA)", "STA (4D)")}
                    </label>
                    <Time24Input
                      value={draft.sta || ""}
                      onChange={(val) => setDraft({ ...draft, sta: val })}
                      compact={true}
                      placeholder="1330"
                    />
                    {renderStaSuggestion(
                      draft.dep,
                      draft.arr,
                      draft.std,
                      draft.acft,
                      draft.sta,
                      (nextSta) => setDraft((prev) => ({ ...prev, sta: nextSta }))
                    )}
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <label className="text-[10px] font-bold uppercase block mb-0.5" style={{ color: "var(--text-muted)" }}>
                      {draft.flightNature === "FERRY" ? lbl("الطبيعة", "NATURE") : lbl("الركاب", "PAX")}
                    </label>
                    {draft.flightNature === "FERRY" ? (
                      <div className="h-7 rounded-md bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 text-[11px] font-bold flex items-center justify-center font-mono">
                        {lbl("فارغة (0)", "FERRY (0)")}
                      </div>
                    ) : (
                      <Input
                        type="number"
                        min="0"
                        value={draft.pax !== undefined && draft.pax !== null ? draft.pax : ""}
                        onChange={(e) => setDraft({ ...draft, pax: e.target.value })}
                        placeholder="0"
                        className="h-7 px-2 text-[11px] font-mono"
                      />
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                  <div>
                    <label className="text-[10px] font-bold uppercase block mb-0.5" style={{ color: "var(--text-muted)" }}>
                      {lbl("حالة S1", "S1 STATUS")}
                    </label>
                    <Select
                      value={draft.status || "SCHEDULED"}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          status: e.target.value,
                          statusManual: true,
                        })
                      }
                      className="h-7 py-0 px-2 text-[11px] font-semibold"
                    >
                      {flightStatuses.map((st) => (
                        <option key={st.key} value={st.key}>
                          {lbl(st.ar, st.en)}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <label className="text-[10px] font-bold uppercase block mb-0.5" style={{ color: "var(--text-muted)" }}>
                      {lbl("البديل 1", "ALTN 1")}
                    </label>
                    <AirportInput
                      compact
                      value={draft.altn || ""}
                      onChange={(v) => setDraft({ ...draft, altn: v })}
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold uppercase block mb-0.5" style={{ color: "var(--text-muted)" }}>
                      {lbl("الشحن (كجم)", "CARGO (KG)")}
                    </label>
                    <Input
                      type="number"
                      min="0"
                      value={draft.cargo ?? ""}
                      onChange={(e) => setDraft({ ...draft, cargo: e.target.value })}
                      placeholder="0"
                      className="h-7 px-2 text-[11px] font-mono"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="text-[10px] font-bold uppercase block mb-0.5" style={{ color: "var(--text-muted)" }}>
                      {lbl("ملاحظات القطاع 1", "S1 NOTES")}
                    </label>
                    <Input
                      value={draft.notes || ""}
                      onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                      placeholder={lbl("ملاحظات القطاع 1...", "Sector 1 notes...")}
                      className="h-7 px-2 text-[11px]"
                    />
                  </div>
                </div>
              </div>

              {/* 3. Additional Sectors (Legs) */}
              {(draft.legs || []).map((leg, idx) => {
                const legNature = leg.flightNature || draft.flightNature || "PAX";
                return (
                  <div
                    key={idx}
                    className="rounded-lg border p-2 space-y-1.5"
                    style={{
                      backgroundColor: "var(--bg-card)",
                      borderColor: "var(--border-default)",
                    }}
                  >
                    <div className="flex justify-between items-center gap-2 flex-wrap">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-bold flex items-center gap-1" style={{ color: "var(--text-primary)" }}>
                          <PlaneTakeoff className="w-3.5 h-3.5 text-purple-500" />
                          <span>{lbl(`القطاع ${idx + 2}`, `SECTOR ${idx + 2}`)}</span>
                        </span>
                        <button
                          type="button"
                          tabIndex={-1}
                          onClick={() => setModalCrewSectorIdx(idx)}
                          className={`text-[10.5px] font-semibold hover:underline cursor-pointer ${
                            modalCrewSectorIdx === idx ? "text-sky-600 dark:text-sky-400 font-bold" : ""
                          }`}
                          style={modalCrewSectorIdx === idx ? undefined : { color: "var(--text-muted)" }}
                        >
                          · {safeArray(leg.crewSlots).filter((s) => s.crewId).length} {lbl("طاقم", "crew")}
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <div className="inline-flex p-0.5 rounded-md border bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700">
                          <button
                            type="button"
                            tabIndex={-1}
                            onClick={() => updateLeg(idx, { flightNature: "PAX" })}
                            className={`px-2 py-0.5 rounded text-[10.5px] font-bold transition cursor-pointer ${
                              legNature === "PAX"
                                ? "bg-sky-600 text-white shadow-2xs"
                                : "text-slate-600 dark:text-slate-300"
                            }`}
                          >
                            {lbl("ركاب", "PAX")}
                          </button>
                          <button
                            type="button"
                            tabIndex={-1}
                            onClick={() => updateLeg(idx, { flightNature: "FERRY", pax: 0 })}
                            className={`px-2 py-0.5 rounded text-[10.5px] font-bold transition cursor-pointer ${
                              legNature === "FERRY"
                                ? "bg-amber-600 text-white shadow-2xs"
                                : "text-slate-600 dark:text-slate-300"
                            }`}
                          >
                            {lbl("فارغة", "FERRY")}
                          </button>
                        </div>

                        <button
                          type="button"
                          tabIndex={-1}
                          onClick={() => removeLeg(idx)}
                          className="p-1 text-rose-500 hover:bg-rose-500/10 rounded transition cursor-pointer"
                          title={lbl("حذف هذا القطاع", "Remove Sector")}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-6 gap-1.5">
                      <div>
                        <label className="text-[10px] font-bold uppercase block mb-0.5" style={{ color: "var(--text-muted)" }}>
                          {lbl("رحلة القطاع", "LEG FLT")}
                        </label>
                        <Input
                          value={leg.flightNo || ""}
                          onChange={(e) => updateLeg(idx, { flightNo: e.target.value.toUpperCase() })}
                          placeholder={draft.flightNo || "FLT"}
                          className="h-7 px-2 text-[11px] font-mono uppercase"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold uppercase block mb-0.5" style={{ color: "var(--text-muted)" }}>
                          {lbl("الإقلاع (DEP)", "DEP")}
                        </label>
                        <AirportInput
                          compact
                          value={leg.dep || ""}
                          onChange={(v) => updateLeg(idx, { dep: v })}
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold uppercase block mb-0.5" style={{ color: "var(--text-muted)" }}>
                          {lbl("الوصول (ARR)", "ARR")}
                        </label>
                        <AirportInput
                          compact
                          value={leg.arr || ""}
                          onChange={(v) => updateLeg(idx, { arr: v })}
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold uppercase block mb-0.5" style={{ color: "var(--text-muted)" }}>
                          {lbl("التاريخ", "DATE")}
                        </label>
                        <Input
                          type="date"
                          value={leg.date || draft.date || ""}
                          onChange={(e) => updateLeg(idx, { date: e.target.value })}
                          className="h-7 px-2 text-[11px] font-mono tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold uppercase block mb-0.5" style={{ color: "var(--text-muted)" }}>
                          {lbl("STD / STA (4D)", "STD / STA (4D)")}
                        </label>
                        <div className="grid grid-cols-2 gap-1">
                          <Time24Input
                            value={leg.std || ""}
                            onChange={(val) => updateLeg(idx, { std: val })}
                            compact={true}
                            placeholder="1200"
                          />
                          <Time24Input
                            value={leg.sta || ""}
                            onChange={(val) => updateLeg(idx, { sta: val })}
                            compact={true}
                            placeholder="1330"
                          />
                        </div>
                        {renderStaSuggestion(
                          leg.dep,
                          leg.arr,
                          leg.std,
                          leg.acft || draft.acft,
                          leg.sta,
                          (nextSta) => updateLeg(idx, { sta: nextSta })
                        )}
                      </div>
                      <div>
                        <label className="text-[10px] font-bold uppercase block mb-0.5" style={{ color: "var(--text-muted)" }}>
                          {lbl("الركاب", "PAX")}
                        </label>
                        {legNature === "FERRY" ? (
                          <div className="h-7 rounded-md bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 text-[11px] font-bold flex items-center justify-center font-mono">
                            {lbl("فارغة", "FERRY")}
                          </div>
                        ) : (
                          <Input
                            type="number"
                            min="0"
                            value={leg.pax !== undefined && leg.pax !== null ? leg.pax : ""}
                            onChange={(e) => updateLeg(idx, { pax: e.target.value })}
                            placeholder="0"
                            className="h-7 px-2 text-[11px] font-mono"
                          />
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                      <div>
                        <label className="text-[10px] font-bold uppercase block mb-0.5" style={{ color: "var(--text-muted)" }}>
                          {lbl("الحالة", "STATUS")}
                        </label>
                        <Select
                          value={leg.status || "SCHEDULED"}
                          onChange={(e) =>
                            updateLeg(idx, { status: e.target.value, statusManual: true })
                          }
                          className="h-7 py-0 px-2 text-[11px] font-semibold"
                        >
                          {flightStatuses.map((st) => (
                            <option key={st.key} value={st.key}>
                              {lbl(st.ar, st.en)}
                            </option>
                          ))}
                        </Select>
                      </div>
                      <div>
                        <label className="text-[10px] font-bold uppercase block mb-0.5" style={{ color: "var(--text-muted)" }}>
                          {lbl("البديل", "ALTN")}
                        </label>
                        <AirportInput
                          compact
                          value={leg.altn || ""}
                          onChange={(v) => updateLeg(idx, { altn: v })}
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold uppercase block mb-0.5" style={{ color: "var(--text-muted)" }}>
                          {lbl("الشحن (كجم)", "CARGO (KG)")}
                        </label>
                        <Input
                          type="number"
                          min="0"
                          value={leg.cargo ?? ""}
                          onChange={(e) => updateLeg(idx, { cargo: e.target.value })}
                          placeholder="0"
                          className="h-7 px-2 text-[11px] font-mono"
                        />
                      </div>
                      <div className="col-span-2">
                        <label className="text-[10px] font-bold uppercase block mb-0.5" style={{ color: "var(--text-muted)" }}>
                          {lbl(`ملاحظات القطاع ${idx + 2}`, `S${idx + 2} NOTES`)}
                        </label>
                        <Input
                          value={leg.notes || ""}
                          onChange={(e) => updateLeg(idx, { notes: e.target.value })}
                          placeholder={lbl(`ملاحظات القطاع ${idx + 2}...`, `Sector ${idx + 2} notes...`)}
                          className="h-7 px-2 text-[11px]"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}

              <button
                type="button"
                onClick={addLeg}
                className="w-full py-1.5 rounded-lg border border-dashed text-[11px] font-bold flex items-center justify-center gap-1.5 transition hover:bg-sky-50 dark:hover:bg-sky-950/30 text-sky-600 dark:text-sky-400 cursor-pointer"
                style={{ borderColor: "var(--border-default)" }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{lbl("+ إضافة قطاع جديد (Add Sector)", "+ ADD ANOTHER SECTOR")}</span>
              </button>
            </div>

            {/* RIGHT SIDEBAR PANE: Dedicated Always-Visible Per-Sector Crew Assignment */}
            <div
              className="lg:col-span-4 min-h-0 overflow-y-auto border-t lg:border-t-0 lg:border-s p-3 space-y-2.5 text-xs"
              style={{
                backgroundColor: "var(--bg-card)",
                borderColor: "var(--border-default)",
              }}
            >
              {(canAssignCrew || canEdit) ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b" style={{ borderColor: "var(--border-default)" }}>
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Users className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                      <span className="text-xs font-bold truncate" style={{ color: "var(--text-primary)" }}>
                        {lbl(
                          `طاقم القطاع ${modalCrewSectorIdx === -1 ? 1 : modalCrewSectorIdx + 2} (${activeModalCrewSlots.length})`,
                          `CREW — S${modalCrewSectorIdx === -1 ? 1 : modalCrewSectorIdx + 2} (${activeModalCrewSlots.length})`
                        )}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0 flex-wrap">
                      {modalCrewSectorIdx === -1 && (draft.legs || []).length > 0 && (
                        <button
                          type="button"
                          onClick={syncSector1CrewToAllLegs}
                          className="h-7 px-2 rounded-md text-[10.5px] font-bold border hover:border-emerald-500 transition flex items-center gap-1 whitespace-nowrap cursor-pointer"
                          style={{
                            backgroundColor: "var(--bg-app)",
                            borderColor: "var(--border-default)",
                            color: "var(--text-primary)",
                          }}
                          title={lbl("تعميم طاقم السكتر 1 على جميع القطاعات", "Sync S1 crew to all sectors")}
                        >
                          <RotateCw className="w-3 h-3 text-emerald-500" />
                          <span>{lbl("تعميم للكل", "Sync All")}</span>
                        </button>
                      )}
                      {modalCrewSectorIdx >= 0 && (
                        <button
                          type="button"
                          onClick={copySector1CrewToActiveModalLeg}
                          className="h-7 px-2 rounded-md text-[10.5px] font-bold border hover:border-sky-500 transition flex items-center gap-1 whitespace-nowrap cursor-pointer"
                          style={{
                            backgroundColor: "var(--bg-app)",
                            borderColor: "var(--border-default)",
                            color: "var(--brand-primary)",
                          }}
                        >
                          <Copy className="w-3 h-3" />
                          <span>{lbl("نسخ S1", "Copy S1")}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={applyAircraftDefaultsToModalSector}
                        className="h-7 px-2 rounded-md text-[10.5px] font-bold border hover:border-sky-500 transition flex items-center gap-1 whitespace-nowrap cursor-pointer"
                        style={{
                          backgroundColor: "var(--bg-app)",
                          borderColor: "var(--border-default)",
                          color: "var(--text-muted)",
                        }}
                        title={lbl("تحميل الوظائف الافتراضية للطائرة", "Load Aircraft Default Positions")}
                      >
                        <Plane className="w-3 h-3 text-sky-500" />
                        <span>{lbl("افتراضي", "Defaults")}</span>
                      </button>
                      <button
                        type="button"
                        onClick={addSlot}
                        className="h-7 px-2.5 rounded-md text-[10.5px] font-bold text-white shadow-2xs flex items-center gap-1 transition whitespace-nowrap cursor-pointer"
                        style={{ background: "var(--brand-gradient)" }}
                      >
                        <Plus className="w-3 h-3" />
                        <span>{lbl("إضافة موقع", "ADD POSITION")}</span>
                      </button>
                    </div>
                  </div>

                  {/* Sector Switcher Pills */}
                  {(draft.legs || []).length > 0 && (
                    <div className="flex items-center gap-1 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setModalCrewSectorIdx(-1)}
                        className={`px-2 py-1 rounded-md text-[10.5px] font-mono font-bold border transition cursor-pointer ${
                          modalCrewSectorIdx === -1 ? "text-white border-transparent" : ""
                        }`}
                        style={
                          modalCrewSectorIdx === -1
                            ? { background: "var(--brand-gradient)" }
                            : {
                                backgroundColor: "var(--bg-app)",
                                borderColor: "var(--border-default)",
                                color: "var(--text-primary)",
                              }
                        }
                      >
                        S1: {draft.dep || "---"}→{draft.arr || "---"} ({safeArray(draft.crewSlots).filter((s) => s.crewId).length})
                      </button>
                      {(draft.legs || []).map((leg, li) => (
                        <button
                          key={li}
                          type="button"
                          onClick={() => setModalCrewSectorIdx(li)}
                          className={`px-2 py-1 rounded-md text-[10.5px] font-mono font-bold border transition cursor-pointer ${
                            modalCrewSectorIdx === li ? "text-white border-transparent" : ""
                          }`}
                          style={
                            modalCrewSectorIdx === li
                              ? { background: "var(--brand-gradient)" }
                              : {
                                  backgroundColor: "var(--bg-app)",
                                  borderColor: "var(--border-default)",
                                  color: "var(--text-primary)",
                                }
                          }
                        >
                          S{li + 2}: {leg.dep || "---"}→{leg.arr || "---"} ({safeArray(leg.crewSlots).filter((s) => s.crewId).length})
                        </button>
                      ))}
                    </div>
                  )}

                  {(() => {
                    const activeInFleet =
                      !modalActiveAcft ||
                      fleet.some(
                        (a) =>
                          String(a?.reg || "").trim().toUpperCase() ===
                          String(modalActiveAcft || "").trim().toUpperCase()
                      );
                    return (
                      <>
                        {modalActiveAcft && activeInFleet && !aircraftHasCrewAssigned && (
                          <div className="p-2 rounded-md text-[11px] flex items-center gap-1.5 bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300">
                            <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {lbl(
                                `لا يوجد طاقم معين على الطائرة ${modalActiveAcft}`,
                                `No crew qualified on aircraft ${modalActiveAcft}`
                              )}
                            </span>
                          </div>
                        )}
                        {modalActiveAcft && !activeInFleet && (
                          <div className="p-2 rounded-md text-[10.5px] flex items-center gap-1.5 bg-sky-500/10 border border-sky-500/30 text-sky-700 dark:text-sky-300">
                            <Plane className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {lbl(
                                `طائرة مكتوبة يدوياً (${modalActiveAcft}) — جميع الطاقم النشط متاح للتعيين`,
                                `Custom aircraft (${modalActiveAcft}) — all active crew available`
                              )}
                            </span>
                          </div>
                        )}
                      </>
                    );
                  })()}

                  <div className="space-y-1.5">
                    {activeModalCrewSlots.length === 0 ? (
                      <div
                        className="p-3 rounded-md border border-dashed text-center text-[11px]"
                        style={{ borderColor: "var(--border-default)", color: "var(--text-muted)" }}
                      >
                        {lbl(
                          "لم يتم تعيين طاقم لهذا السكتر بعد — اضغط (إضافة موقع)",
                          "No crew assigned to this sector yet"
                        )}
                      </div>
                    ) : (
                      activeModalCrewSlots.map((slot, i) => {
                        const usedPositions = activeModalCrewSlots
                          .filter((_, idx) => idx !== i)
                          .map((s) => s.position)
                          .filter(Boolean);
                        const allowedRoles = getAllowedRoles(slot.position);
                        const activeAcftInFleet =
                          !modalActiveAcft ||
                          fleet.some(
                            (a) =>
                              String(a?.reg || "").trim().toUpperCase() ===
                              String(modalActiveAcft || "").trim().toUpperCase()
                          );
                        const availableCrew = crew.filter((c) => {
                          if (String(c.status || "active").toLowerCase() !== "active") return false;
                          if (modalActiveAcft && activeAcftInFleet && !isCrewQualifiedForAircraft(c, modalActiveAcft)) return false;
                          if (allowedRoles.length > 0) {
                            const memberRoles = getMemberAllRoles(c);
                            if (!memberRoles.some((r) => allowedRoles.includes(r))) return false;
                          }
                          const assignedInOtherSlot = activeModalCrewSlots.some(
                            (s, idx) => idx !== i && String(s.crewId) === String(c.id)
                          );
                          if (assignedInOtherSlot) return false;
                          return true;
                        });

                        const availablePositions = POSITION_OPTIONS.filter(
                          (p) => !usedPositions.includes(p.key) || p.key === slot.position
                        );

                        return (
                          <div
                            key={i}
                            className="flex items-center gap-1 p-1.5 rounded-md border"
                            style={{
                              backgroundColor: "var(--bg-app)",
                              borderColor: "var(--border-default)",
                            }}
                          >
                            <div className="flex flex-col shrink-0">
                              <button
                                type="button"
                                onClick={() => moveSlot(i, -1)}
                                disabled={i === 0}
                                className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-25 text-slate-500 cursor-pointer"
                                title={lbl("تحريك للأعلى", "Move Up")}
                              >
                                <ArrowUp className="w-2.5 h-2.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => moveSlot(i, 1)}
                                disabled={i === activeModalCrewSlots.length - 1}
                                className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-25 text-slate-500 cursor-pointer"
                                title={lbl("تحريك للأسفل", "Move Down")}
                              >
                                <ArrowDown className="w-2.5 h-2.5" />
                              </button>
                            </div>

                            <div className="w-20 shrink-0">
                              <Select
                                value={slot.position || ""}
                                onChange={(e) => updateSlot(i, { position: e.target.value })}
                                className="h-7 py-0 px-1 text-[11px] font-bold"
                              >
                                {availablePositions.map((p) => (
                                  <option key={p.key} value={p.key}>
                                    {p.short || p.key}
                                  </option>
                                ))}
                              </Select>
                            </div>

                            <div className="flex-1 min-w-0">
                              <Select
                                value={String(slot.crewId || "")}
                                onChange={(e) => updateSlot(i, { crewId: String(e.target.value) })}
                                className="h-7 py-0 px-1.5 text-[11px] font-mono"
                              >
                                <option value="">{lbl("— اختر الطاقم —", "— SELECT CREW —")}</option>
                                {availableCrew.map((c) => {
                                  const emp = c.empNo ? `[${c.empNo}] ` : "";
                                  return (
                                    <option key={c.id} value={String(c.id)}>
                                      {emp}{c.fullName}
                                    </option>
                                  );
                                })}
                              </Select>
                            </div>

                            <button
                              type="button"
                              onClick={() => removeSlot(i)}
                              className="p-1 rounded text-rose-500 hover:bg-rose-500/10 transition cursor-pointer shrink-0"
                              title={lbl("حذف", "Remove")}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Quick Multi-Sector Crew Overview */}
                  <div
                    className="pt-2 border-t space-y-1 text-[10.5px]"
                    style={{ borderColor: "var(--border-default)" }}
                  >
                    <div className="font-bold uppercase" style={{ color: "var(--text-muted)" }}>
                      {lbl("ملخص الطاقم حسب القطاعات", "All Sectors Crew Summary")}
                    </div>
                    {[
                      { label: "S1", dep: draft.dep, arr: draft.arr, slots: safeArray(draft.crewSlots), idx: -1 },
                      ...(draft.legs || []).map((l, li) => ({
                        label: `S${li + 2}`,
                        dep: l.dep,
                        arr: l.arr,
                        slots: safeArray(l.crewSlots),
                        idx: li,
                      })),
                    ].map((sec) => {
                      const assigned = sec.slots.filter((s) => s.crewId);
                      return (
                        <button
                          key={sec.label}
                          type="button"
                          onClick={() => setModalCrewSectorIdx(sec.idx)}
                          className="w-full flex items-center justify-between gap-2 px-2 py-1 rounded border text-start transition hover:border-sky-500 cursor-pointer"
                          style={{
                            backgroundColor:
                              modalCrewSectorIdx === sec.idx ? "rgba(14, 165, 233, 0.08)" : "var(--bg-app)",
                            borderColor:
                              modalCrewSectorIdx === sec.idx ? "var(--brand-primary)" : "var(--border-default)",
                          }}
                        >
                          <span className="font-mono font-bold truncate">
                            {sec.label}: {sec.dep || "---"}→{sec.arr || "---"}
                          </span>
                          <span className="font-mono tabular-nums shrink-0" style={{ color: "var(--text-muted)" }}>
                            {assigned.length > 0
                              ? assigned.map((s) => s.position).join(", ")
                              : lbl("بدون طاقم", "No crew")}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : (
                <div
                  className="p-4 rounded-lg border text-center text-xs"
                  style={{ borderColor: "var(--border-default)", color: "var(--text-muted)" }}
                >
                  {lbl("لا تملك صلاحية تعيين الطاقم", "Crew assignment requires permission")}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ═══ MODERN AUTO-HIDE BOTTOM FLOATING DOCK FOR QUICK NEW FLIGHT ═══ */}
      {canCreate && (
        <div
          className="fixed bottom-0 end-6 z-40 select-none print:hidden pointer-events-auto flex flex-col items-end"
          onMouseEnter={() => setQuickDockOpen(true)}
          onMouseLeave={() => setQuickDockOpen(false)}
        >
          {!quickDockOpen ? (
            <button
              type="button"
              onClick={() => setQuickDockOpen(true)}
              className="group flex items-center gap-2 px-4 py-1.5 rounded-t-2xl border border-b-0 border-sky-500/35 bg-slate-900/80 hover:bg-slate-900/95 text-slate-100 backdrop-blur-md shadow-[0_-6px_24px_rgba(14,165,233,0.16)] transition-all duration-300 translate-y-1 hover:translate-y-0 cursor-pointer"
              title={lbl("كويك نيو فلايت", "Quick New Flight")}
            >
              <span className="w-5 h-1 rounded-full bg-sky-400/80 group-hover:bg-sky-300 transition-colors" />
              <span className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wide">
                <Zap className="w-3 h-3 text-sky-400" />
                <span>{lbl("كويك نيو فلايت", "Quick New Flight")}</span>
              </span>
              <ChevronUp className="w-3 h-3 text-slate-400 group-hover:text-sky-300 group-hover:-translate-y-0.5 transition-all" />
            </button>
          ) : (
            <div className="mb-3 flex items-center gap-1.5 p-1.5 rounded-2xl bg-slate-900/95 border border-sky-500/35 shadow-[0_12px_36px_rgba(2,6,23,0.4)] backdrop-blur-xl animate-in fade-in slide-in-from-bottom-2 duration-200 ring-1 ring-white/10">
              <button
                type="button"
                onClick={() => {
                  setQuickDockOpen(false);
                  openSimpleFlight(false);
                }}
                className="h-8 px-4 rounded-xl flex items-center gap-1.5 text-xs font-extrabold text-white bg-gradient-to-r from-sky-600 to-sky-500 hover:from-sky-500 hover:to-sky-400 shadow-md transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
                title={lbl("كويك نيو فلايت", "Quick New Flight")}
              >
                <Plus className="w-3.5 h-3.5 text-sky-100" />
                <span>{lbl("كويك نيو فلايت", "Quick New Flight")}</span>
              </button>

              <button
                type="button"
                onClick={() => setQuickDockOpen(false)}
                className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
                title={lbl("إخفاء", "Hide")}
              >
                <ChevronDown className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default ScheduleBoard;
