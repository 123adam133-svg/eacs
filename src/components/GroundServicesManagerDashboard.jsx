import React, { useMemo, useState, useEffect, useRef, useCallback } from "react";
import {
  Search,
  Download,
  Printer,
  Eye,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  RefreshCw,
  FileSpreadsheet,
  Users,
  Layers,
  Plus,
  Trash2,
  Edit3,
  X,
  Save,
  BarChart3,
  Clock,
  Fuel,
  Bell,
  Play,
  Pause,
  Plane,
  Lock,
  CheckCircle2,
  FileCheck2,
  ArrowLeftRight,
  Navigation,
  ArrowLeft,
  ArrowRight,
  History,
} from "lucide-react";
import { safeArray, todayISO } from "../utils/helpers";
import { printHTMLContent, showToast } from "../utils/dialog";
import { flightsAPI, groundServicesLogAPI } from "../api";
import {
  GROUND_SERVICE_DEFS,
  getMergedGroundServiceDefs,
  normalizeServiceRounds,
  summarizeServiceFromRounds,
  isFlightHandlingCompleted,
  printGroundHandlingSheet,
  downloadGroundHandlingSheetHtml,
} from "../utils/groundHandlingSheet";
import { biText, normalizeLangMode } from "../utils/langMode";
import { appendUpdateHistory, normalizeUpdateHistory } from "../utils/updateHistory";
import UpdateHistoryModal from "./UpdateHistoryModal";
import Handling3DSimulationViewer from "./Handling3DSimulationViewer";

const shiftDateIso = (iso, days) => {
  const base = iso && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso : todayISO();
  const d = new Date(base + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

const monthStartIso = (iso) => {
  const base = iso && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso : todayISO();
  return `${base.slice(0, 7)}-01`;
};

const nowUtcHM = () => new Date().toISOString().slice(11, 16);

const normalizeHMInput = (val) => {
  const clean = String(val || "").replace(/[^\d:]/g, "").trim();
  if (/^\d{4}$/.test(clean)) return `${clean.slice(0, 2)}:${clean.slice(2, 4)}`;
  return clean.slice(0, 5);
};

const hmToMinutes = (hm) => {
  const s = String(hm || "").trim();
  const m = s.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
};

const diffMinutesWrap = (fromHM, toHM) => {
  const a = hmToMinutes(fromHM);
  const b = hmToMinutes(toHM);
  if (a === null || b === null) return null;
  let d = b - a;
  if (d < -720) d += 1440;
  if (d < 0) return null;
  return d;
};

const escapeHtml = (val) =>
  String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const csvCell = (val) => {
  const s = String(val ?? "");
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
};

function hasGroundServicesActivity(flight, defs = GROUND_SERVICE_DEFS) {
  const gs = flight?.groundServices;
  if (!gs || typeof gs !== "object") return false;
  if (
    String(gs.supervisorName || "").trim() ||
    String(gs.notes || "").trim() ||
    String(gs.ata || "").trim() ||
    String(gs.atd || "").trim() ||
    String(gs.paxIn || "").trim() ||
    String(gs.paxOut || "").trim() ||
    gs.operations?.ARR?.pax ||
    gs.operations?.DEP?.pax ||
    gs.movement?.doorClose ||
    gs.movement?.chocksOff ||
    gs.movement?.airborne ||
    gs.movement?.pushBack ||
    gs.movement?.taxi ||
    gs.operations?.ARR?.notes ||
    gs.operations?.DEP?.notes ||
    gs.savedAt ||
    (Array.isArray(gs.handoverLog) && gs.handoverLog.length > 0)
  ) {
    return true;
  }
  const f = gs.fueling || {};
  if (f.requestTime || f.startTime || f.endTime || f.quantity) return true;
  if (normalizeServiceRounds(f).some((r) => r.requestTime || r.startTime || r.endTime)) {
    return true;
  }
  const svcs = gs.services || {};
  for (const def of defs) {
    const s = svcs[def.key] || {};
    if (s.status && s.status !== "IDLE") return true;
    if (normalizeServiceRounds(s).some((r) => r.requestTime || r.startTime || r.endTime)) {
      return true;
    }
  }
  return false;
}

function normalizeRecord(flight, defs = GROUND_SERVICE_DEFS) {
  const gs = flight.groundServices || {};
  const svcs = gs.services || {};
  const fuel = gs.fueling || {};
  const fuelRounds = normalizeServiceRounds(fuel);
  const handoverLog = Array.isArray(gs.handoverLog) ? gs.handoverLog : [];
  const flightDate = String(
    flight.std || flight.sta || gs.claimedAt || gs.updatedAt || ""
  ).slice(0, 10);
  const station = String(
    gs.station ||
      (gs.operationType === "DEP" ? flight.dep : flight.arr) ||
      flight.arr ||
      flight.dep ||
      "—"
  ).toUpperCase();

  let doneCount = 0;
  let activeCount = 0;
  let requestedCount = 0;
  let loggedServicesCount = 0;
  let totalRoundsCount = 0;
  const respDurations = [];
  const execDurations = [];
  const contributors = new Set();

  const primaryUser = String(
    gs.supervisorName || gs.updatedBy || handoverLog[0]?.to || "غير محدد"
  ).trim();
  if (primaryUser) contributors.add(primaryUser);
  for (const h of handoverLog) {
    if (h?.from) contributors.add(String(h.from).trim());
    if (h?.to) contributors.add(String(h.to).trim());
  }

  for (const def of defs) {
    const s = svcs[def.key] || {};
    if (s.updatedBy) contributors.add(String(s.updatedBy).trim());
    const rounds = normalizeServiceRounds(s);
    const filledRounds = rounds.filter(
      (r) => r.requestTime || r.startTime || r.endTime
    );
    totalRoundsCount += filledRounds.length;
    if (filledRounds.length > 0 || (s.status && s.status !== "IDLE")) {
      loggedServicesCount += 1;
    }
    const summary = summarizeServiceFromRounds(rounds, s.status);
    if (summary.status === "COMPLETED") doneCount += 1;
    else if (summary.status === "IN_PROGRESS") activeCount += 1;
    else if (summary.status === "REQUESTED") requestedCount += 1;

    for (const r of rounds) {
      if (r.updatedBy) contributors.add(String(r.updatedBy).trim());
      const r2s = diffMinutesWrap(r.requestTime, r.startTime);
      if (r2s !== null) respDurations.push(r2s);
      const s2e = diffMinutesWrap(r.startTime, r.endTime);
      if (s2e !== null) execDurations.push(s2e);
    }
  }

  if (fuel.updatedBy) contributors.add(String(fuel.updatedBy).trim());
  const hasFueling =
    Boolean(fuel.quantity) ||
    fuelRounds.some((r) => r.requestTime || r.startTime || r.endTime);
  for (const r of fuelRounds) {
    const r2s = diffMinutesWrap(r.requestTime, r.startTime);
    if (r2s !== null) respDurations.push(r2s);
    const s2e = diffMinutesWrap(r.startTime, r.endTime);
    if (s2e !== null) execDurations.push(s2e);
  }

  const handoverCount = handoverLog.filter((h) => h?.type === "HANDOVER").length;
  const lastHandover = handoverLog.find((h) => h?.type === "HANDOVER") || null;
  const sheetStatus = gs.sheetStatus
    ? String(gs.sheetStatus).toUpperCase()
    : lastHandover
    ? "HANDED_OVER"
    : gs.savedAt
    ? "SAVED"
    : doneCount === defs.length && defs.length > 0
    ? "SAVED"
    : "IN_PROGRESS";

  const combinedNotesText = [
    gs.operations?.ARR?.notes ? `ARR: ${gs.operations.ARR.notes}` : "",
    gs.operations?.DEP?.notes ? `DEP: ${gs.operations.DEP.notes}` : "",
    String(gs.notes || "").trim(),
  ]
    .filter((s, idx, arr) => s && arr.indexOf(s) === idx)
    .join(" | ");

  const lastActivityAt =
    gs.updatedAt || gs.claimedAt || handoverLog[0]?.at || flight.std || "";

  return {
    flight,
    id: flight.id,
    flightNo: String(flight.flightNo || "FLT"),
    reg: String(flight.acft || "—").toUpperCase(),
    dep: String(flight.dep || "—").toUpperCase(),
    arr: String(flight.arr || "—").toUpperCase(),
    operationType: gs.operationType || (flight.sta ? "ARR" : "DEP"),
    date: flightDate,
    station,
    userName: primaryUser || "غير محدد",
    contributors: Array.from(contributors).filter(Boolean),
    claimedAt: gs.claimedAt || "",
    updatedAt: gs.updatedAt || "",
    savedAt: gs.savedAt || "",
    sheetStatus,
    lastHandover,
    lastActivityAt,
    ata: gs.ata || gs.operations?.ARR?.ata || "",
    atd: gs.atd || gs.movement?.airborne || gs.movement?.chocksOff || gs.operations?.DEP?.atd || "",
    paxIn: String(gs.operations?.ARR?.pax ?? gs.paxIn ?? "").trim(),
    paxOut: String(gs.operations?.DEP?.pax ?? gs.paxOut ?? "").trim(),
    movement: gs.movement || {},
    depSaved: Boolean(gs.operations?.DEP?.savedAt || gs.sheetStatus === "DEP_SAVED" || gs.sheetStatus === "SAVED"),
    arrSaved: Boolean(gs.operations?.ARR?.savedAt || gs.operations?.ARR?.ata),
    events: Array.isArray(gs.events) ? gs.events : [],
    notes: combinedNotesText,
    services: svcs,
    fueling: fuel,
    hasFueling,
    doneCount,
    totalDefs: defs.length,
    totalRoundsCount,
    activeCount,
    requestedCount,
    loggedServicesCount,
    handoverCount,
    isCompleted: isFlightHandlingCompleted(flight, defs),
    avgRespMin:
      respDurations.length > 0
        ? Math.round(respDurations.reduce((a, b) => a + b, 0) / respDurations.length)
        : null,
    avgExecMin:
      execDurations.length > 0
        ? Math.round(execDurations.reduce((a, b) => a + b, 0) / execDurations.length)
        : null,
  };
}

export function GroundServicesManagerDashboard({
  flights = [],
  setFlights,
  fleet = [],
  settings = {},
  setSettings,
  users = [],
  currentSupervisor = "Manager",
  canManage = false,
  reloadFlights,
  gsLang = "ar",
  onPreviewFlight,
  onOpenFlightInHandling,
  onSwitchToHandling,
  THEME,
}) {
  const normalizedGsLang = normalizeLangMode(gsLang);
  const lbl = (ar, en) => biText(normalizedGsLang, ar, en);
  const serviceDefs = useMemo(
    () => getMergedGroundServiceDefs(settings),
    [settings]
  );

  const [dashboardTab, setDashboardTab] = useState("FOLLOWUP"); // FOLLOWUP | REPORTS
  const activeTab = canManage ? dashboardTab : "FOLLOWUP";
  const [followupSearch, setFollowupSearch] = useState("");
  const [followupDate, setFollowupDate] = useState("");
  const [followupStatusFilter, setFollowupStatusFilter] = useState("ALL"); // ALL | IN_PROGRESS | NOT_STARTED
  const [followupFlightId, setFollowupFlightId] = useState("");
  const [showSim3d, setShowSim3d] = useState(true);
  const [historyTarget, setHistoryTarget] = useState(null);

  const [datePreset, setDatePreset] = useState("ALL");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [selectedUser, setSelectedUser] = useState("ALL");
  const [selectedStation, setSelectedStation] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [viewMode, setViewMode] = useState("BY_USER");
  const [expandedUsers, setExpandedUsers] = useState({});

  // Manager Add/Edit Flight Service Timings Modal
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorFlightId, setEditorFlightId] = useState("");
  const [editorDate, setEditorDate] = useState(() => todayISO());
  const [editorSupervisor, setEditorSupervisor] = useState(currentSupervisor);
  const [editorAta, setEditorAta] = useState("");
  const [editorAtd, setEditorAtd] = useState("");
  const [editorNotes, setEditorNotes] = useState("");
  const [editorFuelRounds, setEditorFuelRounds] = useState([]);
  const [editorFuelQty, setEditorFuelQty] = useState("");
  const [editorSvcs, setEditorSvcs] = useState({});
  const [editorSaving, setEditorSaving] = useState(false);
  const [eventFilter, setEventFilter] = useState("ALL"); // ALL | service | fueling | movement | save
  const [autoSync, setAutoSync] = useState(true);
  const [isSyncingFeed, setIsSyncingFeed] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState("");
  const [liveUpdateNotice, setLiveUpdateNotice] = useState("");
  const inFlightSyncRef = useRef(false);
  const lastDigestRef = useRef("");

  const applyRecordsMap = useCallback(
    (recordsMap, announceChanges = false) => {
      if (!recordsMap || typeof recordsMap !== "object") return;
      const digest = Object.entries(recordsMap)
        .map(([k, v]) => `${k}:${v?.updatedAt || v?.savedAt || ""}`)
        .sort()
        .join("|");
      const changed = Boolean(lastDigestRef.current && digest && digest !== lastDigestRef.current);
      if (digest) lastDigestRef.current = digest;

      if (typeof setFlights === "function" && Object.keys(recordsMap).length > 0) {
        setFlights((prev = []) =>
          groundServicesLogAPI.mergeIntoFlights(prev, recordsMap)
        );
      }
      setLastSyncedAt(new Date().toISOString().slice(11, 16) + "Z");
      if (announceChanges && changed) {
        setLiveUpdateNotice(new Date().toISOString().slice(11, 19) + "Z");
      }
    },
    [setFlights]
  );

  const syncFromGoogleSheets = useCallback(
    async (silent = true) => {
      if (inFlightSyncRef.current) return;
      inFlightSyncRef.current = true;
      setIsSyncingFeed(true);
      try {
        const recordsMap = await groundServicesLogAPI.getAll({ force: true });
        applyRecordsMap(recordsMap, silent);
        if (!silent) {
          showToast(
            biText(
              normalizedGsLang,
              "تم تحديث آخر بيانات الخدمات من قوقل شيت",
              "Synced latest service updates from Google Sheets"
            ),
            "success"
          );
        }
      } catch {
        if (!silent) {
          showToast(
            biText(normalizedGsLang, "تعذر تحديث البيانات حالياً", "Could not refresh updates"),
            "warning"
          );
        }
      } finally {
        inFlightSyncRef.current = false;
        setIsSyncingFeed(false);
      }
    },
    [applyRecordsMap, normalizedGsLang]
  );

  // Hydrate immediately + always-on live auto-sync every 6s when tab is visible
  useEffect(() => {
    syncFromGoogleSheets(true);
  }, [syncFromGoogleSheets]);

  useEffect(() => {
    if (!autoSync) return undefined;
    const poll = () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      syncFromGoogleSheets(true);
    };
    const id = setInterval(poll, 6000);
    const onFocusOrVisible = () => {
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        syncFromGoogleSheets(true);
      }
    };
    const onSheetCacheUpdated = (ev) => {
      if (ev?.detail?.sheetName === "GroundServicesLog") {
        try {
          const raw = window.localStorage.getItem("aeroops.sheetCache.GroundServicesLog");
          if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === "object") applyRecordsMap(parsed, true);
          }
        } catch {
          // ignore
        }
      }
    };
    const onStorage = (ev) => {
      if (ev?.key === "aeroops.sheetCache.GroundServicesLog" && ev.newValue) {
        try {
          const parsed = JSON.parse(ev.newValue);
          if (parsed && typeof parsed === "object") applyRecordsMap(parsed, true);
        } catch {
          // ignore
        }
      }
    };
    window.addEventListener("focus", onFocusOrVisible);
    document.addEventListener("visibilitychange", onFocusOrVisible);
    window.addEventListener("aeroops:sheetCacheUpdated", onSheetCacheUpdated);
    window.addEventListener("storage", onStorage);
    return () => {
      clearInterval(id);
      window.removeEventListener("focus", onFocusOrVisible);
      document.removeEventListener("visibilitychange", onFocusOrVisible);
      window.removeEventListener("aeroops:sheetCacheUpdated", onSheetCacheUpdated);
      window.removeEventListener("storage", onStorage);
    };
  }, [autoSync, syncFromGoogleSheets, applyRecordsMap]);

  // All non-cancelled flights normalized (used for Follow-up Flight Selector)
  const allFollowupRecords = useMemo(() => {
    return safeArray(flights)
      .filter((f) => f && f.status !== "CANCELLED" && !f?.actual?.cancelled)
      .map((f) => {
        const hasActivity = hasGroundServicesActivity(f, serviceDefs);
        const rec = normalizeRecord(f, serviceDefs);
        return {
          ...rec,
          hasActivity,
          followupStatus: rec.isCompleted
            ? "COMPLETED"
            : hasActivity
            ? "IN_PROGRESS"
            : "NOT_STARTED",
        };
      })
      .sort((a, b) => {
        const cmpDate = String(b.date || "").localeCompare(String(a.date || ""));
        if (cmpDate !== 0) return cmpDate;
        return String(b.lastActivityAt || b.flight?.std || "").localeCompare(
          String(a.lastActivityAt || a.flight?.std || "")
        );
      });
  }, [flights, serviceDefs]);

  const allRecords = useMemo(
    () => allFollowupRecords.filter((r) => r.hasActivity),
    [allFollowupRecords]
  );

  // Strict completion gate: Services Reports ONLY include completed flights
  const completedRecords = useMemo(
    () => allRecords.filter((r) => r.isCompleted),
    [allRecords]
  );

  // Live / active (non-completed) flights only for the Live Handling view
  const liveFollowupRecords = useMemo(
    () => allFollowupRecords.filter((r) => !r.isCompleted),
    [allFollowupRecords]
  );

  const filteredFollowupRecords = useMemo(() => {
    const q = followupSearch.trim().toLowerCase();
    return liveFollowupRecords.filter((r) => {
      if (followupDate && r.date !== followupDate) return false;
      if (followupStatusFilter !== "ALL" && r.followupStatus !== followupStatusFilter) {
        return false;
      }
      if (q) {
        const hay = [
          r.flightNo,
          r.reg,
          r.dep,
          r.arr,
          r.station,
          r.userName,
          r.date,
          r.notes,
          ...r.contributors,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [liveFollowupRecords, followupDate, followupStatusFilter, followupSearch]);

  const followupCounts = useMemo(() => {
    let active = 0;
    let pending = 0;
    for (const r of liveFollowupRecords) {
      if (followupDate && r.date !== followupDate) continue;
      if (r.followupStatus === "IN_PROGRESS") active += 1;
      else pending += 1;
    }
    return {
      total: active + pending,
      active,
      pending,
    };
  }, [liveFollowupRecords, followupDate]);

  const selectedFollowupRecord = useMemo(() => {
    if (!followupFlightId) return null;
    const match = allFollowupRecords.find((r) => String(r.id) === String(followupFlightId)) || null;
    if (!match) return null;
    // Standard users strictly see live (non-completed) flights only
    if (!canManage && match.isCompleted) return null;
    return match;
  }, [allFollowupRecords, followupFlightId, canManage]);

  const applyPreset = (preset) => {
    setDatePreset(preset);
    const today = todayISO();
    if (preset === "TODAY") {
      setDateFrom(today);
      setDateTo(today);
    } else if (preset === "7D") {
      setDateFrom(shiftDateIso(today, -6));
      setDateTo(today);
    } else if (preset === "MONTH") {
      setDateFrom(monthStartIso(today));
      setDateTo(today);
    } else if (preset === "ALL") {
      setDateFrom("");
      setDateTo("");
    }
  };

  const userOptions = useMemo(() => {
    const s = new Set();
    for (const r of completedRecords) s.add(r.userName);
    return Array.from(s).sort((a, b) => a.localeCompare(b, "ar"));
  }, [completedRecords]);

  const stationOptions = useMemo(() => {
    const s = new Set();
    for (const r of completedRecords) {
      if (r.station && r.station !== "—") s.add(r.station);
    }
    return Array.from(s).sort();
  }, [completedRecords]);

  const baseFilteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return completedRecords.filter((r) => {
      if (dateFrom && r.date && r.date < dateFrom) return false;
      if (dateTo && r.date && r.date > dateTo) return false;
      if (selectedStation !== "ALL" && r.station !== selectedStation) return false;
      if (q) {
        const hay = [
          r.flightNo,
          r.reg,
          r.dep,
          r.arr,
          r.station,
          r.userName,
          r.notes,
          ...r.contributors,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [completedRecords, dateFrom, dateTo, selectedStation, searchQuery]);

  // Helpful hint count when searching inside Reports for a flight that is NOT completed yet
  const incompleteMatchesInReportSearch = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return 0;
    return allFollowupRecords.filter((r) => {
      if (r.isCompleted) return false;
      const hay = [
        r.flightNo,
        r.reg,
        r.dep,
        r.arr,
        r.station,
        r.userName,
        r.date,
        ...r.contributors,
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    }).length;
  }, [allFollowupRecords, searchQuery]);

  const filteredRecords = useMemo(() => {
    if (selectedUser === "ALL") return baseFilteredRecords;
    return baseFilteredRecords.filter((r) => r.userName === selectedUser);
  }, [baseFilteredRecords, selectedUser]);

  const userStats = useMemo(() => {
    const map = new Map();
    for (const r of baseFilteredRecords) {
      if (!map.has(r.userName)) {
        map.set(r.userName, {
          name: r.userName,
          flightsCount: 0,
          fullCompleteFlights: 0,
          doneServices: 0,
          totalRounds: 0,
          fuelingCount: 0,
          handoverCount: 0,
          respVals: [],
          lastDate: "",
          records: [],
        });
      }
      const entry = map.get(r.userName);
      entry.flightsCount += 1;
      if (r.doneCount === serviceDefs.length && serviceDefs.length > 0) {
        entry.fullCompleteFlights += 1;
      }
      entry.doneServices += r.doneCount;
      entry.totalRounds += r.totalRoundsCount;
      if (r.hasFueling) entry.fuelingCount += 1;
      entry.handoverCount += r.handoverCount;
      if (r.avgRespMin !== null) entry.respVals.push(r.avgRespMin);
      if (r.date > entry.lastDate) entry.lastDate = r.date;
      entry.records.push(r);
    }

    return Array.from(map.values())
      .map((u) => ({
        ...u,
        avgRespMin:
          u.respVals.length > 0
            ? Math.round(u.respVals.reduce((a, b) => a + b, 0) / u.respVals.length)
            : null,
        completionPct:
          u.flightsCount > 0 && serviceDefs.length > 0
            ? Math.round(
                (u.doneServices / (u.flightsCount * serviceDefs.length)) * 100
              )
            : 0,
      }))
      .sort((a, b) => {
        if (b.flightsCount !== a.flightsCount) return b.flightsCount - a.flightsCount;
        return b.doneServices - a.doneServices;
      });
  }, [baseFilteredRecords, serviceDefs.length]);

  const visibleUserGroups = useMemo(() => {
    if (selectedUser === "ALL") return userStats;
    return userStats.filter((u) => u.name === selectedUser);
  }, [userStats, selectedUser]);

  const serviceStats = useMemo(() => {
    const items = serviceDefs.map((def) => {
      let logged = 0;
      let done = 0;
      let roundsTotal = 0;
      const r2sList = [];
      const s2eList = [];
      for (const r of filteredRecords) {
        const s = r.services[def.key] || {};
        const rounds = normalizeServiceRounds(s);
        const filled = rounds.filter(
          (rd) => rd.requestTime || rd.startTime || rd.endTime
        );
        if (filled.length > 0 || (s.status && s.status !== "IDLE")) logged += 1;
        roundsTotal += filled.length;
        if (summarizeServiceFromRounds(rounds, s.status).status === "COMPLETED") {
          done += 1;
        }
        for (const rd of rounds) {
          const r2s = diffMinutesWrap(rd.requestTime, rd.startTime);
          if (r2s !== null) r2sList.push(r2s);
          const s2e = diffMinutesWrap(rd.startTime, rd.endTime);
          if (s2e !== null) s2eList.push(s2e);
        }
      }
      return {
        key: def.key,
        ar: def.ar,
        en: def.en,
        logged,
        done,
        roundsTotal,
        avgR2S:
          r2sList.length > 0
            ? Math.round(r2sList.reduce((a, b) => a + b, 0) / r2sList.length)
            : null,
        avgS2E:
          s2eList.length > 0
            ? Math.round(s2eList.reduce((a, b) => a + b, 0) / s2eList.length)
            : null,
      };
    });

    let fLogged = 0;
    let fDone = 0;
    let fRoundsTotal = 0;
    const fR2S = [];
    const fS2E = [];
    for (const r of filteredRecords) {
      const f = r.fueling || {};
      const fRounds = normalizeServiceRounds(f);
      const filled = fRounds.filter(
        (rd) => rd.requestTime || rd.startTime || rd.endTime
      );
      if (r.hasFueling) fLogged += 1;
      fRoundsTotal += filled.length;
      if (summarizeServiceFromRounds(fRounds, f.status).status === "COMPLETED") {
        fDone += 1;
      }
      for (const rd of fRounds) {
        const r2s = diffMinutesWrap(rd.requestTime, rd.startTime);
        if (r2s !== null) fR2S.push(r2s);
        const s2e = diffMinutesWrap(rd.startTime, rd.endTime);
        if (s2e !== null) fS2E.push(s2e);
      }
    }
    items.push({
      key: "fueling",
      ar: "تعبئة الوقود",
      en: "FUELING",
      logged: fLogged,
      done: fDone,
      roundsTotal: fRoundsTotal,
      avgR2S:
        fR2S.length > 0
          ? Math.round(fR2S.reduce((a, b) => a + b, 0) / fR2S.length)
          : null,
      avgS2E:
        fS2E.length > 0
          ? Math.round(fS2E.reduce((a, b) => a + b, 0) / fS2E.length)
          : null,
    });
    return items;
  }, [filteredRecords, serviceDefs]);

  const kpis = useMemo(() => {
    const totalFlights = filteredRecords.length;
    const fullDone = filteredRecords.filter(
      (r) => r.doneCount === serviceDefs.length && serviceDefs.length > 0
    ).length;
    const activeSupervisors = new Set(filteredRecords.map((r) => r.userName)).size;
    const doneServices = filteredRecords.reduce((acc, r) => acc + r.doneCount, 0);
    const totalSlots = totalFlights * serviceDefs.length;
    const totalRounds = filteredRecords.reduce(
      (acc, r) => acc + r.totalRoundsCount,
      0
    );
    const handovers = filteredRecords.reduce((acc, r) => acc + r.handoverCount, 0);
    const fuelingCount = filteredRecords.filter((r) => r.hasFueling).length;
    const respList = filteredRecords
      .map((r) => r.avgRespMin)
      .filter((v) => v !== null);
    const avgResp =
      respList.length > 0
        ? Math.round(respList.reduce((a, b) => a + b, 0) / respList.length)
        : null;
    return {
      totalFlights,
      fullDone,
      activeSupervisors,
      doneServices,
      totalSlots,
      totalRounds,
      handovers,
      fuelingCount,
      avgResp,
    };
  }, [filteredRecords, serviceDefs.length]);

  const maxUserFlights = Math.max(1, ...userStats.map((u) => u.flightsCount));
  const maxServiceLogged = Math.max(
    1,
    filteredRecords.length,
    ...serviceStats.map((s) => s.logged)
  );

  // Live notifications / events stream across all active handling records
  // Also synthesizes entries from saved services/fueling/movement/handovers so older records appear too
  const liveEvents = useMemo(() => {
    const out = [];
    for (const r of allRecords) {
      const explicit = Array.isArray(r.events) ? r.events : [];
      if (explicit.length > 0) {
        for (const ev of explicit) {
          out.push({
            ...ev,
            flight: r.flight,
            flightNo: r.flightNo,
            reg: r.reg,
            userName: ev.by || r.userName,
          });
        }
      } else {
        // Synthesize latest service updates from existing flight data
        if (r.savedAt) {
          out.push({
            id: `syn_save_${r.id}`,
            action: "save",
            flight: r.flight,
            flightNo: r.flightNo,
            reg: r.reg,
            userName: r.userName,
            textAr: `تم حفظ بطاقة المناولة (${r.doneCount}/${r.totalDefs}) — ${r.userName}`,
            textEn: `Handling sheet saved (${r.doneCount}/${r.totalDefs}) — ${r.userName}`,
            at: r.savedAt,
          });
        }
        if (r.movement?.airborne || r.movement?.chocksOff) {
          out.push({
            id: `syn_mov_${r.id}`,
            action: "movement",
            flight: r.flight,
            flightNo: r.flightNo,
            reg: r.reg,
            userName: r.userName,
            textAr: `حركة الطائرة: OFF ${r.movement.chocksOff || "—"} / AIR ${r.movement.airborne || "—"}`,
            textEn: `Movement: OFF ${r.movement.chocksOff || "—"} / AIR ${r.movement.airborne || "—"}`,
            at: r.movement.mvtGeneratedAt || r.updatedAt || r.claimedAt || "",
          });
        }
        if (r.hasFueling) {
          out.push({
            id: `syn_fuel_${r.id}`,
            action: "fueling",
            flight: r.flight,
            flightNo: r.flightNo,
            reg: r.reg,
            userName: r.fueling?.updatedBy || r.userName,
            textAr: `تعبئة الوقود ${r.fueling?.quantity || ""} (${r.fueling?.startTime || "—"}→${r.fueling?.endTime || "—"})`,
            textEn: `Fueling ${r.fueling?.quantity || ""} (${r.fueling?.startTime || "—"}→${r.fueling?.endTime || "—"})`,
            at: r.fueling?.updatedAt || r.updatedAt || "",
          });
        }
        if (r.doneCount > 0 || r.activeCount > 0 || r.requestedCount > 0) {
          out.push({
            id: `syn_svc_${r.id}`,
            action: "service",
            flight: r.flight,
            flightNo: r.flightNo,
            reg: r.reg,
            userName: r.userName,
            textAr: `الخدمات: ${r.doneCount} مكتملة / ${r.activeCount} جارية / ${r.requestedCount} مطلوبة`,
            textEn: `Services: ${r.doneCount} done / ${r.activeCount} active / ${r.requestedCount} req`,
            at: r.updatedAt || r.claimedAt || "",
          });
        }
      }
    }
    const sorted = out.sort((a, b) =>
      String(b.at || "").localeCompare(String(a.at || ""))
    );
    return sorted;
  }, [allRecords]);

  const filteredLiveEvents = useMemo(() => {
    if (eventFilter === "ALL") return liveEvents.slice(0, 12);
    return liveEvents
      .filter((ev) => {
        const a = String(ev.action || "").toLowerCase();
        if (eventFilter === "movement") return a === "movement" || a === "mvt";
        if (eventFilter === "save") return a === "save" || a === "handover" || a === "start";
        return a === eventFilter;
      })
      .slice(0, 12);
  }, [liveEvents, eventFilter]);

  // Manager Direct Add / Edit Timings Modal helpers
  const loadFlightIntoEditor = (flight) => {
    if (!flight) {
      setEditorFlightId("");
      setEditorSupervisor(currentSupervisor);
      setEditorAta("");
      setEditorAtd("");
      setEditorNotes("");
      setEditorFuelRounds([{ id: "f_1", requestTime: "", startTime: "", endTime: "" }]);
      setEditorFuelQty("");
      const blankSvcs = {};
      for (const d of serviceDefs) {
        blankSvcs[d.key] = [{ id: "r_1", requestTime: "", startTime: "", endTime: "" }];
      }
      setEditorSvcs(blankSvcs);
      return;
    }
    const gs = flight.groundServices || {};
    setEditorFlightId(String(flight.id));
    setEditorDate(String(flight.std || flight.sta || todayISO()).slice(0, 10));
    setEditorSupervisor(gs.supervisorName || currentSupervisor);
    setEditorAta(gs.ata || gs.operations?.ARR?.ata || "");
    setEditorAtd(gs.atd || gs.operations?.DEP?.atd || "");
    setEditorNotes(gs.notes || "");
    setEditorFuelRounds(normalizeServiceRounds(gs.fueling || {}));
    setEditorFuelQty(gs.fueling?.quantity || "");
    const nextSvcs = {};
    for (const d of serviceDefs) {
      nextSvcs[d.key] = normalizeServiceRounds(gs.services?.[d.key] || {});
    }
    setEditorSvcs(nextSvcs);
  };

  const openManagerEditor = (flight = null) => {
    if (flight) {
      loadFlightIntoEditor(flight);
    } else {
      const todayFlights = safeArray(flights).filter(
        (f) =>
          f &&
          f.status !== "CANCELLED" &&
          String(f.std || f.sta || "").slice(0, 10) === editorDate
      );
      loadFlightIntoEditor(todayFlights[0] || null);
    }
    setEditorOpen(true);
  };

  const editorFlightsForDate = useMemo(() => {
    return safeArray(flights)
      .filter((f) => f && f.status !== "CANCELLED" && !f?.actual?.cancelled)
      .filter((f) => {
        const d1 = String(f.std || "").slice(0, 10);
        const d2 = String(f.sta || "").slice(0, 10);
        return d1 === editorDate || d2 === editorDate;
      });
  }, [flights, editorDate]);

  const handleSaveEditorModal = async () => {
    const targetFlight = safeArray(flights).find(
      (f) => String(f.id) === String(editorFlightId)
    );
    if (!targetFlight) {
      showToast(lbl("اختر الرحلة أولاً", "Select a flight first"), "warning");
      return;
    }
    setEditorSaving(true);
    const prevGs = targetFlight.groundServices || {};
    const nowIso = new Date().toISOString();
    const builtServices = {};
    for (const d of serviceDefs) {
      const rounds = (editorSvcs[d.key] || []).map((r) => ({
        ...r,
        requestTime: normalizeHMInput(r.requestTime),
        startTime: normalizeHMInput(r.startTime),
        endTime: normalizeHMInput(r.endTime),
        updatedBy: r.updatedBy || editorSupervisor || currentSupervisor,
        updatedAt: nowIso,
      }));
      builtServices[d.key] = {
        ...(prevGs.services?.[d.key] || {}),
        ...summarizeServiceFromRounds(rounds, prevGs.services?.[d.key]?.status),
        updatedBy: editorSupervisor || currentSupervisor,
        updatedAt: nowIso,
      };
    }

    const cleanFuelRounds = editorFuelRounds.map((r) => ({
      ...r,
      requestTime: normalizeHMInput(r.requestTime),
      startTime: normalizeHMInput(r.startTime),
      endTime: normalizeHMInput(r.endTime),
    }));
    const updatedFueling = {
      ...(prevGs.fueling || {}),
      ...summarizeServiceFromRounds(cleanFuelRounds, prevGs.fueling?.status),
      quantity: editorFuelQty.trim(),
      updatedBy: editorSupervisor || currentSupervisor,
      updatedAt: nowIso,
    };

    const cleanAta = normalizeHMInput(editorAta);
    const cleanAtd = normalizeHMInput(editorAtd);
    const nextSupervisor = editorSupervisor || currentSupervisor;
    const nextNotes = editorNotes.trim();
    const nextFuelQty = editorFuelQty.trim();

    // Build structured field-level diffs for Update History tracking
    const diffChanges = [];
    const pushDiff = (key, labelAr, labelEn, oldV, newV) => {
      const o = String(oldV ?? "").trim();
      const n = String(newV ?? "").trim();
      if (o !== n) {
        diffChanges.push({
          key,
          labelAr,
          labelEn,
          oldVal: o || "—",
          newVal: n || "—",
        });
      }
    };
    pushDiff("supervisorName", "المشرف", "Supervisor", prevGs.supervisorName, nextSupervisor);
    pushDiff("ata", "وقت الوصول الفعلي ATA", "ATA", prevGs.ata, cleanAta);
    pushDiff("atd", "وقت الإقلاع الفعلي ATD", "ATD", prevGs.atd, cleanAtd);
    pushDiff("notes", "ملاحظات", "Notes", prevGs.notes, nextNotes);
    pushDiff("fuelQty", "كمية الوقود", "Fuel Qty", prevGs.fueling?.quantity, nextFuelQty);

    const fmtRounds = (obj = {}) => {
      const rds = normalizeServiceRounds(obj).filter(
        (x) => x.requestTime || x.startTime || x.endTime
      );
      return rds
        .map((x) => `${x.requestTime || "-"}/${x.startTime || "-"}/${x.endTime || "-"}`)
        .join(" | ");
    };
    pushDiff("fuelTimes", "توقيت الوقود", "Fueling Timings", fmtRounds(prevGs.fueling), fmtRounds(updatedFueling));

    for (const d of serviceDefs) {
      pushDiff(
        `svc_${d.key}`,
        d.ar,
        d.en,
        fmtRounds(prevGs.services?.[d.key] || {}),
        fmtRounds(builtServices[d.key] || {})
      );
    }

    const histResult = appendUpdateHistory({
      existingHistory: prevGs.updateHistory || targetFlight.updateHistory || [],
      user: { fullName: currentSupervisor, role: canManage ? "Manager" : "Staff" },
      sourceModule: "Handling Dashboard",
      changes: diffChanges,
      actionType: prevGs.savedAt ? "UPDATE" : "CREATE",
      noteAr:
        diffChanges.length > 0
          ? `تم تحديث سجل الخدمات للرحلة ${targetFlight.flightNo || ""}`
          : "تم حفظ السجل بدون تغييرات إضافية",
      noteEn:
        diffChanges.length > 0
          ? `Updated handling record for flight ${targetFlight.flightNo || ""}`
          : "Saved record with no additional changes",
    });

    const updatedGs = {
      ...prevGs,
      supervisorName: nextSupervisor,
      claimedAt: prevGs.claimedAt || nowIso,
      ata: cleanAta,
      atd: cleanAtd,
      notes: nextNotes,
      services: builtServices,
      fueling: updatedFueling,
      savedAt: nowIso,
      savedBy: currentSupervisor,
      sheetStatus: prevGs.sheetStatus === "HANDED_OVER" ? "HANDED_OVER" : "SAVED",
      updatedBy: currentSupervisor,
      updatedAt: nowIso,
      updateHistory: histResult.nextHistory,
      lastUpdatedAt: histResult.metaFields.lastUpdatedAt,
      lastUpdatedBy: histResult.metaFields.lastUpdatedBy,
      operations: {
        ARR: { ...(prevGs.operations?.ARR || {}), ata: cleanAta },
        DEP: { ...(prevGs.operations?.DEP || {}), atd: cleanAtd },
      },
    };

    if (typeof setFlights === "function") {
      setFlights((prev = []) =>
        prev.map((f) =>
          String(f.id) === String(targetFlight.id)
            ? { ...f, groundServices: updatedGs }
            : f
        )
      );
    }
    try {
      const tasks = [groundServicesLogAPI.saveRecord(targetFlight, updatedGs)];
      if (!String(targetFlight.id).startsWith("flight_virtual_")) {
        tasks.push(
          flightsAPI.update(targetFlight.id, {
            ...targetFlight,
            groundServices: updatedGs,
          })
        );
      }
      await Promise.allSettled(tasks);
      showToast(
        lbl("تم تحديث وحفظ الخدمات في السجل بنجاح", "Services updated & saved to Google Sheets"),
        "success"
      );
      setEditorOpen(false);
    } catch {
      showToast(lbl("تعذر حفظ التحديث في قوقل شيت", "Could not save to Google Sheets"), "warning");
    }
    setEditorSaving(false);
  };

  const isUserExpanded = (name, idx) => {
    if (Object.prototype.hasOwnProperty.call(expandedUsers, name)) {
      return expandedUsers[name];
    }
    return selectedUser !== "ALL" || idx === 0 || visibleUserGroups.length <= 3;
  };

  const toggleUserGroup = (name, currentlyOpen) => {
    setExpandedUsers((prev) => ({ ...prev, [name]: !currentlyOpen }));
  };

  const handleExportCsv = () => {
    if (filteredRecords.length === 0) {
      showToast(lbl("لا توجد تقارير لتصديرها", "No reports to export"), "warning");
      return;
    }
    const headers = [
      "Supervisor",
      "Date",
      "Flight",
      "Reg",
      "Route",
      "Station",
      "ATA",
      "ATD",
      "Done Services",
      "Total Requests",
      "Fueling Qty",
      "Fueling Rounds (R/S/E)",
      "Handovers",
      "Status",
      "Notes",
      ...serviceDefs.flatMap((d) => [`${d.en} (R/S/E)`]),
    ];

    const rows = filteredRecords.map((r) => [
      r.userName,
      r.date,
      r.flightNo,
      r.reg,
      `${r.dep} -> ${r.arr}`,
      r.station,
      r.ata,
      r.atd,
      `${r.doneCount}/${r.totalDefs}`,
      r.totalRoundsCount,
      r.fueling.quantity || "",
      normalizeServiceRounds(r.fueling)
        .filter((rd) => rd.requestTime || rd.startTime || rd.endTime)
        .map((rd) => `${rd.requestTime || "-"}/${rd.startTime || "-"}/${rd.endTime || "-"}`)
        .join(" | "),
      r.handoverCount,
      r.sheetStatus,
      r.notes,
      ...serviceDefs.map((d) =>
        normalizeServiceRounds(r.services[d.key] || {})
          .filter((rd) => rd.requestTime || rd.startTime || rd.endTime)
          .map((rd) => `${rd.requestTime || "-"}/${rd.startTime || "-"}/${rd.endTime || "-"}`)
          .join(" | ")
      ),
    ]);

    const csv =
      "\uFEFF" +
      [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Ground_Services_Report_${dateFrom || "all"}_${dateTo || todayISO()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(lbl("تم تصدير تقرير CSV بنجاح", "CSV report exported"), "success");
  };

  const handlePrintManagerReport = () => {
    if (filteredRecords.length === 0) {
      showToast(lbl("لا توجد تقارير للطباعة", "No reports to print"), "warning");
      return;
    }
    const rangeLabel =
      dateFrom || dateTo
        ? `${dateFrom || "—"} → ${dateTo || "—"}`
        : lbl("كافة الفترات", "All Dates");
    const companyName =
      settings?.companyName || settings?.companyShort || "EACS Flight Operations";

    const summaryRows = visibleUserGroups
      .map(
        (u) => `
        <tr>
          <td class="bold">${escapeHtml(u.name)}</td>
          <td class="num">${u.flightsCount}</td>
          <td class="num">${u.fullCompleteFlights}</td>
          <td class="num">${u.doneServices} / ${u.flightsCount * serviceDefs.length} (${u.completionPct}%)</td>
          <td class="num">${u.totalRounds}</td>
          <td class="num">${u.fuelingCount}</td>
          <td class="num">${u.handoverCount}</td>
          <td class="num">${u.avgRespMin !== null ? `${u.avgRespMin}m` : "—"}</td>
        </tr>`
      )
      .join("");

    const fullHtml = `<!DOCTYPE html>
<html lang="${normalizedGsLang}" dir="${normalizedGsLang === "en" ? "ltr" : "rtl"}">
<head>
  <meta charset="UTF-8" />
  <title>Ground Services Manager Report</title>
  <style>
    @page { size: A4 landscape; margin: 12mm; }
    * { box-sizing: border-box; }
    body { font-family: "Segoe UI", Tahoma, Arial, sans-serif; color: #0f172a; margin: 0; font-size: 10.5px; background: #fff; }
    .hdr { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #0f172a; padding-bottom: 8px; margin-bottom: 14px; }
    .hdr h1 { margin: 0; font-size: 18px; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; }
    th, td { border: 1px solid #cbd5e1; padding: 5px 6px; }
    th { background: #e2e8f0; font-weight: 700; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .num { font-family: "Courier New", monospace; text-align: center; }
    .bold { font-weight: 700; }
  </style>
</head>
<body>
  <div class="hdr">
    <div>
      <h1>${escapeHtml(lbl("تقرير مدير قسم خدمات الطيران", "Ground Services Manager Report"))} — ${escapeHtml(companyName)}</h1>
      <div>${escapeHtml(rangeLabel)}</div>
    </div>
    <div class="num">${escapeHtml(new Date().toISOString().slice(0, 16).replace("T", " "))} UTC</div>
  </div>
  <table>
    <thead>
      <tr>
        <th>${escapeHtml(lbl("اسم المستخدم", "User"))}</th>
        <th>${escapeHtml(lbl("الرحلات", "Flights"))}</th>
        <th>${escapeHtml(lbl("مكتملة بالكامل", "Full Done"))}</th>
        <th>${escapeHtml(lbl("الخدمات", "Services"))}</th>
        <th>${escapeHtml(lbl("إجمالي الطلبات", "Requests"))}</th>
        <th>${escapeHtml(lbl("الوقود", "Fueling"))}</th>
        <th>${escapeHtml(lbl("هاند أوفر", "Handovers"))}</th>
        <th>${escapeHtml(lbl("متوسط الاستجابة", "Avg R→S"))}</th>
      </tr>
    </thead>
    <tbody>${summaryRows}</tbody>
  </table>
</body>
</html>`;
    printHTMLContent(fullHtml, "Ground Services Manager Report");
  };

  const resetFilters = () => {
    setDatePreset("ALL");
    setDateFrom("");
    setDateTo("");
    setSelectedUser("ALL");
    setSelectedStation("ALL");
    setSearchQuery("");
  };

  const hasActiveFilters =
    dateFrom ||
    dateTo ||
    selectedUser !== "ALL" ||
    selectedStation !== "ALL" ||
    searchQuery.trim();

  return (
    <div className="space-y-2.5 sm:space-y-3">
      {/* Clean Unified Header & Role-Aware Tabs */}
      <div
        className="rounded-xl border p-2.5 sm:px-3.5 sm:py-2.5 space-y-2.5"
        style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 text-white"
              style={{ background: THEME.gradient }}
            >
              <BarChart3 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h4 className="text-[13px] sm:text-sm font-bold truncate" style={{ color: THEME.text }}>
                {canManage
                  ? lbl("لوحة خدمات الطيران", "Handling Dashboard")
                  : lbl("الرحلات الحية · خدمات الطيران", "Live Flights · Handling")}
              </h4>
              <div className="flex items-center gap-1.5 text-[10.5px] font-medium truncate" style={{ color: THEME.textMuted }}>
                <span className="font-mono tabular-nums text-sky-600 dark:text-sky-400 font-bold">
                  {liveFollowupRecords.length} {lbl("رحلة حية", "live")}
                </span>
                {lastSyncedAt ? <span className="font-mono tabular-nums">· {lastSyncedAt}</span> : null}
                <span className="hidden sm:inline truncate">· {currentSupervisor}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {canManage && (
              <button
                type="button"
                onClick={() => openManagerEditor(null)}
                className="px-2.5 sm:px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1 transition cursor-pointer whitespace-nowrap min-h-[36px]"
              >
                <Plus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{lbl("تسجيل / تعديل", "Log / Edit")}</span>
                <span className="sm:hidden">{lbl("تعديل", "Edit")}</span>
              </button>
            )}
            {canManage && activeTab === "REPORTS" && (
              <>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1 hover:bg-black/5 dark:hover:bg-white/5 transition cursor-pointer whitespace-nowrap min-h-[36px]"
                  style={{
                    borderColor: THEME.borderLight,
                    color: THEME.text,
                    backgroundColor: THEME.surfaceSubtle,
                  }}
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span className="hidden sm:inline">CSV</span>
                </button>
                <button
                  type="button"
                  onClick={handlePrintManagerReport}
                  className="px-2.5 py-1.5 rounded-lg bg-[#16325c] hover:bg-[#1e4075] text-white text-[11px] font-semibold flex items-center gap-1 transition cursor-pointer whitespace-nowrap min-h-[36px]"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{lbl("طباعة", "Print")}</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => {
                syncFromGoogleSheets(false);
                reloadFlights?.();
              }}
              className="p-2 rounded-lg border hover:bg-black/5 dark:hover:bg-white/5 transition cursor-pointer min-h-[36px] min-w-[36px] flex items-center justify-center"
              style={{ borderColor: THEME.borderLight, color: THEME.text }}
              title={lbl("تحديث", "Refresh")}
              aria-label={lbl("تحديث", "Refresh")}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncingFeed ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        {/* Manager-Only Segmented Switcher: Live Flights vs Previous / Completed Flights */}
        {canManage && (
          <div
            className="grid grid-cols-2 sm:inline-flex items-center p-0.5 rounded-lg border w-full sm:w-auto gap-0.5"
            style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight }}
          >
            <button
              type="button"
              onClick={() => setDashboardTab("FOLLOWUP")}
              className={`px-3 sm:px-4 py-1.5 min-h-[36px] rounded-md text-[11.5px] font-bold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                activeTab === "FOLLOWUP"
                  ? "bg-[#16325c] text-white"
                  : "hover:bg-black/5 dark:hover:bg-white/5"
              }`}
              style={activeTab === "FOLLOWUP" ? undefined : { color: THEME.textMuted }}
            >
              <Plane className="w-3.5 h-3.5 shrink-0" />
              <span>{lbl("الرحلات الحية", "Live Flights")}</span>
              <span className="font-mono text-[10.5px] opacity-80">
                ({liveFollowupRecords.length})
              </span>
            </button>
            <button
              type="button"
              onClick={() => setDashboardTab("REPORTS")}
              className={`px-3 sm:px-4 py-1.5 min-h-[36px] rounded-md text-[11.5px] font-bold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                activeTab === "REPORTS"
                  ? "bg-[#16325c] text-white"
                  : "hover:bg-black/5 dark:hover:bg-white/5"
              }`}
              style={activeTab === "REPORTS" ? undefined : { color: THEME.textMuted }}
            >
              <FileCheck2 className="w-3.5 h-3.5 shrink-0" />
              <span>{lbl("الرحلات السابقة", "Previous Flights")}</span>
              <span className="font-mono text-[10.5px] opacity-80">
                ({completedRecords.length})
              </span>
            </button>
          </div>
        )}

        {/* Reports Filters Row (shown only to managers in Previous Flights tab) */}
        {canManage && activeTab === "REPORTS" && (
          <div
            className="pt-3 border-t flex flex-wrap items-center gap-2"
            style={{ borderColor: THEME.borderLight }}
          >
            <div
              className="inline-flex items-center p-0.5 rounded-lg border"
              style={{
                backgroundColor: THEME.surfaceSubtle,
                borderColor: THEME.borderLight,
              }}
            >
              {[
                { id: "TODAY", label: lbl("اليوم", "Today") },
                { id: "7D", label: lbl("7 أيام", "7D") },
                { id: "MONTH", label: lbl("الشهر", "Month") },
                { id: "ALL", label: lbl("الكل", "All") },
              ].map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(p.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition cursor-pointer whitespace-nowrap ${
                    datePreset === p.id ? "bg-sky-600 text-white" : "hover:opacity-80"
                  }`}
                  style={datePreset === p.id ? undefined : { color: THEME.textMuted }}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  setDatePreset("CUSTOM");
                }}
                className="px-2 py-1 rounded-lg border font-mono text-[11px]"
                style={{
                  backgroundColor: THEME.surfaceSubtle,
                  borderColor: THEME.borderLight,
                  color: THEME.text,
                }}
              />
              <span className="text-[11px]" style={{ color: THEME.textMuted }}>
                →
              </span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value);
                  setDatePreset("CUSTOM");
                }}
                className="px-2 py-1 rounded-lg border font-mono text-[11px]"
                style={{
                  backgroundColor: THEME.surfaceSubtle,
                  borderColor: THEME.borderLight,
                  color: THEME.text,
                }}
              />
            </div>

            <select
              value={selectedUser}
              onChange={(e) => setSelectedUser(e.target.value)}
              className="px-2.5 py-1 rounded-lg border text-[11px] font-semibold"
              style={{
                backgroundColor: THEME.surfaceSubtle,
                borderColor: THEME.borderLight,
                color: THEME.text,
              }}
            >
              <option value="ALL">
                {lbl("كل المستخدمين", "All Users")} ({userOptions.length})
              </option>
              {userOptions.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>

            <select
              value={selectedStation}
              onChange={(e) => setSelectedStation(e.target.value)}
              className="px-2.5 py-1 rounded-lg border font-mono text-[11px] font-semibold"
              style={{
                backgroundColor: THEME.surfaceSubtle,
                borderColor: THEME.borderLight,
                color: THEME.text,
              }}
            >
              <option value="ALL">{lbl("كل المحطات", "All Stations")}</option>
              {stationOptions.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            <div className="relative flex-1 min-w-[180px]">
              <Search
                className="w-3.5 h-3.5 absolute start-2.5 top-2 opacity-45"
                style={{ color: THEME.textMuted }}
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={lbl("بحث بالرحلة، التسجيل، المسار أو المستخدم...", "Search flight, reg, route or user...")}
                className="w-full ps-8 pe-3 py-1 rounded-lg border text-[11px]"
                style={{
                  backgroundColor: THEME.surfaceSubtle,
                  borderColor: THEME.borderLight,
                  color: THEME.text,
                }}
              />
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="text-[11px] font-semibold text-sky-600 dark:text-sky-400 hover:underline px-1.5 cursor-pointer"
              >
                {lbl("مسح", "Reset")}
              </button>
            )}
          </div>
        )}
      </div>

      {/* ══════════════════ TAB 1: LIVE FLIGHTS (Modern Responsive Split) ══════════════════ */}
      {activeTab === "FOLLOWUP" && (
        <div className="space-y-2.5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 sm:gap-3 items-start">
            {/* Flight Selector Column (Sticky on desktop, full width on mobile until flight selected) */}
            <div
              className={`${
                selectedFollowupRecord ? "hidden lg:flex" : "flex"
              } lg:col-span-4 xl:col-span-3 lg:sticky lg:top-2 flex-col rounded-xl border p-2.5 sm:p-3 space-y-2`}
              style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}
            >
              {/* Live Status Segmented Filter */}
              <div
                className="grid grid-cols-3 gap-0.5 p-0.5 rounded-lg border"
                style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight }}
              >
                {[
                  { id: "ALL", label: lbl("الكل", "All"), count: followupCounts.total },
                  { id: "IN_PROGRESS", label: lbl("جارية", "Active"), count: followupCounts.active },
                  { id: "NOT_STARTED", label: lbl("انتظار", "Pending"), count: followupCounts.pending },
                ].map((kpi) => {
                  const active = followupStatusFilter === kpi.id;
                  return (
                    <button
                      key={kpi.id}
                      type="button"
                      onClick={() => setFollowupStatusFilter(kpi.id)}
                      className={`py-1.5 px-1.5 min-h-[34px] rounded-md text-[10.5px] font-bold flex items-center justify-center gap-1 transition cursor-pointer whitespace-nowrap ${
                        active
                          ? "bg-[#16325c] text-white"
                          : "hover:bg-black/5 dark:hover:bg-white/5"
                      }`}
                      style={active ? undefined : { color: THEME.textMuted }}
                    >
                      <span>{kpi.label}</span>
                      <span className="font-mono text-[10px] opacity-80 tabular-nums">
                        {kpi.count}
                      </span>
                    </button>
                  );
                })}
              </div>
              {/* Prominent Clearable Search Bar */}
              <div className="relative">
                <Search
                  className="w-3.5 h-3.5 absolute start-2.5 top-1/2 -translate-y-1/2 opacity-50 pointer-events-none"
                  style={{ color: THEME.textMuted }}
                />
                <input
                  type="text"
                  value={followupSearch}
                  onChange={(e) => setFollowupSearch(e.target.value)}
                  placeholder={lbl("ابحث برقم الرحلة، التسجيل، المسار أو المشرف...", "Search flight, reg, route or user...")}
                  className="w-full ps-8 pe-8 py-2 rounded-lg border text-xs min-h-[38px] focus:outline-none focus:ring-2 focus:ring-sky-500"
                  style={{
                    backgroundColor: THEME.surfaceSubtle,
                    borderColor: THEME.borderLight,
                    color: THEME.text,
                  }}
                />
                {followupSearch && (
                  <button
                    type="button"
                    onClick={() => setFollowupSearch("")}
                    className="p-1 rounded-md absolute end-1.5 top-1/2 -translate-y-1/2 hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                    style={{ color: THEME.textMuted }}
                    aria-label={lbl("مسح البحث", "Clear search")}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Compact Quick Date Row */}
              <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                {[
                  { id: "", label: lbl("الكل", "All") },
                  { id: todayISO(), label: lbl("اليوم", "Today") },
                  { id: shiftDateIso(todayISO(), -1), label: lbl("أمس", "Yest.") },
                  { id: shiftDateIso(todayISO(), 1), label: lbl("غداً", "Tmrw") },
                ].map((chip) => {
                  const active = followupDate === chip.id;
                  return (
                    <button
                      key={chip.label}
                      type="button"
                      onClick={() => setFollowupDate(chip.id)}
                      className={`px-2 py-1 rounded-lg border text-[10.5px] font-bold transition cursor-pointer whitespace-nowrap shrink-0 min-h-[30px] ${
                        active ? "bg-[#16325c] text-white border-[#16325c]" : "hover:bg-black/5 dark:hover:bg-white/5"
                      }`}
                      style={active ? undefined : { borderColor: THEME.borderLight, color: THEME.textMuted }}
                    >
                      {chip.label}
                    </button>
                  );
                })}
                <input
                  type="date"
                  value={followupDate}
                  onChange={(e) => setFollowupDate(e.target.value)}
                  className="flex-1 min-w-[116px] px-1.5 py-1 rounded-lg border font-mono text-[10.5px] min-h-[30px]"
                  style={{
                    backgroundColor: THEME.surfaceSubtle,
                    borderColor: THEME.borderLight,
                    color: THEME.text,
                  }}
                />
              </div>

              {/* Flights List with 1-Tap Quick Edit */}
              <div className="space-y-1.5 max-h-[520px] overflow-y-auto pe-0.5">
                {filteredFollowupRecords.length === 0 ? (
                  <div className="py-8 text-center text-[11px]" style={{ color: THEME.textMuted }}>
                    {lbl("لا توجد رحلات مطابقة للبحث", "No flights match your search")}
                  </div>
                ) : (
                  filteredFollowupRecords.map((r) => {
                    const isSel = String(followupFlightId) === String(r.id);
                    const pct =
                      r.totalDefs > 0
                        ? Math.round((r.doneCount / r.totalDefs) * 100)
                        : 0;
                    return (
                      <div
                        key={r.id}
                        className={`rounded-xl border transition flex items-stretch overflow-hidden ${
                          isSel
                            ? "ring-2 ring-sky-500 border-sky-500"
                            : "hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                        }`}
                        style={{
                          backgroundColor: isSel ? "rgba(2,132,199,0.08)" : THEME.surfaceSubtle,
                          borderColor: isSel ? "#0284c7" : THEME.borderLight,
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => setFollowupFlightId(String(r.id))}
                          className="flex-1 min-w-0 text-start p-2.5 cursor-pointer space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="font-mono font-black text-xs text-sky-600 dark:text-sky-400">
                                {r.flightNo}
                              </span>
                              <span className="font-mono text-[10.5px] font-semibold" style={{ color: THEME.text }}>
                                {r.dep}→{r.arr}
                              </span>
                              <span className="font-mono text-[10px] truncate" style={{ color: THEME.textMuted }}>
                                {r.reg}
                              </span>
                            </div>
                            <span
                              className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                                r.isCompleted
                                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                  : r.hasActivity
                                  ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                                  : "bg-slate-500/15 text-slate-600 dark:text-slate-300"
                              }`}
                            >
                              {r.isCompleted
                                ? lbl("مكتملة", "Done")
                                : r.sheetStatus === "DEP_SAVED"
                                ? lbl("إقلاع", "DEP")
                                : r.hasActivity
                                ? lbl("جارية", "Active")
                                : lbl("انتظار", "Pending")}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2 text-[10px]" style={{ color: THEME.textMuted }}>
                            <span className="truncate">
                              {r.date || "—"} · {r.hasActivity ? r.userName : lbl("بانتظار البدء", "Awaiting start")}
                            </span>
                            <span
                              className="font-mono font-bold tabular-nums shrink-0"
                              style={{ color: pct === 100 ? "#059669" : THEME.text }}
                            >
                              {r.doneCount}/{r.totalDefs}
                            </span>
                          </div>
                          <div className="h-1 rounded-full overflow-hidden" style={{ backgroundColor: THEME.card }}>
                            <div
                              className="h-full rounded-full transition-all"
                              style={{
                                width: `${pct}%`,
                                backgroundColor: r.isCompleted ? "#059669" : "#0284c7",
                              }}
                            />
                          </div>
                        </button>

                        {canManage && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openManagerEditor(r.flight);
                            }}
                            className="px-2.5 border-s flex items-center justify-center text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10 transition cursor-pointer shrink-0"
                            style={{ borderColor: THEME.borderLight }}
                            title={lbl("تعديل خدمات الرحلة", "Edit Flight Services")}
                            aria-label={lbl("تعديل خدمات الرحلة", "Edit Flight Services")}
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Step 2: Selected Live Flight 3D Simulation & Details */}
            <div
              className={`${
                selectedFollowupRecord ? "block" : "hidden lg:block"
              } lg:col-span-8 xl:col-span-9 space-y-2.5 min-w-0`}
            >
              {!selectedFollowupRecord ? (
                <div
                  className="rounded-xl border py-14 px-6 text-center space-y-2"
                  style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}
                >
                  <Plane className="w-8 h-8 mx-auto opacity-30" style={{ color: THEME.textMuted }} />
                  <p className="text-sm font-bold" style={{ color: THEME.text }}>
                    {lbl("اختر رحلة لعرض تفاصيلها ومتابعة الخدمات", "Select a flight to view details & track services")}
                  </p>
                  <p className="text-[11px] max-w-md mx-auto" style={{ color: THEME.textMuted }}>
                    {lbl(
                      "اختر الرحلة من القائمة أو اضغط على أي تحديث مباشر بالأسفل؛ التحديثات تصل تلقائياً أولاً بأول.",
                      "Pick a flight from the list or tap any live update below; updates refresh automatically."
                    )}
                  </p>
                </div>
              ) : (
                <>
                  {/* Mobile Back to Flight Selector Button */}
                  <div className="flex lg:hidden items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setFollowupFlightId("")}
                      className="px-3 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 min-h-[44px] cursor-pointer"
                      style={{
                        backgroundColor: THEME.card,
                        borderColor: THEME.borderLight,
                        color: THEME.text,
                      }}
                    >
                      {normalizedGsLang === "en" ? (
                        <ArrowLeft className="w-4 h-4 text-sky-500" />
                      ) : (
                        <ArrowRight className="w-4 h-4 text-sky-500" />
                      )}
                      <span>{lbl("تغيير الرحلة", "Change Flight")}</span>
                    </button>
                    <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                      {lbl("تحديث تلقائي", "Auto-Sync")}
                      {lastSyncedAt ? <span className="font-mono opacity-80"> · {lastSyncedAt}</span> : null}
                    </span>
                  </div>

                  {/* Flight Header & Status Card */}
                  <div
                    className="rounded-xl border p-4 space-y-3"
                    style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-black text-base text-sky-600 dark:text-sky-400">
                            {selectedFollowupRecord.flightNo}
                          </span>
                          <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-md border" style={{ borderColor: THEME.borderLight, backgroundColor: THEME.surfaceSubtle, color: THEME.text }}>
                            {selectedFollowupRecord.reg}
                          </span>
                          <span className="font-mono text-xs font-semibold" style={{ color: THEME.text }}>
                            {selectedFollowupRecord.dep} → {selectedFollowupRecord.arr}
                          </span>
                          <span
                            className={`text-[10.5px] font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${
                              selectedFollowupRecord.isCompleted
                                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                : selectedFollowupRecord.hasActivity
                                ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                                : "bg-slate-500/15 text-slate-600 dark:text-slate-300"
                            }`}
                          >
                            {selectedFollowupRecord.isCompleted ? (
                              <CheckCircle2 className="w-3 h-3" />
                            ) : (
                              <Clock className="w-3 h-3" />
                            )}
                            {selectedFollowupRecord.isCompleted
                              ? lbl("الرحلة مكتملة", "Completed")
                              : selectedFollowupRecord.sheetStatus === "DEP_SAVED"
                              ? lbl("تم الإقلاع — بانتظار الهبوط", "DEP Saved — Awaiting ARR")
                              : selectedFollowupRecord.hasActivity
                              ? lbl("قيد المتابعة", "In Progress")
                              : lbl("لم تبدأ الخدمات", "Not Started")}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]" style={{ color: THEME.textMuted }}>
                          <span className="font-mono">
                            {lbl("التاريخ:", "Date:")} <b style={{ color: THEME.text }}>{selectedFollowupRecord.date || "—"}</b>
                          </span>
                          <span className="font-mono">
                            STD: <b style={{ color: THEME.text }}>{String(selectedFollowupRecord.flight?.std || "").slice(11, 16) || "—"}</b>
                          </span>
                          <span className="font-mono">
                            STA: <b style={{ color: THEME.text }}>{String(selectedFollowupRecord.flight?.sta || "").slice(11, 16) || "—"}</b>
                          </span>
                          <span className="font-mono">
                            ATA: <b style={{ color: THEME.text }}>{selectedFollowupRecord.ata || "—"}</b>
                          </span>
                          <span className="font-mono">
                            ATD: <b style={{ color: THEME.text }}>{selectedFollowupRecord.atd || "—"}</b>
                          </span>
                          {selectedFollowupRecord.paxOut ? (
                            <span className="font-mono">
                              PAX DEP: <b style={{ color: THEME.text }}>{selectedFollowupRecord.paxOut}</b>
                            </span>
                          ) : null}
                          {selectedFollowupRecord.paxIn ? (
                            <span className="font-mono">
                              PAX ARR: <b style={{ color: THEME.text }}>{selectedFollowupRecord.paxIn}</b>
                            </span>
                          ) : null}
                          <span>
                            {lbl("المشرف:", "Supervisor:")} <b style={{ color: THEME.text }}>{selectedFollowupRecord.hasActivity ? selectedFollowupRecord.userName : "—"}</b>
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setFollowupFlightId("")}
                          className="hidden sm:inline-flex px-2.5 py-1.5 min-h-[34px] items-center rounded-lg border text-[11px] font-semibold hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                          style={{ borderColor: THEME.borderLight, color: THEME.textMuted }}
                        >
                          {lbl("تغيير", "Switch")}
                        </button>
                        {canManage && (
                          <>
                            <button
                              type="button"
                              onClick={() => openManagerEditor(selectedFollowupRecord.flight)}
                              className="px-2.5 py-1.5 min-h-[34px] rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>{lbl("تعديل", "Edit")}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                printGroundHandlingSheet({
                                  flight: selectedFollowupRecord.flight,
                                  fleet,
                                  settings,
                                })
                              }
                              className="px-2.5 py-1.5 min-h-[34px] rounded-lg bg-[#16325c] hover:bg-[#1e4075] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                              title={lbl("طباعة نموذج المناولة", "Print Handling Sheet")}
                            >
                              <Printer className="w-3.5 h-3.5" />
                              <span>{lbl("طباعة النموذج", "Print Form")}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setHistoryTarget(selectedFollowupRecord.flight)}
                              className="px-2.5 py-1.5 min-h-[34px] rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                              style={{ borderColor: THEME.borderLight, color: THEME.text }}
                              title={lbl("سجل التحديثات", "Update History")}
                            >
                              <History className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                              <span>{lbl("الهستوري", "History")}</span>
                              {normalizeUpdateHistory(selectedFollowupRecord.flight?.groundServices?.updateHistory).length > 0 && (
                                <span className="font-mono text-[10px] text-sky-600 dark:text-sky-400 tabular-nums">
                                  ({normalizeUpdateHistory(selectedFollowupRecord.flight?.groundServices?.updateHistory).length})
                                </span>
                              )}
                            </button>
                          </>
                        )}
                        {onOpenFlightInHandling && (
                          <button
                            type="button"
                            onClick={() => onOpenFlightInHandling(selectedFollowupRecord.flight)}
                            className="px-2.5 py-1.5 min-h-[34px] rounded-lg bg-[#16325c] hover:bg-[#1e4075] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>{lbl("فتح البطاقة", "Open Card")}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Completion Progress Bar */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span style={{ color: THEME.textMuted }}>
                          {lbl("نسبة إنجاز الخدمات", "Services Completion")}
                        </span>
                        <span className="font-mono font-bold tabular-nums" style={{ color: THEME.text }}>
                          {selectedFollowupRecord.doneCount}/{selectedFollowupRecord.totalDefs} ({selectedFollowupRecord.totalDefs > 0 ? Math.round((selectedFollowupRecord.doneCount / selectedFollowupRecord.totalDefs) * 100) : 0}%)
                          {selectedFollowupRecord.activeCount > 0 ? ` · ${selectedFollowupRecord.activeCount} ${lbl("جارية", "active")}` : ""}
                          {selectedFollowupRecord.requestedCount > 0 ? ` · ${selectedFollowupRecord.requestedCount} ${lbl("مطلوبة", "req")}` : ""}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: THEME.surfaceSubtle }}>
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${selectedFollowupRecord.totalDefs > 0 ? Math.round((selectedFollowupRecord.doneCount / selectedFollowupRecord.totalDefs) * 100) : 0}%`,
                            backgroundColor: selectedFollowupRecord.isCompleted ? "#059669" : "#0284c7",
                          }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Interactive 3D Aircraft & Ground Services Simulation */}
                  <div
                    className="rounded-xl border overflow-hidden"
                    style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}
                  >
                    <div
                      className="px-3 py-2 flex items-center justify-between gap-2 border-b"
                      style={{ borderColor: THEME.borderLight }}
                    >
                      <span className="text-xs font-bold truncate" style={{ color: THEME.text }}>
                        {lbl("محاكاة الطائرة والخدمات", "3D Flight Simulation")}
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowSim3d((v) => !v)}
                        className="px-2.5 py-1 min-h-[32px] rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
                        style={{
                          backgroundColor: THEME.surfaceSubtle,
                          borderColor: THEME.borderLight,
                          color: THEME.text,
                        }}
                      >
                        <span>{showSim3d ? lbl("إخفاء", "Hide") : lbl("عرض", "Show")}</span>
                        {showSim3d ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </button>
                    </div>

                    {showSim3d && (
                      <div className="p-2 sm:p-2.5">
                        <Handling3DSimulationViewer
                          record={selectedFollowupRecord}
                          fleet={fleet}
                          settings={settings}
                          serviceDefs={serviceDefs}
                          lang={normalizedGsLang}
                          canManage={canManage}
                          THEME={THEME}
                        />
                      </div>
                    )}
                  </div>

                  {/* Movement & Fueling Cards */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div
                      className="rounded-xl border p-3.5 space-y-2"
                      style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}
                    >
                      <div className="text-xs font-bold flex items-center gap-1.5" style={{ color: THEME.text }}>
                        <Navigation className="w-3.5 h-3.5 text-sky-500" />
                        <span>{lbl("حركة الطائرة (Movement)", "Aircraft Movement")}</span>
                      </div>
                      <div className="space-y-1.5">
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 text-center font-mono text-[11px]">
                          {[
                            { label: lbl("إغلاق الباب", "Door Close"), val: selectedFollowupRecord.movement?.doorClose },
                            { label: "Chocks Off", val: selectedFollowupRecord.movement?.chocksOff },
                            { label: "Push Back", val: selectedFollowupRecord.movement?.pushBack },
                            { label: "Taxi", val: selectedFollowupRecord.movement?.taxi },
                            { label: "Airborne", val: selectedFollowupRecord.movement?.airborne },
                          ].map((m) => (
                            <div
                              key={m.label}
                              className="p-2 rounded-lg border"
                              style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight }}
                            >
                              <div className="text-[9.5px] font-sans truncate" style={{ color: THEME.textMuted }}>
                                {m.label}
                              </div>
                              <div className="font-bold mt-0.5 tabular-nums" style={{ color: m.val ? THEME.text : THEME.textMuted }}>
                                {m.val || "—"}
                              </div>
                            </div>
                          ))}
                        </div>
                        <div className="grid grid-cols-2 gap-1.5 text-center font-mono text-[11px]">
                          {[
                            { label: lbl("هبوط (Touchdown)", "Touchdown"), val: selectedFollowupRecord.movement?.touchdown },
                            { label: lbl("تشوكس أون (Chocks On)", "Chocks On"), val: selectedFollowupRecord.movement?.chocksOn },
                          ].map((m) => (
                            <div
                              key={m.label}
                              className="p-2 rounded-lg border"
                              style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight }}
                            >
                              <div className="text-[9.5px] font-sans text-emerald-600 dark:text-emerald-400">
                                {m.label}
                              </div>
                              <div className="font-bold mt-0.5 tabular-nums" style={{ color: m.val ? THEME.text : THEME.textMuted }}>
                                {m.val || "—"}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                      {selectedFollowupRecord.movement?.mvtMessage && (
                        <pre
                          dir="ltr"
                          className="p-2 rounded-lg border font-mono text-[10px] whitespace-pre-wrap overflow-x-auto"
                          style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight, color: THEME.text }}
                        >
                          {selectedFollowupRecord.movement.mvtMessage}
                        </pre>
                      )}
                    </div>

                    <div
                      className="rounded-xl border p-3.5 space-y-2"
                      style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}
                    >
                      <div className="flex items-center justify-between">
                        <div className="text-xs font-bold flex items-center gap-1.5" style={{ color: THEME.text }}>
                          <Fuel className="w-3.5 h-3.5 text-amber-500" />
                          <span>{lbl("تعبئة الوقود", "Fueling")}</span>
                        </div>
                        <span className="font-mono text-[11px] font-bold" style={{ color: THEME.textMuted }}>
                          {selectedFollowupRecord.fueling?.quantity ? `${selectedFollowupRecord.fueling.quantity}` : "—"}
                        </span>
                      </div>
                      <div className="space-y-1">
                        {normalizeServiceRounds(selectedFollowupRecord.fueling).map((fr, idx) => (
                          <div
                            key={fr.id || idx}
                            className="grid grid-cols-3 gap-1.5 p-1.5 rounded-lg border text-center font-mono text-[11px]"
                            style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight }}
                          >
                            <div>
                              <span className="text-[9.5px] font-sans block" style={{ color: THEME.textMuted }}>
                                {lbl("طلب", "Req")} #{idx + 1}
                              </span>
                              <b style={{ color: THEME.text }}>{fr.requestTime || "—"}</b>
                            </div>
                            <div>
                              <span className="text-[9.5px] font-sans block" style={{ color: THEME.textMuted }}>
                                {lbl("بدء", "Start")}
                              </span>
                              <b style={{ color: THEME.text }}>{fr.startTime || "—"}</b>
                            </div>
                            <div>
                              <span className="text-[9.5px] font-sans block" style={{ color: THEME.textMuted }}>
                                {lbl("انتهاء", "End")}
                              </span>
                              <b style={{ color: THEME.text }}>{fr.endTime || "—"}</b>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* All Services Breakdown Grid */}
                  <div
                    className="rounded-xl border p-3.5 space-y-2.5"
                    style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}
                  >
                    <div className="text-xs font-bold" style={{ color: THEME.text }}>
                      {lbl("تفاصيل جميع الخدمات والتواقيت", "Services & Timings Follow-up")}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {serviceDefs.map((def) => {
                        const s = selectedFollowupRecord.services[def.key] || {};
                        const rounds = normalizeServiceRounds(s);
                        const summary = summarizeServiceFromRounds(rounds, s.status);
                        const statusColor =
                          summary.status === "COMPLETED"
                            ? "#059669"
                            : summary.status === "IN_PROGRESS"
                            ? "#0284c7"
                            : summary.status === "REQUESTED"
                            ? "#d97706"
                            : THEME.textMuted;
                        const statusLabel =
                          summary.status === "COMPLETED"
                            ? lbl("مكتملة", "Done")
                            : summary.status === "IN_PROGRESS"
                            ? lbl("جارية", "Active")
                            : summary.status === "REQUESTED"
                            ? lbl("مطلوبة", "Requested")
                            : lbl("لم تُطلب", "Idle");
                        return (
                          <div
                            key={def.key}
                            className="rounded-lg border p-2.5 space-y-1.5"
                            style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight }}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-[11.5px] truncate" style={{ color: THEME.text }}>
                                {lbl(def.ar, def.en)}
                              </span>
                              <span className="text-[10px] font-bold shrink-0" style={{ color: statusColor }}>
                                {statusLabel}
                              </span>
                            </div>
                            {rounds.map((rd, idx) => (
                              <div key={rd.id || idx} className="flex items-center justify-between gap-1 text-[10.5px] font-mono tabular-nums" style={{ color: THEME.textMuted }}>
                                <span>#{idx + 1}</span>
                                <span>R: <b style={{ color: THEME.text }}>{rd.requestTime || "—"}</b></span>
                                <span>S: <b style={{ color: THEME.text }}>{rd.startTime || "—"}</b></span>
                                <span>E: <b style={{ color: THEME.text }}>{rd.endTime || "—"}</b></span>
                              </div>
                            ))}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Per-Flight Updates & Handover Log */}
                  {(selectedFollowupRecord.events?.length > 0 ||
                    (Array.isArray(selectedFollowupRecord.flight?.groundServices?.handoverLog) &&
                      selectedFollowupRecord.flight.groundServices.handoverLog.length > 0) ||
                    selectedFollowupRecord.notes) && (
                    <div
                      className="rounded-xl border p-3.5 space-y-2"
                      style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}
                    >
                      <div className="text-xs font-bold flex items-center gap-1.5" style={{ color: THEME.text }}>
                        <ArrowLeftRight className="w-3.5 h-3.5 text-amber-500" />
                        <span>{lbl("ملاحظات وسجل التحديثات لهذه الرحلة", "Flight Notes & Updates Log")}</span>
                      </div>
                      {selectedFollowupRecord.notes && (
                        <div className="p-2 rounded-lg border text-[11px]" style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight, color: THEME.text }}>
                          {selectedFollowupRecord.notes}
                        </div>
                      )}
                      {selectedFollowupRecord.events?.length > 0 && (
                        <div className="space-y-1 max-h-40 overflow-y-auto">
                          {selectedFollowupRecord.events.map((ev, idx) => (
                            <div
                              key={ev.id || idx}
                              className="px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-2 text-[11px]"
                              style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight }}
                            >
                              <span className="truncate" style={{ color: THEME.text }}>
                                {biText(normalizedGsLang, ev.textAr || "", ev.textEn || "")}
                              </span>
                              <span className="font-mono text-[10px] shrink-0" style={{ color: THEME.textMuted }}>
                                {ev.at ? String(ev.at).slice(11, 16) + "Z" : "—"}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Live Latest Flight Service Updates Panel (Click any row to open in Follow-up) */}
          <div
            className="rounded-xl border p-3.5 space-y-2.5"
            style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <Bell className="w-4 h-4 text-amber-500 shrink-0" />
                <span className="text-xs font-bold" style={{ color: THEME.text }}>
                  {lbl("آخر تحديثات الرحلات المباشرة", "Live Flight Service Updates")}
                </span>
                <span className="text-[10.5px] font-mono tabular-nums" style={{ color: THEME.textMuted }}>
                  ({filteredLiveEvents.length})
                  {lastSyncedAt ? ` · ${lastSyncedAt}` : ""}
                </span>
                {liveUpdateNotice && (
                  <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                    · {lbl("تحديث جديد", "Updated")} {liveUpdateNotice}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <select
                  value={eventFilter}
                  onChange={(e) => setEventFilter(e.target.value)}
                  aria-label={lbl("تصفية التحديثات", "Filter Live Updates")}
                  className="px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold min-h-[34px]"
                  style={{
                    backgroundColor: THEME.surfaceSubtle,
                    borderColor: THEME.borderLight,
                    color: THEME.text,
                  }}
                >
                  <option value="ALL">{lbl("كل التحديثات", "All Updates")}</option>
                  <option value="service">{lbl("الخدمات", "Services")}</option>
                  <option value="fueling">{lbl("الوقود", "Fueling")}</option>
                  <option value="movement">{lbl("حركة الطائرة", "Movement")}</option>
                  <option value="save">{lbl("الحفظ والتسليم", "Save / Handover")}</option>
                </select>

                <button
                  type="button"
                  onClick={() => setAutoSync((v) => !v)}
                  className={`px-2.5 py-1.5 rounded-lg border text-[10.5px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition min-h-[34px] ${
                    autoSync
                      ? "bg-emerald-600 text-white border-emerald-600"
                      : "hover:bg-black/5 dark:hover:bg-white/5"
                  }`}
                  style={autoSync ? undefined : { borderColor: THEME.borderLight, color: THEME.text }}
                  title={lbl("تحديث تلقائي مستمر كل 6 ثوانٍ", "Continuous live auto-sync every 6s")}
                >
                  {autoSync ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                  <span>{autoSync ? lbl("تلقائي نشط", "Auto On") : lbl("متوقف", "Paused")}</span>
                </button>

                <button
                  type="button"
                  disabled={isSyncingFeed}
                  onClick={() => syncFromGoogleSheets(false)}
                  className="px-2.5 py-1.5 rounded-lg border text-[10.5px] font-bold inline-flex items-center gap-1 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer disabled:opacity-50 min-h-[34px]"
                  style={{ borderColor: THEME.borderLight, color: THEME.text }}
                  title={lbl("جلب آخر تحديثات الخدمات الآن", "Refresh service updates now")}
                >
                  <RefreshCw className={`w-3 h-3 ${isSyncingFeed ? "animate-spin" : ""}`} />
                  <span>{lbl("تحديث", "Sync")}</span>
                </button>
              </div>
            </div>

            {filteredLiveEvents.length === 0 ? (
              <div className="py-4 text-center text-[11px]" style={{ color: THEME.textMuted }}>
                {lbl("لا توجد تحديثات مطابقة للفلتر الحالي", "No service updates match this filter")}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5 max-h-[240px] overflow-y-auto">
                {filteredLiveEvents.map((ev) => (
                  <button
                    key={ev.id || `${ev.flightNo}-${ev.at}`}
                    type="button"
                    onClick={() => {
                      if (ev.flight?.id) {
                        setFollowupFlightId(String(ev.flight.id));
                      }
                    }}
                    className="w-full text-start px-2.5 py-2 rounded-lg border flex items-center justify-between gap-2 text-[11px] hover:bg-black/5 dark:hover:bg-white/5 transition cursor-pointer"
                    style={{
                      backgroundColor: THEME.surfaceSubtle,
                      borderColor: THEME.borderLight,
                    }}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono font-bold text-sky-600 dark:text-sky-400">
                          {ev.flightNo}
                        </span>
                        <span className="font-mono text-[10px]" style={{ color: THEME.textMuted }}>
                          {ev.reg}
                        </span>
                        {ev.userName && (
                          <span className="text-[10px] font-semibold" style={{ color: THEME.textMuted }}>
                            · {ev.userName}
                          </span>
                        )}
                      </div>
                      <div className="truncate mt-0.5" style={{ color: THEME.text }}>
                        {biText(normalizedGsLang, ev.textAr || "", ev.textEn || "")}
                      </div>
                    </div>
                    <span className="font-mono text-[10px] tabular-nums shrink-0" style={{ color: THEME.textMuted }}>
                      {ev.at ? String(ev.at).slice(11, 16) + "Z" : "—"}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ══════════════════ TAB 2: PREVIOUS / COMPLETED FLIGHTS (Managers Only) ══════════════════ */}
      {canManage && activeTab === "REPORTS" && (
      <div className="space-y-4">
        {/* Notice if search matches flights that are NOT completed yet */}
        {incompleteMatchesInReportSearch > 0 && (
          <div
            className="rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
            style={{ backgroundColor: "rgba(245,158,11,0.09)", borderColor: "rgba(245,158,11,0.35)" }}
          >
            <span className="font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              {lbl(
                `يوجد (${incompleteMatchesInReportSearch}) رحلة مطابقة للبحث لم تكتمل بعد — لا يظهر تقريرها إلا بعد اكتمال الرحلة.`,
                `${incompleteMatchesInReportSearch} matching flight(s) are not completed yet — reports appear only after completion.`
              )}
            </span>
            <button
              type="button"
              onClick={() => {
                setFollowupSearch(searchQuery);
                setFollowupStatusFilter("ALL");
                setDashboardTab("FOLLOWUP");
              }}
              className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold cursor-pointer shrink-0"
            >
              {lbl("متابعة في تبويب الرحلات", "Open in Follow-up")}
            </button>
          </div>
        )}

        {/* 4-Column KPI Strip (Completed Flights Only) */}
        <div
          className="rounded-xl border grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x rtl:lg:divide-x-reverse"
          style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}
        >
          <div className="p-3.5 sm:p-4 space-y-1" style={{ borderColor: THEME.borderLight }}>
            <div className="text-[11px]" style={{ color: THEME.textMuted }}>
              {lbl("الرحلات المكتملة", "Completed Flights")}
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums" style={{ color: THEME.text }}>
              {kpis.totalFlights}
            </div>
            <div className="text-[11px] tabular-nums" style={{ color: THEME.textMuted }}>
              {kpis.fullDone} {lbl("مكتملة بالكامل", "fully completed")}
            </div>
          </div>
          <div className="p-3.5 sm:p-4 space-y-1" style={{ borderColor: THEME.borderLight }}>
            <div className="text-[11px]" style={{ color: THEME.textMuted }}>
              {lbl("المشرفون النشطون", "Active Supervisors")}
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums" style={{ color: THEME.text }}>
              {kpis.activeSupervisors}
            </div>
            <div className="text-[11px] tabular-nums" style={{ color: THEME.textMuted }}>
              {kpis.handovers} {lbl("هاند أوفر", "handovers")}
            </div>
          </div>
          <div className="p-3.5 sm:p-4 space-y-1" style={{ borderColor: THEME.borderLight }}>
            <div className="text-[11px]" style={{ color: THEME.textMuted }}>
              {lbl("الخدمات والطلبات", "Services & Requests")}
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums" style={{ color: THEME.text }}>
              {kpis.doneServices}
              <span className="text-sm font-normal ms-1" style={{ color: THEME.textMuted }}>
                / {kpis.totalSlots}
              </span>
            </div>
            <div className="text-[11px] tabular-nums" style={{ color: THEME.textMuted }}>
              {kpis.totalRounds} {lbl("إجمالي الطلبات المسجلة", "total requests logged")}
            </div>
          </div>
          <div className="p-3.5 sm:p-4 space-y-1" style={{ borderColor: THEME.borderLight }}>
            <div className="text-[11px]" style={{ color: THEME.textMuted }}>
              {lbl("متوسط الاستجابة والوقود", "Avg Response & Fueling")}
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums" style={{ color: THEME.text }}>
              {kpis.avgResp !== null ? `${kpis.avgResp}m` : "—"}
            </div>
            <div className="text-[11px] tabular-nums" style={{ color: THEME.textMuted }}>
              {lbl("طلب ← بدء", "Req → Start")} · {kpis.fuelingCount} {lbl("وقود", "fuel")}
            </div>
          </div>
        </div>

      {/* Empty State */}
      {baseFilteredRecords.length === 0 ? (
        <div
          className="rounded-xl border py-12 px-6 text-center space-y-2.5"
          style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}
        >
          <p className="text-sm font-semibold" style={{ color: THEME.text }}>
            {lbl("لا توجد تقارير لرحلات مكتملة ضمن الفلتر الحالي", "No completed flight reports match the current filters")}
          </p>
          <p className="text-[11px]" style={{ color: THEME.textMuted }}>
            {lbl(
              "تظهر التقارير هنا تلقائياً فقط بعد اكتمال جميع خدمات الرحلة.",
              "Reports appear here automatically once all flight services are completed."
            )}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {canManage && (
              <button
                type="button"
                onClick={() => openManagerEditor(null)}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                {lbl("تسجيل خدمات رحلة من هنا", "Log Flight Services")}
              </button>
            )}
            {onSwitchToHandling && (
              <button
                type="button"
                onClick={onSwitchToHandling}
                className="px-4 py-2 rounded-lg bg-[#16325c] hover:bg-[#1e4075] text-white text-xs font-semibold cursor-pointer"
              >
                {lbl("فتح بطاقة المناولة", "Open Handling Card")}
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {/* Per-User Breakdown */}
            <div
              className="lg:col-span-7 rounded-xl border p-4 flex flex-col gap-3"
              style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h5 className="text-xs font-semibold" style={{ color: THEME.text }}>
                    {lbl("الأداء حسب اسم المستخدم", "Activity by User Name")}
                  </h5>
                  <p className="text-[11px]" style={{ color: THEME.textMuted }}>
                    {lbl("اضغط على أي اسم لتصفية تقاريره", "Click any name to filter")}
                  </p>
                </div>
                {selectedUser !== "ALL" && (
                  <button
                    type="button"
                    onClick={() => setSelectedUser("ALL")}
                    className="text-[11px] font-semibold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                  >
                    {lbl("عرض الكل", "Show All")}
                  </button>
                )}
              </div>
              <div className="divide-y overflow-y-auto max-h-[280px]" style={{ borderColor: THEME.borderLight }}>
                {userStats.map((u) => {
                  const pct = Math.max(4, Math.round((u.flightsCount / maxUserFlights) * 100));
                  const isSelected = selectedUser === u.name;
                  return (
                    <button
                      key={u.name}
                      type="button"
                      onClick={() => setSelectedUser(isSelected ? "ALL" : u.name)}
                      className={`w-full text-start py-2.5 px-2 transition cursor-pointer flex flex-col gap-1.5 rounded-md ${
                        isSelected ? "bg-sky-500/10" : "hover:bg-black/5 dark:hover:bg-white/5"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-xs truncate" style={{ color: isSelected ? "#0284c7" : THEME.text }}>
                          {u.name}
                        </span>
                        <span className="font-mono text-[11px] tabular-nums whitespace-nowrap shrink-0" style={{ color: THEME.textMuted }}>
                          <b style={{ color: THEME.text }}>{u.flightsCount}</b> {lbl("رحلة", "flt")} · {u.doneServices}/{u.flightsCount * serviceDefs.length} · {u.totalRounds} {lbl("طلب", "req")}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full overflow-hidden" style={{ backgroundColor: THEME.surfaceSubtle }}>
                        <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: isSelected ? "#0284c7" : "#16325c" }} />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Services Performance */}
            <div
              className="lg:col-span-5 rounded-xl border p-4 flex flex-col gap-3"
              style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}
            >
              <div>
                <h5 className="text-xs font-semibold" style={{ color: THEME.text }}>
                  {lbl("معدلات الخدمات والوقود", "Services & Fueling Summary")}
                </h5>
                <p className="text-[11px]" style={{ color: THEME.textMuted }}>
                  {lbl("المنجز / المسجل · إجمالي الطلبات · متوسط الاستجابة", "Done / Logged · Total Req · Avg Response")}
                </p>
              </div>
              <div className="divide-y overflow-y-auto max-h-[280px]" style={{ borderColor: THEME.borderLight }}>
                {serviceStats.map((s) => {
                  const pct = Math.round((s.logged / maxServiceLogged) * 100);
                  return (
                    <div key={s.key} className="py-2 space-y-1">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-semibold truncate" style={{ color: THEME.text }}>
                          {lbl(s.ar, s.en)}
                        </span>
                        <span className="font-mono tabular-nums whitespace-nowrap shrink-0" style={{ color: THEME.textMuted }}>
                          {s.done}/{s.logged}
                          {s.roundsTotal > s.logged ? ` · ${s.roundsTotal}×` : ""}
                          {s.avgR2S !== null ? ` · ${s.avgR2S}m` : ""}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full overflow-hidden" style={{ backgroundColor: THEME.surfaceSubtle }}>
                        <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: s.key === "fueling" ? "#d97706" : "#059669" }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Reports Grouped by User / Table */}
          <div
            className="rounded-xl border overflow-hidden"
            style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}
          >
            <div
              className="px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2"
              style={{ borderColor: THEME.borderLight }}
            >
              <div className="flex items-center gap-2">
                <h5 className="text-xs font-semibold" style={{ color: THEME.text }}>
                  {selectedUser === "ALL"
                    ? lbl("التقارير المعبأة من المستخدمين", "Filled Reports by Users")
                    : `${lbl("تقارير:", "Reports:")} ${selectedUser}`}
                </h5>
                <span className="text-[11px] font-mono tabular-nums" style={{ color: THEME.textMuted }}>
                  · {filteredRecords.length}
                </span>
              </div>
              <div
                className="inline-flex items-center p-0.5 rounded-lg border"
                style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight }}
              >
                <button
                  type="button"
                  onClick={() => setViewMode("BY_USER")}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
                    viewMode === "BY_USER" ? "bg-sky-600 text-white" : ""
                  }`}
                  style={viewMode === "BY_USER" ? undefined : { color: THEME.textMuted }}
                >
                  <Users className="w-3 h-3" />
                  <span>{lbl("حسب المستخدم", "By User")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("TABLE")}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
                    viewMode === "TABLE" ? "bg-sky-600 text-white" : ""
                  }`}
                  style={viewMode === "TABLE" ? undefined : { color: THEME.textMuted }}
                >
                  <Layers className="w-3 h-3" />
                  <span>{lbl("جدول موحد", "All Rows")}</span>
                </button>
              </div>
            </div>

            {viewMode === "BY_USER" ? (
              <div className="divide-y" style={{ borderColor: THEME.borderLight }}>
                {visibleUserGroups.map((u, idx) => {
                  const open = isUserExpanded(u.name, idx);
                  return (
                    <div key={u.name}>
                      <button
                        type="button"
                        onClick={() => toggleUserGroup(u.name, open)}
                        className="w-full px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-start hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                      >
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="font-semibold text-xs" style={{ color: THEME.text }}>
                            {u.name}
                          </span>
                          <span className="text-[11px] font-mono tabular-nums" style={{ color: THEME.textMuted }}>
                            · {u.flightsCount} {lbl("تقرير", "rpt")} · {u.doneServices}/{u.flightsCount * serviceDefs.length} · {u.totalRounds} {lbl("طلب", "req")} · {u.handoverCount} HO
                          </span>
                        </div>
                        {open ? (
                          <ChevronUp className="w-4 h-4 shrink-0" style={{ color: THEME.textMuted }} />
                        ) : (
                          <ChevronDown className="w-4 h-4 shrink-0" style={{ color: THEME.textMuted }} />
                        )}
                      </button>
                      {open && (
                        <div className="overflow-x-auto border-t" style={{ borderColor: THEME.borderLight }}>
                          <ReportTable
                            records={u.records}
                            showUserCol={false}
                            serviceDefs={serviceDefs}
                            fleet={fleet}
                            settings={settings}
                            canManage={canManage}
                            onPreviewFlight={onPreviewFlight}
                            onEditFlight={openManagerEditor}
                            onOpenHistory={(flight) => setHistoryTarget(flight)}
                            onOpenFlightInHandling={onOpenFlightInHandling}
                            THEME={THEME}
                            lbl={lbl}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <ReportTable
                  records={filteredRecords}
                  showUserCol={true}
                  serviceDefs={serviceDefs}
                  fleet={fleet}
                  settings={settings}
                  canManage={canManage}
                  onPreviewFlight={onPreviewFlight}
                  onEditFlight={openManagerEditor}
                  onOpenHistory={(flight) => setHistoryTarget(flight)}
                  onOpenFlightInHandling={onOpenFlightInHandling}
                  THEME={THEME}
                  lbl={lbl}
                />
              </div>
            )}
          </div>
        </>
      )}
      </div>
      )}

      {/* Manager Direct Add / Edit Services & Timings Modal */}
      {editorOpen && (
        <div
          className="fixed inset-0 z-[1000] bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
          onClick={() => setEditorOpen(false)}
        >
          <div
            dir={normalizedGsLang === "en" ? "ltr" : "rtl"}
            className="w-full max-w-4xl max-h-[92vh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden"
            style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="px-4 py-3 border-b flex items-center justify-between gap-2"
              style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight }}
            >
              <span className="text-sm font-bold" style={{ color: THEME.text }}>
                {lbl("تسجيل وتعديل خدمات وتواقيت رحلة (لوحة المدير)", "Log & Edit Flight Services (Manager)")}
              </span>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="p-1.5 rounded hover:bg-black/10 cursor-pointer"
                style={{ color: THEME.textMuted }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto flex-1 p-4 space-y-4 text-xs">
              {/* Flight & Supervisor Selector */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold" style={{ color: THEME.textMuted }}>
                    {lbl("التاريخ", "Date")}
                  </label>
                  <input
                    type="date"
                    value={editorDate}
                    onChange={(e) => {
                      const d = e.target.value;
                      setEditorDate(d);
                      const first = safeArray(flights).find(
                        (f) =>
                          f &&
                          f.status !== "CANCELLED" &&
                          (String(f.std || "").slice(0, 10) === d ||
                            String(f.sta || "").slice(0, 10) === d)
                      );
                      loadFlightIntoEditor(first || null);
                    }}
                    className="w-full px-2.5 py-2 rounded-lg border font-mono font-bold text-xs"
                    style={{
                      backgroundColor: THEME.surfaceSubtle,
                      borderColor: THEME.borderLight,
                      color: THEME.text,
                    }}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold" style={{ color: THEME.textMuted }}>
                    {lbl("الرحلة", "Flight")}
                  </label>
                  <select
                    value={editorFlightId}
                    onChange={(e) => {
                      const fl = editorFlightsForDate.find(
                        (f) => String(f.id) === String(e.target.value)
                      );
                      loadFlightIntoEditor(fl || null);
                    }}
                    className="w-full px-2.5 py-2 rounded-lg border font-mono font-bold text-xs"
                    style={{
                      backgroundColor: THEME.surfaceSubtle,
                      borderColor: THEME.borderLight,
                      color: THEME.text,
                    }}
                  >
                    <option value="">{lbl("— اختر الرحلة —", "— Select Flight —")}</option>
                    {editorFlightsForDate.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.flightNo} ({f.dep}→{f.arr}) {f.acft}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold" style={{ color: THEME.textMuted }}>
                    {lbl("اسم المشرف / المستخدم", "Supervisor / User")}
                  </label>
                  <select
                    value={editorSupervisor}
                    onChange={(e) => setEditorSupervisor(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border text-xs font-semibold"
                    style={{
                      backgroundColor: THEME.surfaceSubtle,
                      borderColor: THEME.borderLight,
                      color: THEME.text,
                    }}
                  >
                    <option value={currentSupervisor}>{currentSupervisor}</option>
                    {users
                      .filter((u) => u.name !== currentSupervisor)
                      .map((u) => (
                        <option key={u.name} value={u.name}>
                          {u.name}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              {/* ATA / ATD / Notes */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold" style={{ color: THEME.textMuted }}>
                    ATA
                  </label>
                  <input
                    type="text"
                    value={editorAta}
                    onChange={(e) => setEditorAta(e.target.value)}
                    placeholder="HH:MM"
                    maxLength={5}
                    className="w-full px-2.5 py-1.5 rounded-lg border font-mono text-center"
                    style={{
                      backgroundColor: THEME.surfaceSubtle,
                      borderColor: THEME.borderLight,
                      color: THEME.text,
                    }}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold" style={{ color: THEME.textMuted }}>
                    ATD
                  </label>
                  <input
                    type="text"
                    value={editorAtd}
                    onChange={(e) => setEditorAtd(e.target.value)}
                    placeholder="HH:MM"
                    maxLength={5}
                    className="w-full px-2.5 py-1.5 rounded-lg border font-mono text-center"
                    style={{
                      backgroundColor: THEME.surfaceSubtle,
                      borderColor: THEME.borderLight,
                      color: THEME.text,
                    }}
                  />
                </div>
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-[11px] font-bold" style={{ color: THEME.textMuted }}>
                    {lbl("ملاحظات", "Notes")}
                  </label>
                  <input
                    type="text"
                    value={editorNotes}
                    onChange={(e) => setEditorNotes(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border"
                    style={{
                      backgroundColor: THEME.surfaceSubtle,
                      borderColor: THEME.borderLight,
                      color: THEME.text,
                    }}
                  />
                </div>
              </div>

              {/* Fueling (multi-round) */}
              <div
                className="rounded-xl border p-3 space-y-2"
                style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold flex items-center gap-1.5" style={{ color: THEME.text }}>
                    <Fuel className="w-3.5 h-3.5 text-amber-500" />
                    {lbl("تعبئة الوقود", "Fueling")}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setEditorFuelRounds((p) => [
                        ...p,
                        { id: `f_${Date.now()}`, requestTime: nowUtcHM(), startTime: "", endTime: "" },
                      ])
                    }
                    className="text-[10.5px] font-bold text-amber-600 dark:text-amber-400 flex items-center gap-0.5 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> {lbl("طلب إضافي", "Add Request")}
                  </button>
                </div>
                {editorFuelRounds.map((fr, idx) => (
                  <div key={fr.id || idx} className="grid grid-cols-4 gap-1.5 items-center">
                    <input
                      type="text"
                      value={fr.requestTime}
                      onChange={(e) =>
                        setEditorFuelRounds((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, requestTime: e.target.value } : x))
                        )
                      }
                      placeholder={lbl("طلب HH:MM", "Req")}
                      maxLength={5}
                      className="px-2 py-1 rounded border font-mono text-center"
                      style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight, color: THEME.text }}
                    />
                    <input
                      type="text"
                      value={fr.startTime}
                      onChange={(e) =>
                        setEditorFuelRounds((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, startTime: e.target.value } : x))
                        )
                      }
                      placeholder={lbl("بدء HH:MM", "Start")}
                      maxLength={5}
                      className="px-2 py-1 rounded border font-mono text-center"
                      style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight, color: THEME.text }}
                    />
                    <input
                      type="text"
                      value={fr.endTime}
                      onChange={(e) =>
                        setEditorFuelRounds((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, endTime: e.target.value } : x))
                        )
                      }
                      placeholder={lbl("انتهاء HH:MM", "End")}
                      maxLength={5}
                      className="px-2 py-1 rounded border font-mono text-center"
                      style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight, color: THEME.text }}
                    />
                    {idx === 0 ? (
                      <input
                        type="text"
                        value={editorFuelQty}
                        onChange={(e) => setEditorFuelQty(e.target.value)}
                        placeholder="Qty (L)"
                        className="px-2 py-1 rounded border font-mono text-center"
                        style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight, color: THEME.text }}
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          setEditorFuelRounds((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="text-rose-500 text-[10.5px] font-bold cursor-pointer"
                      >
                        {lbl("حذف", "Remove")}
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {/* All Services (default + custom) with Multi-Round Support */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {serviceDefs.map((def) => {
                  const rList = editorSvcs[def.key] || [
                    { id: "r_1", requestTime: "", startTime: "", endTime: "" },
                  ];
                  return (
                    <div
                      key={def.key}
                      className="rounded-xl border p-2.5 space-y-1.5"
                      style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold truncate" style={{ color: THEME.text }}>
                          {lbl(def.ar, def.en)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setEditorSvcs((prev) => ({
                              ...prev,
                              [def.key]: [
                                ...(prev[def.key] || []),
                                { id: `r_${Date.now()}`, requestTime: nowUtcHM(), startTime: "", endTime: "" },
                              ],
                            }))
                          }
                          className="text-[10px] font-bold text-sky-600 dark:text-sky-400 flex items-center gap-0.5 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" /> {lbl("تكرار الطلب", "Add Round")}
                        </button>
                      </div>
                      {rList.map((rd, idx) => (
                        <div key={rd.id || idx} className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              setEditorSvcs((prev) => ({
                                ...prev,
                                [def.key]: prev[def.key].map((x, i) =>
                                  i === idx ? { ...x, requestTime: nowUtcHM() } : x
                                ),
                              }))
                            }
                            className="p-1 text-sky-500 cursor-pointer shrink-0"
                            title={lbl("الطلب الآن", "Stamp Req")}
                          >
                            <Clock className="w-3 h-3" />
                          </button>
                          <input
                            type="text"
                            value={rd.requestTime}
                            onChange={(e) =>
                              setEditorSvcs((prev) => ({
                                ...prev,
                                [def.key]: prev[def.key].map((x, i) =>
                                  i === idx ? { ...x, requestTime: e.target.value } : x
                                ),
                              }))
                            }
                            placeholder={lbl("طلب", "Req")}
                            maxLength={5}
                            className="w-full px-1 py-1 rounded border font-mono text-[11px] text-center"
                            style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight, color: THEME.text }}
                          />
                          <input
                            type="text"
                            value={rd.startTime}
                            onChange={(e) =>
                              setEditorSvcs((prev) => ({
                                ...prev,
                                [def.key]: prev[def.key].map((x, i) =>
                                  i === idx ? { ...x, startTime: e.target.value } : x
                                ),
                              }))
                            }
                            placeholder={lbl("بدء", "Start")}
                            maxLength={5}
                            className="w-full px-1 py-1 rounded border font-mono text-[11px] text-center"
                            style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight, color: THEME.text }}
                          />
                          <input
                            type="text"
                            value={rd.endTime}
                            onChange={(e) =>
                              setEditorSvcs((prev) => ({
                                ...prev,
                                [def.key]: prev[def.key].map((x, i) =>
                                  i === idx ? { ...x, endTime: e.target.value } : x
                                ),
                              }))
                            }
                            placeholder={lbl("انتهاء", "End")}
                            maxLength={5}
                            className="w-full px-1 py-1 rounded border font-mono text-[11px] text-center"
                            style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight, color: THEME.text }}
                          />
                          {rList.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setEditorSvcs((prev) => ({
                                  ...prev,
                                  [def.key]: prev[def.key].filter((_, i) => i !== idx),
                                }))
                              }
                              className="p-1 text-rose-500 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            </div>

            <div
              className="px-4 py-3 border-t flex items-center justify-end gap-2"
              style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight }}
            >
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="px-4 py-2 rounded-lg border text-xs font-semibold cursor-pointer"
                style={{ borderColor: THEME.borderLight, color: THEME.textMuted }}
              >
                {lbl("إلغاء", "Cancel")}
              </button>
              <button
                type="button"
                disabled={editorSaving || !editorFlightId}
                onClick={handleSaveEditorModal}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{lbl("تحديث وحفظ", "Update & Save")}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Update History Timeline Modal (Managers Only) */}
      <UpdateHistoryModal
        open={Boolean(historyTarget)}
        onClose={() => setHistoryTarget(null)}
        title={lbl("سجل تحديثات خدمات الرحلة", "Handling Update History")}
        subtitle={
          historyTarget
            ? `${historyTarget.flightNo || "FLT"} · ${historyTarget.acft || "—"}`
            : ""
        }
        record={
          historyTarget
            ? {
                ...(historyTarget.groundServices || {}),
                updateHistory:
                  historyTarget.groundServices?.updateHistory ||
                  historyTarget.updateHistory ||
                  [],
                lastUpdatedBy:
                  historyTarget.groundServices?.lastUpdatedBy ||
                  historyTarget.groundServices?.updatedBy ||
                  "",
                lastUpdatedAt:
                  historyTarget.groundServices?.lastUpdatedAt ||
                  historyTarget.groundServices?.updatedAt ||
                  "",
                lastUpdatedSource: "Handling Dashboard",
              }
            : null
        }
      />
    </div>
  );
}

function ReportTable({
  records,
  showUserCol,
  serviceDefs,
  fleet,
  settings,
  canManage,
  onPreviewFlight,
  onEditFlight,
  onOpenHistory,
  onOpenFlightInHandling,
  THEME,
  lbl,
}) {
  return (
    <table className="w-full text-[11px] border-collapse">
      <thead>
        <tr
          className="border-b text-[10.5px]"
          style={{
            backgroundColor: THEME.surfaceSubtle,
            borderColor: THEME.borderLight,
            color: THEME.textMuted,
          }}
        >
          {showUserCol && (
            <th className="py-2 px-3 text-start font-semibold whitespace-nowrap">
              {lbl("المستخدم", "User")}
            </th>
          )}
          <th className="py-2 px-3 text-start font-semibold whitespace-nowrap">
            {lbl("التاريخ", "Date")}
          </th>
          <th className="py-2 px-3 text-start font-semibold whitespace-nowrap">
            {lbl("الرحلة", "Flight")}
          </th>
          <th className="py-2 px-3 text-start font-semibold whitespace-nowrap">
            {lbl("المسار", "Route")}
          </th>
          <th className="py-2 px-3 text-center font-semibold whitespace-nowrap">
            {lbl("الخدمات", "Services")}
          </th>
          <th className="py-2 px-3 text-center font-semibold whitespace-nowrap">
            {lbl("الحركة (OFF/AIR)", "Movement")}
          </th>
          <th className="py-2 px-3 text-center font-semibold whitespace-nowrap">
            {lbl("الوقود", "Fueling")}
          </th>
          <th className="py-2 px-3 text-center font-semibold whitespace-nowrap">
            {lbl("الحالة", "Status")}
          </th>
          <th className="py-2 px-3 text-center font-semibold whitespace-nowrap">
            {lbl("الشيت والإجراءات", "Sheet & Actions")}
          </th>
        </tr>
      </thead>
      <tbody className="divide-y" style={{ borderColor: THEME.borderLight }}>
        {records.map((r) => {
          const fRounds = normalizeServiceRounds(r.fueling).filter(
            (rd) => rd.requestTime || rd.startTime || rd.endTime
          );
          const fuelText =
            fRounds.length > 0
              ? `${fRounds[fRounds.length - 1].requestTime || "—"}/${fRounds[fRounds.length - 1].startTime || "—"}/${fRounds[fRounds.length - 1].endTime || "—"}${fRounds.length > 1 ? ` (${fRounds.length}×)` : ""}`
              : r.fueling.quantity || "—";
          const svcSummaryTitle = serviceDefs
            .map((d) => {
              const rds = normalizeServiceRounds(r.services[d.key] || {}).filter(
                (x) => x.requestTime || x.startTime || x.endTime
              );
              if (rds.length === 0) return null;
              const txt = rds
                .map((x) => `${x.requestTime || "-"}/${x.startTime || "-"}/${x.endTime || "-"}`)
                .join(" | ");
              return `${lbl(d.ar, d.en)}: ${txt}`;
            })
            .filter(Boolean)
            .join("\n");

          return (
            <tr
              key={r.id}
              className="hover:bg-black/5 dark:hover:bg-white/5 transition"
              style={{ borderColor: THEME.borderLight }}
            >
              {showUserCol && (
                <td
                  className="py-2 px-3 font-semibold whitespace-nowrap"
                  style={{ color: THEME.text }}
                  title={
                    r.contributors.length > 1
                      ? `${lbl("المشاركون:", "Contributors:")} ${r.contributors.join(" · ")}`
                      : undefined
                  }
                >
                  {r.userName}
                  {r.contributors.length > 1 && (
                    <span className="ms-1 font-mono text-[10px] font-normal" style={{ color: THEME.textMuted }}>
                      +{r.contributors.length - 1}
                    </span>
                  )}
                </td>
              )}
              <td className="py-2 px-3 font-mono tabular-nums whitespace-nowrap" style={{ color: THEME.textMuted }}>
                {r.date || "—"}
              </td>
              <td className="py-2 px-3 whitespace-nowrap">
                <span className="font-mono font-bold text-sky-600 dark:text-sky-400">{r.flightNo}</span>
                <span className="ms-1.5 font-mono text-[10.5px]" style={{ color: THEME.textMuted }}>
                  {r.reg}
                </span>
              </td>
              <td className="py-2 px-3 font-mono whitespace-nowrap" style={{ color: THEME.text }}>
                {r.dep} → {r.arr}
              </td>
              <td
                className="py-2 px-3 font-mono font-bold text-center tabular-nums whitespace-nowrap"
                title={svcSummaryTitle || undefined}
                style={{
                  color:
                    r.doneCount === r.totalDefs && r.totalDefs > 0
                      ? "#059669"
                      : r.doneCount > 0 || r.activeCount > 0
                      ? "#d97706"
                      : THEME.textMuted,
                }}
              >
                {r.doneCount}/{r.totalDefs}
                {r.totalRoundsCount > r.loggedServicesCount && (
                  <span className="ms-1 text-[10px] text-sky-600 dark:text-sky-400">
                    ({r.totalRoundsCount}×)
                  </span>
                )}
              </td>
              <td className="py-2 px-3 font-mono text-center tabular-nums whitespace-nowrap text-[10.5px]" style={{ color: THEME.textMuted }}>
                {r.movement?.chocksOff || r.movement?.airborne || r.movement?.pushBack || r.movement?.taxi
                  ? `${r.movement.chocksOff || "—"} / ${r.movement.airborne || "—"}`
                  : r.atd || "—"}
              </td>
              <td className="py-2 px-3 font-mono text-center tabular-nums whitespace-nowrap" style={{ color: THEME.textMuted }}>
                {fuelText}
              </td>
              <td
                className="py-2 px-3 text-center whitespace-nowrap font-semibold text-[10.5px]"
                style={{
                  color:
                    r.sheetStatus === "HANDED_OVER"
                      ? "#d97706"
                      : r.sheetStatus === "SAVED"
                      ? "#059669"
                      : r.sheetStatus === "DEP_SAVED"
                      ? "#0284c7"
                      : THEME.textMuted,
                }}
              >
                {r.sheetStatus === "HANDED_OVER"
                  ? lbl("مُسلّم (HO)", "Handed Over")
                  : r.sheetStatus === "SAVED"
                  ? lbl("محفوظ", "Saved")
                  : r.sheetStatus === "DEP_SAVED"
                  ? lbl("تم الإقلاع", "DEP Saved")
                  : lbl("قيد المتابعة", "In Progress")}
              </td>
              <td className="py-2 px-3">
                <div className="flex items-center justify-center gap-1 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => onPreviewFlight?.(r.flight)}
                    className="px-2 py-1 rounded bg-[#16325c] hover:bg-[#1e4075] text-white text-[10.5px] font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Eye className="w-3 h-3" />
                    <span>{lbl("عرض الشيت", "Sheet")}</span>
                  </button>
                  {canManage && onEditFlight && (
                    <button
                      type="button"
                      onClick={() => onEditFlight(r.flight)}
                      className="p-1.5 rounded border hover:bg-black/5 cursor-pointer"
                      style={{ borderColor: THEME.borderLight, color: THEME.text }}
                      title={lbl("تعديل وتحديث الخدمات", "Edit & Update Services")}
                    >
                      <Edit3 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    </button>
                  )}
                  {canManage && onOpenHistory && (
                    <button
                      type="button"
                      onClick={() => onOpenHistory(r.flight)}
                      className="p-1.5 rounded border hover:bg-black/5 cursor-pointer"
                      style={{ borderColor: THEME.borderLight, color: THEME.text }}
                      title={lbl("سجل التحديثات (الهستوري)", "Update History")}
                    >
                      <History className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      printGroundHandlingSheet({ flight: r.flight, fleet, settings })
                    }
                    className="p-1.5 rounded border hover:bg-black/5 cursor-pointer"
                    style={{ borderColor: THEME.borderLight, color: THEME.text }}
                    title={lbl("طباعة النموذج / PDF", "Print Form / PDF")}
                  >
                    <Printer className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadGroundHandlingSheetHtml({ flight: r.flight, fleet, settings })
                    }
                    className="p-1 rounded border hover:bg-black/5 cursor-pointer"
                    style={{ borderColor: THEME.borderLight, color: THEME.text }}
                    title={lbl("تحميل", "Download")}
                  >
                    <Download className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  </button>
                  {onOpenFlightInHandling && (
                    <button
                      type="button"
                      onClick={() => onOpenFlightInHandling(r.flight)}
                      className="p-1 rounded border hover:bg-black/5 cursor-pointer"
                      style={{ borderColor: THEME.borderLight, color: THEME.text }}
                      title={lbl("فتح في بطاقة المناولة", "Open in Handling Card")}
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    </button>
                  )}
                </div>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export default GroundServicesManagerDashboard;
