/* ═══════════════════════════════════════════════════════════
 * CREW PORTAL MOBILE-FIRST REPORTS HUB
 * Full parity with main ReportsModule (Crew Hours, Full Report,
 * Completed Flights, Duty Time, FTL Pilots/Flights, JL Photos,
 * System & Dept Reports, Analytics Charts) in a clean mobile UI.
 * Works offline from cached data with client-side PDF & CSV.
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useMemo, useEffect } from "react";
import {
  BarChart3,
  Users,
  Plane,
  Clock,
  AlertTriangle,
  Camera,
  Layers,
  TrendingUp,
  Download,
  Stamp,
  FileX,
  Lock,
  Search,
  CheckCircle2,
  Eye,
  Trash2,
  Edit,
  X,
  SlidersHorizontal,
  RefreshCw,
} from "lucide-react";
import { generateReportRefNo, printBilingualReport } from "../utils/reportPrint";
import { fmtDuty, safeArray, todayISO } from "../utils/helpers";
import { can as checkPerm } from "../config/permissions";
import { showToast } from "../utils/dialog";
import { ChartsModule } from "../modules/ChartsModule";
import { SystemDepartmentReports } from "./SystemDepartmentReports";
import {
  getCrewCumulativeSummary,
  getExecutedFlightFtlSummary,
} from "../utils/multiSectorFtl";
import {
  getActiveFtlConfig,
  FTL_CONFIG_CHANGED_EVENT,
} from "../utils/ftlConfig";
import {
  fetchJlPhotos,
  listJlPhotosSync,
  resolveJlPhotoPreviewUrl,
  JL_PHOTOS_EVENT,
  deleteJlPhoto,
  downloadPhotoAsset,
} from "../utils/journeyLogPhotosService";

function logoToDisplayUrl(url) {
  if (!url) return "";
  if (url.startsWith("data:")) return url;
  const match = url.match(/[?&]id=([^&]+)/);
  if (match) return `https://lh3.googleusercontent.com/d/${match[1]}`;
  const pathMatch = url.match(/\/d\/([^/]+)/);
  if (pathMatch) return `https://lh3.googleusercontent.com/d/${pathMatch[1]}`;
  return url;
}

const POS_SHORT_MAP = {
  captain: "CPT",
  firstOfficer: "FO",
  observer: "OBS",
  tri: "TRI",
  fa1: "FA1",
  fa2: "FA2",
  flightAttendant: "FA",
  engineer: "ENG1",
  security: "SEC",
  loadmaster: "LMC",
  flightDispatcher: "FD",
};

const POS_ORDER = [
  "CPT",
  "FO",
  "OBS",
  "TRI",
  "FA1",
  "FA2",
  "FA",
  "ENG1",
  "SEC",
  "LMC",
  "FD",
];

const isCompleted = (f) => {
  const a = f?.actual || {};
  return Boolean(a.std && a.sta && !a.cancelled && f?.status !== "CANCELLED");
};

const addMinutes = (iso, mins) => {
  if (!iso) return null;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return null;
  return new Date(d.getTime() + mins * 60000).toISOString();
};

export function PortalReportsView({
  flights = [],
  crew = [],
  fleet = [],
  camoList = [],
  melList = [],
  roster = [],
  standby = [],
  leave = [],
  training = [],
  users = [],
  roles = [],
  settings = {},
  user = null,
  myCrewData = {},
  previewCrewPortal = false,
  canViewAll = false,
  canEditCompleted = false,
  canExportStamp = false,
  canExportNoStamp = true,
  quickCompletableFlights = [],
  onEditFlight,
  THEME,
  lbl,
}) {
  const canViewCharts =
    previewCrewPortal ||
    checkPerm(user, "charts.view") ||
    checkPerm(user, "portal.completed_flights");

  const [activeSubTab, setActiveSubTab] = useState("crewHours");
  const [fromDate, setFromDate] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return d.toISOString().slice(0, 10);
  });
  const [toDate, setToDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [selectedAcft, setSelectedAcft] = useState("");
  const [timezone, setTimezone] = useState("UTC");
  const [searchTerm, setSearchTerm] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);

  const availableCrew = useMemo(() => {
    if (canViewAll) return crew || [];
    const targetId = myCrewData?.id || user?.crewId;
    if (!targetId) return [];
    const self = (crew || []).find((c) => String(c.id) === String(targetId));
    return self ? [self] : [];
  }, [crew, user?.crewId, myCrewData?.id, canViewAll]);

  const isLimited = !canViewAll;
  const [selectedCrew, setSelectedCrew] = useState(
    () => myCrewData?.id || user?.crewId || ""
  );

  useEffect(() => {
    if (isLimited && availableCrew.length === 1) {
      setSelectedCrew(availableCrew[0].id);
    } else if (!selectedCrew && myCrewData?.id) {
      setSelectedCrew(myCrewData.id);
    } else if (!selectedCrew && availableCrew.length > 0 && !canViewAll) {
      setSelectedCrew(availableCrew[0].id);
    }
  }, [isLimited, availableCrew, myCrewData?.id, selectedCrew, canViewAll]);

  const [ftlReportMode, setFtlReportMode] = useState("pilots");
  const [ftlOnlyExceeded, setFtlOnlyExceeded] = useState(false);
  const [ftlCfgTick, setFtlCfgTick] = useState(0);
  const [busyPdf, setBusyPdf] = useState(false);
  const [quickCompleteId, setQuickCompleteId] = useState("");
  const [reportRefNo, setReportRefNo] = useState(() =>
    generateReportRefNo(activeSubTab, false)
  );

  useEffect(() => {
    setReportRefNo(generateReportRefNo(activeSubTab, false));
  }, [activeSubTab]);

  /* JL Photos */
  const [jlPhotos, setJlPhotos] = useState(() => listJlPhotosSync());
  const [previewJlPhoto, setPreviewJlPhoto] = useState(null);
  const [loadingJlPhotos, setLoadingJlPhotos] = useState(false);

  useEffect(() => {
    let mounted = true;
    setLoadingJlPhotos(true);
    fetchJlPhotos()
      .then((list) => {
        if (mounted && Array.isArray(list)) setJlPhotos(list);
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setLoadingJlPhotos(false);
      });
    const onUpdated = (e) => {
      if (Array.isArray(e?.detail)) setJlPhotos(e.detail);
      else setJlPhotos(listJlPhotosSync());
    };
    const onCfg = () => setFtlCfgTick((n) => n + 1);
    window.addEventListener(JL_PHOTOS_EVENT, onUpdated);
    window.addEventListener(FTL_CONFIG_CHANGED_EVENT, onCfg);
    return () => {
      mounted = false;
      window.removeEventListener(JL_PHOTOS_EVENT, onUpdated);
      window.removeEventListener(FTL_CONFIG_CHANGED_EVENT, onCfg);
    };
  }, []);

  const activeFtlCfg = useMemo(
    () => getActiveFtlConfig(settings),
    [settings, ftlCfgTick]
  );

  const activeTimeFormat =
    settings?.timeFormat ||
    (typeof window !== "undefined" && window.__AEROOPS_TIME_FORMAT) ||
    "24";

  const fmtDate = (iso) => {
    if (!iso) return "—";
    const d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso).slice(0, 10);
    return `${String(d.getUTCDate()).padStart(2, "0")}-${String(
      d.getUTCMonth() + 1
    ).padStart(2, "0")}-${d.getUTCFullYear()}`;
  };

  const fmtTime = (iso) => {
    if (!iso) return "—";
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "—";
    const h = timezone === "UTC" ? d.getUTCHours() : d.getHours();
    const m = timezone === "UTC" ? d.getUTCMinutes() : d.getMinutes();
    if (activeTimeFormat === "12") {
      const ampm = h >= 12 ? "PM" : "AM";
      const h12 = h % 12 === 0 ? 12 : h % 12;
      return `${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${ampm}`;
    }
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  };

  const setPresetRange = (range) => {
    const today = new Date();
    const to = today.toISOString().slice(0, 10);
    if (range === "thisMonth") {
      const d = new Date(today.getFullYear(), today.getMonth(), 1);
      setFromDate(d.toISOString().slice(0, 10));
      setToDate(to);
    } else if (range === "last30") {
      const d = new Date(today);
      d.setDate(d.getDate() - 30);
      setFromDate(d.toISOString().slice(0, 10));
      setToDate(to);
    } else if (range === "thisYear") {
      const d = new Date(today.getFullYear(), 0, 1);
      setFromDate(d.toISOString().slice(0, 10));
      setToDate(to);
    } else if (range === "all") {
      setFromDate("2020-01-01");
      setToDate("2099-12-31");
    }
  };

  /* ─── Scoped base flights (respects canViewAll for restricted users on Full/Completed tabs) ─── */
  const scopedFlights = useMemo(() => {
    if (canViewAll) return flights || [];
    const cid = myCrewData?.id || user?.crewId;
    if (!cid) return flights || [];
    return (flights || []).filter((f) =>
      safeArray(f.crewSlots).some((s) => String(s.crewId) === String(cid))
    );
  }, [flights, canViewAll, myCrewData?.id, user?.crewId]);

  const fromTs = fromDate ? new Date(fromDate + "T00:00:00Z").getTime() : null;
  const toTs = toDate ? new Date(toDate + "T23:59:59Z").getTime() : null;
  const qLower = searchTerm.trim().toLowerCase();

  const matchesSearch = (f, com = "", sic = "") => {
    if (!qLower) return true;
    const acftType = (fleet || []).find((x) => x.reg === f.acft)?.type || "";
    return `${f.flightNo || ""} ${f.acft || ""} ${acftType} ${f.dep || ""} ${f.arr || ""} ${com} ${sic}`
      .toLowerCase()
      .includes(qLower);
  };

  /* ═══ 1. CREW HOURS ═══ */
  const crewHoursFiltered = useMemo(() => {
    if (!selectedCrew) return [];
    const result = [];
    (flights || []).forEach((f) => {
      if (selectedAcft && f.acft !== selectedAcft) return;
      if (!isCompleted(f)) return;
      const t = new Date(f.actual?.std || f.std).getTime();
      if (fromTs !== null && t < fromTs) return;
      if (toTs !== null && t > toTs) return;

      safeArray(f.crewSlots)
        .filter((s) => String(s.crewId) === String(selectedCrew))
        .forEach((slot) => {
          result.push({ flight: f, slot });
        });
    });
    return result.sort(
      (a, b) =>
        new Date(b.flight.actual?.std || b.flight.std).getTime() -
        new Date(a.flight.actual?.std || a.flight.std).getTime()
    );
  }, [flights, selectedCrew, selectedAcft, fromTs, toTs]);

  const crewHoursRows = useMemo(() => {
    return crewHoursFiltered
      .map(({ flight: f, slot }) => {
        const a = f.actual || {};
        const baseStd = a.std || f.std;
        const baseSta = a.sta || f.sta;
        const blockMin = Math.max(
          0,
          Math.round(
            (new Date(baseSta).getTime() - new Date(baseStd).getTime()) / 60000
          )
        );
        let flightMin = 0;
        if (a.takeoff && a.landing) {
          const tko = new Date(a.takeoff);
          const lnd = new Date(a.landing);
          if (!isNaN(tko.getTime()) && !isNaN(lnd.getTime())) {
            flightMin = Math.max(0, Math.round((lnd.getTime() - tko.getTime()) / 60000));
          }
        }
        const nightMin = Math.max(0, Number(a.night) || 0);
        const instrumentMin = Math.max(0, Number(a.instrument) || 0);
        const acftType = (fleet || []).find((x) => x.reg === f.acft)?.type || "—";
        const func = POS_SHORT_MAP[slot.position] || slot.position?.toUpperCase() || "—";
        const comSlot = safeArray(f.crewSlots).find((s) => s.position === "captain");
        const comMember = comSlot ? (crew || []).find((c) => c.id === comSlot.crewId) : null;
        const com = a.pic || comMember?.fullName || "—";
        if (!matchesSearch(f, com, "")) return null;

        return {
          id: `${f.id}-${slot.position}`,
          flightId: f.id,
          position: slot.position,
          date: fmtDate(baseStd),
          acftType,
          reg: f.acft || "—",
          flightNo: f.flightNo || "—",
          adep: f.dep || "—",
          ades: f.arr || "—",
          blockOff: fmtTime(baseStd),
          t_o: a.takeoff ? fmtTime(a.takeoff) : "—",
          lnd: a.landing ? fmtTime(a.landing) : "—",
          blockOn: fmtTime(baseSta),
          blockMin,
          block: blockMin > 0 ? fmtDuty(blockMin) : "—",
          flightMin,
          flight: flightMin > 0 ? fmtDuty(flightMin) : "—",
          nightMin,
          night: nightMin > 0 ? fmtDuty(nightMin) : "—",
          instrumentMin,
          instrument: instrumentMin > 0 ? fmtDuty(instrumentMin) : "—",
          func,
          com,
          showFlightTime: flightMin > 0,
          showNight: nightMin > 0,
          showInstrument: instrumentMin > 0,
        };
      })
      .filter(Boolean);
  }, [crewHoursFiltered, fleet, crew, timezone, activeTimeFormat, qLower]);

  const crewHoursSummary = useMemo(() => {
    const totals = {
      blockMin: 0,
      flightMin: 0,
      nightMin: 0,
      instrumentMin: 0,
      sectors: crewHoursRows.length,
      uniqueFlights: 0,
      byType: {},
      byPosition: {},
    };
    const seenFlights = new Set();
    crewHoursRows.forEach((r) => {
      if (!totals.byPosition[r.func]) {
        totals.byPosition[r.func] = {
          blockMin: 0,
          flightMin: 0,
          nightMin: 0,
          instrumentMin: 0,
          sectors: 0,
        };
      }
      totals.byPosition[r.func].blockMin += r.blockMin;
      totals.byPosition[r.func].flightMin += r.flightMin;
      totals.byPosition[r.func].nightMin += r.nightMin;
      totals.byPosition[r.func].instrumentMin += r.instrumentMin;
      totals.byPosition[r.func].sectors += 1;

      if (!seenFlights.has(r.flightId)) {
        seenFlights.add(r.flightId);
        totals.uniqueFlights += 1;
        totals.blockMin += r.blockMin;
        totals.flightMin += r.flightMin;
        totals.nightMin += r.nightMin;
        totals.instrumentMin += r.instrumentMin;
      }

      if (!totals.byType[r.acftType]) {
        totals.byType[r.acftType] = { block: 0, flight: 0, sectors: 0, _seenSet: new Set() };
      }
      if (!totals.byType[r.acftType]._seenSet.has(r.flightId)) {
        totals.byType[r.acftType]._seenSet.add(r.flightId);
        totals.byType[r.acftType].block += r.blockMin;
        totals.byType[r.acftType].flight += r.flightMin;
      }
      totals.byType[r.acftType].sectors += 1;
    });
    Object.values(totals.byType).forEach((v) => delete v._seenSet);
    return totals;
  }, [crewHoursRows]);

  /* ═══ 2 & 3. FULL REPORT & COMPLETED FLIGHTS ═══ */
  const completedFiltered = useMemo(() => {
    return scopedFlights
      .filter((f) => {
        if (selectedAcft && f.acft !== selectedAcft) return false;
        if (!isCompleted(f)) return false;
        const t = new Date(f.actual?.std || f.std).getTime();
        if (fromTs !== null && t < fromTs) return false;
        if (toTs !== null && t > toTs) return false;
        return true;
      })
      .sort(
        (a, b) =>
          new Date(b.actual?.std || b.std).getTime() -
          new Date(a.actual?.std || a.std).getTime()
      );
  }, [scopedFlights, selectedAcft, fromTs, toTs]);

  const fullReportRows = useMemo(() => {
    return completedFiltered
      .map((f) => {
        const a = f.actual || {};
        const baseStd = a.std || f.std;
        const baseSta = a.sta || f.sta;
        const blockMin = Math.max(
          0,
          Math.round((new Date(baseSta).getTime() - new Date(baseStd).getTime()) / 60000)
        );
        let flightMin = 0;
        if (a.takeoff && a.landing) {
          const tko = new Date(a.takeoff);
          const lnd = new Date(a.landing);
          if (!isNaN(tko.getTime()) && !isNaN(lnd.getTime())) {
            flightMin = Math.max(0, Math.round((lnd.getTime() - tko.getTime()) / 60000));
          }
        }
        const nightMin = Math.max(0, Number(a.night) || 0);
        const acftType = (fleet || []).find((x) => x.reg === f.acft)?.type || "—";
        const slots = safeArray(f.crewSlots).map((s) => ({
          ...s,
          member: (crew || []).find((c) => c.id === s.crewId),
        }));
        const com = a.pic || slots.find((s) => s.position === "captain")?.member?.fullName || "—";
        const sic = a.sic || slots.find((s) => s.position === "firstOfficer")?.member?.fullName || "—";
        if (!matchesSearch(f, com, sic)) return null;

        return {
          id: f.id,
          date: fmtDate(baseStd),
          acftType,
          reg: f.acft || "—",
          flightNo: f.flightNo || "—",
          adep: f.dep || "—",
          ades: f.arr || "—",
          blockOff: fmtTime(baseStd),
          t_o: a.takeoff ? fmtTime(a.takeoff) : "—",
          lnd: a.landing ? fmtTime(a.landing) : "—",
          blockOn: fmtTime(baseSta),
          blockMin,
          block: blockMin > 0 ? fmtDuty(blockMin) : "—",
          flightMin,
          flight: flightMin > 0 ? fmtDuty(flightMin) : "—",
          nightMin,
          com,
          sic,
        };
      })
      .filter(Boolean);
  }, [completedFiltered, fleet, crew, timezone, activeTimeFormat, qLower]);

  const fullReportSummary = useMemo(() => {
    const totals = { blockMin: 0, flightMin: 0, nightMin: 0, sectors: fullReportRows.length, byType: {} };
    fullReportRows.forEach((r) => {
      totals.blockMin += r.blockMin;
      totals.flightMin += r.flightMin;
      totals.nightMin += r.nightMin;
      if (!totals.byType[r.acftType]) {
        totals.byType[r.acftType] = { block: 0, flight: 0, sectors: 0 };
      }
      totals.byType[r.acftType].block += r.blockMin;
      totals.byType[r.acftType].flight += r.flightMin;
      totals.byType[r.acftType].sectors += 1;
    });
    return totals;
  }, [fullReportRows]);

  const fullReportByPosition = useMemo(() => {
    const byPos = {};
    completedFiltered.forEach((f) => {
      const a = f.actual || {};
      const baseStd = a.std || f.std;
      const baseSta = a.sta || f.sta;
      const blockMin = Math.max(
        0,
        Math.round((new Date(baseSta).getTime() - new Date(baseStd).getTime()) / 60000)
      );
      safeArray(f.crewSlots).forEach((s) => {
        if (!s.crewId) return;
        const pos = POS_SHORT_MAP[s.position] || s.position?.toUpperCase() || "—";
        if (!byPos[pos]) byPos[pos] = { blockMin: 0, sectors: 0 };
        byPos[pos].blockMin += blockMin;
        byPos[pos].sectors += 1;
      });
    });
    return byPos;
  }, [completedFiltered]);

  /* ═══ 4. DUTY TIME ═══ */
  const dutyTimeRows = useMemo(() => {
    if (!selectedCrew) return [];
    const result = [];
    (flights || []).forEach((f) => {
      if (selectedAcft && f.acft !== selectedAcft) return;
      if (!isCompleted(f)) return;
      const t = new Date(f.actual?.std || f.std).getTime();
      if (fromTs !== null && t < fromTs) return;
      if (toTs !== null && t > toTs) return;
      safeArray(f.crewSlots)
        .filter((s) => String(s.crewId) === String(selectedCrew))
        .forEach((slot) => result.push({ flight: f, slot }));
    });
    result.sort(
      (a, b) =>
        new Date(b.flight.actual?.std || b.flight.std).getTime() -
        new Date(a.flight.actual?.std || a.flight.std).getTime()
    );
    return result
      .map(({ flight: f, slot }) => {
        const a = f.actual || {};
        const scheduledStd = f.std;
        const actualSta = a.sta || f.sta;
        const dutyStartISO = addMinutes(scheduledStd, -60);
        const dutyEndISO = addMinutes(actualSta, 30);
        const dutyMin =
          dutyStartISO && dutyEndISO
            ? Math.max(
                0,
                Math.round(
                  (new Date(dutyEndISO).getTime() - new Date(dutyStartISO).getTime()) / 60000
                )
              )
            : 0;
        const acftType = (fleet || []).find((x) => x.reg === f.acft)?.type || "—";
        const func = POS_SHORT_MAP[slot.position] || slot.position?.toUpperCase() || "—";
        if (!matchesSearch(f)) return null;

        return {
          id: `${f.id}-${slot.position}`,
          flightId: f.id,
          date: fmtDate(f.std),
          acftType,
          reg: f.acft || "—",
          flightNo: f.flightNo || "—",
          adep: f.dep || "—",
          ades: f.arr || "—",
          stdSched: fmtTime(f.std),
          staActual: fmtTime(actualSta),
          dutyStart: fmtTime(dutyStartISO),
          dutyEnd: fmtTime(dutyEndISO),
          dutyMin,
          duty: dutyMin > 0 ? fmtDuty(dutyMin) : "—",
          func,
        };
      })
      .filter(Boolean);
  }, [flights, selectedCrew, selectedAcft, fromTs, toTs, fleet, timezone, activeTimeFormat, qLower]);

  const dutyTimeSummary = useMemo(() => {
    const totals = { dutyMin: 0, sectors: dutyTimeRows.length, byType: {} };
    const seen = new Set();
    dutyTimeRows.forEach((r) => {
      if (!seen.has(r.flightId)) {
        seen.add(r.flightId);
        totals.dutyMin += r.dutyMin;
      }
      if (!totals.byType[r.acftType]) {
        totals.byType[r.acftType] = { duty: 0, sectors: 0, _seen: new Set() };
      }
      if (!totals.byType[r.acftType]._seen.has(r.flightId)) {
        totals.byType[r.acftType]._seen.add(r.flightId);
        totals.byType[r.acftType].duty += r.dutyMin;
      }
      totals.byType[r.acftType].sectors += 1;
    });
    Object.values(totals.byType).forEach((v) => delete v._seen);
    return totals;
  }, [dutyTimeRows]);

  /* ═══ 5. FTL REPORTS ═══ */
  const ftlPilotRowsAll = useMemo(() => {
    return (availableCrew || []).map((member) => {
      const summary = getCrewCumulativeSummary(member.id, toDate || todayISO(), flights, {
        crewMember: member,
        crewList: crew,
        settings,
      });
      return {
        id: member.id,
        empNo: member.empNo || "",
        name: member.fullName || member.empNo || "—",
        role: member.role || "—",
        summary,
        isExceeded: Boolean(summary?.isExceeded),
        violations: summary?.violations || [],
      };
    });
  }, [availableCrew, toDate, flights, crew, settings, ftlCfgTick]);

  const ftlPilotRows = useMemo(() => {
    let base = ftlOnlyExceeded ? ftlPilotRowsAll.filter((r) => r.isExceeded) : ftlPilotRowsAll;
    if (qLower) {
      base = base.filter((r) => `${r.name} ${r.empNo} ${r.role}`.toLowerCase().includes(qLower));
    }
    return base;
  }, [ftlPilotRowsAll, ftlOnlyExceeded, qLower]);

  const ftlFlightRowsAll = useMemo(() => {
    return (completedFiltered || [])
      .map((f) =>
        getExecutedFlightFtlSummary(f, {
          crewList: crew,
          allFlights: flights,
          settings,
        })
      )
      .filter(Boolean);
  }, [completedFiltered, crew, flights, settings, ftlCfgTick]);

  const ftlFlightRows = useMemo(() => {
    let base = ftlOnlyExceeded ? ftlFlightRowsAll.filter((r) => r.isExceeded) : ftlFlightRowsAll;
    if (qLower) {
      base = base.filter((r) =>
        `${r.flightNo} ${r.acft} ${r.dep} ${r.arr} ${r.crewNames}`.toLowerCase().includes(qLower)
      );
    }
    return base;
  }, [ftlFlightRowsAll, ftlOnlyExceeded, qLower]);

  /* ═══ 6. JL PHOTOS ═══ */
  const filteredJlPhotos = useMemo(() => {
    const myCrewId = myCrewData?.id ? String(myCrewData.id) : user?.crewId ? String(user.crewId) : "";
    const myUserId = user?.id ? String(user.id) : "";
    return (jlPhotos || []).filter((p) => {
      if (!p) return false;
      if (!canViewAll) {
        const ownUpload =
          (myUserId && String(p.uploadedById) === myUserId) ||
          (myCrewId && String(p.crewId) === myCrewId);
        const linkedFlight = (flights || []).find((f) => String(f.id) === String(p.flightId));
        const onFlight =
          myCrewId &&
          linkedFlight &&
          safeArray(linkedFlight.crewSlots).some((s) => String(s.crewId) === myCrewId);
        if (!ownUpload && !onFlight) return false;
      }
      if (selectedAcft && String(p.acft || "").toUpperCase() !== String(selectedAcft).toUpperCase()) {
        return false;
      }
      const pDate = String(p.flightDate || p.capturedAt || "").slice(0, 10);
      if (fromDate && pDate && pDate < fromDate) return false;
      if (toDate && pDate && pDate > toDate) return false;
      if (!qLower) return true;
      return `${p.flightNo || ""} ${p.tflNo || ""} ${p.dep || ""} ${p.arr || ""} ${p.acft || ""} ${p.uploadedBy || ""} ${p.notes || ""}`
        .toLowerCase()
        .includes(qLower);
    });
  }, [jlPhotos, flights, user, myCrewData?.id, canViewAll, selectedAcft, fromDate, toDate, qLower]);

  const handleDownloadJlPhoto = async (photo) => {
    const src = resolveJlPhotoPreviewUrl(photo);
    if (!src) return;
    const fname = photo.fileName || `JL_${photo.flightNo || "FLT"}_${photo.flightDate || todayISO()}.jpg`;
    await downloadPhotoAsset(src, fname);
  };

  const handleDeleteJlPhoto = async (photo) => {
    try {
      const next = await deleteJlPhoto(photo.id);
      setJlPhotos(next);
      if (previewJlPhoto?.id === photo.id) setPreviewJlPhoto(null);
      showToast(lbl("تم حذف الصورة", "Photo deleted"), "success");
    } catch (err) {
      showToast(lbl("تعذر الحذف: ", "Delete failed: ") + (err?.message || err), "error");
    }
  };

  const personInfo = selectedCrew
    ? (crew || []).find((c) => String(c.id) === String(selectedCrew))
    : null;
  const personName = personInfo?.empNo
    ? `${personInfo.empNo} - ${personInfo.fullName}`
    : personInfo?.fullName || myCrewData?.fullName || "—";
  const periodLabel = `${fmtDate(fromDate)} - ${fmtDate(toDate)}`;
  const issueDate = fmtDate(new Date().toISOString());

  const hasAnyFlightTime = crewHoursRows.some((r) => r.showFlightTime);
  const hasAnyNight = crewHoursRows.some((r) => r.showNight);
  const hasAnyInstrument = crewHoursRows.some((r) => r.showInstrument);

  /* ═══ EXPORTS: CSV & PDF (100% Client-side, Offline Safe) ═══ */
  const handleExportCsv = () => {
    const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    let headers = [];
    let rows = [];
    let filePrefix = activeSubTab;

    if (activeSubTab === "crewHours") {
      headers = ["Date", "Type", "Reg", "Flight", "ADEP", "ADES", "OFF", "T/O", "LND", "ON", "Block", "FlightTime", "Night", "Func"];
      rows = crewHoursRows.map((r) => [
        r.date, r.acftType, r.reg, r.flightNo, r.adep, r.ades,
        r.blockOff, r.t_o, r.lnd, r.blockOn, r.block, r.flight, r.night, r.func,
      ]);
    } else if (activeSubTab === "fullReport" || activeSubTab === "completedFlights") {
      headers = ["Date", "Type", "Reg", "Flight", "ADEP", "ADES", "OFF", "T/O", "LND", "ON", "Block", "FlightTime", "COM", "SIC"];
      rows = fullReportRows.map((r) => [
        r.date, r.acftType, r.reg, r.flightNo, r.adep, r.ades,
        r.blockOff, r.t_o, r.lnd, r.blockOn, r.block, r.flight, r.com, r.sic,
      ]);
    } else if (activeSubTab === "dutyTime") {
      headers = ["Date", "Type", "Reg", "Flight", "ADEP", "ADES", "STD", "STA", "Duty Start", "Duty End", "Duty", "Func"];
      rows = dutyTimeRows.map((r) => [
        r.date, r.acftType, r.reg, r.flightNo, r.adep, r.ades,
        r.stdSched, r.staActual, r.dutyStart, r.dutyEnd, r.duty, r.func,
      ]);
    } else if (activeSubTab === "ftlReport") {
      filePrefix = `FTL_${ftlReportMode}`;
      if (ftlReportMode === "pilots") {
        headers = [
          "EmpNo", "Name", "Role", "Standard", "RefDate",
          "Rest Before", "Block", "FDP", "Max FDP", "Duty", "Rest After",
          "Duty 7d", "Duty 14d", "Duty 28d", "Block 28d", "Block Year", "Block 12M", "Days Off 7d", "Status",
        ];
        rows = ftlPilotRows.map((r) => {
          const s = r.summary;
          return [
            r.empNo, r.name, r.role, s?.standard || activeFtlCfg.standard, toDate,
            s?.restBeforeStr || "—", s?.totalBlockStr || "0h 00m", s?.fdpStr || "0h 00m",
            s?.maxFdpStr || "—", s?.dutyStr || "0h 00m", s?.restAfterStr || "—",
            s?.cumulativeDuty?.d7?.actual || "0h 00m",
            s?.cumulativeDuty?.d14?.actual || "0h 00m",
            s?.cumulativeDuty?.d28?.actual || "0h 00m",
            s?.cumulativeBlock?.d28?.actual || "0h 00m",
            s?.cumulativeBlock?.year?.actual || "0h 00m",
            s?.cumulativeBlock?.m12?.actual || "0h 00m",
            s?.cumulativeDaysOff?.d7?.actual ?? "—",
            r.isExceeded ? "EXCEEDED" : "OK",
          ];
        });
      } else {
        headers = ["Date", "Flight No", "Aircraft", "DEP", "ARR", "Crew", "Standard", "Block", "FDP", "Max FDP", "Duty", "Status"];
        rows = ftlFlightRows.map((r) => [
          r.date, r.flightNo, r.acft, r.dep, r.arr, r.crewNames,
          r.standard, r.blockStr, r.fdpStr, r.maxFdpStr, r.dutyStr,
          r.isExceeded ? "EXCEEDED" : "OK",
        ]);
      }
    }

    if (rows.length === 0) {
      showToast(lbl("لا توجد بيانات للتصدير", "No data rows to export"), "warning");
      return;
    }

    const csvContent =
      "\uFEFF" +
      [`"Ref. No.","${String(reportRefNo).replace(/"/g, '""')}"`, headers.map(esc).join(","), ...rows.map((r) => r.map(esc).join(","))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${filePrefix}_${fromDate}_${toDate}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    showToast(lbl("✅ تم تصدير ملف CSV بنجاح", "✅ CSV exported"), "success");
  };

  const handleExportPdf = async (showStamp = false) => {
    if (showStamp && !canExportStamp) return;
    if (!showStamp && !canExportNoStamp) return;
    setBusyPdf(true);
    try {
      let titleAr = "تقرير ساعات الطاقم";
      let titleEn = "Crew Hours Report";
      let metaPairs = [];
      let summaryCards = [];
      let columns = [];
      let rows = [];
      let totalsRow = null;
      let rowHighlightFn = null;

      if (activeSubTab === "crewHours") {
        titleAr = "تقرير ساعات الطيران للطاقم";
        titleEn = "Crew Hours Report";
        metaPairs = [
          { ar: "عضو الطاقم", en: "Crew Member", value: personName },
          { ar: "النطاق الزمني", en: "Timezone", value: timezone },
        ];
        summaryCards = [
          { ar: "القطاعات", en: "Sectors", value: crewHoursSummary.sectors },
          { ar: "ساعات البلوك", en: "Block Time", value: fmtDuty(crewHoursSummary.blockMin) },
          { ar: "ساعات الطيران", en: "Flight Time", value: fmtDuty(crewHoursSummary.flightMin) },
        ];
        columns = [
          { ar: "التاريخ", en: "Date" },
          { ar: "الطراز", en: "Type" },
          { ar: "التسجيل", en: "Reg" },
          { ar: "رقم الرحلة", en: "Flight No" },
          { ar: "المغادرة", en: "ADEP" },
          { ar: "الوصول", en: "ADES" },
          { ar: "بلوك أوف", en: "OFF" },
          { ar: "إقلاع", en: "T/O" },
          { ar: "هبوط", en: "LND" },
          { ar: "بلوك أون", en: "ON" },
          { ar: "البلوك", en: "BLOCK" },
          ...(hasAnyFlightTime ? [{ ar: "الطيران", en: "FLT" }] : []),
          ...(hasAnyNight ? [{ ar: "ليلي", en: "NIGHT" }] : []),
          ...(hasAnyInstrument ? [{ ar: "آلي", en: "INSTR" }] : []),
          { ar: "الوظيفة", en: "Func" },
        ];
        rows = crewHoursRows.map((r) => {
          const arr = [r.date, r.acftType, r.reg, r.flightNo, r.adep, r.ades, r.blockOff, r.t_o, r.lnd, r.blockOn, r.block];
          if (hasAnyFlightTime) arr.push(r.flight);
          if (hasAnyNight) arr.push(r.night);
          if (hasAnyInstrument) arr.push(r.instrument);
          arr.push(r.func);
          return arr;
        });
        totalsRow = [
          "الإجمالي / TOTAL", "", "", "", "", "", "", "", "", "",
          fmtDuty(crewHoursSummary.blockMin),
          ...(hasAnyFlightTime ? [fmtDuty(crewHoursSummary.flightMin)] : []),
          ...(hasAnyNight ? [fmtDuty(crewHoursSummary.nightMin)] : []),
          ...(hasAnyInstrument ? [fmtDuty(crewHoursSummary.instrumentMin)] : []),
          `${crewHoursSummary.sectors} S`,
        ];
      } else if (activeSubTab === "fullReport" || activeSubTab === "completedFlights") {
        const isComp = activeSubTab === "completedFlights";
        titleAr = isComp ? "تقرير الرحلات المنفذة" : "التقرير الشامل للرحلات";
        titleEn = isComp ? "Completed Flights Report" : "Full Report — All Flights";
        metaPairs = [
          { ar: "النطاق الزمني", en: "Timezone", value: timezone },
          { ar: "تصفية الطائرة", en: "Aircraft Filter", value: selectedAcft || "الكل / All" },
        ];
        summaryCards = [
          { ar: "إجمالي القطاعات", en: "Total Sectors", value: fullReportSummary.sectors },
          { ar: "إجمالي البلوك", en: "Total Block", value: fmtDuty(fullReportSummary.blockMin) },
          { ar: "إجمالي الطيران", en: "Total Flight", value: fmtDuty(fullReportSummary.flightMin) },
        ];
        columns = [
          { ar: "التاريخ", en: "Date" },
          { ar: "الطراز", en: "Type" },
          { ar: "التسجيل", en: "Reg" },
          { ar: "رقم الرحلة", en: "Flight No" },
          { ar: "المغادرة", en: "ADEP" },
          { ar: "الوصول", en: "ADES" },
          { ar: "بلوك أوف", en: "OFF" },
          { ar: "إقلاع", en: "T/O" },
          { ar: "هبوط", en: "LND" },
          { ar: "بلوك أون", en: "ON" },
          { ar: "البلوك", en: "BLOCK" },
          { ar: "الطيران", en: "FLT" },
          { ar: "قائد الرحلة", en: "COM", align: "start" },
          { ar: "الضابط الأول", en: "SIC", align: "start" },
        ];
        rows = fullReportRows.map((r) => [
          r.date, r.acftType, r.reg, r.flightNo, r.adep, r.ades,
          r.blockOff, r.t_o, r.lnd, r.blockOn, r.block, r.flight, r.com, r.sic,
        ]);
        totalsRow = [
          "الإجمالي / TOTAL", "", "", `${fullReportSummary.sectors} FLT`, "", "", "", "", "", "",
          fmtDuty(fullReportSummary.blockMin),
          fmtDuty(fullReportSummary.flightMin),
          "", "",
        ];
      } else if (activeSubTab === "dutyTime") {
        titleAr = "تقرير ساعات الخدمة للطاقم";
        titleEn = "Crew Duty Time Report";
        metaPairs = [
          { ar: "عضو الطاقم", en: "Crew Member", value: personName },
          { ar: "النطاق الزمني", en: "Timezone", value: timezone },
        ];
        summaryCards = [
          { ar: "القطاعات", en: "Sectors", value: dutyTimeSummary.sectors },
          { ar: "إجمالي ساعات الخدمة", en: "Total Duty Time", value: fmtDuty(dutyTimeSummary.dutyMin) },
        ];
        columns = [
          { ar: "التاريخ", en: "Date" },
          { ar: "الطراز", en: "Type" },
          { ar: "التسجيل", en: "Reg" },
          { ar: "رقم الرحلة", en: "Flight No" },
          { ar: "المغادرة", en: "ADEP" },
          { ar: "الوصول", en: "ADES" },
          { ar: "المجدول STD", en: "STD" },
          { ar: "الفعلي STA", en: "STA" },
          { ar: "بداية الخدمة", en: "Duty Start" },
          { ar: "نهاية الخدمة", en: "Duty End" },
          { ar: "مدة الخدمة", en: "Duty" },
          { ar: "الوظيفة", en: "Func" },
        ];
        rows = dutyTimeRows.map((r) => [
          r.date, r.acftType, r.reg, r.flightNo, r.adep, r.ades,
          r.stdSched, r.staActual, r.dutyStart, r.dutyEnd, r.duty, r.func,
        ]);
        totalsRow = [
          "الإجمالي / TOTAL", "", "", "", "", "", "", "", "", "",
          fmtDuty(dutyTimeSummary.dutyMin),
          "",
        ];
      } else if (ftlReportMode === "pilots") {
        titleAr = `تقرير التزام حدود الطيران FTL — الطيارين والطاقم (${activeFtlCfg.standard})`;
        titleEn = `FTL Compliance Report — Pilots & Crew (${activeFtlCfg.standard})`;
        metaPairs = [
          { ar: "المعيار", en: "FTL Standard", value: activeFtlCfg.standard },
          { ar: "تاريخ المرجع", en: "Ref Date", value: toDate },
        ];
        columns = [
          { ar: "الطاقم", en: "Pilot / Crew", align: "start" },
          { ar: "راحة قبل", en: "Rest B" },
          { ar: "البلوك", en: "Blk" },
          { ar: "FDP / الحد", en: "FDP/Max" },
          { ar: "الخدمة", en: "Duty" },
          { ar: "خدمة 7ي", en: "7d Duty" },
          { ar: "خدمة 14ي", en: "14d Duty" },
          { ar: "خدمة 28ي", en: "28d Duty" },
          { ar: "بلوك 28ي", en: "28d Blk" },
          { ar: "بلوك السنة", en: "Yr Blk" },
          { ar: "بلوك 12ش", en: "12M Blk" },
          { ar: "راحة 7ي", en: "7d Off" },
          { ar: "الحالة", en: "Status" },
        ];
        rows = ftlPilotRows.map((r) => {
          const s = r.summary;
          return [
            r.name || "—",
            s?.restBeforeStr || "—",
            s?.totalBlockStr || "0h00",
            `${s?.fdpStr || "0h00"} / ${s?.maxFdpStr || "—"}`,
            s?.dutyStr || "0h00",
            s?.cumulativeDuty?.d7?.actual || "0h00",
            s?.cumulativeDuty?.d14?.actual || "0h00",
            s?.cumulativeDuty?.d28?.actual || "0h00",
            s?.cumulativeBlock?.d28?.actual || "0h00",
            s?.cumulativeBlock?.year?.actual || "0h00",
            s?.cumulativeBlock?.m12?.actual || "0h00",
            String(s?.cumulativeDaysOff?.d7?.actual ?? "—"),
            r.isExceeded ? "تجاوز / EXCEEDED" : "مطابق / OK",
          ];
        });
        rowHighlightFn = (_, idx) => (ftlPilotRows[idx]?.isExceeded ? "danger" : "");
      } else {
        titleAr = `تقرير FTL للرحلات المنفذة (${activeFtlCfg.standard})`;
        titleEn = `FTL Report — Executed Flights (${activeFtlCfg.standard})`;
        metaPairs = [
          { ar: "المعيار", en: "FTL Standard", value: activeFtlCfg.standard },
        ];
        columns = [
          { ar: "التاريخ", en: "Date" },
          { ar: "رقم الرحلة", en: "Flt No" },
          { ar: "الطائرة", en: "Reg" },
          { ar: "المسار", en: "Route" },
          { ar: "الطاقم", en: "Crew", align: "start" },
          { ar: "البلوك", en: "Block" },
          { ar: "FDP / الحد", en: "FDP/Max" },
          { ar: "الخدمة", en: "Duty" },
          { ar: "الحالة", en: "Status" },
        ];
        rows = ftlFlightRows.map((r) => [
          r.date,
          r.flightNo,
          r.acft,
          `${r.dep}-${r.arr}`,
          r.crewNames || "—",
          r.blockStr,
          `${r.fdpStr} / ${r.maxFdpStr}`,
          r.dutyStr,
          r.isExceeded ? "تجاوز / EXCEEDED" : "مطابق / OK",
        ]);
        rowHighlightFn = (_, idx) => (ftlFlightRows[idx]?.isExceeded ? "danger" : "");
      }

      const nextRef = printBilingualReport({
        refNo: reportRefNo,
        reportKey: activeSubTab,
        titleAr,
        titleEn,
        periodLabel,
        issueDate,
        settings,
        withStamp: showStamp,
        metaPairs,
        summaryCards,
        columns,
        rows,
        totalsRow,
        rowHighlightFn,
      });
      setReportRefNo(generateReportRefNo(activeSubTab, true));
      showToast(lbl(`✅ تم تجهيز التقرير ثنائي اللغة (${nextRef})`, `✅ Bilingual report ready (${nextRef})`), "success");
    } catch (e) {
      showToast("Print failed: " + (e?.message || e), "error");
    } finally {
      setBusyPdf(false);
    }
  };

  const reportTabs = useMemo(() => {
    const list = [
      { id: "crewHours", icon: BarChart3, ar: "ساعات الطاقم", en: "Crew Hours" },
      { id: "fullReport", icon: Users, ar: "التقرير الشامل", en: "Full Report" },
      { id: "completedFlights", icon: Plane, ar: "الرحلات المنفذة", en: "Completed Flights" },
      { id: "dutyTime", icon: Clock, ar: "ساعات الخدمة", en: "Duty Time" },
      { id: "ftlReport", icon: AlertTriangle, ar: "تقارير FTL", en: "FTL Reports" },
      { id: "jlPhotos", icon: Camera, ar: "صور الجورني لوق", en: "JL Photos", badge: filteredJlPhotos.length },
      { id: "systemReports", icon: Layers, ar: "تقارير الأقسام", en: "Dept Reports" },
    ];
    if (canViewCharts) {
      list.push({ id: "charts", icon: TrendingUp, ar: "الإحصائيات", en: "Analytics" });
    }
    return list;
  }, [canViewCharts, filteredJlPhotos.length]);

  const showTableExports = ["crewHours", "fullReport", "completedFlights", "dutyTime", "ftlReport"].includes(activeSubTab);
  const showDateAndFilterBar = !["charts"].includes(activeSubTab);

  return (
    <div className="space-y-3 max-w-6xl mx-auto">
      {/* ═══ COMPACT MOBILE-FIRST NAVIGATION STRIP + ACTIONS ═══ */}
      <div
        className="p-2.5 sm:p-3 rounded-2xl border space-y-2.5 shadow-sm"
        style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}
      >
        {/* Horizontal Swipeable Report Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {reportTabs.map((rt) => {
            const Icon = rt.icon;
            const active = activeSubTab === rt.id;
            return (
              <button
                key={rt.id}
                type="button"
                onClick={() => setActiveSubTab(rt.id)}
                className="min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap flex items-center gap-1.5 shrink-0 border transition"
                style={
                  active
                    ? { background: THEME.gradient, color: "#ffffff", borderColor: "transparent" }
                    : { backgroundColor: THEME.bg, color: THEME.textMuted, borderColor: THEME.borderLight }
                }
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{lbl(rt.ar, rt.en)}</span>
                {rt.badge > 0 && (
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums ${active ? "bg-white/25 text-white" : "bg-sky-500/15 text-sky-500"}`}>
                    {rt.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Compact Period Presets + TZ + Filter Drawer Trigger + Mobile Export Buttons */}
        {showDateAndFilterBar && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t" style={{ borderColor: THEME.borderLight }}>
            <div className="flex items-center gap-1 flex-wrap">
              {[
                { r: "thisMonth", l: lbl("الشهر", "Month") },
                { r: "last30", l: lbl("30 يوم", "30d") },
                { r: "thisYear", l: lbl("السنة", "Year") },
                { r: "all", l: lbl("الكل", "All") },
              ].map((btn) => (
                <button
                  key={btn.r}
                  type="button"
                  onClick={() => setPresetRange(btn.r)}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-bold border transition hover:border-sky-500"
                  style={{ backgroundColor: THEME.surfaceSubtle, color: THEME.text, borderColor: THEME.borderLight }}
                >
                  {btn.l}
                </button>
              ))}

              <div
                className="inline-flex rounded-lg p-0.5 border font-mono"
                style={{ backgroundColor: THEME.bg, borderColor: THEME.borderLight }}
              >
                {["UTC", "Local"].map((tz) => (
                  <button
                    key={tz}
                    type="button"
                    onClick={() => setTimezone(tz)}
                    className="px-2 py-0.5 rounded-md text-[10.5px] font-bold transition"
                    style={
                      timezone === tz
                        ? { background: THEME.gradient, color: "white" }
                        : { color: THEME.textMuted }
                    }
                  >
                    {tz}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setFiltersOpen((v) => !v)}
                className="px-2.5 py-1 rounded-lg text-[11px] font-bold border flex items-center gap-1 transition"
                style={{
                  backgroundColor: filtersOpen ? THEME.accent : THEME.surfaceSubtle,
                  borderColor: THEME.borderLight,
                  color: filtersOpen ? "#ffffff" : THEME.text,
                }}
              >
                <SlidersHorizontal className="w-3 h-3" />
                <span>{lbl("تصفية", "Filter")}</span>
              </button>
            </div>

            {showTableExports && (
              <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto justify-end">
                <label className="inline-flex items-center gap-1 text-[10.5px] font-bold px-2 py-1 rounded-lg border" style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight, color: THEME.textMuted }}>
                  <span>{lbl("الإشاري:", "Ref:")}</span>
                  <input
                    type="text"
                    value={reportRefNo}
                    onChange={(e) => setReportRefNo(e.target.value)}
                    dir="ltr"
                    className="w-36 bg-transparent font-mono font-bold text-[11px] outline-none"
                    style={{ color: THEME.text }}
                  />
                </label>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="min-h-[36px] px-2.5 py-1 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-bold flex items-center justify-center gap-1 transition"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>CSV</span>
                </button>
                <button
                  type="button"
                  disabled={busyPdf || !canExportStamp}
                  onClick={() => handleExportPdf(true)}
                  className="min-h-[36px] px-2.5 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 text-white text-[11px] font-bold flex items-center justify-center gap-1 transition"
                >
                  <Stamp className="w-3.5 h-3.5" />
                  <span>{busyPdf ? "…" : lbl("PDF ختم", "Stamped")}</span>
                  {!canExportStamp && <Lock className="w-3 h-3" />}
                </button>
                <button
                  type="button"
                  disabled={busyPdf || !canExportNoStamp}
                  onClick={() => handleExportPdf(false)}
                  className="min-h-[36px] px-2.5 py-1 rounded-xl bg-slate-700 hover:bg-slate-800 disabled:opacity-45 text-white text-[11px] font-bold flex items-center justify-center gap-1 transition"
                >
                  <FileX className="w-3.5 h-3.5" />
                  <span>{busyPdf ? "…" : lbl("PDF عادي", "Plain")}</span>
                  {!canExportNoStamp && <Lock className="w-3 h-3" />}
                </button>
              </div>
            )}
          </div>
        )}

        {/* Collapsible Mobile Filter Drawer */}
        {showDateAndFilterBar && filtersOpen && (
          <div className="grid grid-cols-2 md:grid-cols-5 gap-2 pt-2 border-t" style={{ borderColor: THEME.borderLight }}>
            {(activeSubTab === "crewHours" || activeSubTab === "dutyTime") && (
              <div className="col-span-2 md:col-span-1">
                <label className="text-[10px] font-bold uppercase block mb-0.5" style={{ color: THEME.textMuted }}>
                  {lbl("عضو الطاقم", "Crew")} {isLimited && "🔒"}
                </label>
                <select
                  value={selectedCrew}
                  disabled={isLimited}
                  onChange={(e) => setSelectedCrew(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg text-xs border disabled:opacity-65"
                  style={{ backgroundColor: THEME.bg, borderColor: THEME.borderLight, color: THEME.text }}
                >
                  <option value="">{lbl("— اختر —", "— Select —")}</option>
                  {availableCrew.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.empNo ? `${c.empNo} - ` : ""}{c.fullName}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="text-[10px] font-bold uppercase block mb-0.5" style={{ color: THEME.textMuted }}>
                {lbl("من", "From")}
              </label>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg text-xs font-mono tabular-nums border"
                style={{ backgroundColor: THEME.bg, borderColor: THEME.borderLight, color: THEME.text }}
              />
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase block mb-0.5" style={{ color: THEME.textMuted }}>
                {lbl("إلى", "To")}
              </label>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg text-xs font-mono tabular-nums border"
                style={{ backgroundColor: THEME.bg, borderColor: THEME.borderLight, color: THEME.text }}
              />
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase block mb-0.5" style={{ color: THEME.textMuted }}>
                {lbl("الطائرة", "Aircraft")}
              </label>
              <select
                value={selectedAcft}
                onChange={(e) => setSelectedAcft(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg text-xs font-mono border"
                style={{ backgroundColor: THEME.bg, borderColor: THEME.borderLight, color: THEME.text }}
              >
                <option value="">{lbl("كل الطائرات", "All")}</option>
                {(fleet || []).map((a) => (
                  <option key={a.id || a.reg} value={a.reg}>
                    {a.reg}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase block mb-0.5" style={{ color: THEME.textMuted }}>
                {lbl("بحث", "Search")}
              </label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute top-2 start-2.5 opacity-50" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder={lbl("رحلة / مطار...", "Flt / ICAO...")}
                  className="w-full ps-7 pe-2.5 py-1.5 rounded-lg text-xs border"
                  style={{ backgroundColor: THEME.bg, borderColor: THEME.borderLight, color: THEME.text }}
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ═══ TAB 1: CREW HOURS ═══ */}
      {activeSubTab === "crewHours" && (
        <div className="space-y-2.5">
          {!selectedCrew ? (
            <div className="p-8 rounded-2xl border text-center" style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}>
              <Users className="w-9 h-9 mx-auto mb-2 opacity-40" style={{ color: THEME.textMuted }} />
              <div className="text-xs font-bold" style={{ color: THEME.text }}>
                {lbl("اختر عضو طاقم من التصفية لعرض ساعاته", "Select a crew member from Filter to view hours")}
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div className="p-2.5 rounded-xl border" style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}>
                  <div className="text-[10px] font-bold uppercase" style={{ color: THEME.textMuted }}>{lbl("القطاعات", "Sectors")}</div>
                  <div className="text-lg font-black font-mono tabular-nums" style={{ color: THEME.accent }}>{crewHoursSummary.uniqueFlights}</div>
                </div>
                <div className="p-2.5 rounded-xl border" style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}>
                  <div className="text-[10px] font-bold uppercase" style={{ color: THEME.textMuted }}>{lbl("البلوك", "Block")}</div>
                  <div className="text-lg font-black font-mono tabular-nums" style={{ color: THEME.text }}>{fmtDuty(crewHoursSummary.blockMin)}</div>
                </div>
                <div className="p-2.5 rounded-xl border" style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}>
                  <div className="text-[10px] font-bold uppercase" style={{ color: THEME.textMuted }}>{lbl("الطيران", "Flight")}</div>
                  <div className="text-lg font-black font-mono tabular-nums text-emerald-500">{fmtDuty(crewHoursSummary.flightMin)}</div>
                </div>
                <div className="p-2.5 rounded-xl border" style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}>
                  <div className="text-[10px] font-bold uppercase" style={{ color: THEME.textMuted }}>{lbl("الليلي", "Night")}</div>
                  <div className="text-lg font-black font-mono tabular-nums text-indigo-400">{fmtDuty(crewHoursSummary.nightMin)}</div>
                </div>
              </div>

              {Object.keys(crewHoursSummary.byPosition).length > 0 && (
                <div className="p-3 rounded-xl border space-y-2" style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}>
                  <div className="text-[11px] font-extrabold" style={{ color: THEME.text }}>
                    {lbl("الساعات حسب الوظيفة", "Hours by Position")} · {personName}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {Object.entries(crewHoursSummary.byPosition)
                      .sort(([a], [b]) => POS_ORDER.indexOf(a) - POS_ORDER.indexOf(b))
                      .map(([pos, d]) => (
                        <div key={pos} className="px-2.5 py-2 rounded-lg border flex items-center justify-between" style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight }}>
                          <div>
                            <div className="text-xs font-black font-mono" style={{ color: THEME.text }}>{pos}</div>
                            <div className="text-[10px] font-mono" style={{ color: THEME.textMuted }}>{d.sectors} sec</div>
                          </div>
                          <div className="text-xs font-black font-mono" style={{ color: THEME.accent }}>{fmtDuty(d.blockMin)}</div>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {crewHoursRows.length === 0 ? (
                <div className="p-6 rounded-xl border text-center text-xs" style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight, color: THEME.textMuted }}>
                  {lbl("لا توجد رحلات مطابقة في الفترة المحددة", "No matching records in selected range")}
                </div>
              ) : (
                <>
                  <div className="md:hidden space-y-2">
                    {crewHoursRows.map((r) => (
                      <div key={r.id} className="p-3 rounded-xl border space-y-1.5" style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}>
                        <div className="flex items-center justify-between font-mono text-xs">
                          <div className="flex items-center gap-1.5">
                            <span className="font-black" style={{ color: THEME.text }}>{r.flightNo}</span>
                            <span className="font-bold" style={{ color: THEME.accent }}>{r.reg}</span>
                            <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-500 text-[10px] font-bold">{r.func}</span>
                          </div>
                          <span className="text-[11px]" style={{ color: THEME.textMuted }}>{r.date}</span>
                        </div>
                        <div className="flex items-center justify-between text-xs font-mono font-bold">
                          <span style={{ color: THEME.text }}>{r.adep} → {r.ades}</span>
                          <span className="text-emerald-500">BLK {r.block} · FLT {r.flight}</span>
                        </div>
                        <div className="text-[10.5px] font-mono pt-1 border-t flex items-center justify-between" style={{ borderColor: THEME.borderLight, color: THEME.textMuted }}>
                          <span>OFF {r.blockOff} · T/O {r.t_o} · LND {r.lnd} · ON {r.blockOn}</span>
                          {r.nightMin > 0 && <span className="text-indigo-400">N {r.night}</span>}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="hidden md:block rounded-xl border overflow-hidden" style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}>
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead style={{ backgroundColor: THEME.surfaceSubtle }}>
                          <tr>
                            {["Date", "Type", "Reg", "Flt No", "ADEP", "ADES", "OFF", "T/O", "LND", "ON", "Block", "Flight", "Night", "Func"].map((h) => (
                              <th key={h} className="px-2.5 py-2 text-start font-bold whitespace-nowrap" style={{ color: THEME.textMuted }}>{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {crewHoursRows.map((r) => (
                            <tr key={r.id} className="border-t" style={{ borderColor: THEME.borderLight }}>
                              <td className="px-2.5 py-2 font-mono whitespace-nowrap">{r.date}</td>
                              <td className="px-2.5 py-2 whitespace-nowrap">{r.acftType}</td>
                              <td className="px-2.5 py-2 font-bold font-mono" style={{ color: THEME.accent }}>{r.reg}</td>
                              <td className="px-2.5 py-2 font-mono font-bold">{r.flightNo}</td>
                              <td className="px-2.5 py-2 font-mono">{r.adep}</td>
                              <td className="px-2.5 py-2 font-mono">{r.ades}</td>
                              <td className="px-2.5 py-2 font-mono">{r.blockOff}</td>
                              <td className="px-2.5 py-2 font-mono">{r.t_o}</td>
                              <td className="px-2.5 py-2 font-mono">{r.lnd}</td>
                              <td className="px-2.5 py-2 font-mono">{r.blockOn}</td>
                              <td className="px-2.5 py-2 font-mono font-bold">{r.block}</td>
                              <td className="px-2.5 py-2 font-mono text-emerald-500 font-bold">{r.flight}</td>
                              <td className="px-2.5 py-2 font-mono text-indigo-400">{r.night}</td>
                              <td className="px-2.5 py-2 font-mono font-bold">{r.func}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      )}

      {/* ═══ TAB 2 & 3: FULL REPORT / COMPLETED FLIGHTS ═══ */}
      {(activeSubTab === "fullReport" || activeSubTab === "completedFlights") && (
        <div className="space-y-2.5">
          <div className="grid grid-cols-3 gap-2">
            <div className="p-2.5 rounded-xl border" style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}>
              <div className="text-[10px] font-bold uppercase" style={{ color: THEME.textMuted }}>{lbl("القطاعات", "Sectors")}</div>
              <div className="text-lg sm:text-xl font-black font-mono tabular-nums" style={{ color: THEME.accent }}>{fullReportSummary.sectors}</div>
            </div>
            <div className="p-2.5 rounded-xl border" style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}>
              <div className="text-[10px] font-bold uppercase" style={{ color: THEME.textMuted }}>{lbl("البلوك", "Block")}</div>
              <div className="text-lg sm:text-xl font-black font-mono tabular-nums" style={{ color: THEME.text }}>{fmtDuty(fullReportSummary.blockMin)}</div>
            </div>
            <div className="p-2.5 rounded-xl border" style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}>
              <div className="text-[10px] font-bold uppercase" style={{ color: THEME.textMuted }}>{lbl("الطيران", "Flight")}</div>
              <div className="text-lg sm:text-xl font-black font-mono tabular-nums text-emerald-500">{fmtDuty(fullReportSummary.flightMin)}</div>
            </div>
          </div>

          {activeSubTab === "fullReport" && Object.keys(fullReportByPosition).length > 0 && (
            <div className="p-3 rounded-xl border space-y-2" style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}>
              <div className="text-[11px] font-extrabold" style={{ color: THEME.text }}>
                {lbl("إجمالي الساعات لكل وظيفة", "Total Hours by Position")}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {Object.entries(fullReportByPosition)
                  .sort(([a], [b]) => POS_ORDER.indexOf(a) - POS_ORDER.indexOf(b))
                  .map(([pos, d]) => (
                    <div key={pos} className="px-2.5 py-2 rounded-lg border flex items-center justify-between" style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight }}>
                      <div>
                        <div className="text-xs font-black font-mono" style={{ color: THEME.text }}>{pos}</div>
                        <div className="text-[10px] font-mono" style={{ color: THEME.textMuted }}>{d.sectors} sec</div>
                      </div>
                      <div className="text-xs font-black font-mono" style={{ color: THEME.accent }}>{fmtDuty(d.blockMin)}</div>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {activeSubTab === "completedFlights" && canEditCompleted && onEditFlight && (
            <div className="p-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2" style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}>
              <select
                value={quickCompleteId}
                onChange={(e) => setQuickCompleteId(e.target.value)}
                className="flex-1 min-w-[180px] px-2.5 py-1.5 text-xs rounded-lg border font-mono tabular-nums"
                style={{ backgroundColor: THEME.bg, borderColor: THEME.borderLight, color: THEME.text }}
              >
                <option value="">{lbl("— اختر رحلة لتعديل أوقاتها (24H) —", "— Edit flight log (24H) —")}</option>
                {quickCompletableFlights.map((fl) => (
                  <option key={fl.id} value={fl.id}>
                    {fl.flightNo || "—"} | {fl.dep}→{fl.arr} | {fl.std ? String(fl.std).slice(0, 10) : "—"}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!quickCompleteId}
                onClick={() => {
                  const target = (flights || []).find((fl) => fl.id === quickCompleteId);
                  if (target) onEditFlight(target);
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white transition flex items-center gap-1"
              >
                <Clock className="w-3.5 h-3.5" />
                <span>{lbl("تعديل 24H", "Edit 24H")}</span>
              </button>
            </div>
          )}

          {fullReportRows.length === 0 ? (
            <div className="p-8 rounded-xl border text-center text-xs" style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight, color: THEME.textMuted }}>
              {lbl("لا توجد رحلات منفذة في النطاق المحدد", "No completed flights in selected period")}
            </div>
          ) : (
            <>
              <div className="md:hidden space-y-2">
                {fullReportRows.map((r) => (
                  <div key={r.id} className="p-3 rounded-xl border space-y-1.5" style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}>
                    <div className="flex items-center justify-between gap-2 font-mono text-xs">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-black" style={{ color: THEME.text }}>{r.flightNo}</span>
                        <span className="font-bold" style={{ color: THEME.accent }}>{r.reg}</span>
                        <span className="text-[10px]" style={{ color: THEME.textMuted }}>({r.acftType})</span>
                      </div>
                      <span className="text-[11px]" style={{ color: THEME.textMuted }}>{r.date}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs font-mono font-bold">
                      <span style={{ color: THEME.text }}>{r.adep} → {r.ades}</span>
                      <span className="text-emerald-500">BLK {r.block} · FLT {r.flight}</span>
                    </div>
                    <div className="flex items-center justify-between text-[10.5px] font-mono pt-1 border-t" style={{ borderColor: THEME.borderLight, color: THEME.textMuted }}>
                      <span>OFF {r.blockOff} · T/O {r.t_o} · LND {r.lnd} · ON {r.blockOn}</span>
                      {canEditCompleted && onEditFlight && (
                        <button
                          type="button"
                          onClick={() => {
                            const target = (flights || []).find((fl) => fl.id === r.id);
                            if (target) onEditFlight(target);
                          }}
                          className="text-emerald-500 font-bold hover:underline ms-2 shrink-0"
                        >
                          {lbl("تعديل", "Edit")}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="hidden md:block rounded-xl border overflow-hidden" style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead style={{ backgroundColor: THEME.surfaceSubtle }}>
                      <tr>
                        {["Date", "Type", "Reg", "Flight", "ADEP", "ADES", "OFF", "T/O", "LND", "ON", "Block", "Flight", "COM", "SIC", ...(canEditCompleted && onEditFlight ? ["24H JL"] : [])].map((h, i) => (
                          <th key={`${h}-${i}`} className="px-2.5 py-2 text-start font-bold whitespace-nowrap" style={{ color: THEME.textMuted }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {fullReportRows.map((r) => (
                        <tr key={r.id} className="border-t" style={{ borderColor: THEME.borderLight }}>
                          <td className="px-2.5 py-2 font-mono whitespace-nowrap">{r.date}</td>
                          <td className="px-2.5 py-2 whitespace-nowrap">{r.acftType}</td>
                          <td className="px-2.5 py-2 font-bold font-mono" style={{ color: THEME.accent }}>{r.reg}</td>
                          <td className="px-2.5 py-2 font-mono font-bold">{r.flightNo}</td>
                          <td className="px-2.5 py-2 font-mono">{r.adep}</td>
                          <td className="px-2.5 py-2 font-mono">{r.ades}</td>
                          <td className="px-2.5 py-2 font-mono">{r.blockOff}</td>
                          <td className="px-2.5 py-2 font-mono">{r.t_o}</td>
                          <td className="px-2.5 py-2 font-mono">{r.lnd}</td>
                          <td className="px-2.5 py-2 font-mono">{r.blockOn}</td>
                          <td className="px-2.5 py-2 font-mono font-bold">{r.block}</td>
                          <td className="px-2.5 py-2 font-mono text-emerald-500 font-bold">{r.flight}</td>
                          <td className="px-2.5 py-2 truncate max-w-[110px]">{r.com}</td>
                          <td className="px-2.5 py-2 truncate max-w-[110px]">{r.sic}</td>
                          {canEditCompleted && onEditFlight && (
                            <td className="px-2.5 py-2">
                              <button
                                type="button"
                                onClick={() => {
                                  const target = (flights || []).find((fl) => fl.id === r.id);
                                  if (target) onEditFlight(target);
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-bold bg-emerald-600/15 text-emerald-500"
                              >
                                <Edit className="w-3 h-3" />
                                <span>{lbl("تعديل", "Edit")}</span>
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ═══ TAB 4: DUTY TIME ═══ */}
      {activeSubTab === "dutyTime" && (
        <div className="space-y-2.5">
          {!selectedCrew ? (
            <div className="p-8 rounded-2xl border text-center text-xs font-bold" style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight, color: THEME.textMuted }}>
              {lbl("اختر عضو طاقم من التصفية لعرض ساعات الخدمة", "Select crew member from Filter")}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2">
                <div className="p-3 rounded-xl border" style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}>
                  <div className="text-[10px] font-bold uppercase" style={{ color: THEME.textMuted }}>{lbl("إجمالي ساعات الخدمة", "Total Duty Time")}</div>
                  <div className="text-xl font-black font-mono text-sky-500">{fmtDuty(dutyTimeSummary.dutyMin)}</div>
                </div>
                <div className="p-3 rounded-xl border" style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}>
                  <div className="text-[10px] font-bold uppercase" style={{ color: THEME.textMuted }}>{lbl("القطاعات", "Sectors")}</div>
                  <div className="text-xl font-black font-mono" style={{ color: THEME.accent }}>{dutyTimeSummary.sectors}</div>
                </div>
              </div>

              {dutyTimeRows.length === 0 ? (
                <div className="p-6 rounded-xl border text-center text-xs" style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight, color: THEME.textMuted }}>
                  {lbl("لا توجد بيانات ساعات خدمة في هذه الفترة", "No duty time rows in period")}
                </div>
              ) : (
                <>
                  <div className="md:hidden space-y-2">
                    {dutyTimeRows.map((r) => (
                      <div key={r.id} className="p-3 rounded-xl border space-y-1.5" style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}>
                        <div className="flex items-center justify-between font-mono text-xs">
                          <span className="font-black" style={{ color: THEME.text }}>{r.flightNo} · <span style={{ color: THEME.accent }}>{r.reg}</span></span>
                          <span className="text-[11px]" style={{ color: THEME.textMuted }}>{r.date}</span>
                        </div>
                        <div className="flex items-center justify-between text-xs font-mono font-bold">
                          <span style={{ color: THEME.text }}>{r.adep} → {r.ades} ({r.func})</span>
                          <span className="text-emerald-500">DUTY {r.duty}</span>
                        </div>
                        <div className="text-[10.5px] font-mono pt-1 border-t" style={{ borderColor: THEME.borderLight, color: THEME.textMuted }}>
                          Start {r.dutyStart} → End {r.dutyEnd} (STD {r.stdSched} / STA {r.staActual})
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="hidden md:block rounded-xl border overflow-hidden" style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}>
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead style={{ backgroundColor: THEME.surfaceSubtle }}>
                          <tr>
                            {["Date", "Type", "Reg", "Flt No", "ADEP", "ADES", "STD", "STA", "Duty Start", "Duty End", "Duty", "Func"].map((h) => (
                              <th key={h} className="px-2.5 py-2 text-start font-bold whitespace-nowrap" style={{ color: THEME.textMuted }}>{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {dutyTimeRows.map((r) => (
                            <tr key={r.id} className="border-t" style={{ borderColor: THEME.borderLight }}>
                              <td className="px-2.5 py-2 font-mono">{r.date}</td>
                              <td className="px-2.5 py-2">{r.acftType}</td>
                              <td className="px-2.5 py-2 font-mono font-bold" style={{ color: THEME.accent }}>{r.reg}</td>
                              <td className="px-2.5 py-2 font-mono font-bold">{r.flightNo}</td>
                              <td className="px-2.5 py-2 font-mono">{r.adep}</td>
                              <td className="px-2.5 py-2 font-mono">{r.ades}</td>
                              <td className="px-2.5 py-2 font-mono">{r.stdSched}</td>
                              <td className="px-2.5 py-2 font-mono">{r.staActual}</td>
                              <td className="px-2.5 py-2 font-mono text-sky-500">{r.dutyStart}</td>
                              <td className="px-2.5 py-2 font-mono text-sky-500">{r.dutyEnd}</td>
                              <td className="px-2.5 py-2 font-mono font-bold text-emerald-500">{r.duty}</td>
                              <td className="px-2.5 py-2 font-mono font-bold">{r.func}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      )}

      {/* ═══ TAB 5: FTL REPORTS (PILOTS & EXECUTED FLIGHTS) ═══ */}
      {activeSubTab === "ftlReport" && (
        <div className="space-y-2.5">
          <div className="p-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2" style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}>
            <div className="inline-flex rounded-xl p-0.5 border w-full sm:w-auto" style={{ backgroundColor: THEME.bg, borderColor: THEME.borderLight }}>
              <button
                type="button"
                onClick={() => setFtlReportMode("pilots")}
                className="flex-1 sm:flex-initial px-3 py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5"
                style={ftlReportMode === "pilots" ? { background: THEME.gradient, color: "white" } : { color: THEME.textMuted }}
              >
                <Users className="w-3.5 h-3.5" />
                <span>{lbl("تقرير الطيارين والطاقم", "Pilots & Crew")}</span>
              </button>
              <button
                type="button"
                onClick={() => setFtlReportMode("flights")}
                className="flex-1 sm:flex-initial px-3 py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5"
                style={ftlReportMode === "flights" ? { background: THEME.gradient, color: "white" } : { color: THEME.textMuted }}
              >
                <Plane className="w-3.5 h-3.5" />
                <span>{lbl("الرحلات المنفذة", "Executed Flights")}</span>
              </button>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-1 rounded-lg border text-[11px] font-bold font-mono" style={{ backgroundColor: THEME.bg, borderColor: THEME.borderLight, color: THEME.text }}>
                {activeFtlCfg.standard}
              </span>
              <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-bold cursor-pointer" style={{ backgroundColor: ftlOnlyExceeded ? "rgba(225,29,72,0.12)" : THEME.bg, borderColor: ftlOnlyExceeded ? "rgb(225,29,72)" : THEME.borderLight, color: ftlOnlyExceeded ? "rgb(225,29,72)" : THEME.text }}>
                <input type="checkbox" checked={ftlOnlyExceeded} onChange={(e) => setFtlOnlyExceeded(e.target.checked)} className="accent-rose-600" />
                <span>{lbl("المتجاوزين فقط ⚠️", "Exceeded Only ⚠️")}</span>
              </label>
            </div>
          </div>

          {(() => {
            const activeList = ftlReportMode === "pilots" ? ftlPilotRowsAll : ftlFlightRowsAll;
            const excCount = activeList.filter((r) => r.isExceeded).length;
            return (
              <div className="grid grid-cols-3 gap-2">
                <div className="p-2.5 rounded-xl border" style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}>
                  <div className="text-[10px] font-bold" style={{ color: THEME.textMuted }}>{ftlReportMode === "pilots" ? lbl("الطيارون", "Pilots") : lbl("الرحلات", "Flights")}</div>
                  <div className="text-lg font-black font-mono" style={{ color: THEME.text }}>{activeList.length}</div>
                </div>
                <div className="p-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10">
                  <div className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">{lbl("نظامي ✅", "Within Limits")}</div>
                  <div className="text-lg font-black font-mono text-emerald-600 dark:text-emerald-400">{activeList.length - excCount}</div>
                </div>
                <div className={`p-2.5 rounded-xl border ${excCount > 0 ? "border-rose-500 bg-rose-500/15" : ""}`} style={excCount === 0 ? { backgroundColor: THEME.card, borderColor: THEME.borderLight } : undefined}>
                  <div className={`text-[10px] font-bold ${excCount > 0 ? "text-rose-500" : ""}`}>{lbl("تجاوز الحد ⚠️", "Exceeded")}</div>
                  <div className={`text-lg font-black font-mono ${excCount > 0 ? "text-rose-500" : ""}`}>{excCount}</div>
                </div>
              </div>
            );
          })()}

          {ftlReportMode === "pilots" ? (
            ftlPilotRows.length === 0 ? (
              <div className="p-8 rounded-xl border text-center text-xs" style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight, color: THEME.textMuted }}>
                {lbl("لا توجد بيانات مطابقة", "No matching records")}
              </div>
            ) : (
              <>
                {/* Mobile FTL Pilot Cards */}
                <div className="md:hidden space-y-2.5">
                  {ftlPilotRows.map((r) => {
                    const s = r.summary;
                    return (
                      <div
                        key={r.id}
                        className="p-3 rounded-xl border space-y-2"
                        style={{
                          backgroundColor: r.isExceeded ? "rgba(225,29,72,0.08)" : THEME.card,
                          borderColor: r.isExceeded ? "#e11d48" : THEME.borderLight,
                        }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <div className="text-xs font-black" style={{ color: THEME.text }}>{r.name}</div>
                            <div className="text-[10px] font-mono" style={{ color: THEME.textMuted }}>{r.empNo} · {r.role}</div>
                          </div>
                          {r.isExceeded ? (
                            <span className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3" /> {lbl("تجاوز الحد", "Exceeded")}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-600 text-[10px] font-bold flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" /> {lbl("نظامي", "OK")}
                            </span>
                          )}
                        </div>
                        <div className="grid grid-cols-3 gap-1.5 text-[10.5px] font-mono">
                          <div className={`p-1.5 rounded border ${s && !s.restBeforeOk ? "border-rose-500 bg-rose-500/15 text-rose-500 font-bold" : ""}`} style={s?.restBeforeOk !== false ? { backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight } : undefined}>
                            <span className="block text-[9px] opacity-70">{lbl("راحة قبل", "Rest B")}</span>
                            {s?.restBeforeStr || "—"}
                          </div>
                          <div className={`p-1.5 rounded border ${s && !s.fdpOk ? "border-rose-500 bg-rose-500/15 text-rose-500 font-bold" : ""}`} style={s?.fdpOk !== false ? { backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight } : undefined}>
                            <span className="block text-[9px] opacity-70">FDP/Max</span>
                            {s?.fdpStr || "0h00"}/{s?.maxFdpStr || "—"}
                          </div>
                          <div className={`p-1.5 rounded border ${s && !s.dailyDutyOk ? "border-rose-500 bg-rose-500/15 text-rose-500 font-bold" : ""}`} style={s?.dailyDutyOk !== false ? { backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight } : undefined}>
                            <span className="block text-[9px] opacity-70">{lbl("خدمة", "Duty")}</span>
                            {s?.dutyStr || "0h 00m"}
                          </div>
                          <div className={`p-1.5 rounded border ${s && !s.cumulativeDuty.d7.ok ? "border-rose-500 bg-rose-500/15 text-rose-500 font-bold" : ""}`} style={s?.cumulativeDuty?.d7?.ok !== false ? { backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight } : undefined}>
                            <span className="block text-[9px] opacity-70">7d / 14d Duty</span>
                            {s?.cumulativeDuty?.d7?.actual || "0h"} / {s?.cumulativeDuty?.d14?.actual || "0h"}
                          </div>
                          <div className={`p-1.5 rounded border ${s && !s.cumulativeDuty.d28.ok ? "border-rose-500 bg-rose-500/15 text-rose-500 font-bold" : ""}`} style={s?.cumulativeDuty?.d28?.ok !== false ? { backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight } : undefined}>
                            <span className="block text-[9px] opacity-70">28d Duty / Blk</span>
                            {s?.cumulativeDuty?.d28?.actual || "0h"} / {s?.cumulativeBlock?.d28?.actual || "0h"}
                          </div>
                          <div className={`p-1.5 rounded border ${s && !s.cumulativeBlock.year.ok ? "border-rose-500 bg-rose-500/15 text-rose-500 font-bold" : ""}`} style={s?.cumulativeBlock?.year?.ok !== false ? { backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight } : undefined}>
                            <span className="block text-[9px] opacity-70">Yr / 12M Blk</span>
                            {s?.cumulativeBlock?.year?.actual || "0h"} / {s?.cumulativeBlock?.m12?.actual || "0h"}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop FTL Pilot Table */}
                <div className="hidden md:block rounded-xl border overflow-hidden" style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}>
                  <div className="overflow-x-auto">
                    <table className="w-full text-[11px]">
                      <thead style={{ backgroundColor: THEME.surfaceSubtle }}>
                        <tr>
                          {["Pilot", "RestB", "Block", "FDP/Max", "Duty", "RestA", "7d D", "14d D", "28d D", "28d B", "Yr B", "12M B", "Off 7d", "Status"].map((h) => (
                            <th key={h} className="px-2 py-2 text-start font-bold whitespace-nowrap" style={{ color: THEME.textMuted }}>{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {ftlPilotRows.map((r) => {
                          const s = r.summary;
                          const bad = "bg-rose-500/20 text-rose-500 font-bold";
                          return (
                            <tr key={r.id} className={`border-t ${r.isExceeded ? "bg-rose-500/10" : ""}`} style={{ borderColor: THEME.borderLight }}>
                              <td className="px-2 py-2 font-bold whitespace-nowrap">{r.name}</td>
                              <td className={`px-2 py-2 font-mono ${s && !s.restBeforeOk ? bad : ""}`}>{s?.restBeforeStr || "—"}</td>
                              <td className="px-2 py-2 font-mono">{s?.totalBlockStr || "0h 00m"}</td>
                              <td className={`px-2 py-2 font-mono ${s && !s.fdpOk ? bad : ""}`}>{s?.fdpStr}/{s?.maxFdpStr}</td>
                              <td className={`px-2 py-2 font-mono ${s && !s.dailyDutyOk ? bad : ""}`}>{s?.dutyStr || "0h 00m"}</td>
                              <td className={`px-2 py-2 font-mono ${s && !s.restAfterOk ? bad : ""}`}>{s?.restAfterStr || "—"}</td>
                              <td className={`px-2 py-2 font-mono ${s && !s.cumulativeDuty.d7.ok ? bad : ""}`}>{s?.cumulativeDuty?.d7?.actual}</td>
                              <td className={`px-2 py-2 font-mono ${s && !s.cumulativeDuty.d14.ok ? bad : ""}`}>{s?.cumulativeDuty?.d14?.actual}</td>
                              <td className={`px-2 py-2 font-mono ${s && !s.cumulativeDuty.d28.ok ? bad : ""}`}>{s?.cumulativeDuty?.d28?.actual}</td>
                              <td className={`px-2 py-2 font-mono ${s && !s.cumulativeBlock.d28.ok ? bad : ""}`}>{s?.cumulativeBlock?.d28?.actual}</td>
                              <td className={`px-2 py-2 font-mono ${s && !s.cumulativeBlock.year.ok ? bad : ""}`}>{s?.cumulativeBlock?.year?.actual}</td>
                              <td className={`px-2 py-2 font-mono ${s && !s.cumulativeBlock.m12.ok ? bad : ""}`}>{s?.cumulativeBlock?.m12?.actual}</td>
                              <td className={`px-2 py-2 font-mono text-center ${s && !s.cumulativeDaysOff.d7.ok ? bad : ""}`}>{s?.cumulativeDaysOff?.d7?.actual ?? "—"}</td>
                              <td className="px-2 py-2">
                                {r.isExceeded ? (
                                  <span className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold">{lbl("تجاوز", "Exceeded")}</span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-600 text-[10px] font-bold">OK</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )
          ) : ftlFlightRows.length === 0 ? (
            <div className="p-8 rounded-xl border text-center text-xs" style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight, color: THEME.textMuted }}>
              {lbl("لا توجد رحلات منفذة في النطاق المحدد", "No executed flights in range")}
            </div>
          ) : (
            <div className="space-y-2">
              {ftlFlightRows.map((r) => (
                <div
                  key={r.flightId}
                  className="p-3 rounded-xl border space-y-1.5"
                  style={{
                    backgroundColor: r.isExceeded ? "rgba(225,29,72,0.08)" : THEME.card,
                    borderColor: r.isExceeded ? "#e11d48" : THEME.borderLight,
                  }}
                >
                  <div className="flex items-center justify-between font-mono text-xs">
                    <span className="font-black" style={{ color: THEME.text }}>
                      {r.flightNo} · <span style={{ color: THEME.accent }}>{r.acft}</span> · {r.dep}→{r.arr}
                    </span>
                    <span className="text-[11px]" style={{ color: THEME.textMuted }}>{r.date}</span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                    <span style={{ color: THEME.textMuted }}>{r.crewNames}</span>
                    <div className="flex items-center gap-2 font-bold">
                      <span>BLK {r.blockStr}</span>
                      <span className={!r.fdpOk ? "text-rose-500" : ""}>FDP {r.fdpStr}/{r.maxFdpStr}</span>
                      <span className={!r.dutyOk ? "text-rose-500" : ""}>DUTY {r.dutyStr}</span>
                    </div>
                  </div>
                  {r.isExceeded && (r.violations || []).length > 0 && (
                    <div className="text-[10.5px] font-bold text-rose-500 pt-1 border-t border-rose-500/30">
                      ⚠️ {r.violations.join(" · ")}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ═══ TAB 6: JOURNEY LOG PHOTOS GALLERY ═══ */}
      {activeSubTab === "jlPhotos" && (
        <div className="space-y-2.5">
          <div className="p-3 rounded-xl border flex items-center justify-between gap-2" style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}>
            <div className="text-xs font-bold flex items-center gap-2" style={{ color: THEME.text }}>
              <Camera className="w-4 h-4 text-sky-500" />
              <span>{lbl("أرشيف صور الجورني لوق", "Journey Log Photos")} ({filteredJlPhotos.length})</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setLoadingJlPhotos(true);
                fetchJlPhotos()
                  .then((list) => Array.isArray(list) && setJlPhotos(list))
                  .finally(() => setLoadingJlPhotos(false));
              }}
              className="px-2.5 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1"
              style={{ backgroundColor: THEME.bg, borderColor: THEME.borderLight, color: THEME.text }}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingJlPhotos ? "animate-spin" : ""}`} />
              <span>{lbl("تحديث", "Refresh")}</span>
            </button>
          </div>

          {filteredJlPhotos.length === 0 ? (
            <div className="p-8 rounded-xl border-2 border-dashed text-center text-xs" style={{ borderColor: THEME.borderLight, color: THEME.textMuted }}>
              {lbl("لا توجد صور جورني لوق مطابقة", "No Journey Log photos found")}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredJlPhotos.map((photo) => {
                const imgSrc = resolveJlPhotoPreviewUrl(photo);
                const canDelete =
                  canEditCompleted ||
                  canViewAll ||
                  (user?.id && String(photo.uploadedById) === String(user.id));
                return (
                  <div key={photo.id} className="rounded-xl border overflow-hidden flex flex-col justify-between" style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}>
                    <button
                      type="button"
                      onClick={() => setPreviewJlPhoto(photo)}
                      className="block w-full aspect-[16/10] bg-slate-900 overflow-hidden"
                    >
                      {imgSrc ? (
                        <img src={imgSrc} alt={photo.flightNo || "JL"} className="w-full h-full object-cover" loading="lazy" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-slate-400">
                          <Camera className="w-8 h-8" />
                        </div>
                      )}
                    </button>
                    <div className="p-2.5 space-y-2">
                      <div className="flex items-center justify-between font-mono text-xs font-bold">
                        <span style={{ color: THEME.text }}>{photo.flightNo || "FLT"} · {photo.dep || "—"}→{photo.arr || "—"}</span>
                        <span style={{ color: THEME.accent }}>{photo.acft || "—"}</span>
                      </div>
                      <div className="text-[11px] font-mono" style={{ color: THEME.textMuted }}>
                        {photo.flightDate || String(photo.capturedAt || "").slice(0, 10)}
                        {photo.tflNo ? ` · TFL: ${photo.tflNo}` : ""}
                      </div>
                      <div className="flex items-center justify-end gap-1.5 pt-1.5 border-t" style={{ borderColor: THEME.borderLight }}>
                        <button
                          type="button"
                          onClick={() => setPreviewJlPhoto(photo)}
                          className="px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1"
                          style={{ backgroundColor: THEME.bg, borderColor: THEME.borderLight, color: THEME.text }}
                        >
                          <Eye className="w-3.5 h-3.5 text-sky-500" />
                          <span>{lbl("معاينة", "View")}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadJlPhoto(photo)}
                          className="px-2.5 py-1 rounded-lg bg-sky-600 text-white text-[11px] font-bold flex items-center gap-1"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>{lbl("تحميل", "Download")}</span>
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => handleDeleteJlPhoto(photo)}
                            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ═══ TAB 7: SYSTEM & DEPARTMENT REPORTS ═══ */}
      {activeSubTab === "systemReports" && (
        <div className="rounded-2xl overflow-x-auto">
          <SystemDepartmentReports
            flights={canViewAll ? flights : scopedFlights}
            crew={crew}
            fleet={fleet}
            camoList={camoList}
            melList={melList}
            roster={roster}
            standby={standby}
            leave={leave}
            training={training}
            users={users}
            roles={roles}
            fromDate={fromDate}
            toDate={toDate}
            settings={settings}
            canExportStamp={canExportStamp}
            canExportNoStamp={canExportNoStamp}
          />
        </div>
      )}

      {/* ═══ TAB 8: ANALYTICS & CHARTS ═══ */}
      {activeSubTab === "charts" && canViewCharts && (
        <ChartsModule
          flights={canViewAll ? flights : scopedFlights}
          crew={crew}
          fleet={fleet}
          leave={leave}
          embedded
        />
      )}

      {/* ═══ FULL IMAGE PREVIEW MODAL ═══ */}
      {previewJlPhoto && (
        <div
          className="fixed inset-0 z-[120] bg-black/80 backdrop-blur-xs flex items-center justify-center p-3"
          onClick={() => setPreviewJlPhoto(null)}
        >
          <div
            className="w-full max-w-3xl rounded-2xl overflow-hidden border shadow-2xl flex flex-col max-h-[90vh]"
            style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b flex items-center justify-between gap-2" style={{ borderColor: THEME.borderLight }}>
              <div className="text-xs font-bold font-mono truncate" style={{ color: THEME.text }}>
                {previewJlPhoto.flightNo || "FLT"} · {previewJlPhoto.dep || "—"}→{previewJlPhoto.arr || "—"} · {previewJlPhoto.acft || "—"}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleDownloadJlPhoto(previewJlPhoto)}
                  className="px-3 py-1.5 rounded-lg text-xs font-bold bg-sky-600 text-white flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{lbl("تحميل", "Download")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewJlPhoto(null)}
                  className="w-8 h-8 rounded-lg flex items-center justify-center border"
                  style={{ borderColor: THEME.borderLight, color: THEME.text }}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto bg-slate-950 flex items-center justify-center p-2">
              <img
                src={resolveJlPhotoPreviewUrl(previewJlPhoto)}
                alt={previewJlPhoto.flightNo || "Journey Log"}
                className="max-w-full max-h-[75vh] object-contain rounded"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default PortalReportsView;
