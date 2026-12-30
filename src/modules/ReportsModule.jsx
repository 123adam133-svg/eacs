/* ═══════════════════════════════════════════════════════════
 * REPORTS MODULE — v7.3
 * - Hours by Position (CPT / OBS / TRI / FA1 / ...)
 * - Per-flight unique block (no duplication when multi-position)
 * - Full report view (all crew / all aircraft in date range)
 * ═══════════════════════════════════════════════════════════ */
import { showToast } from "../utils/dialog";
import React, { useState, useMemo, useEffect } from "react";
import {
  FileText,
  Printer,
  Lock,
  User as UserIcon,
  BarChart3,
  Plane as PlaneIcon,
  Stamp,
  FileX,
  Clock,
  Users,
  Edit,
  CheckCircle2,
  TrendingUp,
  Layers,
  Camera,
  Eye,
  Download,
  Trash2,
  Search,
  X,
  AlertTriangle,
  Briefcase,
} from "lucide-react";
import { useT, useBiText } from "../contexts";
import { generateReportRefNo, printBilingualReport } from "../utils/reportPrint";
import { fmtDuty, safeArray, todayISO } from "../utils/helpers";
import { can as checkPerm } from "../config/permissions";
import { flightsAPI } from "../api";
import { CompleteFlightModal } from "../components/CompleteFlightModal";
import { ReportHeader } from "../components/ReportHeader";
import { computeAutoStatus } from "./ScheduleBoard";
import { ChartsModule } from "./ChartsModule";
import { SystemDepartmentReports } from "../components/SystemDepartmentReports";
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
} from "../utils/journeyLogPhotosService";
import {
  getLeasedFlightsSync,
  getLeaseTemplatesSync,
  LEASE_TEMPLATES_EVENT,
  LEASED_FLIGHTS_EVENT,
  LEASE_TYPES,
  LEASE_BILLING_MODES,
  getLeaseColorTheme,
  getLeaseTypeMeta,
  computeSectorBlockMinutes,
  computeEstimatedLeaseAmount,
} from "../utils/leasedFlightsService";

function logoToDisplayUrl(url) {
  if (!url) return "";
  if (url.startsWith("data:")) return url;
  const match = url.match(/[?&]id=([^&]+)/);
  if (match) return `https://lh3.googleusercontent.com/d/${match[1]}`;
  const pathMatch = url.match(/\/d\/([^/]+)/);
  if (pathMatch) return `https://lh3.googleusercontent.com/d/${pathMatch[1]}`;
  return url;
}

/* ⭐ خريطة اختصارات الوظائف */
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

export function ReportsModule({
  flights,
  setFlights,
  reloadFlights,
  setSyncStatus,
  crew,
  fleet,
  camoList = [],
  melList = [],
  roster = [],
  standby = [],
  training = [],
  users = [],
  roles = [],
  leave = [],
  settings,
  user,
  lang,
  initialSubTab = "crewHours",
}) {
  const t = useT();
  const lbl = useBiText();
  const logoUrl = settings?.logo ? logoToDisplayUrl(settings.logo) : "";
  const canViewReports = checkPerm(user, "reports.view");
  const canViewCharts = checkPerm(user, "charts.view");
  const canViewAll = checkPerm(user, "reports.view_all");
  const canExportStamp = checkPerm(user, "reports.print_with_stamp");
  const canExportNoStamp = checkPerm(user, "reports.print_without_stamp");
  const canEditFlight = checkPerm(user, "schedule.edit");
  const [editingCompletedFlight, setEditingCompletedFlight] = useState(null);
  const [quickCompleteFlightId, setQuickCompleteFlightId] = useState("");
  const [jlPhotos, setJlPhotos] = useState(() => listJlPhotosSync());
  const [jlPhotoSearch, setJlPhotoSearch] = useState("");
  const [previewJlPhoto, setPreviewJlPhoto] = useState(null);
  const [loadingJlPhotos, setLoadingJlPhotos] = useState(false);

  useEffect(() => {
    let mounted = true;
    setLoadingJlPhotos(true);
    fetchJlPhotos()
      .then((list) => {
        if (mounted && Array.isArray(list)) setJlPhotos(list);
      })
      .finally(() => {
        if (mounted) setLoadingJlPhotos(false);
      });
    const onUpdated = (e) => {
      if (Array.isArray(e?.detail)) setJlPhotos(e.detail);
      else setJlPhotos(listJlPhotosSync());
    };
    window.addEventListener(JL_PHOTOS_EVENT, onUpdated);
    return () => {
      mounted = false;
      window.removeEventListener(JL_PHOTOS_EVENT, onUpdated);
    };
  }, []);

  const saveCompletedFlightFromReports = async (updatedFlight) => {
    if (!canEditFlight) throw new Error("No permission");
    const autoStatus = computeAutoStatus(updatedFlight);
    const finalFlight = {
      ...updatedFlight,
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
      setFlights?.((prev) =>
        Array.isArray(prev)
          ? prev.map((f) => (f.id === savedFlight.id ? savedFlight : f))
          : prev
      );
      setSyncStatus?.("synced");
      if (typeof reloadFlights === "function") {
        setTimeout(() => {
          reloadFlights().catch((err) =>
            console.warn("reloadFlights failed:", err)
          );
        }, 400);
      }
    } catch (e) {
      setSyncStatus?.("error");
      throw e;
    }
  };

  const availableCrew = useMemo(() => {
    if (canViewAll) return crew;
    if (!user?.crewId) return [];
    const self = crew.find((c) => c.id === user.crewId);
    return self ? [self] : [];
  }, [crew, user, canViewAll]);

  const isLimited = !canViewAll;

  const reportTabs = useMemo(() => {
    const list = [];
    if (canViewReports) {
      list.push(
        {
          id: "crewHours",
          icon: BarChart3,
          labelAr: "ساعات الطاقم",
          labelEn: "Crew Hours",
        },
        {
          id: "fullReport",
          icon: Users,
          labelAr: "التقرير الشامل",
          labelEn: "Full Report",
        },
        {
          id: "completedFlights",
          icon: PlaneIcon,
          labelAr: "الرحلات المنفذة",
          labelEn: "Completed Flights",
        },
        {
          id: "leasedFlights",
          icon: Briefcase,
          labelAr: "الرحلات المؤجرة",
          labelEn: "Leased Flights",
        },
        {
          id: "dutyTime",
          icon: Clock,
          labelAr: "ساعات الخدمة",
          labelEn: "Duty Time",
        },
        {
          id: "ftlReport",
          icon: AlertTriangle,
          labelAr: "تقارير FTL (الطيارين والرحلات)",
          labelEn: "FTL Reports (Pilots & Flights)",
        },
        {
          id: "jlPhotos",
          icon: Camera,
          labelAr: "صور الجورني لوق",
          labelEn: "Journey Log Photos",
        },
        {
          id: "systemReports",
          icon: Layers,
          labelAr: "تقارير المنظومة والأقسام",
          labelEn: "System & Dept Reports",
        }
      );
    }
    if (canViewCharts) {
      list.push({
        id: "charts",
        icon: TrendingUp,
        labelAr: "الإحصائيات والرسوم البيانية",
        labelEn: "Analytics & Charts",
      });
    }
    return list;
  }, [canViewReports, canViewCharts]);

  const resolveValidTab = (candidate) => {
    if (reportTabs.some((rt) => rt.id === candidate)) return candidate;
    return reportTabs[0]?.id || "crewHours";
  };

  const [activeSubTab, setActiveSubTab] = useState(() =>
    resolveValidTab(initialSubTab)
  );

  useEffect(() => {
    setActiveSubTab((prev) =>
      initialSubTab && reportTabs.some((rt) => rt.id === initialSubTab)
        ? initialSubTab
        : resolveValidTab(prev)
    );
  }, [initialSubTab, reportTabs]);

  const [selectedCrew, setSelectedCrew] = useState("");
  const [selectedAcft, setSelectedAcft] = useState("");
  const [fromDate, setFromDate] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return d.toISOString().slice(0, 10);
  });
  const [toDate, setToDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [timezone, setTimezone] = useState("UTC");
  const [busyPdf, setBusyPdf] = useState(false);
  const [reportRefNo, setReportRefNo] = useState(() =>
    generateReportRefNo(initialSubTab || "crewHours", false)
  );
  useEffect(() => {
    setReportRefNo(generateReportRefNo(activeSubTab, false));
  }, [activeSubTab]);
  const [ftlReportMode, setFtlReportMode] = useState("pilots");
  const [ftlOnlyExceeded, setFtlOnlyExceeded] = useState(false);
  const [ftlCfgTick, setFtlCfgTick] = useState(0);
  const [leasedFlights, setLeasedFlights] = useState(() => getLeasedFlightsSync());
  const [leaseTemplates, setLeaseTemplates] = useState(() => getLeaseTemplatesSync());
  const [leaseTemplateFilter, setLeaseTemplateFilter] = useState("");
  const [leaseTypeFilter, setLeaseTypeFilter] = useState("");
  const [leaseLesseeFilter, setLeaseLesseeFilter] = useState("");
  const [leaseStatusFilter, setLeaseStatusFilter] = useState("all");

  useEffect(() => {
    const onCfg = () => setFtlCfgTick((n) => n + 1);
    const onLeased = () => setLeasedFlights(getLeasedFlightsSync());
    const onLeaseTpl = () => setLeaseTemplates(getLeaseTemplatesSync());
    window.addEventListener(FTL_CONFIG_CHANGED_EVENT, onCfg);
    window.addEventListener(LEASED_FLIGHTS_EVENT, onLeased);
    window.addEventListener(LEASE_TEMPLATES_EVENT, onLeaseTpl);
    return () => {
      window.removeEventListener(FTL_CONFIG_CHANGED_EVENT, onCfg);
      window.removeEventListener(LEASED_FLIGHTS_EVENT, onLeased);
      window.removeEventListener(LEASE_TEMPLATES_EVENT, onLeaseTpl);
    };
  }, []);

  const activeFtlCfg = useMemo(
    () => getActiveFtlConfig(settings),
    [settings, ftlCfgTick]
  );

  useEffect(() => {
    if (isLimited && availableCrew.length === 1)
      setSelectedCrew(availableCrew[0].id);
  }, [isLimited, availableCrew]);

  const filteredJlPhotos = useMemo(() => {
    const q = jlPhotoSearch.trim().toLowerCase();
    const myCrewId = user?.crewId ? String(user.crewId) : "";
    const myUserId = user?.id ? String(user.id) : "";

    return (jlPhotos || []).filter((p) => {
      if (!p) return false;
      if (!canViewAll) {
        const ownUpload =
          (myUserId && String(p.uploadedById) === myUserId) ||
          (myCrewId && String(p.crewId) === myCrewId);
        const linkedFlight = (flights || []).find(
          (f) => String(f.id) === String(p.flightId)
        );
        const onFlight =
          myCrewId &&
          linkedFlight &&
          safeArray(linkedFlight.crewSlots).some(
            (s) => String(s.crewId) === myCrewId
          );
        if (!ownUpload && !onFlight) return false;
      }
      if (selectedAcft && String(p.acft || "").toUpperCase() !== String(selectedAcft).toUpperCase()) {
        return false;
      }
      const pDate = String(p.flightDate || p.capturedAt || "").slice(0, 10);
      if (fromDate && pDate && pDate < fromDate) return false;
      if (toDate && pDate && pDate > toDate) return false;
      if (!q) return true;
      return `${p.flightNo || ""} ${p.tflNo || ""} ${p.dep || ""} ${p.arr || ""} ${p.acft || ""} ${p.uploadedBy || ""} ${p.notes || ""}`
        .toLowerCase()
        .includes(q);
    });
  }, [jlPhotos, flights, user, canViewAll, selectedAcft, fromDate, toDate, jlPhotoSearch]);

  const handleDownloadJlPhoto = async (photo) => {
    const src = resolveJlPhotoPreviewUrl(photo);
    if (!src) return;
    const fname = photo.fileName || `JL_${photo.flightNo || "FLT"}_${photo.flightDate || todayISO()}.jpg`;
    try {
      if (src.startsWith("data:") || src.startsWith("blob:")) {
        const a = document.createElement("a");
        a.href = src;
        a.download = fname;
        a.click();
        return;
      }
      const res = await fetch(src);
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objUrl;
      a.download = fname;
      a.click();
      URL.revokeObjectURL(objUrl);
    } catch {
      const a = document.createElement("a");
      a.href = src;
      a.download = fname;
      a.click();
    }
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

  const fmtDate = (iso) => {
    if (!iso) return "—";
    const d = new Date(iso);
    return `${String(d.getUTCDate()).padStart(2, "0")}-${String(
      d.getUTCMonth() + 1
    ).padStart(2, "0")}-${d.getUTCFullYear()}`;
  };
  const activeTimeFormat =
    settings?.timeFormat ||
    (typeof window !== "undefined" && window.__AEROOPS_TIME_FORMAT) ||
    "24";

  const fmtTime = (iso) => {
    if (!iso) return "—";
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "—";
    let h, m;
    if (timezone === "UTC") {
      h = d.getUTCHours();
      m = d.getUTCMinutes();
    } else {
      h = d.getHours();
      m = d.getMinutes();
    }
    if (activeTimeFormat === "12") {
      const ampm = h >= 12 ? "PM" : "AM";
      const h12 = h % 12 === 0 ? 12 : h % 12;
      return `${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${ampm}`;
    }
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  };
  const addMinutes = (iso, mins) => {
    if (!iso) return null;
    const d = new Date(iso);
    if (isNaN(d.getTime())) return null;
    return new Date(d.getTime() + mins * 60000).toISOString();
  };

  const isCompleted = (f) => {
    const a = f.actual || {};
    return a.std && a.sta && !a.cancelled && f.status !== "CANCELLED";
  };

  /* ⭐ v7.3 — Crew Hours: صف لكل (رحلة × slot) */
  const crewHoursFiltered = useMemo(() => {
    if (!selectedCrew) return [];
    const from = new Date(fromDate + "T00:00:00Z").getTime();
    const to = new Date(toDate + "T23:59:59Z").getTime();

    const result = [];
    flights.forEach((f) => {
      if (selectedAcft && f.acft !== selectedAcft) return;
      if (!isCompleted(f)) return;
      const t = new Date(f.actual?.std || f.std).getTime();
      if (t < from || t > to) return;

      const allSlots = [
        ...safeArray(f.crewSlots),
        ...safeArray(f.legs).flatMap((leg) => safeArray(leg?.crewSlots)),
      ];
      const seenCrewPos = new Set();
      allSlots
        .filter((s) => s && String(s.crewId) === String(selectedCrew))
        .forEach((slot) => {
          const key = `${slot.crewId}:${slot.position}`;
          if (seenCrewPos.has(key)) return;
          seenCrewPos.add(key);
          result.push({ flight: f, slot });
        });
    });

    return result.sort(
      (a, b) =>
        new Date(a.flight.actual?.std || a.flight.std).getTime() -
        new Date(b.flight.actual?.std || b.flight.std).getTime()
    );
  }, [flights, selectedCrew, selectedAcft, fromDate, toDate]);

  const crewHoursRows = useMemo(() => {
    return crewHoursFiltered.map(({ flight: f, slot }) => {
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
        if (!isNaN(tko.getTime()) && !isNaN(lnd.getTime()))
          flightMin = Math.max(
            0,
            Math.round((lnd.getTime() - tko.getTime()) / 60000)
          );
      }
      const nightMin = Math.max(0, Number(a.night) || 0);
      const instrumentMin = Math.max(0, Number(a.instrument) || 0);
      const acftType = fleet.find((x) => x.reg === f.acft)?.type || "—";
      const func =
        POS_SHORT_MAP[slot.position] || slot.position?.toUpperCase() || "—";

      const isCaptainPos = (pos) => {
        const p = String(pos || "").trim().toLowerCase();
        return p === "captain" || p === "cpt" || p === "pic";
      };
      const comSlot = (f.crewSlots || []).find((s) => isCaptainPos(s?.position));
      const comMember = comSlot
        ? crew.find((c) => String(c.id) === String(comSlot.crewId))
        : null;
      const com = comMember?.fullName || "—";

      return {
        id: `${f.id}-${slot.position}`,
        flightId: f.id,
        position: slot.position,
        date: fmtDate(baseStd),
        acftType,
        reg: f.acft || "—",
        flightNo: f.flightNo,
        adep: f.dep,
        ades: f.arr,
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
    });
  }, [crewHoursFiltered, fleet, crew, timezone, activeTimeFormat]);

  /* ⭐ v7.3 — Summary مع byPosition (ساعات حسب الوظيفة) */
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
      // byPosition: كل تعيين على حدة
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

      // byType + totals: مرة واحدة لكل رحلة
      if (!seenFlights.has(r.flightId)) {
        seenFlights.add(r.flightId);
        totals.uniqueFlights += 1;
        totals.blockMin += r.blockMin;
        totals.flightMin += r.flightMin;
        totals.nightMin += r.nightMin;
        totals.instrumentMin += r.instrumentMin;
      }

      if (!totals.byType[r.acftType])
        totals.byType[r.acftType] = {
          block: 0,
          flight: 0,
          sectors: 0,
          _seenSet: new Set(),
        };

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

  /* ⭐ v7.3 — Full Report: كل الطاقم، كل الرحلات في النطاق */
  const fullReportFiltered = useMemo(() => {
    const from = new Date(fromDate + "T00:00:00Z").getTime();
    const to = new Date(toDate + "T23:59:59Z").getTime();

    return flights
      .filter((f) => {
        if (selectedAcft && f.acft !== selectedAcft) return false;
        if (!isCompleted(f)) return false;
        const t = new Date(f.actual?.std || f.std).getTime();
        return t >= from && t <= to;
      })
      .sort(
        (a, b) =>
          new Date(a.actual?.std || a.std).getTime() -
          new Date(b.actual?.std || b.std).getTime()
      );
  }, [flights, selectedAcft, fromDate, toDate]);

  /* ⭐ Full Report Rows — صف لكل رحلة */
  const fullReportRows = useMemo(() => {
    return fullReportFiltered.map((f) => {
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
        if (!isNaN(tko.getTime()) && !isNaN(lnd.getTime()))
          flightMin = Math.max(
            0,
            Math.round((lnd.getTime() - tko.getTime()) / 60000)
          );
      }
      const nightMin = Math.max(0, Number(a.night) || 0);
      const instrumentMin = Math.max(0, Number(a.instrument) || 0);
      const acftType = fleet.find((x) => x.reg === f.acft)?.type || "—";

      const slots = (f.crewSlots || []).map((s) => ({
        ...s,
        member: crew.find((c) => String(c.id) === String(s.crewId)),
      }));
      const isCaptainPos = (p) => ["captain", "cpt", "pic"].includes(String(p || "").trim().toLowerCase());
      const isFoPos = (p) => ["firstofficer", "fo", "sic"].includes(String(p || "").trim().toLowerCase());
      const com = slots.find((s) => isCaptainPos(s.position))?.member?.fullName || "—";
      const sic = slots.find((s) => isFoPos(s.position))?.member?.fullName || "—";

      return {
        id: f.id,
        date: fmtDate(baseStd),
        acftType,
        reg: f.acft || "—",
        flightNo: f.flightNo,
        adep: f.dep,
        ades: f.arr,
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
        com,
        sic,
        crewCount: slots.filter((s) => s.member).length,
      };
    });
    }, [fullReportFiltered, fleet, crew, timezone, activeTimeFormat]);

  /* ⭐ Full Report Summary — مجموع كل الرحلات */
  const fullReportSummary = useMemo(() => {
    const totals = {
      blockMin: 0,
      flightMin: 0,
      nightMin: 0,
      instrumentMin: 0,
      sectors: fullReportRows.length,
      byType: {},
    };

    fullReportRows.forEach((r) => {
      totals.blockMin += r.blockMin;
      totals.flightMin += r.flightMin;
      totals.nightMin += r.nightMin;
      totals.instrumentMin += r.instrumentMin;

      if (!totals.byType[r.acftType])
        totals.byType[r.acftType] = {
          block: 0,
          flight: 0,
          sectors: 0,
        };
      totals.byType[r.acftType].block += r.blockMin;
      totals.byType[r.acftType].flight += r.flightMin;
      totals.byType[r.acftType].sectors += 1;
    });

    return totals;
  }, [fullReportRows]);

  /* ⭐ Full Report by Position — إجمالي الساعات لكل وظيفة (مجموع كل الأعضاء عبر كل السكترات) */
  const fullReportByPosition = useMemo(() => {
    const byPos = {};
    fullReportFiltered.forEach((f) => {
      const sectorsList = [
        {
          actual: f.actual || {},
          std: f.std,
          sta: f.sta,
          crewSlots: safeArray(f.crewSlots),
        },
        ...safeArray(f.legs).map((l) => ({
          actual: l.actual || {},
          std: l.std,
          sta: l.sta,
          crewSlots:
            Array.isArray(l.crewSlots) && l.crewSlots.length > 0
              ? l.crewSlots
              : safeArray(f.crewSlots),
        })),
      ];

      sectorsList.forEach((sec) => {
        const a = sec.actual || {};
        const baseStd = a.std || sec.std;
        const baseSta = a.sta || sec.sta;
        const blockMin = Math.max(
          0,
          Math.round(
            (new Date(baseSta).getTime() - new Date(baseStd).getTime()) / 60000
          )
        );
        const slots = safeArray(sec.crewSlots);
        slots.forEach((s) => {
          if (!s?.crewId) return;
          const pos =
            POS_SHORT_MAP[s.position] || s.position?.toUpperCase() || "—";
          if (!byPos[pos]) byPos[pos] = { blockMin: 0, sectors: 0 };
          byPos[pos].blockMin += blockMin;
          byPos[pos].sectors += 1;
        });
      });
    });
    return byPos;
  }, [fullReportFiltered]);

  /* ⭐ Completed Flights (v7.2 — محفوظة كما هي) */
  const completedFlightsFiltered = useMemo(() => {
    const from = new Date(fromDate + "T00:00:00Z").getTime();
    const to = new Date(toDate + "T23:59:59Z").getTime();
    return flights
      .filter((f) => {
        if (selectedAcft && f.acft !== selectedAcft) return false;
        if (!isCompleted(f)) return false;
        const t = new Date(f.actual?.std || f.std).getTime();
        return t >= from && t <= to;
      })
      .sort(
        (a, b) =>
          new Date(a.actual?.std || a.std).getTime() -
          new Date(b.actual?.std || b.std).getTime()
      );
  }, [flights, selectedAcft, fromDate, toDate]);

  const completedFlightsRows = useMemo(() => {
    return completedFlightsFiltered.map((f) => {
      const a = f.actual || {};
      const baseStd = a.std || f.std;
      const baseSta = a.sta || f.sta;
      const acftType = fleet.find((x) => x.reg === f.acft)?.type || "—";
      const slots = (f.crewSlots || []).map((s) => ({
        ...s,
        member: crew.find((c) => String(c.id) === String(s.crewId)),
      }));
      const isCaptainPos = (p) => ["captain", "cpt", "pic"].includes(String(p || "").trim().toLowerCase());
      const isFoPos = (p) => ["firstofficer", "fo", "sic"].includes(String(p || "").trim().toLowerCase());
      const com = slots.find((s) => isCaptainPos(s.position))?.member?.fullName || "—";
      const sic = slots.find((s) => isFoPos(s.position))?.member?.fullName || "—";
      return {
        id: f.id,
        date: fmtDate(baseStd),
        acftType,
        reg: f.acft || "—",
        flightNo: f.flightNo,
        adep: f.dep,
        ades: f.arr,
        blockOff: fmtTime(baseStd),
        t_o: a.takeoff ? fmtTime(a.takeoff) : "—",
        lnd: a.landing ? fmtTime(a.landing) : "—",
        blockOn: fmtTime(baseSta),
        com,
        sic,
      };
    });
  }, [completedFlightsFiltered, fleet, crew, timezone, activeTimeFormat]);

  const completedFlightsSummary = useMemo(() => {
    const totals = { count: 0, byType: {} };
    completedFlightsRows.forEach((r) => {
      totals.count += 1;
      if (!totals.byType[r.acftType]) totals.byType[r.acftType] = { count: 0 };
      totals.byType[r.acftType].count += 1;
    });
    return totals;
  }, [completedFlightsRows]);

  /* ⭐ Leased / Charter Flights Report (Separate Data Store joined with Live Flights) */
  const leasedReportRows = useMemo(() => {
    const qLessee = leaseLesseeFilter.trim().toLowerCase();
    const flightById = new Map();
    (flights || []).forEach((f) => {
      if (f && f.id) flightById.set(String(f.id), f);
    });

    return (leasedFlights || [])
      .map((rec) => {
        const live = flightById.get(String(rec.flightId)) || null;
        const stdIso = live?.actual?.std || live?.std || rec.std || (rec.date ? `${rec.date}T00:00:00Z` : "");
        const staIso = live?.actual?.sta || live?.sta || rec.sta || "";
        const isoDate = stdIso ? String(stdIso).slice(0, 10) : String(rec.date || "");
        const reg = live?.acft || rec.acft || "—";
        const acftType = fleet.find((a) => a.reg === reg)?.type || "—";
        const flightNo = live?.flightNo || rec.flightNo || "—";
        const dep = live?.dep || rec.dep || "—";
        const arr = live?.arr || rec.arr || "—";
        const sectorCount = live ? 1 + (Array.isArray(live.legs) ? live.legs.length : 0) : Number(rec.sectorCount) || 1;
        const legs = Array.isArray(live?.legs) ? live.legs : [];
        const routeChain =
          legs.length > 0
            ? [dep, arr, ...legs.map((l) => l.arr).filter(Boolean)].filter(Boolean).join(" → ")
            : `${dep} → ${arr}`;
        const completedFlag = live
          ? isCompleted(live)
          : String(rec.status || "").toUpperCase() === "ARRIVED" || String(rec.status || "").toUpperCase() === "COMPLETED";
        const blockMin = live ? computeSectorBlockMinutes(live) : Number(rec.blockMin) || 0;
        const estimatedAmount = live
          ? rec.manualAmount !== undefined && rec.manualAmount !== "" && Number(rec.manualAmount) > 0
            ? Number(rec.manualAmount)
            : computeEstimatedLeaseAmount({ ...rec, blockMin }, live)
          : Number(rec.estimatedAmount) || 0;
        const tpl = leaseTemplates.find((t) => String(t.id) === String(rec.templateId)) || null;
        const templateCode = rec.templateCode || tpl?.code || "CUSTOM";
        const templateName = rec.templateName || tpl?.nameAr || tpl?.nameEn || "—";
        const billingMeta = LEASE_BILLING_MODES.find((b) => b.key === rec.billingMode) || LEASE_BILLING_MODES[0];
        const typeMeta = getLeaseTypeMeta(rec.leaseType);

        return {
          ...rec,
          liveFlight: live,
          isoDate,
          displayDate: stdIso ? fmtDate(stdIso) : rec.date || "—",
          reg,
          acftType,
          flightNo,
          dep,
          arr,
          routeChain,
          sectorCount,
          blockMin,
          blockStr: fmtDuty(blockMin),
          estimatedAmount,
          isCompletedFlag: completedFlag,
          status: live ? computeAutoStatus(live) : rec.status || "SCHEDULED",
          templateCode,
          templateName,
          billingLabelAr: billingMeta.labelAr,
          billingLabelEn: billingMeta.labelEn,
          typeLabelAr: typeMeta.labelAr,
          typeLabelEn: typeMeta.labelEn,
          sortTime: stdIso ? new Date(stdIso).getTime() || 0 : 0,
        };
      })
      .filter((r) => {
        if (selectedAcft && r.reg !== selectedAcft) return false;
        if (fromDate && r.isoDate && r.isoDate < fromDate) return false;
        if (toDate && r.isoDate && r.isoDate > toDate) return false;
        if (leaseTemplateFilter && String(r.templateId || "") !== String(leaseTemplateFilter)) return false;
        if (leaseTypeFilter && String(r.leaseType || "") !== String(leaseTypeFilter)) return false;
        if (leaseStatusFilter === "completed" && !r.isCompletedFlag) return false;
        if (leaseStatusFilter === "scheduled" && r.isCompletedFlag) return false;
        if (qLessee) {
          const hay = `${r.lesseeName || ""} ${r.contractRef || ""} ${r.flightNo || ""} ${r.templateCode || ""} ${r.notes || ""}`.toLowerCase();
          if (!hay.includes(qLessee)) return false;
        }
        return true;
      })
      .sort((a, b) => a.sortTime - b.sortTime);
  }, [
    leasedFlights,
    flights,
    fleet,
    leaseTemplates,
    selectedAcft,
    fromDate,
    toDate,
    leaseTemplateFilter,
    leaseTypeFilter,
    leaseLesseeFilter,
    leaseStatusFilter,
  ]);

  const leasedReportSummary = useMemo(() => {
    const byCurrency = {};
    const byTemplateMap = {};
    const byLesseeMap = {};
    let totalSectors = 0;
    let totalBlockMin = 0;
    let completedCount = 0;

    leasedReportRows.forEach((r) => {
      totalSectors += r.sectorCount || 1;
      totalBlockMin += r.blockMin || 0;
      if (r.isCompletedFlag) completedCount += 1;

      const cur = r.currency || "USD";
      if (r.billingMode !== "NONE") {
        byCurrency[cur] = Number(((byCurrency[cur] || 0) + (Number(r.estimatedAmount) || 0)).toFixed(2));
      }

      const tKey = r.templateCode || r.templateId || "CUSTOM";
      if (!byTemplateMap[tKey]) {
        byTemplateMap[tKey] = {
          key: tKey,
          templateCode: r.templateCode || "CUSTOM",
          templateName: r.templateName || "Custom",
          leaseType: r.leaseType,
          color: r.color,
          flights: 0,
          sectors: 0,
          blockMin: 0,
          amounts: {},
        };
      }
      byTemplateMap[tKey].flights += 1;
      byTemplateMap[tKey].sectors += r.sectorCount || 1;
      byTemplateMap[tKey].blockMin += r.blockMin || 0;
      if (r.billingMode !== "NONE") {
        byTemplateMap[tKey].amounts[cur] = Number(
          ((byTemplateMap[tKey].amounts[cur] || 0) + (Number(r.estimatedAmount) || 0)).toFixed(2)
        );
      }

      const lKey = r.lesseeName || "— غير محدد —";
      if (!byLesseeMap[lKey]) {
        byLesseeMap[lKey] = {
          lessee: lKey,
          flights: 0,
          sectors: 0,
          blockMin: 0,
          amounts: {},
        };
      }
      byLesseeMap[lKey].flights += 1;
      byLesseeMap[lKey].sectors += r.sectorCount || 1;
      byLesseeMap[lKey].blockMin += r.blockMin || 0;
      if (r.billingMode !== "NONE") {
        byLesseeMap[lKey].amounts[cur] = Number(
          ((byLesseeMap[lKey].amounts[cur] || 0) + (Number(r.estimatedAmount) || 0)).toFixed(2)
        );
      }
    });

    return {
      flightCount: leasedReportRows.length,
      completedCount,
      totalSectors,
      totalBlockMin,
      byCurrency,
      byTemplate: Object.values(byTemplateMap),
      byLessee: Object.values(byLesseeMap),
    };
  }, [leasedReportRows]);

  const exportLeasedCsv = () => {
    const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const headers = [
      "Date",
      "Flight No",
      "Aircraft",
      "Route",
      "Sectors",
      "Block Hours",
      "Template Code",
      "Template Name",
      "Lease Type",
      "Lessee",
      "Contract Ref",
      "Billing Mode",
      "Rate",
      "Currency",
      "Estimated Amount",
      "Status",
      "Notes",
    ];
    const lines = [
      [`"Ref. No.","${String(reportRefNo).replace(/"/g, '""')}"`],
      headers.map(esc).join(","),
      ...leasedReportRows.map((r) =>
        [
          r.isoDate,
          r.flightNo,
          r.reg,
          r.routeChain,
          r.sectorCount,
          r.blockStr,
          r.templateCode,
          r.templateName,
          r.leaseType,
          r.lesseeName,
          r.contractRef,
          r.billingMode,
          r.rate,
          r.currency,
          r.estimatedAmount,
          r.status,
          r.notes,
        ]
          .map(esc)
          .join(",")
      ),
    ];
    const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Leased_Flights_${fromDate}_${toDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  /* ⭐ Duty Time (v7.2 — محفوظة) */
  const dutyTimeFiltered = useMemo(() => {
    if (!selectedCrew) return [];
    const from = new Date(fromDate + "T00:00:00Z").getTime();
    const to = new Date(toDate + "T23:59:59Z").getTime();

    const result = [];
    flights.forEach((f) => {
      if (selectedAcft && f.acft !== selectedAcft) return;
      if (!isCompleted(f)) return;
      const t = new Date(f.actual?.std || f.std).getTime();
      if (t < from || t > to) return;

      const allSlots = [
        ...safeArray(f.crewSlots),
        ...safeArray(f.legs).flatMap((leg) => safeArray(leg?.crewSlots)),
      ];
      const seenCrewIds = new Set();
      allSlots
        .filter((s) => s && String(s.crewId) === String(selectedCrew))
        .forEach((slot) => {
          if (seenCrewIds.has(String(slot.crewId))) return;
          seenCrewIds.add(String(slot.crewId));
          result.push({ flight: f, slot });
        });
    });

    return result.sort(
      (a, b) =>
        new Date(a.flight.actual?.std || a.flight.std).getTime() -
        new Date(b.flight.actual?.std || b.flight.std).getTime()
    );
  }, [flights, selectedCrew, selectedAcft, fromDate, toDate]);

  const dutyTimeRows = useMemo(() => {
    return dutyTimeFiltered.map(({ flight: f, slot }) => {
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
                (new Date(dutyEndISO).getTime() -
                  new Date(dutyStartISO).getTime()) /
                  60000
              )
            )
          : 0;
      const acftType = fleet.find((x) => x.reg === f.acft)?.type || "—";
      const func =
        POS_SHORT_MAP[slot.position] || slot.position?.toUpperCase() || "—";

      return {
        id: `${f.id}-${slot.position}`,
        flightId: f.id,
        position: slot.position,
        date: fmtDate(f.std),
        acftType,
        reg: f.acft || "—",
        flightNo: f.flightNo,
        adep: f.dep,
        ades: f.arr,
        stdSched: fmtTime(f.std),
        staActual: fmtTime(actualSta),
        dutyStart: fmtTime(dutyStartISO),
        dutyEnd: fmtTime(dutyEndISO),
        dutyMin,
        duty: dutyMin > 0 ? fmtDuty(dutyMin) : "—",
        func,
      };
    });
  }, [dutyTimeFiltered, fleet, timezone, activeTimeFormat]);

  const dutyTimeSummary = useMemo(() => {
    const totals = { dutyMin: 0, sectors: dutyTimeRows.length, byType: {} };
    const seenFlights = new Set();

    dutyTimeRows.forEach((r) => {
      if (!seenFlights.has(r.flightId)) {
        seenFlights.add(r.flightId);
        totals.dutyMin += r.dutyMin;
      }

      if (!totals.byType[r.acftType])
        totals.byType[r.acftType] = {
          duty: 0,
          sectors: 0,
          _seenSet: new Set(),
        };

      if (!totals.byType[r.acftType]._seenSet.has(r.flightId)) {
        totals.byType[r.acftType]._seenSet.add(r.flightId);
        totals.byType[r.acftType].duty += r.dutyMin;
      }
      totals.byType[r.acftType].sectors += 1;
    });

    Object.values(totals.byType).forEach((v) => delete v._seenSet);

    return totals;
  }, [dutyTimeRows]);

  const personInfo = selectedCrew
    ? crew.find((c) => c.id === selectedCrew)
    : null;
  const personFullName = personInfo?.fullName || "—";
  const personEmpNo = personInfo?.empNo || "";
  const personName = personEmpNo
    ? `${personEmpNo} - ${personFullName}`
    : personFullName;
  const periodLabel = `${fmtDate(fromDate)} - ${fmtDate(toDate)}`;
  const issueDate = fmtDate(new Date().toISOString());

  const hasAnyFlightTime = crewHoursRows.some((r) => r.showFlightTime);
  const hasAnyNight = crewHoursRows.some((r) => r.showNight);
  const hasAnyInstrument = crewHoursRows.some((r) => r.showInstrument);

  /* ⭐ FTL Report Rows — للطيارين والطاقم */
  const ftlPilotRowsAll = useMemo(() => {
    return (availableCrew || []).map((member) => {
      const summary = getCrewCumulativeSummary(
        member.id,
        toDate,
        flights,
        { crewMember: member, crewList: crew, settings }
      );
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

  const ftlPilotRows = useMemo(
    () =>
      ftlOnlyExceeded
        ? ftlPilotRowsAll.filter((r) => r.isExceeded)
        : ftlPilotRowsAll,
    [ftlPilotRowsAll, ftlOnlyExceeded]
  );

  /* ⭐ FTL Report Rows — للرحلات المنفذة */
  const ftlFlightRowsAll = useMemo(() => {
    return (completedFlightsFiltered || [])
      .map((f) =>
        getExecutedFlightFtlSummary(f, {
          crewList: crew,
          allFlights: flights,
          settings,
        })
      )
      .filter(Boolean);
  }, [completedFlightsFiltered, crew, flights, settings, ftlCfgTick]);

  const ftlFlightRows = useMemo(
    () =>
      ftlOnlyExceeded
        ? ftlFlightRowsAll.filter((r) => r.isExceeded)
        : ftlFlightRowsAll,
    [ftlFlightRowsAll, ftlOnlyExceeded]
  );

  const exportFtlCsv = () => {
    const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    let headers = [];
    let rows = [];
    if (ftlReportMode === "pilots") {
      headers = [
        "EmpNo", "Name", "Role", "Standard", "RefDate",
        "Rest Before", "Block", "FDP", "Max FDP", "Duty", "Rest After",
        "Next EOBT", "Next EOBT Comp", "Acclim",
        "Duty 7d", "Duty 14d", "Duty 28d",
        "Block 28d", "Block Year", "Block 12M",
        "Days Off 7d", "Recovery Rest", "Status", "Violations",
      ];
      rows = ftlPilotRows.map((r) => {
        const s = r.summary;
        return [
          r.empNo, r.name, r.role, s?.standard || activeFtlCfg.standard, toDate,
          s?.restBeforeStr || "—", s?.totalBlockStr || "0h 00m",
          s?.fdpStr || "0h 00m", s?.maxFdpStr || "—",
          s?.dutyStr || "0h 00m", s?.restAfterStr || "—",
          s?.nextEobtStr || "—", s?.nextEobtCompStr || "—",
          s?.acclimatisation || "—",
          s?.cumulativeDuty?.d7?.actual || "0h 00m",
          s?.cumulativeDuty?.d14?.actual || "0h 00m",
          s?.cumulativeDuty?.d28?.actual || "0h 00m",
          s?.cumulativeBlock?.d28?.actual || "0h 00m",
          s?.cumulativeBlock?.year?.actual || "0h 00m",
          s?.cumulativeBlock?.m12?.actual || "0h 00m",
          s?.cumulativeDaysOff?.d7?.actual ?? "—",
          s?.recoveryRest?.actual || "0h 00m",
          r.isExceeded ? "EXCEEDED" : "OK",
          (r.violations || []).join(" | "),
        ];
      });
    } else {
      headers = [
        "Date", "Flight No", "Aircraft", "DEP", "ARR",
        "Crew", "Standard", "Block", "FDP", "Max FDP", "Duty",
        "Status", "Violations",
      ];
      rows = ftlFlightRows.map((r) => [
        r.date, r.flightNo, r.acft, r.dep, r.arr,
        r.crewNames, r.standard, r.blockStr,
        r.fdpStr, r.maxFdpStr, r.dutyStr,
        r.isExceeded ? "EXCEEDED" : "OK",
        (r.violations || []).join(" | "),
      ]);
    }
    const csvContent =
      "\uFEFF" +
      [`"Ref. No.","${String(reportRefNo).replace(/"/g, '""')}"`, headers.map(esc).join(","), ...rows.map((row) => row.map(esc).join(","))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `FTL_${ftlReportMode}_${fromDate}_${toDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  /* ═══════════════════════════════════════════════════════════
   * EXPORT BILINGUAL (AR + EN) PDF/PRINT REPORT + REF. NO.
   * ═══════════════════════════════════════════════════════════ */
  const exportPDF = async (showStamp = false) => {
    if (showStamp && !canExportStamp) return;
    if (!showStamp && !canExportNoStamp) return;
    setBusyPdf(true);
    try {
      const refNum =
        String(reportRefNo || "").trim() ||
        generateReportRefNo(activeSubTab, true);

      let titleAr = "تقرير تشغيلي";
      let titleEn = "Operations Report";
      let subtitleAr = "";
      let subtitleEn = "";
      let metaPairs = [
        { ar: "الطائرة", en: "Aircraft", value: selectedAcft || "الكل / All" },
        { ar: "التوقيت", en: "Timezone", value: timezone || "UTC" },
      ];
      let summaryCards = [];
      let summaryTables = [];
      let columns = [];
      let rows = [];
      let totalsRow = null;
      let rowHighlightFn = null;
      let noteAr =
        "المجموع الكلي قد لا يساوي مجموع الوظائف عند تكليف نفس العضو بأكثر من وظيفة في الرحلة.";
      let noteEn =
        "Total sum may not equal the sum of individual positions when a crew member occupies multiple roles on the same flight.";

      if (activeSubTab === "crewHours") {
        titleAr = "تقرير ساعات الطيران حسب الطاقم";
        titleEn = "Flights & Flight Hours by Crew Member";
        subtitleAr = `عضو الطاقم: ${personName}`;
        subtitleEn = `Crew Member: ${personName}`;
        metaPairs = [
          { ar: "عضو الطاقم", en: "Crew Member", value: personName },
          { ar: "الدور / الوظيفة", en: "Role / Pos.", value: personInfo?.role || "—" },
          { ar: "الطائرة", en: "Aircraft", value: selectedAcft || "الكل / All" },
        ];
        summaryCards = [
          { ar: "إجمالي البلوك", en: "Total Block", value: fmtDuty(crewHoursSummary.blockMin) },
          { ar: "زمن الطيران", en: "Flight Time", value: fmtDuty(crewHoursSummary.flightMin) },
          { ar: "الرحلات الفريدة", en: "Unique Flights", value: String(crewHoursSummary.uniqueFlights) },
          { ar: "القطاعات", en: "Sectors", value: String(crewHoursSummary.sectors) },
        ];
        const byTypeRows = Object.entries(crewHoursSummary.byType || {}).map(([tp, d]) => [
          tp,
          fmtDuty(d.block),
          fmtDuty(d.flight),
          String(d.sectors),
        ]);
        if (byTypeRows.length > 0) {
          summaryTables.push({
            titleAr: "الملخص حسب الطراز",
            titleEn: "Summary by Aircraft Type",
            highlightFirst: true,
            headers: [
              { ar: "الطراز", en: "Type" },
              { ar: "البلوك", en: "Block" },
              { ar: "الطيران", en: "Flight" },
              { ar: "القطاعات", en: "Sectors" },
            ],
            rows: [
              ["الإجمالي / Total", fmtDuty(crewHoursSummary.blockMin), fmtDuty(crewHoursSummary.flightMin), String(crewHoursSummary.sectors)],
              ...byTypeRows,
            ],
          });
        }
        const byPosEntries = Object.entries(crewHoursSummary.byPosition || {}).sort(
          ([a], [b]) => POS_ORDER.indexOf(a) - POS_ORDER.indexOf(b)
        );
        if (byPosEntries.length > 0) {
          summaryTables.push({
            titleAr: "الساعات حسب الوظيفة",
            titleEn: "Hours by Position",
            highlightFirst: false,
            headers: [
              { ar: "الوظيفة", en: "Position" },
              { ar: "البلوك", en: "Block" },
              { ar: "الطيران", en: "Flight" },
              { ar: "القطاعات", en: "Sectors" },
            ],
            rows: byPosEntries.map(([pos, d]) => [
              pos,
              fmtDuty(d.blockMin),
              d.flightMin > 0 ? fmtDuty(d.flightMin) : "—",
              String(d.sectors),
            ]),
          });
        }

        columns = [
          { ar: "التاريخ", en: "Date" },
          { ar: "الطراز", en: "Aircraft" },
          { ar: "التسجيل", en: "Reg." },
          { ar: "رقم الرحلة", en: "Flight No." },
          { ar: "المغادرة", en: "ADEP" },
          { ar: "الوصول", en: "ADES" },
          { ar: "تحرك البلوك", en: "Block Off" },
          { ar: "الإقلاع", en: "T/O" },
          { ar: "الهبوط", en: "LND" },
          { ar: "وصول البلوك", en: "Block On" },
          { ar: "البلوك", en: "Block" },
          ...(hasAnyFlightTime ? [{ ar: "الطيران", en: "Flight" }] : []),
          ...(hasAnyNight ? [{ ar: "ليلي", en: "Night" }] : []),
          ...(hasAnyInstrument ? [{ ar: "آلات", en: "Instr." }] : []),
          { ar: "الوظيفة", en: "Func." },
        ];
        rows = crewHoursRows.map((r) => {
          const arr = [
            r.date,
            r.acftType,
            r.reg,
            r.flightNo,
            r.adep,
            r.ades,
            r.blockOff,
            r.t_o,
            r.lnd,
            r.blockOn,
            r.block,
          ];
          if (hasAnyFlightTime) arr.push(r.flight);
          if (hasAnyNight) arr.push(r.night);
          if (hasAnyInstrument) arr.push(r.instrument);
          arr.push(r.func);
          return arr;
        });
        totalsRow = [
          "الإجمالي / TOTAL",
          "",
          "",
          `${crewHoursSummary.sectors} sec.`,
          "",
          "",
          "",
          "",
          "",
          "",
          fmtDuty(crewHoursSummary.blockMin),
          ...(hasAnyFlightTime ? [fmtDuty(crewHoursSummary.flightMin)] : []),
          ...(hasAnyNight ? [fmtDuty(crewHoursSummary.nightMin)] : []),
          ...(hasAnyInstrument ? [fmtDuty(crewHoursSummary.instrumentMin)] : []),
          "",
        ];
      } else if (activeSubTab === "fullReport") {
        titleAr = "التقرير التشغيلي الشامل — جميع الرحلات";
        titleEn = "Full Operations Report — All Flights";
        summaryCards = [
          { ar: "إجمالي الرحلات", en: "Total Flights", value: String(fullReportSummary.sectors) },
          { ar: "إجمالي البلوك", en: "Total Block", value: fmtDuty(fullReportSummary.blockMin) },
          { ar: "زمن الطيران", en: "Flight Time", value: fmtDuty(fullReportSummary.flightMin) },
          { ar: "طيران ليلي", en: "Night Time", value: fmtDuty(fullReportSummary.nightMin) },
        ];
        const byTypeRows = Object.entries(fullReportSummary.byType || {}).map(([tp, d]) => [
          tp,
          fmtDuty(d.block),
          fmtDuty(d.flight),
          String(d.sectors),
        ]);
        if (byTypeRows.length > 0) {
          summaryTables.push({
            titleAr: "الملخص حسب طراز الطائرة",
            titleEn: "Summary by Aircraft Type",
            highlightFirst: true,
            headers: [
              { ar: "الطراز", en: "Type" },
              { ar: "البلوك", en: "Block" },
              { ar: "الطيران", en: "Flight" },
              { ar: "القطاعات", en: "Sectors" },
            ],
            rows: [
              ["الإجمالي / Total", fmtDuty(fullReportSummary.blockMin), fmtDuty(fullReportSummary.flightMin), String(fullReportSummary.sectors)],
              ...byTypeRows,
            ],
          });
        }
        const byPosEntries = Object.entries(fullReportByPosition || {}).sort(
          ([a], [b]) => POS_ORDER.indexOf(a) - POS_ORDER.indexOf(b)
        );
        if (byPosEntries.length > 0) {
          summaryTables.push({
            titleAr: "ساعات الطاقم حسب الوظيفة",
            titleEn: "Total Hours by Position (All Crew)",
            highlightFirst: false,
            headers: [
              { ar: "الوظيفة", en: "Position" },
              { ar: "البلوك", en: "Block" },
              { ar: "القطاعات", en: "Sectors" },
            ],
            rows: byPosEntries.map(([pos, d]) => [
              pos,
              fmtDuty(d.blockMin),
              String(d.sectors),
            ]),
          });
        }
        columns = [
          { ar: "التاريخ", en: "Date" },
          { ar: "الطراز", en: "Aircraft" },
          { ar: "التسجيل", en: "Reg." },
          { ar: "رقم الرحلة", en: "Flight No." },
          { ar: "المغادرة", en: "ADEP" },
          { ar: "الوصول", en: "ADES" },
          { ar: "OFF", en: "Block Off" },
          { ar: "الإقلاع", en: "T/O" },
          { ar: "الهبوط", en: "LND" },
          { ar: "ON", en: "Block On" },
          { ar: "البلوك", en: "Block" },
          { ar: "الطيران", en: "Flight" },
          { ar: "القائد", en: "COM" },
          { ar: "المساعد", en: "SIC" },
        ];
        rows = fullReportRows.map((r) => [
          r.date,
          r.acftType,
          r.reg,
          r.flightNo,
          r.adep,
          r.ades,
          r.blockOff,
          r.t_o,
          r.lnd,
          r.blockOn,
          r.block,
          r.flight,
          r.com,
          r.sic,
        ]);
        totalsRow = [
          "الإجمالي / TOTAL",
          "",
          "",
          `${fullReportSummary.sectors} flights`,
          "",
          "",
          "",
          "",
          "",
          "",
          fmtDuty(fullReportSummary.blockMin),
          fmtDuty(fullReportSummary.flightMin),
          "",
          "",
        ];
      } else if (activeSubTab === "completedFlights") {
        titleAr = "تقرير الرحلات المكتملة";
        titleEn = "Completed Flights Report";
        summaryCards = [
          { ar: "إجمالي القطاعات", en: "Total Sectors", value: String(completedFlightsSummary.count) },
          { ar: "طرز الطائرات", en: "Aircraft Types", value: String(Object.keys(completedFlightsSummary.byType || {}).length) },
        ];
        const byTypeRows = Object.entries(completedFlightsSummary.byType || {}).map(([tp, d]) => [
          tp,
          String(d.count),
        ]);
        if (byTypeRows.length > 0) {
          summaryTables.push({
            titleAr: "القطاعات حسب الطراز",
            titleEn: "Sectors by Aircraft Type",
            highlightFirst: true,
            headers: [
              { ar: "الطراز", en: "Type" },
              { ar: "القطاعات", en: "Sectors" },
            ],
            rows: [["الإجمالي / Total", String(completedFlightsSummary.count)], ...byTypeRows],
          });
        }
        columns = [
          { ar: "التاريخ", en: "Date" },
          { ar: "الطراز", en: "Aircraft" },
          { ar: "التسجيل", en: "Reg." },
          { ar: "رقم الرحلة", en: "Flight No." },
          { ar: "المغادرة", en: "ADEP" },
          { ar: "الوصول", en: "ADES" },
          { ar: "OFF", en: "Block Off" },
          { ar: "الإقلاع", en: "T/O" },
          { ar: "الهبوط", en: "LND" },
          { ar: "ON", en: "Block On" },
          { ar: "القطاع", en: "Sector" },
          { ar: "القائد", en: "COM" },
          { ar: "المساعد", en: "SIC" },
        ];
        rows = completedFlightsRows.map((r) => [
          r.date,
          r.acftType,
          r.reg,
          r.flightNo,
          r.adep,
          r.ades,
          r.blockOff,
          r.t_o,
          r.lnd,
          r.blockOn,
          "1",
          r.com,
          r.sic,
        ]);
        totalsRow = [
          "الإجمالي / TOTAL",
          "",
          "",
          `${completedFlightsSummary.count} flights`,
          "",
          "",
          "",
          "",
          "",
          "",
          String(completedFlightsSummary.count),
          "",
          "",
        ];
        noteAr = "تشمل الرحلات المنفذة والمؤكدة ضمن الفترة الزمنية المحددة.";
        noteEn = "Includes completed and logged flights within the selected period.";
      } else if (activeSubTab === "leasedFlights") {
        titleAr = "تقرير الرحلات المؤجرة والتشارتر";
        titleEn = "Leased & Charter Flights Report";
        const curSummaryText =
          Object.entries(leasedReportSummary.byCurrency || {})
            .map(([c, v]) => `${Number(v).toLocaleString()} ${c}`)
            .join(" | ") || "—";
        summaryCards = [
          { ar: "الرحلات المؤجرة", en: "Leased Flights", value: String(leasedReportSummary.flightCount) },
          { ar: "المكتملة", en: "Completed", value: String(leasedReportSummary.completedCount) },
          { ar: "القطاعات", en: "Total Sectors", value: String(leasedReportSummary.totalSectors) },
          { ar: "ساعات البلوك", en: "Block Hours", value: fmtDuty(leasedReportSummary.totalBlockMin) },
          { ar: "الإجمالي التقديري", en: "Est. Revenue", value: curSummaryText },
        ];
        if ((leasedReportSummary.byTemplate || []).length > 0) {
          summaryTables.push({
            titleAr: "الملخص حسب قالب الإيجار",
            titleEn: "Summary by Lease Template",
            headers: [
              { ar: "القالب", en: "Template" },
              { ar: "الرحلات", en: "Flights" },
              { ar: "القطاعات", en: "Sectors" },
              { ar: "البلوك", en: "Block" },
              { ar: "الإجمالي", en: "Total Amount" },
            ],
            rows: leasedReportSummary.byTemplate.map((row) => [
              `${row.templateCode} (${row.templateName})`,
              String(row.flights),
              String(row.sectors),
              fmtDuty(row.blockMin),
              Object.entries(row.amounts || {})
                .map(([c, v]) => `${Number(v).toLocaleString()} ${c}`)
                .join(" | ") || "—",
            ]),
          });
        }
        columns = [
          { ar: "التاريخ", en: "Date" },
          { ar: "رقم الرحلة", en: "Flight No." },
          { ar: "التسجيل", en: "Reg." },
          { ar: "المسار", en: "Route", align: "right" },
          { ar: "القطاعات", en: "Sec." },
          { ar: "البلوك", en: "Block" },
          { ar: "القالب", en: "Template" },
          { ar: "النوع", en: "Type" },
          { ar: "المستأجر", en: "Lessee", align: "right" },
          { ar: "مرجع العقد", en: "Contract" },
          { ar: "المبلغ", en: "Amount" },
          { ar: "الحالة", en: "Status" },
        ];
        rows = leasedReportRows.map((r) => [
          r.displayDate,
          r.flightNo,
          r.reg,
          r.routeChain,
          String(r.sectorCount || 1),
          r.blockStr,
          r.templateCode,
          `${r.typeLabelAr || r.leaseType || "—"}`,
          r.lesseeName || "—",
          r.contractRef || "—",
          r.billingMode === "NONE"
            ? "—"
            : `${Number(r.estimatedAmount || 0).toLocaleString()} ${r.currency || "USD"}`,
          r.status,
        ]);
        totalsRow = [
          "الإجمالي / TOTAL",
          `${leasedReportSummary.flightCount} flights`,
          "",
          "",
          String(leasedReportSummary.totalSectors),
          fmtDuty(leasedReportSummary.totalBlockMin),
          "",
          "",
          "",
          "",
          curSummaryText,
          "",
        ];
        noteAr = "تشمل عقود الإيجار والتشارتر المسجلة والمرتبطة بجدول الرحلات.";
        noteEn = "Includes leased & charter flight records linked to flight operations.";
      } else if (activeSubTab === "ftlReport") {
        const isPilots = ftlReportMode === "pilots";
        const ftlRows = isPilots ? ftlPilotRows : ftlFlightRows;
        const excCount = ftlRows.filter((r) => r.isExceeded).length;
        titleAr = isPilots
          ? `تقرير الامتثال للقيود الزمنية — الطاقم (${activeFtlCfg.standard})`
          : `تقرير الامتثال للقيود الزمنية — الرحلات المنفذة (${activeFtlCfg.standard})`;
        titleEn = isPilots
          ? `FTL Compliance Report — Pilots & Crew (${activeFtlCfg.standard})`
          : `FTL Compliance Report — Executed Flights (${activeFtlCfg.standard})`;
        metaPairs = [
          { ar: "المعيار المطبق", en: "FTL Rule", value: activeFtlCfg.standard },
          { ar: "التاريخ المرجعي", en: "Ref. Date", value: toDate },
          { ar: "حد الدوام اليومي", en: "Max Daily Duty", value: `${activeFtlCfg.maxDailyDutyHours}h` },
        ];
        summaryCards = [
          { ar: "إجمالي السجلات", en: "Total Records", value: String(ftlRows.length) },
          { ar: "سجلات متوافقة", en: "Compliant (OK)", value: String(Math.max(0, ftlRows.length - excCount)) },
          { ar: "تجاوزات مرصودة", en: "Exceeded", value: String(excCount) },
          { ar: "حد البلوك 28ي / سنة", en: "Blk 28d / Yr", value: `${activeFtlCfg.cumBlock28dHours}h / ${activeFtlCfg.cumBlockYearHours}h` },
        ];
        if (isPilots) {
          columns = [
            { ar: "الطاقم", en: "Crew", align: "right" },
            { ar: "راحة قبل", en: "Rest B." },
            { ar: "البلوك", en: "Block" },
            { ar: "FDP / الحد", en: "FDP/Max" },
            { ar: "الدوام", en: "Duty" },
            { ar: "راحة بعد", en: "Rest A." },
            { ar: "دوام 7ي", en: "7d Dty" },
            { ar: "دوام 14ي", en: "14d Dty" },
            { ar: "دوام 28ي", en: "28d Dty" },
            { ar: "بلوك 28ي", en: "28d Blk" },
            { ar: "بلوك سنة", en: "Yr Blk" },
            { ar: "بلوك 12ش", en: "12M Blk" },
            { ar: "أيام راحة", en: "Days Off" },
            { ar: "الحالة", en: "Status" },
          ];
          rows = ftlPilotRows.map((r) => {
            const s = r.summary;
            return [
              r.empNo ? `${r.empNo} — ${r.name}` : r.name,
              s?.restBeforeStr || "—",
              s?.totalBlockStr || "0h 00m",
              `${s?.fdpStr || "0h 00m"} / ${s?.maxFdpStr || "—"}`,
              s?.dutyStr || "0h 00m",
              s?.restAfterStr || "—",
              s?.cumulativeDuty?.d7?.actual || "0h 00m",
              s?.cumulativeDuty?.d14?.actual || "0h 00m",
              s?.cumulativeDuty?.d28?.actual || "0h 00m",
              s?.cumulativeBlock?.d28?.actual || "0h 00m",
              s?.cumulativeBlock?.year?.actual || "0h 00m",
              s?.cumulativeBlock?.m12?.actual || "0h 00m",
              String(s?.cumulativeDaysOff?.d7?.actual ?? "—"),
              r.isExceeded ? "تجاوز / EXCEEDED" : "متوافق / OK",
            ];
          });
          totalsRow = [
            "الإجمالي / TOTAL",
            `${ftlPilotRows.length} crew`,
            "",
            "",
            "",
            "",
            "",
            "",
            "",
            "",
            "",
            "",
            "",
            excCount > 0 ? `${excCount} EXCEEDED` : "ALL OK",
          ];
        } else {
          columns = [
            { ar: "التاريخ", en: "Date" },
            { ar: "رقم الرحلة", en: "Flight No." },
            { ar: "الطائرة", en: "Reg." },
            { ar: "المسار", en: "Route" },
            { ar: "الطاقم", en: "Crew", align: "right" },
            { ar: "البلوك", en: "Block" },
            { ar: "FDP / الحد", en: "FDP/Max" },
            { ar: "الدوام", en: "Duty" },
            { ar: "المعيار", en: "Std." },
            { ar: "الحالة والمخالفات", en: "Status / Violations", align: "right" },
          ];
          rows = ftlFlightRows.map((r) => [
            r.date,
            r.flightNo,
            r.acft,
            `${r.dep} → ${r.arr}`,
            r.crewNames || "—",
            r.blockStr,
            `${r.fdpStr} / ${r.maxFdpStr}`,
            r.dutyStr,
            r.standard,
            r.isExceeded
              ? `تجاوز / EXCEEDED: ${(r.violations || []).join(" | ")}`
              : "متوافق / OK",
          ]);
          totalsRow = [
            "الإجمالي / TOTAL",
            `${ftlFlightRows.length} flights`,
            "",
            "",
            "",
            "",
            "",
            "",
            activeFtlCfg.standard,
            excCount > 0 ? `${excCount} EXCEEDED` : "ALL OK",
          ];
        }
        rowHighlightFn = (_, idx) => (ftlRows[idx]?.isExceeded ? "danger" : "");
        noteAr = "الصفوف المظللة بالأحمر تشير إلى تجاوز حدود FTL أو عدم استيفاء الراحة الدنيا.";
        noteEn = "Rows highlighted in red indicate exceeded FTL limits or unmet minimum rest under the active rule.";
      } else {
        // dutyTime
        titleAr = "تقرير ساعات الدوام للطاقم";
        titleEn = "Crew Duty Time Report";
        subtitleAr = `عضو الطاقم: ${personName}`;
        subtitleEn = `Crew Member: ${personName}`;
        metaPairs = [
          { ar: "عضو الطاقم", en: "Crew Member", value: personName },
          { ar: "الدور", en: "Role", value: personInfo?.role || "—" },
          { ar: "الطائرة", en: "Aircraft", value: selectedAcft || "الكل / All" },
        ];
        summaryCards = [
          { ar: "إجمالي الدوام", en: "Total Duty Time", value: fmtDuty(dutyTimeSummary.dutyMin) },
          { ar: "إجمالي القطاعات", en: "Total Sectors", value: String(dutyTimeSummary.sectors) },
        ];
        const byTypeRows = Object.entries(dutyTimeSummary.byType || {}).map(([tp, d]) => [
          tp,
          fmtDuty(d.duty),
          String(d.sectors),
        ]);
        if (byTypeRows.length > 0) {
          summaryTables.push({
            titleAr: "الدوام حسب الطراز",
            titleEn: "Duty Time by Aircraft Type",
            highlightFirst: true,
            headers: [
              { ar: "الطراز", en: "Type" },
              { ar: "ساعات الدوام", en: "Duty Time" },
              { ar: "القطاعات", en: "Sectors" },
            ],
            rows: [["الإجمالي / Total", fmtDuty(dutyTimeSummary.dutyMin), String(dutyTimeSummary.sectors)], ...byTypeRows],
          });
        }
        columns = [
          { ar: "التاريخ", en: "Date" },
          { ar: "الطراز", en: "Aircraft" },
          { ar: "التسجيل", en: "Reg." },
          { ar: "رقم الرحلة", en: "Flight No." },
          { ar: "المغادرة", en: "ADEP" },
          { ar: "الوصول", en: "ADES" },
          { ar: "المجدول STD", en: "STD (Sched)" },
          { ar: "الفعلي STA", en: "STA (Act)" },
          { ar: "بداية الدوام", en: "Duty Start" },
          { ar: "نهاية الدوام", en: "Duty End" },
          { ar: "مدة الدوام", en: "Duty" },
        ];
        rows = dutyTimeRows.map((r) => [
          r.date,
          r.acftType,
          r.reg,
          r.flightNo,
          r.adep,
          r.ades,
          r.stdSched,
          r.staActual,
          r.dutyStart,
          r.dutyEnd,
          r.duty,
        ]);
        totalsRow = [
          "الإجمالي / TOTAL",
          "",
          "",
          `${dutyTimeSummary.sectors} sec.`,
          "",
          "",
          "",
          "",
          "",
          "",
          fmtDuty(dutyTimeSummary.dutyMin),
        ];
      }

      const issuedRef = printBilingualReport({
        refNo: refNum,
        reportKey: activeSubTab,
        titleAr,
        titleEn,
        subtitleAr,
        subtitleEn,
        periodLabel,
        issueDate,
        settings,
        withStamp: showStamp,
        metaPairs,
        summaryCards,
        summaryTables,
        columns,
        rows,
        totalsRow,
        rowHighlightFn,
        noteAr,
        noteEn,
        orientation: "landscape",
      });

      setReportRefNo(generateReportRefNo(activeSubTab, true));
      showToast(
        lbl(
          `تم تجهيز التقرير المزدوج — الرقم الإشاري: ${issuedRef}`,
          `Bilingual report ready — Ref: ${issuedRef}`
        )
      );
    } catch (e) {
      showToast("PDF failed: " + e.message);
      console.error(e);
    } finally {
      setBusyPdf(false);
    }
  };

  /* ═══════════════════════════════════════════════════════════
   * RENDER
   * ═══════════════════════════════════════════════════════════ */
  return (
    <div className="space-y-4 fade-in">
      {/* ═══ UNIFIED REPORTS & ANALYTICS HUB HEADER ═══ */}
      <div
        className="rounded-xl p-4 border"
        style={{
          backgroundColor: "var(--bg-card)",
          borderColor: "var(--border-default)",
          boxShadow: "var(--shadow-sm)",
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-3">
            <div
              className="w-11 h-11 rounded-xl flex items-center justify-center text-white shadow-sm shrink-0"
              style={{ background: "var(--brand-gradient)" }}
            >
              <BarChart3 className="w-6 h-6" />
            </div>
            <div>
              <h1
                className="text-lg md:text-xl font-bold"
                style={{ color: "var(--text-primary)" }}
              >
                {lbl(
                  "مركز التقارير والإحصائيات الشامل",
                  "Unified Reports & Analytics Hub"
                )}
              </h1>
              <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                {lbl(
                  "ساعات الطاقم · التقرير الشامل · الرحلات المنفذة · ساعات الخدمة · صور الجورني لوق · الإحصائيات",
                  "Crew Hours · Full Report · Completed Flights · Duty Time · JL Photos · Analytics"
                )}
              </p>
            </div>
          </div>
        </div>

        {/* Segmented Report Selector */}
        {reportTabs.length > 0 && (
          <div
            className="flex flex-wrap items-center gap-1 p-1 rounded-xl"
            style={{ backgroundColor: "var(--bg-app)" }}
          >
            {reportTabs.map((rt) => {
              const TabIcon = rt.icon;
              const isActive = activeSubTab === rt.id;
              return (
                <button
                  key={rt.id}
                  type="button"
                  onClick={() => setActiveSubTab(rt.id)}
                  className="flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition whitespace-nowrap"
                  style={
                    isActive
                      ? {
                          background: "var(--brand-gradient)",
                          color: "#ffffff",
                        }
                      : { color: "var(--text-muted)" }
                  }
                >
                  <TabIcon className="w-4 h-4 shrink-0" />
                  <span>{lbl(rt.labelAr, rt.labelEn)}</span>
                  {rt.id === "jlPhotos" && filteredJlPhotos.length > 0 && (
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums bg-black/15">
                      {filteredJlPhotos.length}
                    </span>
                  )}
                  {rt.id === "leasedFlights" && leasedReportRows.length > 0 && (
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums bg-black/15">
                      {leasedReportRows.length}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {isLimited &&
        (activeSubTab === "crewHours" || activeSubTab === "dutyTime") && (
          <div className="bg-gradient-to-r from-sky-500 to-indigo-600 rounded-lg p-3 text-white shadow-lg flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center flex-shrink-0">
              <UserIcon className="w-5 h-5" />
            </div>
            <div className="flex-1">
              <div className="font-bold text-sm">
                ساعاتي فقط — {personInfo?.fullName || user?.fullName}
              </div>
              <div className="text-[10px] text-sky-100">
                يمكنك عرض ساعاتك فقط
              </div>
            </div>
            <Lock className="w-5 h-5 text-white/70" />
          </div>
        )}

      {/* ═══ Filters (Tabular Flight/Crew Reports Only) ═══ */}
      {activeSubTab !== "charts" && activeSubTab !== "systemReports" && (
        <div
          className="border rounded-xl p-3.5"
          style={{
            backgroundColor: "var(--bg-card)",
            borderColor: "var(--border-default)",
          }}
        >
        <div
          className={`grid grid-cols-2 gap-2 ${
            activeSubTab === "crewHours" || activeSubTab === "dutyTime"
              ? "md:grid-cols-6"
              : "md:grid-cols-5"
          }`}
        >
          {(activeSubTab === "crewHours" || activeSubTab === "dutyTime") && (
            <div>
              <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
                👤 {t.crewMember || "Crew Member"}{" "}
                {isLimited && <span className="text-rose-500">🔒</span>}
              </label>
              <select
                value={selectedCrew}
                onChange={(e) => setSelectedCrew(e.target.value)}
                disabled={isLimited}
                className={`w-full px-2 py-1.5 border rounded text-xs ${
                  isLimited
                    ? "bg-slate-100 dark:bg-slate-700 cursor-not-allowed text-slate-500"
                    : "bg-white dark:bg-slate-900"
                }`}
              >
                <option value="">— {t.selectCrew || "Select Crew"} —</option>
                {availableCrew.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.empNo} - {c.fullName}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
              ✈️ {t.aircraft || "Aircraft"}
            </label>
            <select
              value={selectedAcft}
              onChange={(e) => setSelectedAcft(e.target.value)}
              className="w-full px-2 py-1.5 border rounded text-xs bg-white dark:bg-slate-900"
            >
              <option value="">{t.allAircraft || "All Aircraft"}</option>
              {fleet.map((a) => (
                <option key={a.id} value={a.reg}>
                  {a.reg}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
              📅 {t.fromDate || "From"}
            </label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full px-2 py-1.5 border rounded text-xs bg-white dark:bg-slate-900"
            />
          </div>
          <div>
            <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
              📅 {t.toDate || "To"}
            </label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full px-2 py-1.5 border rounded text-xs bg-white dark:bg-slate-900"
            />
          </div>
          {activeSubTab === "jlPhotos" ? (
            <div className="flex items-end col-span-2 md:col-span-2">
              <div className="relative w-full">
                <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
                  {lbl("بحث في صور الجورني لوق", "Search JL Photos")}
                </label>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute top-1/2 -translate-y-1/2 start-2.5 text-slate-400" />
                  <input
                    type="text"
                    value={jlPhotoSearch}
                    onChange={(e) => setJlPhotoSearch(e.target.value)}
                    placeholder={lbl("رحلة / TFL / مطار / طاقم...", "Flight, TFL, airport, crew...")}
                    className="w-full ps-8 pe-2 py-1.5 border rounded text-xs bg-white dark:bg-slate-900"
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-1 col-span-2 md:col-span-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[10px] font-bold text-slate-500 uppercase">
                  🔢 {lbl("الرقم الإشاري", "Ref. No.")}
                </label>
                <input
                  type="text"
                  value={reportRefNo}
                  onChange={(e) => setReportRefNo(e.target.value)}
                  dir="ltr"
                  className="px-2 py-0.5 rounded border text-[11px] font-mono font-bold bg-white dark:bg-slate-900 w-44"
                />
              </div>
              <div className="flex items-end gap-1">
                <button
                  onClick={() => exportPDF(true)}
                  disabled={
                    busyPdf ||
                    ((activeSubTab === "crewHours" ||
                      activeSubTab === "dutyTime") &&
                      !selectedCrew) ||
                    !canExportStamp
                  }
                  className="w-1/2 px-2 py-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-45 disabled:cursor-not-allowed flex items-center justify-center gap-1"
                  title={
                    canExportStamp
                      ? lbl("طباعة / PDF بالختم الرسمي (عربي + إنجليزي)", "Print / PDF with Official Stamp (AR+EN)")
                      : "مقفل: يتطلب صلاحية الطباعة والتصدير بالختم الرسمي"
                  }
                >
                  <Stamp className="w-3.5 h-3.5" />{" "}
                  {busyPdf ? "…" : lbl("طباعة / PDF بالختم", "PDF بالختم")}
                  {!canExportStamp && <Lock className="w-3 h-3" />}
                </button>
                <button
                  onClick={() => exportPDF(false)}
                  disabled={
                    busyPdf ||
                    ((activeSubTab === "crewHours" ||
                      activeSubTab === "dutyTime") &&
                      !selectedCrew) ||
                    !canExportNoStamp
                  }
                  className="w-1/2 px-2 py-2 rounded bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold disabled:opacity-45 disabled:cursor-not-allowed flex items-center justify-center gap-1"
                  title={
                    canExportNoStamp
                      ? lbl("طباعة / PDF بدون ختم (عربي + إنجليزي)", "Print / PDF Plain (AR+EN)")
                      : "مقفل: يتطلب صلاحية الطباعة والتصدير بدون ختم"
                  }
                >
                  <FileX className="w-3.5 h-3.5" />{" "}
                  {busyPdf ? "…" : lbl("طباعة / PDF عادي", "PDF بدون ختم")}
                  {!canExportNoStamp && <Lock className="w-3 h-3" />}
                </button>
              </div>
            </div>
          )}
        </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════
       * TAB: CREW HOURS
       * ═══════════════════════════════════════════════════════ */}
      {activeSubTab === "crewHours" && (
        <>
          {selectedCrew ? (
            <div className="bg-white dark:bg-slate-800 border-2 border-slate-300 dark:border-slate-700 rounded-lg p-4">
              {/* Header */}
              <ReportHeader
                settings={settings}
                issueDate={issueDate}
                refNo={reportRefNo}
                title={lbl("تقرير ساعات الطاقم", t.crewHoursReport || "Flights by Crew Member")}
                titleEn="Flights by Crew Member"
              />
              <div className="flex justify-between items-end mb-4 pb-3 border-b border-slate-200 dark:border-slate-700">
                <div>
                  <div className="text-[10px] font-bold text-slate-500 uppercase">
                    {t.crewMember || "Crew Member"}
                  </div>
                  <h2 className="text-lg font-bold text-slate-700 dark:text-slate-300">
                    {personName}
                  </h2>
                </div>
                <div className="text-right">
                  <div className="text-[10px] font-bold text-slate-500 uppercase">
                    {t.period || "Period"}
                  </div>
                  <div className="text-sm font-bold text-slate-700 dark:text-slate-300">
                    {periodLabel}
                  </div>
                </div>
              </div>

              {/* Summary byType */}
              <div className="mb-4">
                <table className="w-full text-sm max-w-md">
                  <thead>
                    <tr className="text-slate-600">
                      <th className="text-start py-1"></th>
                      <th className="text-center py-1 font-bold">Block</th>
                      <th className="text-center py-1 font-bold">
                        Flight time
                      </th>
                      <th className="text-center py-1 font-bold">Sectors</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-t border-slate-300 font-bold">
                      <td className="py-1">Total</td>
                      <td className="text-center py-1 font-mono">
                        {fmtDuty(crewHoursSummary.blockMin)}
                      </td>
                      <td className="text-center py-1 font-mono">
                        {fmtDuty(crewHoursSummary.flightMin)}
                      </td>
                      <td className="text-center py-1 font-mono">
                        {crewHoursSummary.sectors}
                      </td>
                    </tr>
                    {Object.entries(crewHoursSummary.byType).map(
                      ([type, data]) => (
                        <tr key={type} className="border-t border-slate-200">
                          <td className="py-1">{type}</td>
                          <td className="text-center py-1 font-mono">
                            {fmtDuty(data.block)}
                          </td>
                          <td className="text-center py-1 font-mono">
                            {fmtDuty(data.flight)}
                          </td>
                          <td className="text-center py-1 font-mono">
                            {data.sectors}
                          </td>
                        </tr>
                      )
                    )}
                  </tbody>
                </table>
              </div>

              {/* ⭐ Summary byPosition */}
              {Object.keys(crewHoursSummary.byPosition).length > 0 && (
                <div className="mb-4 p-3 bg-indigo-50 dark:bg-indigo-950/30 rounded-lg border border-indigo-200 dark:border-indigo-800">
                  <div className="text-xs font-bold text-indigo-900 dark:text-indigo-100 mb-2 uppercase flex items-center gap-1">
                    🎯 {t.hoursByPosition || "الساعات حسب الوظيفة"}
                  </div>
                  <table className="w-full text-sm max-w-md">
                    <thead>
                      <tr className="text-indigo-700 dark:text-indigo-300">
                        <th className="text-start py-1 font-bold">Position</th>
                        <th className="text-center py-1 font-bold">Block</th>
                        <th className="text-center py-1 font-bold">
                          Flight time
                        </th>
                        <th className="text-center py-1 font-bold">Sectors</th>
                      </tr>
                    </thead>
                    <tbody>
                      {Object.entries(crewHoursSummary.byPosition)
                        .sort(
                          ([a], [b]) =>
                            POS_ORDER.indexOf(a) - POS_ORDER.indexOf(b)
                        )
                        .map(([pos, data]) => (
                          <tr
                            key={pos}
                            className="border-t border-indigo-200 dark:border-indigo-800"
                          >
                            <td className="py-1 font-bold text-indigo-900 dark:text-indigo-100 font-mono">
                              {pos}
                            </td>
                            <td className="text-center py-1 font-mono font-bold bg-indigo-100 dark:bg-indigo-900/50">
                              {fmtDuty(data.blockMin)}
                            </td>
                            <td className="text-center py-1 font-mono">
                              {data.flightMin > 0
                                ? fmtDuty(data.flightMin)
                                : "—"}
                            </td>
                            <td className="text-center py-1 font-mono font-bold">
                              {data.sectors}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                    <tfoot className="border-t-2 border-indigo-400 dark:border-indigo-600">
                      <tr>
                        <td className="py-1 font-bold text-indigo-900 dark:text-indigo-100">
                          Total
                        </td>
                        <td className="text-center py-1 font-mono font-bold bg-indigo-200 dark:bg-indigo-900">
                          {fmtDuty(crewHoursSummary.blockMin)}
                        </td>
                        <td className="text-center py-1 font-mono font-bold">
                          {fmtDuty(crewHoursSummary.flightMin)}
                        </td>
                        <td className="text-center py-1 font-mono font-bold">
                          {crewHoursSummary.sectors}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                  <div className="text-[10px] text-indigo-700 dark:text-indigo-300 mt-2 italic">
                    ℹ️{" "}
                    {t.byPositionNote ||
                      "ملاحظة: Total Block هو مجموع فريد لكل رحلة — لا يُكرر إذا كان العضو في أكثر من position في نفس الرحلة."}
                  </div>
                </div>
              )}

              {/* Detail Table */}
              <div className="overflow-x-auto border border-slate-300 rounded">
                <table className="w-full text-sm">
                  <thead className="bg-slate-200 dark:bg-slate-700">
                    <tr>
                      {[
                        "Date",
                        "Aircraft",
                        "Reg.",
                        "Flight No.",
                        "ADEP",
                        "ADES",
                        "BLOCK OFF",
                        "T/O",
                        "LND",
                        "BLOCK ON",
                        "BLOCK",
                      ]
                        .concat(hasAnyFlightTime ? ["Flight time"] : [])
                        .concat(hasAnyNight ? ["Night"] : [])
                        .concat(hasAnyInstrument ? ["Instrument"] : [])
                        .concat(["Func.", "COM"])
                        .map((h, i) => (
                          <th
                            key={`${h}-${i}`}
                            className="px-3 py-2 text-start font-bold border-e border-slate-300 whitespace-nowrap text-xs"
                          >
                            {h}
                          </th>
                        ))}
                    </tr>
                  </thead>
                  <tbody>
                    {crewHoursRows.map((r, i) => (
                      <tr
                        key={r.id}
                        className={`border-t border-slate-200 ${
                          i % 2 === 0 ? "" : "bg-slate-50 dark:bg-slate-900/50"
                        }`}
                      >
                        <td className="px-3 py-2 font-mono whitespace-nowrap">
                          {r.date}
                        </td>
                        <td className="px-3 py-2">{r.acftType}</td>
                        <td className="px-3 py-2 font-bold bg-amber-50 dark:bg-amber-950">
                          {r.reg}
                        </td>
                        <td className="px-3 py-2 font-mono">{r.flightNo}</td>
                        <td className="px-3 py-2 font-bold text-center">
                          {r.adep}
                        </td>
                        <td className="px-3 py-2 font-bold text-center">
                          {r.ades}
                        </td>
                        <td className="px-3 py-2 font-mono text-center">
                          {r.blockOff}
                        </td>
                        <td className="px-3 py-2 font-mono text-center">
                          {r.t_o}
                        </td>
                        <td className="px-3 py-2 font-mono text-center">
                          {r.lnd}
                        </td>
                        <td className="px-3 py-2 font-mono text-center">
                          {r.blockOn}
                        </td>
                        <td className="px-3 py-2 font-mono text-center bg-sky-50 dark:bg-sky-950 font-bold">
                          {r.block}
                        </td>
                        {hasAnyFlightTime && (
                          <td className="px-3 py-2 font-mono text-center bg-emerald-50 dark:bg-emerald-950 font-bold">
                            {r.flight}
                          </td>
                        )}
                        {hasAnyNight && (
                          <td className="px-3 py-2 font-mono text-center text-indigo-700">
                            {r.night}
                          </td>
                        )}
                        {hasAnyInstrument && (
                          <td className="px-3 py-2 font-mono text-center text-purple-700">
                            {r.instrument}
                          </td>
                        )}
                        <td className="px-3 py-2 text-center font-bold text-indigo-700 dark:text-indigo-300">
                          {r.func}
                        </td>
                        <td className="px-3 py-2 text-xs truncate max-w-[120px]">
                          {r.com}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-slate-200 dark:bg-slate-700 font-bold">
                    <tr>
                      <td colSpan="10" className="px-3 py-2 text-end text-sm">
                        TOTAL ({crewHoursSummary.uniqueFlights}{" "}
                        {t.flights || "flights"} · {crewHoursSummary.sectors}{" "}
                        {t.assignments || "assignments"})
                      </td>
                      <td className="px-3 py-2 font-mono text-center text-sm">
                        {fmtDuty(crewHoursSummary.blockMin)}
                      </td>
                      {hasAnyFlightTime && (
                        <td className="px-3 py-2 font-mono text-center text-sm">
                          {fmtDuty(crewHoursSummary.flightMin)}
                        </td>
                      )}
                      {hasAnyNight && (
                        <td className="px-3 py-2 font-mono text-center text-sm">
                          {fmtDuty(crewHoursSummary.nightMin)}
                        </td>
                      )}
                      {hasAnyInstrument && (
                        <td className="px-3 py-2 font-mono text-center text-sm">
                          {fmtDuty(crewHoursSummary.instrumentMin)}
                        </td>
                      )}
                      <td colSpan="2"></td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-800 border-2 border-dashed border-slate-300 rounded-lg p-12 text-center text-slate-400">
              <BarChart3 className="w-12 h-12 mx-auto mb-2 opacity-50" />
              <p className="text-sm">
                {isLimited ? "جاري تحميل ساعاتك…" : "اختر عضو طاقم لعرض ساعاته"}
              </p>
            </div>
          )}
        </>
      )}

      {/* ═══════════════════════════════════════════════════════
       * TAB: FULL REPORT (جديد — كل الرحلات)
       * ═══════════════════════════════════════════════════════ */}
      {activeSubTab === "fullReport" && (
        <div className="bg-white dark:bg-slate-800 border-2 border-slate-300 dark:border-slate-700 rounded-lg p-4">
          <ReportHeader
            settings={settings}
            issueDate={issueDate}
            refNo={reportRefNo}
            title={lbl("التقرير الشامل — جميع الرحلات", t.fullReport || "Full Report — All Flights")}
            titleEn="Full Report — All Flights"
          />
          <div className="flex justify-between items-end mb-4 pb-3 border-b border-slate-200 dark:border-slate-700">
            <div>
              <div className="text-[10px] font-bold text-slate-500 uppercase">
                {t.totalFlights || "Total Flights"}
              </div>
              <h2 className="text-3xl font-bold text-indigo-600 dark:text-indigo-400">
                {fullReportSummary.sectors}
              </h2>
            </div>
            <div className="text-right">
              <div className="text-[10px] font-bold text-slate-500 uppercase">
                {t.period || "Period"}
              </div>
              <div className="text-sm font-bold text-slate-700 dark:text-slate-300">
                {periodLabel}
              </div>
            </div>
          </div>

          {/* Summary byType */}
          <div className="mb-4">
            <table className="w-full text-sm max-w-md">
              <thead>
                <tr className="text-slate-600">
                  <th className="text-start py-1"></th>
                  <th className="text-center py-1 font-bold">Block</th>
                  <th className="text-center py-1 font-bold">Flight time</th>
                  <th className="text-center py-1 font-bold">Sectors</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-t border-slate-300 font-bold">
                  <td className="py-1">Total</td>
                  <td className="text-center py-1 font-mono">
                    {fmtDuty(fullReportSummary.blockMin)}
                  </td>
                  <td className="text-center py-1 font-mono">
                    {fmtDuty(fullReportSummary.flightMin)}
                  </td>
                  <td className="text-center py-1 font-mono">
                    {fullReportSummary.sectors}
                  </td>
                </tr>
                {Object.entries(fullReportSummary.byType).map(
                  ([type, data]) => (
                    <tr key={type} className="border-t border-slate-200">
                      <td className="py-1">{type}</td>
                      <td className="text-center py-1 font-mono">
                        {fmtDuty(data.block)}
                      </td>
                      <td className="text-center py-1 font-mono">
                        {fmtDuty(data.flight)}
                      </td>
                      <td className="text-center py-1 font-mono">
                        {data.sectors}
                      </td>
                    </tr>
                  )
                )}
              </tbody>
            </table>
          </div>

          {/* ⭐ Total by Position (each position's total block across all crew) */}
          {Object.keys(fullReportByPosition).length > 0 && (
            <div className="mb-4 p-3 bg-purple-50 dark:bg-purple-950/30 rounded-lg border border-purple-200 dark:border-purple-800">
              <div className="text-xs font-bold text-purple-900 dark:text-purple-100 mb-2 uppercase flex items-center gap-1">
                🎯 {t.totalByPosition || "إجمالي الساعات لكل وظيفة (كل الطاقم)"}
              </div>
              <table className="w-full text-sm max-w-md">
                <thead>
                  <tr className="text-purple-700 dark:text-purple-300">
                    <th className="text-start py-1 font-bold">Position</th>
                    <th className="text-center py-1 font-bold">Block</th>
                    <th className="text-center py-1 font-bold">Sectors</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(fullReportByPosition)
                    .sort(
                      ([a], [b]) => POS_ORDER.indexOf(a) - POS_ORDER.indexOf(b)
                    )
                    .map(([pos, data]) => (
                      <tr
                        key={pos}
                        className="border-t border-purple-200 dark:border-purple-800"
                      >
                        <td className="py-1 font-bold text-purple-900 dark:text-purple-100 font-mono">
                          {pos}
                        </td>
                        <td className="text-center py-1 font-mono font-bold bg-purple-100 dark:bg-purple-900/50">
                          {fmtDuty(data.blockMin)}
                        </td>
                        <td className="text-center py-1 font-mono font-bold">
                          {data.sectors}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Detail Table */}
          <div className="overflow-x-auto border border-slate-300 rounded">
            <table className="w-full text-sm">
              <thead className="bg-slate-200 dark:bg-slate-700">
                <tr>
                  {[
                    "Date",
                    "Aircraft",
                    "Reg.",
                    "Flight No.",
                    "ADEP",
                    "ADES",
                    "OFF",
                    "T/O",
                    "LND",
                    "ON",
                    "BLOCK",
                    "Flight",
                    "COM",
                    "SIC",
                  ].map((h, i) => (
                    <th
                      key={`${h}-${i}`}
                      className="px-3 py-2 text-start font-bold border-e border-slate-300 whitespace-nowrap text-xs"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {fullReportRows.map((r, i) => (
                  <tr
                    key={r.id}
                    className={`border-t border-slate-200 ${
                      i % 2 === 0 ? "" : "bg-slate-50 dark:bg-slate-900/50"
                    }`}
                  >
                    <td className="px-3 py-2 font-mono whitespace-nowrap">
                      {r.date}
                    </td>
                    <td className="px-3 py-2">{r.acftType}</td>
                    <td className="px-3 py-2 font-bold bg-amber-50 dark:bg-amber-950">
                      {r.reg}
                    </td>
                    <td className="px-3 py-2 font-mono">{r.flightNo}</td>
                    <td className="px-3 py-2 font-bold text-center">
                      {r.adep}
                    </td>
                    <td className="px-3 py-2 font-bold text-center">
                      {r.ades}
                    </td>
                    <td className="px-3 py-2 font-mono text-center">
                      {r.blockOff}
                    </td>
                    <td className="px-3 py-2 font-mono text-center">{r.t_o}</td>
                    <td className="px-3 py-2 font-mono text-center">{r.lnd}</td>
                    <td className="px-3 py-2 font-mono text-center">
                      {r.blockOn}
                    </td>
                    <td className="px-3 py-2 font-mono text-center bg-sky-50 dark:bg-sky-950 font-bold">
                      {r.block}
                    </td>
                    <td className="px-3 py-2 font-mono text-center bg-emerald-50 dark:bg-emerald-950 font-bold">
                      {r.flight}
                    </td>
                    <td className="px-3 py-2 text-xs truncate max-w-[120px]">
                      {r.com}
                    </td>
                    <td className="px-3 py-2 text-xs truncate max-w-[120px]">
                      {r.sic}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-slate-200 dark:bg-slate-700 font-bold">
                <tr>
                  <td colSpan="10" className="px-3 py-2 text-end text-sm">
                    TOTAL
                  </td>
                  <td className="px-3 py-2 font-mono text-center text-sm">
                    {fmtDuty(fullReportSummary.blockMin)}
                  </td>
                  <td className="px-3 py-2 font-mono text-center text-sm">
                    {fmtDuty(fullReportSummary.flightMin)}
                  </td>
                  <td colSpan="2"></td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════
       * TAB: COMPLETED FLIGHTS
       * ═══════════════════════════════════════════════════════ */}
      {activeSubTab === "completedFlights" && (
        <div className="bg-white dark:bg-slate-800 border-2 border-slate-300 dark:border-slate-700 rounded-lg p-4">
          {canEditFlight && (
            <div className="mb-4 p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>إدخال / تعديل بيانات إكمال الرحلة (نظام 24 ساعة UTC — شاشة كاملة)</span>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <select
                  value={quickCompleteFlightId}
                  onChange={(e) => setQuickCompleteFlightId(e.target.value)}
                  className="px-3 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-mono tabular-nums min-w-[230px]"
                >
                  <option value="">— اختر رحلة لإدخال أوقاتها (24H) —</option>
                  {[...(flights || [])]
                    .sort(
                      (a, b) =>
                        new Date(b.std || 0).getTime() -
                        new Date(a.std || 0).getTime()
                    )
                    .map((fl) => (
                      <option key={fl.id} value={fl.id}>
                        {fl.flightNo || "—"} | {fl.dep}→{fl.arr} |{" "}
                        {fl.std ? String(fl.std).slice(0, 10) : "—"} (
                        {fl.acft || "—"})
                      </option>
                    ))}
                </select>
                <button
                  type="button"
                  disabled={!quickCompleteFlightId}
                  onClick={() => {
                    const target = (flights || []).find(
                      (fl) => fl.id === quickCompleteFlightId
                    );
                    if (target) setEditingCompletedFlight(target);
                  }}
                  className="px-3.5 py-1.5 rounded-md text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white transition whitespace-nowrap shrink-0 flex items-center gap-1.5"
                >
                  <Clock className="w-3.5 h-3.5" />
                  فتح نافذة الإكمال (24H)
                </button>
              </div>
            </div>
          )}

          <ReportHeader
            settings={settings}
            issueDate={issueDate}
            refNo={reportRefNo}
            title={lbl("تقرير الرحلات المنفذة", t.completedFlights || "Completed Flights")}
            titleEn="Completed Flights"
          />
          <div className="flex justify-between items-end mb-4 pb-3 border-b border-slate-200 dark:border-slate-700">
            <div>
              <div className="text-[10px] font-bold text-slate-500 uppercase">
                {t.totalSectors || "Total Sectors"}
              </div>
              <h2 className="text-3xl font-bold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums">
                {completedFlightsSummary.count}
              </h2>
            </div>
            <div className="text-right">
              <div className="text-[10px] font-bold text-slate-500 uppercase">
                {t.period || "Period"}
              </div>
              <div className="text-sm font-bold text-slate-700 dark:text-slate-300 font-mono tabular-nums">
                {periodLabel}
              </div>
            </div>
          </div>

          <div className="mb-4">
            <table className="w-full text-sm max-w-md">
              <thead>
                <tr className="text-slate-600">
                  <th className="text-start py-1"></th>
                  <th className="text-center py-1 font-bold">Sectors</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-t border-slate-300 font-bold">
                  <td className="py-1">Total</td>
                  <td className="text-center py-1 font-mono tabular-nums text-lg">
                    {completedFlightsSummary.count}
                  </td>
                </tr>
                {Object.entries(completedFlightsSummary.byType).map(
                  ([type, data]) => (
                    <tr key={type} className="border-t border-slate-200">
                      <td className="py-1">{type}</td>
                      <td className="text-center py-1 font-mono tabular-nums font-bold">
                        {data.count}
                      </td>
                    </tr>
                  )
                )}
              </tbody>
            </table>
          </div>

          <div className="overflow-x-auto border border-slate-300 rounded">
            <table className="w-full text-sm">
              <thead className="bg-slate-200 dark:bg-slate-700">
                <tr>
                  {[
                    t.date || "Date",
                    t.aircraftCol || "Aircraft",
                    t.regCol || "Reg.",
                    t.flightNoCol || "Flight No.",
                    "ADEP",
                    "ADES",
                    t.blockOffCol || "OFF (24H)",
                    "T/O (24H)",
                    "LND (24H)",
                    t.blockOnCol || "ON (24H)",
                    t.sector || "Sector",
                    t.com || "COM",
                    t.sic || "SIC",
                    ...(canEditFlight ? ["24H JL"] : []),
                  ].map((h, i) => (
                    <th
                      key={`${h}-${i}`}
                      className="px-3 py-2 text-start font-bold border-e border-slate-300 whitespace-nowrap text-xs"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {completedFlightsRows.map((r, i) => (
                  <tr
                    key={r.id}
                    className={`border-t border-slate-200 ${
                      i % 2 === 0 ? "" : "bg-slate-50 dark:bg-slate-900/50"
                    }`}
                  >
                    <td className="px-3 py-2 font-mono tabular-nums whitespace-nowrap">
                      {r.date}
                    </td>
                    <td className="px-3 py-2">{r.acftType}</td>
                    <td className="px-3 py-2 font-bold bg-amber-50 dark:bg-amber-950">
                      {r.reg}
                    </td>
                    <td className="px-3 py-2 font-mono tabular-nums">{r.flightNo}</td>
                    <td className="px-3 py-2 font-bold text-center">
                      {r.adep}
                    </td>
                    <td className="px-3 py-2 font-bold text-center">
                      {r.ades}
                    </td>
                    <td className="px-3 py-2 font-mono tabular-nums text-center">
                      {r.blockOff}
                    </td>
                    <td className="px-3 py-2 font-mono tabular-nums text-center">{r.t_o}</td>
                    <td className="px-3 py-2 font-mono tabular-nums text-center">{r.lnd}</td>
                    <td className="px-3 py-2 font-mono tabular-nums text-center">
                      {r.blockOn}
                    </td>
                    <td className="px-3 py-2 font-mono tabular-nums text-center bg-sky-50 dark:bg-sky-950 font-bold">
                      1
                    </td>
                    <td className="px-3 py-2 text-xs truncate max-w-[120px]">
                      {r.com}
                    </td>
                    <td className="px-3 py-2 text-xs truncate max-w-[120px]">
                      {r.sic}
                    </td>
                    {canEditFlight && (
                      <td className="px-3 py-2 text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            const target = (flights || []).find(
                              (fl) => fl.id === r.id
                            );
                            if (target) setEditingCompletedFlight(target);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900 transition whitespace-nowrap shrink-0"
                        >
                          <Edit className="w-3.5 h-3.5" />
                          تعديل (24H)
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-slate-200 dark:bg-slate-700 font-bold">
                <tr>
                  <td colSpan={10} className="px-3 py-2 text-end text-sm">
                    {t.totalSectorsLabel || "TOTAL SECTORS"}
                  </td>
                  <td className="px-3 py-2 font-mono tabular-nums text-center bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 text-sm">
                    {completedFlightsSummary.count}
                  </td>
                  <td colSpan={canEditFlight ? 3 : 2}></td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════
       * TAB: LEASED & CHARTER FLIGHTS (SEPARATE DATA REPORT)
       * ═══════════════════════════════════════════════════════ */}
      {activeSubTab === "leasedFlights" && (
        <div
          className="border rounded-xl p-4 space-y-4"
          style={{
            backgroundColor: "var(--bg-card)",
            borderColor: "var(--border-default)",
          }}
        >
          {/* Leased Report Filters & Actions */}
          <div
            className="p-3 rounded-xl border grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-end"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-default)",
            }}
          >
            <div>
              <label className="text-[10px] font-bold uppercase block mb-1" style={{ color: "var(--text-muted)" }}>
                {lbl("نموذج التأجير", "Lease Template")}
              </label>
              <select
                value={leaseTemplateFilter}
                onChange={(e) => setLeaseTemplateFilter(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border text-xs outline-none"
                style={{
                  backgroundColor: "var(--bg-card)",
                  borderColor: "var(--border-default)",
                  color: "var(--text-primary)",
                }}
              >
                <option value="">{lbl("كل النماذج", "All Templates")}</option>
                {leaseTemplates.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.code} — {lbl(tpl.nameAr, tpl.nameEn)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[10px] font-bold uppercase block mb-1" style={{ color: "var(--text-muted)" }}>
                {lbl("نوع التأجير", "Lease Type")}
              </label>
              <select
                value={leaseTypeFilter}
                onChange={(e) => setLeaseTypeFilter(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border text-xs outline-none"
                style={{
                  backgroundColor: "var(--bg-card)",
                  borderColor: "var(--border-default)",
                  color: "var(--text-primary)",
                }}
              >
                <option value="">{lbl("كل الأنواع", "All Lease Types")}</option>
                {LEASE_TYPES.map((lt) => (
                  <option key={lt.key} value={lt.key}>
                    {lbl(lt.labelAr, lt.labelEn)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[10px] font-bold uppercase block mb-1" style={{ color: "var(--text-muted)" }}>
                {lbl("حالة التنفيذ", "Execution Status")}
              </label>
              <select
                value={leaseStatusFilter}
                onChange={(e) => setLeaseStatusFilter(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border text-xs outline-none"
                style={{
                  backgroundColor: "var(--bg-card)",
                  borderColor: "var(--border-default)",
                  color: "var(--text-primary)",
                }}
              >
                <option value="all">{lbl("الكل (المجدولة والمنفذة)", "All Statuses")}</option>
                <option value="completed">{lbl("المنفذة فقط", "Completed Only")}</option>
                <option value="scheduled">{lbl("المجدولة / الجارية", "Scheduled / Active")}</option>
              </select>
            </div>

            <div>
              <label className="text-[10px] font-bold uppercase block mb-1" style={{ color: "var(--text-muted)" }}>
                {lbl("المستأجر / العقد / الرحلة", "Lessee / Contract / Flight")}
              </label>
              <input
                type="text"
                value={leaseLesseeFilter}
                onChange={(e) => setLeaseLesseeFilter(e.target.value)}
                placeholder={lbl("بحث بالاسم أو رقم العقد...", "Search lessee or contract...")}
                className="w-full px-2.5 py-1.5 rounded-lg border text-xs outline-none"
                style={{
                  backgroundColor: "var(--bg-card)",
                  borderColor: "var(--border-default)",
                  color: "var(--text-primary)",
                }}
              />
            </div>

            <div className="lg:col-span-2 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={exportLeasedCsv}
                disabled={leasedReportRows.length === 0}
                className="px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 disabled:opacity-45 cursor-pointer transition hover:opacity-85"
                style={{
                  backgroundColor: "var(--bg-card)",
                  borderColor: "var(--border-default)",
                  color: "var(--text-primary)",
                }}
              >
                <Download className="w-3.5 h-3.5 text-emerald-600" />
                <span>{lbl("تصدير CSV / Excel", "Export CSV")}</span>
              </button>
              <button
                type="button"
                onClick={() => exportPDF(canExportStamp)}
                disabled={busyPdf || (!canExportStamp && !canExportNoStamp)}
                className="px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition hover:opacity-85 disabled:opacity-45"
                style={{
                  backgroundColor: "var(--bg-card)",
                  borderColor: "var(--border-default)",
                  color: "var(--text-primary)",
                }}
              >
                <Printer className="w-3.5 h-3.5 text-sky-600" />
                <span>{lbl("طباعة ثنائية اللغة", "Bilingual Print")}</span>
              </button>
            </div>
          </div>

          <ReportHeader
            settings={settings}
            issueDate={issueDate}
            refNo={reportRefNo}
            title={lbl("تقرير الرحلات المؤجرة والتشغيل للغير", "Leased & Charter Flights Report")}
            titleEn="Leased & Charter Flights Report"
          />

          {/* KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div
              className="p-3 rounded-xl border"
              style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
            >
              <div className="text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
                {lbl("الرحلات المؤجرة", "Leased Flights")}
              </div>
              <div className="text-2xl font-black font-mono tabular-nums mt-1 text-amber-600 dark:text-amber-400">
                {leasedReportSummary.flightCount}
              </div>
              <div className="text-[11px] font-mono mt-0.5" style={{ color: "var(--text-muted)" }}>
                {lbl(`منفذة: ${leasedReportSummary.completedCount}`, `Completed: ${leasedReportSummary.completedCount}`)}
              </div>
            </div>

            <div
              className="p-3 rounded-xl border"
              style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
            >
              <div className="text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
                {lbl("إجمالي القطاعات", "Total Sectors")}
              </div>
              <div className="text-2xl font-black font-mono tabular-nums mt-1" style={{ color: "var(--text-primary)" }}>
                {leasedReportSummary.totalSectors}
              </div>
              <div className="text-[11px] font-mono mt-0.5" style={{ color: "var(--text-muted)" }}>
                {periodLabel}
              </div>
            </div>

            <div
              className="p-3 rounded-xl border"
              style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
            >
              <div className="text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
                {lbl("ساعات الطيران (Block)", "Total Block Hours")}
              </div>
              <div className="text-2xl font-black font-mono tabular-nums mt-1 text-sky-600 dark:text-sky-400">
                {fmtDuty(leasedReportSummary.totalBlockMin)}
              </div>
              <div className="text-[11px] font-mono mt-0.5" style={{ color: "var(--text-muted)" }}>
                {(leasedReportSummary.totalBlockMin / 60).toFixed(2)} hrs
              </div>
            </div>

            <div
              className="p-3 rounded-xl border"
              style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
            >
              <div className="text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
                {lbl("الإجمالي المالي التقديري", "Estimated Lease Value")}
              </div>
              <div className="text-base font-black font-mono tabular-nums mt-1 text-emerald-600 dark:text-emerald-400 space-y-0.5">
                {Object.keys(leasedReportSummary.byCurrency).length === 0 ? (
                  <span>—</span>
                ) : (
                  Object.entries(leasedReportSummary.byCurrency).map(([cur, total]) => (
                    <div key={cur}>
                      {Number(total).toLocaleString()} {cur}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Summary Breakdowns: By Template & By Lessee */}
          {leasedReportRows.length > 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {/* By Template */}
              <div
                className="rounded-xl border overflow-hidden"
                style={{ borderColor: "var(--border-default)" }}
              >
                <div
                  className="px-3 py-2 border-b text-xs font-bold"
                  style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                >
                  {lbl("ملخص حسب نموذج التأجير", "Summary by Lease Template")}
                </div>
                <table className="w-full text-xs">
                  <thead style={{ backgroundColor: "var(--bg-app)", color: "var(--text-muted)" }}>
                    <tr>
                      <th className="px-2.5 py-1.5 text-start">{lbl("النموذج", "Template")}</th>
                      <th className="px-2.5 py-1.5 text-center">{lbl("رحلات", "Flights")}</th>
                      <th className="px-2.5 py-1.5 text-center">{lbl("ساعات", "Block")}</th>
                      <th className="px-2.5 py-1.5 text-end">{lbl("القيمة", "Total")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: "var(--border-default)" }}>
                    {leasedReportSummary.byTemplate.map((item) => {
                      const th = getLeaseColorTheme(item.color);
                      return (
                        <tr key={item.key}>
                          <td className="px-2.5 py-2">
                            <span className={`font-mono font-bold px-1.5 py-0.5 rounded border text-[10px] ${th.softBgClass} ${th.borderClass} ${th.textClass}`}>
                              {item.templateCode}
                            </span>
                            <span className="ms-1.5 text-[11px]" style={{ color: "var(--text-secondary)" }}>
                              {item.templateName}
                            </span>
                          </td>
                          <td className="px-2.5 py-2 text-center font-mono tabular-nums font-bold">
                            {item.flights}
                          </td>
                          <td className="px-2.5 py-2 text-center font-mono tabular-nums">
                            {fmtDuty(item.blockMin)}
                          </td>
                          <td className="px-2.5 py-2 text-end font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                            {Object.entries(item.amounts)
                              .map(([c, v]) => `${Number(v).toLocaleString()} ${c}`)
                              .join(" · ") || "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* By Lessee */}
              <div
                className="rounded-xl border overflow-hidden"
                style={{ borderColor: "var(--border-default)" }}
              >
                <div
                  className="px-3 py-2 border-b text-xs font-bold"
                  style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                >
                  {lbl("ملخص حسب الجهة المستأجرة", "Summary by Lessee / Client")}
                </div>
                <table className="w-full text-xs">
                  <thead style={{ backgroundColor: "var(--bg-app)", color: "var(--text-muted)" }}>
                    <tr>
                      <th className="px-2.5 py-1.5 text-start">{lbl("المستأجر", "Lessee")}</th>
                      <th className="px-2.5 py-1.5 text-center">{lbl("قطاعات", "Sectors")}</th>
                      <th className="px-2.5 py-1.5 text-center">{lbl("ساعات", "Block")}</th>
                      <th className="px-2.5 py-1.5 text-end">{lbl("القيمة", "Total")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: "var(--border-default)" }}>
                    {leasedReportSummary.byLessee.map((item) => (
                      <tr key={item.lessee}>
                        <td className="px-2.5 py-2 font-semibold" style={{ color: "var(--text-primary)" }}>
                          {item.lessee}
                        </td>
                        <td className="px-2.5 py-2 text-center font-mono tabular-nums font-bold">
                          {item.sectors}
                        </td>
                        <td className="px-2.5 py-2 text-center font-mono tabular-nums">
                          {fmtDuty(item.blockMin)}
                        </td>
                        <td className="px-2.5 py-2 text-end font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                          {Object.entries(item.amounts)
                            .map(([c, v]) => `${Number(v).toLocaleString()} ${c}`)
                            .join(" · ") || "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Detailed Leased Flights Table */}
          <div
            className="overflow-x-auto border rounded-xl"
            style={{ borderColor: "var(--border-default)" }}
          >
            <table className="w-full text-xs">
              <thead style={{ backgroundColor: "var(--bg-app)", color: "var(--text-secondary)" }}>
                <tr>
                  {[
                    lbl("التاريخ", "Date"),
                    lbl("الرحلة", "Flight"),
                    lbl("الطائرة", "Reg."),
                    lbl("المسار", "Route"),
                    lbl("القطاعات", "Sec"),
                    lbl("الساعات", "Block"),
                    lbl("النموذج", "Template"),
                    lbl("نوع التأجير", "Lease Type"),
                    lbl("المستأجر / العميل", "Lessee"),
                    lbl("رقم العقد", "Contract Ref"),
                    lbl("الاحتساب والتعريفة", "Billing & Rate"),
                    lbl("القيمة التقديرية", "Est. Value"),
                    lbl("الحالة", "Status"),
                  ].map((h, idx) => (
                    <th key={idx} className="px-2.5 py-2 text-start font-bold border-b whitespace-nowrap" style={{ borderColor: "var(--border-default)" }}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: "var(--border-default)" }}>
                {leasedReportRows.length === 0 ? (
                  <tr>
                    <td colSpan={13} className="p-8 text-center" style={{ color: "var(--text-muted)" }}>
                      {lbl(
                        "لا توجد رحلات مؤجرة مطابقة للفترة أو الفلاتر المحددة.",
                        "No leased flights matching the selected date range or filters."
                      )}
                    </td>
                  </tr>
                ) : (
                  leasedReportRows.map((r) => {
                    const th = getLeaseColorTheme(r.color);
                    return (
                      <tr key={r.id || r.flightId} className={th.rowClass}>
                        <td className="px-2.5 py-2 font-mono tabular-nums whitespace-nowrap">
                          {r.displayDate}
                        </td>
                        <td className="px-2.5 py-2 font-mono tabular-nums font-bold whitespace-nowrap">
                          {r.flightNo}
                        </td>
                        <td className="px-2.5 py-2 font-mono font-bold whitespace-nowrap">
                          {r.reg}
                        </td>
                        <td className="px-2.5 py-2 font-mono whitespace-nowrap">
                          {r.routeChain}
                        </td>
                        <td className="px-2.5 py-2 font-mono tabular-nums text-center font-bold">
                          {r.sectorCount}
                        </td>
                        <td className="px-2.5 py-2 font-mono tabular-nums font-bold whitespace-nowrap">
                          {r.blockStr}
                        </td>
                        <td className="px-2.5 py-2 whitespace-nowrap">
                          <span className={`font-mono text-[10.5px] font-bold px-1.5 py-0.5 rounded border ${th.softBgClass} ${th.borderClass} ${th.textClass}`}>
                            {r.templateCode}
                          </span>
                        </td>
                        <td className="px-2.5 py-2 whitespace-nowrap">
                          {lbl(r.typeLabelAr, r.typeLabelEn)}
                        </td>
                        <td className="px-2.5 py-2 font-semibold">
                          <div>{r.lesseeName || "—"}</div>
                          {r.notes && (
                            <div className="text-[10px] truncate max-w-[180px]" style={{ color: "var(--text-muted)" }}>
                              {r.notes}
                            </div>
                          )}
                        </td>
                        <td className="px-2.5 py-2 font-mono whitespace-nowrap">
                          {r.contractRef || "—"}
                        </td>
                        <td className="px-2.5 py-2 font-mono tabular-nums whitespace-nowrap">
                          {r.billingMode === "NONE"
                            ? lbl("بدون تسعير", "None")
                            : `${Number(r.rate || 0).toLocaleString()} ${r.currency} · ${lbl(r.billingLabelAr, r.billingLabelEn)}`}
                        </td>
                        <td className="px-2.5 py-2 font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                          {r.billingMode === "NONE"
                            ? "—"
                            : `${Number(r.estimatedAmount || 0).toLocaleString()} ${r.currency}`}
                        </td>
                        <td className="px-2.5 py-2 whitespace-nowrap">
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                              r.isCompletedFlag
                                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                                : "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30"
                            }`}
                          >
                            {r.isCompletedFlag ? lbl("منفذة", "Completed") : r.status}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════
       * TAB: DUTY TIME
       * ═══════════════════════════════════════════════════════ */}
      {activeSubTab === "dutyTime" && (
        <>
          {selectedCrew ? (
            <div className="bg-white dark:bg-slate-800 border-2 border-slate-300 dark:border-slate-700 rounded-lg p-4">
              <ReportHeader
                settings={settings}
                issueDate={issueDate}
                refNo={reportRefNo}
                title={lbl("تقرير ساعات الخدمة للطاقم", t.dutyTimeReport || "Crew Duty Time")}
                titleEn="Crew Duty Time"
              />
              <div className="flex justify-between items-end mb-4 pb-3 border-b border-slate-200 dark:border-slate-700">
                <div>
                  <div className="text-[10px] font-bold text-slate-500 uppercase">
                    {t.crewMember || "Crew Member"}
                  </div>
                  <h2 className="text-lg font-bold text-slate-700 dark:text-slate-300">
                    {personName}
                  </h2>
                </div>
                <div className="text-right">
                  <div className="text-[10px] font-bold text-slate-500 uppercase">
                    {t.period || "Period"}
                  </div>
                  <div className="text-sm font-bold text-slate-700 dark:text-slate-300">
                    {periodLabel}
                  </div>
                </div>
              </div>

              <div className="mb-4">
                <table className="w-full text-sm max-w-md">
                  <thead>
                    <tr className="text-slate-600">
                      <th className="text-start py-1"></th>
                      <th className="text-center py-1 font-bold">Duty Time</th>
                      <th className="text-center py-1 font-bold">Sectors</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-t border-slate-300 font-bold">
                      <td className="py-1">Total</td>
                      <td className="text-center py-1 font-mono">
                        {fmtDuty(dutyTimeSummary.dutyMin)}
                      </td>
                      <td className="text-center py-1 font-mono">
                        {dutyTimeSummary.sectors}
                      </td>
                    </tr>
                    {Object.entries(dutyTimeSummary.byType).map(
                      ([type, data]) => (
                        <tr key={type} className="border-t border-slate-200">
                          <td className="py-1">{type}</td>
                          <td className="text-center py-1 font-mono">
                            {fmtDuty(data.duty)}
                          </td>
                          <td className="text-center py-1 font-mono">
                            {data.sectors}
                          </td>
                        </tr>
                      )
                    )}
                  </tbody>
                </table>
              </div>

              <div className="overflow-x-auto border border-slate-300 rounded">
                <table className="w-full text-sm">
                  <thead className="bg-slate-200 dark:bg-slate-700">
                    <tr>
                      {[
                        "Date",
                        "Aircraft",
                        "Reg.",
                        "Flight No.",
                        "ADEP",
                        "ADES",
                        "STD (Sched)",
                        "STA (Actual)",
                        "Duty Start",
                        "Duty End",
                        "Duty",
                        "Func.",
                      ].map((h, i) => (
                        <th
                          key={`${h}-${i}`}
                          className="px-3 py-2 text-start font-bold border-e border-slate-300 whitespace-nowrap text-xs"
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {dutyTimeRows.map((r, i) => (
                      <tr
                        key={r.id}
                        className={`border-t border-slate-200 ${
                          i % 2 === 0 ? "" : "bg-slate-50 dark:bg-slate-900/50"
                        }`}
                      >
                        <td className="px-3 py-2 font-mono whitespace-nowrap">
                          {r.date}
                        </td>
                        <td className="px-3 py-2">{r.acftType}</td>
                        <td className="px-3 py-2 font-bold bg-amber-50 dark:bg-amber-950">
                          {r.reg}
                        </td>
                        <td className="px-3 py-2 font-mono">{r.flightNo}</td>
                        <td className="px-3 py-2 font-bold text-center">
                          {r.adep}
                        </td>
                        <td className="px-3 py-2 font-bold text-center">
                          {r.ades}
                        </td>
                        <td className="px-3 py-2 font-mono text-center">
                          {r.stdSched}
                        </td>
                        <td className="px-3 py-2 font-mono text-center">
                          {r.staActual}
                        </td>
                        <td className="px-3 py-2 font-mono text-center text-sky-700 dark:text-sky-400">
                          {r.dutyStart}
                        </td>
                        <td className="px-3 py-2 font-mono text-center text-sky-700 dark:text-sky-400">
                          {r.dutyEnd}
                        </td>
                        <td className="px-3 py-2 font-mono text-center bg-emerald-50 dark:bg-emerald-950 font-bold">
                          {r.duty}
                        </td>
                        <td className="px-3 py-2 text-center font-bold text-indigo-700 dark:text-indigo-300">
                          {r.func}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-slate-200 dark:bg-slate-700 font-bold">
                    <tr>
                      <td colSpan="10" className="px-3 py-2 text-end text-sm">
                        TOTAL
                      </td>
                      <td className="px-3 py-2 font-mono text-center text-sm bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300">
                        {fmtDuty(dutyTimeSummary.dutyMin)}
                      </td>
                      <td></td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-800 border-2 border-dashed border-slate-300 rounded-lg p-12 text-center text-slate-400">
              <BarChart3 className="w-12 h-12 mx-auto mb-2 opacity-50" />
              <p className="text-sm">
                {isLimited
                  ? "جاري تحميل ساعاتك…"
                  : "اختر عضو طاقم لعرض ساعات الخدمة (Duty)"}
              </p>
            </div>
          )}
        </>
      )}

      {/* ═══════════════════════════════════════════════════════
       * TAB: FTL REPORTS (PILOTS & EXECUTED FLIGHTS)
       * ═══════════════════════════════════════════════════════ */}
      {activeSubTab === "ftlReport" && (
        <div
          className="rounded-xl border p-4 space-y-3"
          style={{
            backgroundColor: "var(--bg-card)",
            borderColor: "var(--border-default)",
            boxShadow: "var(--shadow-sm)",
          }}
        >
          <ReportHeader
            settings={settings}
            issueDate={issueDate}
            refNo={reportRefNo}
            title={
              ftlReportMode === "pilots"
                ? `تقرير التزام FTL للطيارين والطاقم (${activeFtlCfg.standard})`
                : `تقرير FTL للرحلات المنفذة (${activeFtlCfg.standard})`
            }
            titleEn={
              ftlReportMode === "pilots"
                ? `FTL Compliance Report — Pilots (${activeFtlCfg.standard})`
                : `FTL Report — Executed Flights (${activeFtlCfg.standard})`
            }
          />

          {/* Mode switcher & FTL Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b" style={{ borderColor: "var(--border-default)" }}>
            <div
              className="inline-flex items-center gap-1 p-1 rounded-lg border"
              style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
            >
              <button
                type="button"
                onClick={() => setFtlReportMode("pilots")}
                className={`px-3 py-1.5 rounded-md text-xs font-bold transition flex items-center gap-1.5 ${
                  ftlReportMode === "pilots"
                    ? "bg-sky-600 text-white"
                    : "text-slate-600 dark:text-slate-300"
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                {lbl("تقرير الطيارين والطاقم", "Pilots & Crew FTL")}
              </button>
              <button
                type="button"
                onClick={() => setFtlReportMode("flights")}
                className={`px-3 py-1.5 rounded-md text-xs font-bold transition flex items-center gap-1.5 ${
                  ftlReportMode === "flights"
                    ? "bg-sky-600 text-white"
                    : "text-slate-600 dark:text-slate-300"
                }`}
              >
                <PlaneIcon className="w-3.5 h-3.5" />
                {lbl("تقرير الرحلات المنفذة", "Executed Flights FTL")}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span
                className="px-2.5 py-1 rounded-lg border text-[11px] font-bold font-mono"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: "var(--border-default)",
                  color: "var(--text-primary)",
                }}
              >
                {lbl("النظام:", "Rule:")} {activeFtlCfg.standard}
              </span>
              <label
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-bold cursor-pointer"
                style={{
                  backgroundColor: ftlOnlyExceeded ? "rgba(225,29,72,0.12)" : "var(--bg-app)",
                  borderColor: ftlOnlyExceeded ? "rgb(225,29,72)" : "var(--border-default)",
                  color: ftlOnlyExceeded ? "rgb(225,29,72)" : "var(--text-primary)",
                }}
              >
                <input
                  type="checkbox"
                  checked={ftlOnlyExceeded}
                  onChange={(e) => setFtlOnlyExceeded(e.target.checked)}
                  className="accent-rose-600"
                />
                <span>{lbl("المتجاوزين فقط ⚠️", "Exceeded Only ⚠️")}</span>
              </label>
              <button
                type="button"
                onClick={exportFtlCsv}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 transition"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{lbl("تصدير CSV", "Export CSV")}</span>
              </button>
            </div>
          </div>

          {/* Summary KPI Strip */}
          {(() => {
            const activeList = ftlReportMode === "pilots" ? ftlPilotRowsAll : ftlFlightRowsAll;
            const exceededCount = activeList.filter((r) => r.isExceeded).length;
            const okCount = activeList.length - exceededCount;
            return (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
                <div className="p-2.5 rounded-lg border" style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}>
                  <div className="text-[10px] font-bold" style={{ color: "var(--text-muted)" }}>
                    {ftlReportMode === "pilots" ? lbl("إجمالي الطيارين", "Total Pilots") : lbl("إجمالي الرحلات المنفذة", "Executed Flights")}
                  </div>
                  <div className="text-base font-bold font-mono tabular-nums" style={{ color: "var(--text-primary)" }}>
                    {activeList.length}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10">
                  <div className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                    {lbl("ضمن الحدود النظامية ✅", "Within Limits ✅")}
                  </div>
                  <div className="text-base font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
                    {okCount}
                  </div>
                </div>
                <div className={`p-2.5 rounded-lg border ${exceededCount > 0 ? "border-rose-500 bg-rose-500/15" : "border-slate-300/60 bg-slate-500/5"}`}>
                  <div className={`text-[10px] font-bold ${exceededCount > 0 ? "text-rose-700 dark:text-rose-300" : "text-slate-500"}`}>
                    {lbl("تجاوز الحد الأقصى ⚠️", "Exceeded Limit ⚠️")}
                  </div>
                  <div className={`text-base font-bold font-mono tabular-nums ${exceededCount > 0 ? "text-rose-600 dark:text-rose-400" : "text-slate-500"}`}>
                    {exceededCount}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg border" style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}>
                  <div className="text-[10px] font-bold" style={{ color: "var(--text-muted)" }}>
                    {lbl("الحدود التراكمية (7/14/28 يوم)", "Cum. Limits (7/14/28d)")}
                  </div>
                  <div className="text-xs font-bold font-mono tabular-nums" style={{ color: "var(--text-primary)" }}>
                    {activeFtlCfg.cumDuty7dHours}h / {activeFtlCfg.cumDuty14dHours}h / {activeFtlCfg.cumDuty28dHours}h
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Data Table */}
          {ftlReportMode === "pilots" ? (
            <div className="overflow-x-auto border rounded-lg" style={{ borderColor: "var(--border-default)" }}>
              <table className="w-full text-[11px]">
                <thead className="bg-slate-200/80 dark:bg-slate-800">
                  <tr>
                    {[
                      lbl("الطيار / العضو", "Pilot / Member"),
                      lbl("راحة قبل", "Rest Before"),
                      lbl("بلوك", "Block"),
                      lbl("FDP (فعلي/أقصى)", "FDP / Max"),
                      lbl("الخدمة", "Duty"),
                      lbl("راحة بعد", "Rest After"),
                      lbl("EOBT القادم", "Next EOBT"),
                      lbl("التأقلم", "Acclim"),
                      lbl("خدمة 7د", "Duty 7d"),
                      lbl("خدمة 14د", "Duty 14d"),
                      lbl("خدمة 28د", "Duty 28d"),
                      lbl("بلوك 28د", "Blk 28d"),
                      lbl("بلوك سنة", "Blk Yr"),
                      lbl("بلوك 12ش", "Blk 12M"),
                      lbl("إجازة 7د", "Off 7d"),
                      lbl("التعافي", "Recovery"),
                      lbl("الحالة", "Status"),
                    ].map((h, i) => (
                      <th
                        key={i}
                        className="px-2 py-2 text-start font-bold border-e whitespace-nowrap"
                        style={{ borderColor: "var(--border-default)" }}
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {ftlPilotRows.length === 0 ? (
                    <tr>
                      <td colSpan={17} className="p-8 text-center text-xs" style={{ color: "var(--text-muted)" }}>
                        {lbl("لا توجد بيانات مطابقة", "No matching records")}
                      </td>
                    </tr>
                  ) : (
                    ftlPilotRows.map((r) => {
                      const s = r.summary;
                      const badCell = "bg-rose-500/20 text-rose-700 dark:text-rose-300 font-bold";
                      return (
                        <tr
                          key={r.id}
                          className={`border-t transition ${
                            r.isExceeded
                              ? "bg-rose-500/10 hover:bg-rose-500/15"
                              : "hover:bg-slate-500/5"
                          }`}
                          style={{ borderColor: "var(--border-default)" }}
                        >
                          <td className="px-2 py-2 whitespace-nowrap font-bold">
                            <div className="flex items-center gap-1">
                              {r.isExceeded && <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />}
                              <span>{r.name}</span>
                            </div>
                            <div className="text-[10px] font-mono opacity-70">{r.empNo} · {r.role}</div>
                          </td>
                          <td className={`px-2 py-2 font-mono tabular-nums whitespace-nowrap ${s && !s.restBeforeOk ? badCell : ""}`}>
                            {s?.restBeforeStr || "—"}
                          </td>
                          <td className="px-2 py-2 font-mono tabular-nums whitespace-nowrap">
                            {s?.totalBlockStr || "0h 00m"}
                          </td>
                          <td className={`px-2 py-2 font-mono tabular-nums whitespace-nowrap ${s && !s.fdpOk ? badCell : ""}`}>
                            {s?.fdpStr || "0h 00m"} / {s?.maxFdpStr || "—"}
                          </td>
                          <td className={`px-2 py-2 font-mono tabular-nums whitespace-nowrap ${s && !s.dailyDutyOk ? badCell : ""}`}>
                            {s?.dutyStr || "0h 00m"}
                          </td>
                          <td className={`px-2 py-2 font-mono tabular-nums whitespace-nowrap ${s && !s.restAfterOk ? badCell : ""}`}>
                            {s?.restAfterStr || "—"}
                          </td>
                          <td className="px-2 py-2 font-mono tabular-nums whitespace-nowrap text-[10px]">
                            <div>{s?.nextEobtStr || "—"}</div>
                            {s?.nextEobtCompStr && s.nextEobtCompStr !== "—" && (
                              <div className="opacity-75">C: {s.nextEobtCompStr}</div>
                            )}
                          </td>
                          <td className="px-2 py-2 font-mono tabular-nums whitespace-nowrap">
                            {s?.acclimatisation || "+02:00"}
                          </td>
                          <td className={`px-2 py-2 font-mono tabular-nums whitespace-nowrap ${s && !s.cumulativeDuty.d7.ok ? badCell : ""}`}>
                            {s?.cumulativeDuty.d7.actual || "0h 00m"}
                          </td>
                          <td className={`px-2 py-2 font-mono tabular-nums whitespace-nowrap ${s && !s.cumulativeDuty.d14.ok ? badCell : ""}`}>
                            {s?.cumulativeDuty.d14.actual || "0h 00m"}
                          </td>
                          <td className={`px-2 py-2 font-mono tabular-nums whitespace-nowrap ${s && !s.cumulativeDuty.d28.ok ? badCell : ""}`}>
                            {s?.cumulativeDuty.d28.actual || "0h 00m"}
                          </td>
                          <td className={`px-2 py-2 font-mono tabular-nums whitespace-nowrap ${s && !s.cumulativeBlock.d28.ok ? badCell : ""}`}>
                            {s?.cumulativeBlock.d28.actual || "0h 00m"}
                          </td>
                          <td className={`px-2 py-2 font-mono tabular-nums whitespace-nowrap ${s && !s.cumulativeBlock.year.ok ? badCell : ""}`}>
                            {s?.cumulativeBlock.year.actual || "0h 00m"}
                          </td>
                          <td className={`px-2 py-2 font-mono tabular-nums whitespace-nowrap ${s && !s.cumulativeBlock.m12.ok ? badCell : ""}`}>
                            {s?.cumulativeBlock.m12.actual || "0h 00m"}
                          </td>
                          <td className={`px-2 py-2 font-mono tabular-nums whitespace-nowrap text-center ${s && !s.cumulativeDaysOff.d7.ok ? badCell : ""}`}>
                            {s?.cumulativeDaysOff.d7.actual ?? "—"}
                          </td>
                          <td className={`px-2 py-2 font-mono tabular-nums whitespace-nowrap ${s && !s.recoveryRest.ok ? badCell : ""}`}>
                            {s?.recoveryRest.actual || "0h 00m"}
                          </td>
                          <td className="px-2 py-2 whitespace-nowrap">
                            {r.isExceeded ? (
                              <span
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold"
                                title={(r.violations || []).join(" | ")}
                              >
                                <AlertTriangle className="w-3 h-3" />
                                {lbl("تجاوز الحد", "Exceeded")}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                                <CheckCircle2 className="w-3 h-3" />
                                {lbl("نظامي", "OK")}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="overflow-x-auto border rounded-lg" style={{ borderColor: "var(--border-default)" }}>
              <table className="w-full text-xs">
                <thead className="bg-slate-200/80 dark:bg-slate-800">
                  <tr>
                    {[
                      lbl("التاريخ", "Date"),
                      lbl("الرحلة", "Flight No."),
                      lbl("الطائرة", "Aircraft"),
                      lbl("المسار", "Route"),
                      lbl("الطاقم المكلف", "Assigned Crew"),
                      lbl("البلوك", "Block"),
                      lbl("FDP (فعلي/أقصى)", "FDP / Max"),
                      lbl("الخدمة", "Duty"),
                      lbl("الحالة والتجاوزات", "Status & Violations"),
                    ].map((h, i) => (
                      <th
                        key={i}
                        className="px-3 py-2 text-start font-bold border-e whitespace-nowrap"
                        style={{ borderColor: "var(--border-default)" }}
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {ftlFlightRows.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="p-8 text-center text-xs" style={{ color: "var(--text-muted)" }}>
                        {lbl("لا توجد رحلات منفذة في النطاق المحدد", "No executed flights in selected range")}
                      </td>
                    </tr>
                  ) : (
                    ftlFlightRows.map((r) => (
                      <tr
                        key={r.flightId}
                        className={`border-t transition ${
                          r.isExceeded
                            ? "bg-rose-500/10 hover:bg-rose-500/15"
                            : "hover:bg-slate-500/5"
                        }`}
                        style={{ borderColor: "var(--border-default)" }}
                      >
                        <td className="px-3 py-2 font-mono tabular-nums whitespace-nowrap">{r.date}</td>
                        <td className="px-3 py-2 font-mono font-bold whitespace-nowrap">{r.flightNo}</td>
                        <td className="px-3 py-2 font-mono whitespace-nowrap">{r.acft}</td>
                        <td className="px-3 py-2 font-mono font-bold whitespace-nowrap">{r.dep} → {r.arr}</td>
                        <td className="px-3 py-2 max-w-[240px] truncate">{r.crewNames}</td>
                        <td className="px-3 py-2 font-mono tabular-nums whitespace-nowrap">{r.blockStr}</td>
                        <td className={`px-3 py-2 font-mono tabular-nums whitespace-nowrap ${!r.fdpOk ? "bg-rose-500/20 text-rose-700 dark:text-rose-300 font-bold" : ""}`}>
                          {r.fdpStr} / {r.maxFdpStr}
                        </td>
                        <td className={`px-3 py-2 font-mono tabular-nums whitespace-nowrap ${!r.dutyOk ? "bg-rose-500/20 text-rose-700 dark:text-rose-300 font-bold" : ""}`}>
                          {r.dutyStr}
                        </td>
                        <td className="px-3 py-2">
                          {r.isExceeded ? (
                            <div className="flex flex-wrap items-center gap-1">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold">
                                <AlertTriangle className="w-3 h-3" />
                                {lbl("تجاوز الحد", "Exceeded")}
                              </span>
                              <span className="text-[10px] font-bold text-rose-600 dark:text-rose-400">
                                {(r.violations || []).join(" · ")}
                              </span>
                            </div>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                              <CheckCircle2 className="w-3 h-3" />
                              {lbl("نظامي", "OK")}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════
       * TAB: JOURNEY LOG PHOTOS GALLERY
       * ═══════════════════════════════════════════════════════ */}
      {activeSubTab === "jlPhotos" && (
        <div
          className="rounded-xl border p-4 space-y-4"
          style={{
            backgroundColor: "var(--bg-card)",
            borderColor: "var(--border-default)",
            boxShadow: "var(--shadow-sm)",
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b" style={{ borderColor: "var(--border-default)" }}>
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg flex items-center justify-center bg-sky-500/10 text-sky-600 dark:text-sky-400">
                <Camera className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm md:text-base font-bold" style={{ color: "var(--text-primary)" }}>
                  {lbl("أرشيف صور الجورني لوق (Journey Log)", "Journey Log Photo Archive")}
                </h2>
                <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                  {lbl(
                    `إجمالي الصور المطابقة: ${filteredJlPhotos.length} (من ${fromDate} إلى ${toDate})`,
                    `Showing ${filteredJlPhotos.length} photo(s) (${fromDate} to ${toDate})`
                  )}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setLoadingJlPhotos(true);
                fetchJlPhotos()
                  .then((list) => Array.isArray(list) && setJlPhotos(list))
                  .finally(() => setLoadingJlPhotos(false));
              }}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold border transition hover:opacity-85"
              style={{
                backgroundColor: "var(--bg-app)",
                borderColor: "var(--border-default)",
                color: "var(--text-primary)",
              }}
            >
              {loadingJlPhotos ? lbl("جاري التحديث...", "Refreshing...") : lbl("تحديث الصور", "Refresh")}
            </button>
          </div>

          {filteredJlPhotos.length === 0 ? (
            <div
              className="rounded-xl border-2 border-dashed py-12 text-center space-y-2"
              style={{ borderColor: "var(--border-default)", color: "var(--text-muted)" }}
            >
              <Camera className="w-10 h-10 mx-auto opacity-45" />
              <div className="text-xs font-semibold">
                {lbl("لا توجد صور جورني لوق ضمن الفتره أو الطائرة المحددة", "No Journey Log photos match the current filters")}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {filteredJlPhotos.map((photo) => {
                const imgSrc = resolveJlPhotoPreviewUrl(photo);
                const canDeletePhoto =
                  canEditFlight ||
                  canViewAll ||
                  (user?.id && String(photo.uploadedById) === String(user.id));
                return (
                  <div
                    key={photo.id}
                    className="rounded-xl border overflow-hidden flex flex-col justify-between transition hover:border-sky-500/60"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      borderColor: "var(--border-default)",
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => setPreviewJlPhoto(photo)}
                      className="relative group block w-full aspect-[16/10] bg-slate-900 overflow-hidden text-start"
                    >
                      {imgSrc ? (
                        <img
                          src={imgSrc}
                          alt={photo.flightNo || "Journey Log"}
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                          loading="lazy"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-slate-400">
                          <Camera className="w-8 h-8" />
                        </div>
                      )}
                      <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition flex items-center justify-center">
                        <span className="opacity-0 group-hover:opacity-100 transition px-2.5 py-1 rounded-lg bg-slate-900/90 text-white text-xs font-bold flex items-center gap-1">
                          <Eye className="w-3.5 h-3.5" />
                          {lbl("عرض بالحجم الكامل", "View Full Size")}
                        </span>
                      </div>
                    </button>

                    <div className="p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="font-mono tabular-nums text-xs font-bold truncate" style={{ color: "var(--text-primary)" }}>
                          {photo.flightNo || "FLT"} · {photo.dep || "—"} → {photo.arr || "—"}
                        </div>
                        <span className="font-mono tabular-nums text-[11px] font-semibold text-sky-600 dark:text-sky-400 shrink-0">
                          {photo.acft || "—"}
                        </span>
                      </div>

                      <div className="text-[11px] font-mono tabular-nums flex flex-wrap items-center gap-x-2 gap-y-0.5" style={{ color: "var(--text-muted)" }}>
                        <span>{photo.flightDate || String(photo.capturedAt || "").slice(0, 10) || "—"}</span>
                        {photo.tflNo && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-bold text-emerald-600 dark:text-emerald-400">TFL: {photo.tflNo}</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="truncate max-w-[140px]">{photo.uploadedBy || "Crew"}</span>
                      </div>

                      {photo.notes && (
                        <div className="text-[11px] line-clamp-2" style={{ color: "var(--text-muted)" }}>
                          {photo.notes}
                        </div>
                      )}

                      <div className="flex items-center justify-end gap-1.5 pt-1.5 border-t" style={{ borderColor: "var(--border-default)" }}>
                        <button
                          type="button"
                          onClick={() => setPreviewJlPhoto(photo)}
                          className="px-2.5 py-1 rounded-lg text-[11px] font-semibold border flex items-center gap-1 transition hover:opacity-85"
                          style={{
                            backgroundColor: "var(--bg-card)",
                            borderColor: "var(--border-default)",
                            color: "var(--text-primary)",
                          }}
                        >
                          <Eye className="w-3.5 h-3.5 text-sky-500" />
                          <span>{lbl("معاينة", "View")}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadJlPhoto(photo)}
                          className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-sky-600 hover:bg-sky-700 text-white flex items-center gap-1 transition"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>{lbl("تحميل", "Download")}</span>
                        </button>
                        {canDeletePhoto && (
                          <button
                            type="button"
                            onClick={() => handleDeleteJlPhoto(photo)}
                            title={lbl("حذف الصورة", "Delete Photo")}
                            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-500/10 transition"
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

      {/* ═══════════════════════════════════════════════════════
       * TAB: SYSTEM & ALL-DEPARTMENT REPORTS
       * ═══════════════════════════════════════════════════════ */}
      {activeSubTab === "systemReports" && (
        <SystemDepartmentReports
          flights={flights}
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
      )}

      {/* ═══════════════════════════════════════════════════════
       * TAB: ANALYTICS & CHARTS
       * ═══════════════════════════════════════════════════════ */}
      {activeSubTab === "charts" && canViewCharts && (
        <ChartsModule
          flights={flights}
          crew={crew}
          fleet={fleet}
          leave={leave}
          embedded
        />
      )}

      {previewJlPhoto && (
        <div
          className="fixed inset-0 z-[120] bg-black/80 backdrop-blur-xs flex items-center justify-center p-3 md:p-6"
          onClick={() => setPreviewJlPhoto(null)}
        >
          <div
            className="w-full max-w-4xl rounded-2xl overflow-hidden border shadow-2xl flex flex-col max-h-[90vh]"
            style={{
              backgroundColor: "var(--bg-card)",
              borderColor: "var(--border-default)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b flex items-center justify-between gap-2" style={{ borderColor: "var(--border-default)" }}>
              <div className="min-w-0">
                <div className="text-sm font-bold font-mono tabular-nums truncate" style={{ color: "var(--text-primary)" }}>
                  {previewJlPhoto.flightNo || "FLT"} · {previewJlPhoto.dep || "—"} → {previewJlPhoto.arr || "—"} · {previewJlPhoto.acft || "—"}
                </div>
                <div className="text-[11px] font-mono tabular-nums" style={{ color: "var(--text-muted)" }}>
                  {previewJlPhoto.flightDate || String(previewJlPhoto.capturedAt || "").slice(0, 10)}
                  {previewJlPhoto.tflNo ? ` · TFL: ${previewJlPhoto.tflNo}` : ""}
                  {previewJlPhoto.uploadedBy ? ` · ${previewJlPhoto.uploadedBy}` : ""}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleDownloadJlPhoto(previewJlPhoto)}
                  className="px-3 py-1.5 rounded-lg text-xs font-bold bg-sky-600 hover:bg-sky-700 text-white flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{lbl("تحميل الصورة", "Download")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewJlPhoto(null)}
                  className="w-8 h-8 rounded-lg flex items-center justify-center border hover:opacity-80"
                  style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                  aria-label="Close"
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
            {previewJlPhoto.notes && (
              <div className="px-4 py-2.5 border-t text-xs" style={{ borderColor: "var(--border-default)", color: "var(--text-muted)" }}>
                {previewJlPhoto.notes}
              </div>
            )}
          </div>
        </div>
      )}

      {editingCompletedFlight && (
        <CompleteFlightModal
          flight={editingCompletedFlight}
          fleet={fleet}
          crew={crew}
          onClose={() => setEditingCompletedFlight(null)}
          onSave={saveCompletedFlightFromReports}
        />
      )}
    </div>
  );
}

export default ReportsModule;
