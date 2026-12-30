/* ═══════════════════════════════════════════════════════════
 * FTL MODULE — Full Pilot & Crew Tracking + Compliance Engine
 * - Dynamic Regulation Standard (EASA / FAA / ICAO / CUSTOM)
 * - Complete Leon-style FTL Calculation Summary Matrix for all Pilots
 * - Add / Update Pilot FTL Data (Prior Hours, Manual Logs, Rest, Acclimatisation)
 * - Highlights ALL exceeded limits in RED with explicit status indicators
 * - Printable "View FTL Sheet"
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useMemo, useEffect } from "react";
import {
  Clock,
  Search,
  User,
  Plane,
  Award,
  Activity,
  X,
  AlertTriangle,
  Calendar,
  Plus,
  Edit3,
  FileText,
  Table2,
  LayoutGrid,
  CheckCircle2,
  Trash2,
  Save,
  Calculator,
  Sliders,
} from "lucide-react";
import { useT, useBiText, useLangMode, useAuth } from "../contexts";
import { biText } from "../utils/langMode";
import {
  calcCrewDutyEASA,
  calcFlightDuty,
  fmtDuty,
  fmtDutyHM,
  getMemberAllRoles,
} from "../config/constants";
import { fmtDate, todayISO } from "../utils/helpers";
import { crewAPI, toDisplayImageUrl, readSheetCache } from "../api";
import { CrewContactCard } from "../components/CrewContactCard";
import {
  getCrewCumulativeSummary,
} from "../utils/multiSectorFtl";
import {
  getActiveFtlConfig,
  getCrewFtlManualData,
  FTL_CONFIG_CHANGED_EVENT,
  FTL_REGULATION_PRESETS,
  normalizeFtlConfig,
} from "../utils/ftlConfig";
import {
  compareFdpAcrossProfiles,
  formatMinutesAsHHMM,
} from "../utils/ftlCalculator";
import {
  FtlSummaryTable,
  FtlSheetModal,
} from "../components/FtlCalculationSummaryModal";
import { showToast } from "../utils/dialog";

const FTL_DEPARTMENTS = [
  { id: "all", ar: "كل الأقسام", en: "All Depts" },
  { id: "cockpit", ar: "الطيارين (Cockpit)", en: "Pilots / Cockpit" },
  { id: "cabin", ar: "الضيافة (Cabin)", en: "Cabin" },
  { id: "engineering", ar: "الهندسة (Eng)", en: "Engineering" },
  { id: "ops", ar: "العمليات (Ops)", en: "Ops & Dispatch" },
];

function getCrewDepartment(member) {
  if (!member) return "cockpit";
  const explicitDept = String(member.department || member.section || "").toLowerCase();
  if (explicitDept.includes("cabin") || explicitDept.includes("ضيا")) return "cabin";
  if (explicitDept.includes("eng") || explicitDept.includes("هندس") || explicitDept.includes("صيان")) return "engineering";
  if (explicitDept.includes("ops") || explicitDept.includes("dispatch") || explicitDept.includes("عمل") || explicitDept.includes("ترحيل")) return "ops";
  if (explicitDept.includes("cockpit") || explicitDept.includes("pilot") || explicitDept.includes("قياد")) return "cockpit";

  const roles = getMemberAllRoles(member).map((r) => String(r).toLowerCase());
  if (roles.some((r) => ["captain", "firstofficer", "tri", "instructor", "observer", "sp", "utr", "safetypilot", "undertraining"].includes(r))) {
    return "cockpit";
  }
  if (roles.some((r) => ["flightattendant", "fa1", "fa2", "fa3", "fa4", "ifa", "cabin"].includes(r))) {
    return "cabin";
  }
  if (roles.some((r) => ["engineer", "engineer2", "camo", "maintenance"].includes(r))) {
    return "engineering";
  }
  if (roles.some((r) => ["flightdispatcher", "dispatcher", "loadmaster", "security"].includes(r))) {
    return "ops";
  }
  return "cockpit";
}

function getDeptLabel(deptId, langMode) {
  const found = FTL_DEPARTMENTS.find((d) => d.id === deptId);
  return found ? biText(langMode, found.ar, found.en) : deptId;
}

function minsToHhmmInput(min) {
  const m = Math.max(0, Math.round(Number(min) || 0));
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return `${String(h).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

function parseHhmmOrHoursToMins(str) {
  const s = String(str || "").trim();
  if (!s) return 0;
  if (s.includes(":")) {
    const [hh, mm] = s.split(":").map(Number);
    return Math.max(0, (Number.isFinite(hh) ? hh : 0) * 60 + (Number.isFinite(mm) ? mm : 0));
  }
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 60) : 0;
}

export function FTLModule({
  crew = [],
  flights = [],
  settings = null,
  setCrew = null,
  setSyncStatus = null,
  user: userProp = null,
  portalMode = false,
}) {
  const t = useT();
  const lbl = useBiText();
  const langMode = useLangMode();
  const auth = useAuth();
  const currentUser = userProp || auth?.user || null;

  const [selectedCrew, setSelectedCrew] = useState("");
  const [search, setSearch] = useState("");
  const [deptFilter, setDeptFilter] = useState(portalMode ? "all" : "cockpit");
  const [statusFilter, setStatusFilter] = useState("all");
  const [viewMode, setViewMode] = useState(() =>
    portalMode && typeof window !== "undefined" && window.innerWidth < 768
      ? "cards"
      : "table"
  );
  const [periodDays, setPeriodDays] = useState(28);
  const [referenceDate, setReferenceDate] = useState(todayISO());
  const [ftlCfgTick, setFtlCfgTick] = useState(0);

  const [sheetModalData, setSheetModalData] = useState(null);
  const [editFtlCrewId, setEditFtlCrewId] = useState(null);
  const [standardOverride, setStandardOverride] = useState("");
  const [calcModalOpen, setCalcModalOpen] = useState(false);

  useEffect(() => {
    const onCfg = () => setFtlCfgTick((v) => v + 1);
    window.addEventListener(FTL_CONFIG_CHANGED_EVENT, onCfg);
    return () => window.removeEventListener(FTL_CONFIG_CHANGED_EVENT, onCfg);
  }, []);

  const effectiveSettings = useMemo(
    () => settings || readSheetCache("Settings") || {},
    [settings, ftlCfgTick]
  );
  const activeFtlCfg = useMemo(() => {
    const base = getActiveFtlConfig(effectiveSettings);
    if (!standardOverride) return base;
    if (standardOverride === "CUSTOM") {
      return normalizeFtlConfig({ ...base, standard: "CUSTOM" });
    }
    return normalizeFtlConfig({
      ...(FTL_REGULATION_PRESETS[standardOverride] || FTL_REGULATION_PRESETS.EASA),
      standard: standardOverride,
      acclimatisationOffset: base.acclimatisationOffset,
    });
  }, [effectiveSettings, ftlCfgTick, standardOverride]);

  /* ⭐ حساب الإحصائيات التراكمية واليومية لجميع الطاقم */
  const crewBundle = useMemo(() => {
    const toDate = referenceDate || todayISO();
    const toMs = new Date(`${toDate}T00:00:00Z`).getTime() || Date.now();
    const fromDate = new Date(toMs - periodDays * 86400000).toISOString().slice(0, 10);

    const stats = {};
    const summaries = {};
    crew.forEach((c) => {
      stats[c.id] = calcCrewDutyEASA(c.id, flights, fromDate, toDate, {
        settings: effectiveSettings,
        crewMember: c,
      });
      summaries[c.id] = getCrewCumulativeSummary(c.id, toDate, flights, {
        settings: effectiveSettings,
        crewMember: c,
        crewList: crew,
        standardOverride: standardOverride || undefined,
      });
    });
    return { stats, summaries };
  }, [crew, flights, periodDays, referenceDate, effectiveSettings, standardOverride]);

  const { stats: crewStats, summaries: crewSummaries } = crewBundle;

  const deptCounts = useMemo(() => {
    const counts = { all: crew.length, cockpit: 0, cabin: 0, engineering: 0, ops: 0 };
    crew.forEach((c) => {
      const d = getCrewDepartment(c);
      if (counts[d] !== undefined) counts[d] += 1;
    });
    return counts;
  }, [crew]);

  const getWorstCrewStatus = (crewId) => {
    const summary = crewSummaries[crewId];
    const L = crewStats[crewId]?.limits || {};
    const statuses = Object.values(L).map((x) => x?.status || "ok");
    if (summary?.hasAnyViolation || statuses.includes("exceeded")) return "exceeded";
    if (statuses.includes("critical")) return "critical";
    if (statuses.includes("warning")) return "warning";
    return "ok";
  };

  const kpiSummary = useMemo(() => {
    let okCount = 0;
    let warnCount = 0;
    let exceededCount = 0;
    crew.forEach((c) => {
      const st = getWorstCrewStatus(c.id);
      if (st === "exceeded") exceededCount += 1;
      else if (st === "critical" || st === "warning") warnCount += 1;
      else okCount += 1;
    });
    return { total: crew.length, okCount, warnCount, exceededCount };
  }, [crew, crewStats, crewSummaries]);

  const filteredCrew = useMemo(() => {
    const q = search.trim().toLowerCase();
    return crew.filter((c) => {
      const dept = getCrewDepartment(c);
      if (deptFilter !== "all" && dept !== deptFilter) return false;

      if (q) {
        const hay = `${c.fullName || ""} ${c.empNo || ""} ${c.role || ""} ${c.base || ""} ${getDeptLabel(dept, langMode)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      if (statusFilter !== "all") {
        const worst = getWorstCrewStatus(c.id);
        if (statusFilter === "attention" && worst === "ok") return false;
        if (statusFilter === "exceeded" && worst !== "exceeded") return false;
      }
      return true;
    });
  }, [crew, deptFilter, search, statusFilter, crewStats, crewSummaries, langMode]);

  const editingCrewMember = useMemo(
    () => (editFtlCrewId ? crew.find((c) => String(c.id) === String(editFtlCrewId)) : null),
    [editFtlCrewId, crew]
  );

  const handleSavePilotFtlData = async (memberId, nextFtlManualData) => {
    setSyncStatus?.("syncing");
    try {
      const payloadData = {
        ...nextFtlManualData,
        updatedAt: new Date().toISOString(),
        updatedBy: currentUser?.fullName || currentUser?.username || "System",
      };
      await crewAPI.update(memberId, { ftlManualData: payloadData });
      setCrew?.((prev) =>
        Array.isArray(prev)
          ? prev.map((m) =>
              String(m.id) === String(memberId) ? { ...m, ftlManualData: payloadData } : m
            )
          : prev
      );
      setSyncStatus?.("synced");
      setEditFtlCrewId(null);
      showToast(
        lbl("✅ تم تحديث وحفظ بيانات FTL للطيار", "✅ Pilot FTL data saved"),
        "success"
      );
    } catch (e) {
      setSyncStatus?.("error");
      showToast(lbl("تعذر الحفظ: ", "Failed to save: ") + e.message, "error");
    }
  };

  /* ═══════════ تفاصيل عضو الطاقم الكاملة ═══════════ */
  if (selectedCrew) {
    const member = crew.find((c) => String(c.id) === String(selectedCrew));
    if (!member) {
      setSelectedCrew("");
      return null;
    }

    const memberDept = getCrewDepartment(member);
    const data = crewStats[member.id] || {
      duties: [],
      limits: {},
      crewFlights: [],
      totalDutyMin: 0,
      totalFlightMin: 0,
      totalSectors: 0,
    };
    const L = data.limits || {};
    const detailedFtl = crewSummaries[member.id];
    const manualData = getCrewFtlManualData(member);

    const recentFlightDates = Array.from(
      new Set(
        [
          ...(flights || [])
            .filter((f) => {
              const hasMain = Array.isArray(f.crewSlots) && f.crewSlots.some((s) => String(s?.crewId) === String(member.id));
              const hasLeg = Array.isArray(f.legs) && f.legs.some((l) => Array.isArray(l?.crewSlots) && l.crewSlots.some((s) => String(s?.crewId) === String(member.id)));
              return hasMain || hasLeg;
            })
            .flatMap((f) => {
              const dates = [];
              if (f.date || f.std) dates.push(String(f.date || f.std).slice(0, 10));
              if (Array.isArray(f.legs)) {
                f.legs.forEach((l) => {
                  if (l?.date || l?.std) dates.push(String(l.date || l.std).slice(0, 10));
                });
              }
              return dates;
            }),
          ...(manualData.manualLogs || []).map((l) => String(l?.date || "").slice(0, 10)),
        ].filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
      )
    )
      .sort((a, b) => b.localeCompare(a))
      .slice(0, 8);

    const getColor = (status) =>
      ({
        exceeded: "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-500",
        critical: "bg-orange-50 dark:bg-orange-950/50 text-orange-700 dark:text-orange-300 border-orange-300 dark:border-orange-800",
        warning: "bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-800",
        ok: "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800",
      }[status] || "bg-slate-50 text-slate-700 border-slate-300");

    const getBarColor = (status) =>
      ({
        exceeded: "#e11d48",
        critical: "#f97316",
        warning: "#f59e0b",
        ok: "#22c55e",
      }[status] || "#94a3b8");

    return (
      <div className="space-y-3 fade-in">
        {/* Header */}
        <div
          className="flex flex-wrap gap-3 items-center justify-between rounded-xl p-3 text-white shadow-sm"
          style={{ background: "linear-gradient(135deg, #0f172a 0%, #1e293b 100%)" }}
        >
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-full overflow-hidden bg-white/10 border border-white/30 flex-shrink-0">
              {toDisplayImageUrl(member.avatar) ? (
                <img src={toDisplayImageUrl(member.avatar)} alt={member.fullName} className="w-full h-full object-cover" />
              ) : (
                <User className="w-full h-full p-2.5 text-white/70" />
              )}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-bold text-base">{member.fullName}</h2>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-sky-500/20 text-sky-300 border border-sky-400/30">
                  {getDeptLabel(memberDept, langMode)}
                </span>
                {detailedFtl?.hasAnyViolation && (
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-600 text-white inline-flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3" /> {lbl("تجاوز الحد الأقصى", "Limit Exceeded")}
                  </span>
                )}
              </div>
              <div className="text-xs text-slate-300 font-mono">
                {t[member.role] || member.role} · #{member.empNo || "—"} {member.base ? `· ${member.base}` : ""}
                {!portalMode ? ` · Standard: ${activeFtlCfg.standard}` : ""}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 items-center">
            <button
              type="button"
              onClick={() => setEditFtlCrewId(member.id)}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold transition cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>{lbl("إضافة / تحديث بيانات FTL", "Add / Update FTL Data")}</span>
            </button>
            {detailedFtl && (
              <button
                type="button"
                onClick={() => setSheetModalData({ member, detailedFtl })}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold transition cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>View FTL Sheet</span>
              </button>
            )}
            <div className="flex items-center gap-1 px-2 py-1 rounded bg-white/10 border border-white/25 text-xs">
              <Calendar className="w-3.5 h-3.5 text-sky-300" />
              <input
                type="date"
                value={referenceDate}
                onChange={(e) => setReferenceDate(e.target.value)}
                className="bg-transparent text-xs font-mono text-white outline-none cursor-pointer"
              />
            </div>
            <select
              value={periodDays}
              onChange={(e) => setPeriodDays(+e.target.value)}
              className="px-2 py-1.5 bg-white/10 border border-white/25 rounded text-xs text-white outline-none cursor-pointer"
            >
              <option value={7} className="text-slate-800">{t.last7days}</option>
              <option value={14} className="text-slate-800">{t.last14days}</option>
              <option value={28} className="text-slate-800">{t.last28days}</option>
              <option value={90} className="text-slate-800">{t.last90days}</option>
              <option value={365} className="text-slate-800">{t.lastYear}</option>
            </select>
            <button
              type="button"
              onClick={() => setSelectedCrew("")}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold transition cursor-pointer"
            >
              <X className="w-3.5 h-3.5" /> {lbl("عودة", t.cancel || "Back")}
            </button>
          </div>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          <div className="bg-white dark:bg-slate-800 rounded-lg border border-sky-200 dark:border-sky-800/70 p-2.5">
            <div className="flex items-center justify-between mb-0.5">
              <span className="text-[11px] font-bold text-slate-500 uppercase">{t.totalDuty}</span>
              <Clock className="w-3.5 h-3.5 text-sky-600" />
            </div>
            <div className="text-xl font-bold font-mono tabular-nums text-sky-800 dark:text-sky-300">
              {fmtDuty(data.totalDutyMin)}
            </div>
            <div className="text-[10px] text-slate-500">{periodDays} days</div>
          </div>

          <div className="bg-white dark:bg-slate-800 rounded-lg border border-emerald-200 dark:border-emerald-800/70 p-2.5">
            <div className="flex items-center justify-between mb-0.5">
              <span className="text-[11px] font-bold text-slate-500 uppercase">{t.flightTime}</span>
              <Plane className="w-3.5 h-3.5 text-emerald-600" />
            </div>
            <div className="text-xl font-bold font-mono tabular-nums text-emerald-800 dark:text-emerald-300">
              {fmtDuty(data.totalFlightMin)}
            </div>
            <div className="text-[10px] text-slate-500">{periodDays} days</div>
          </div>

          <div className="bg-white dark:bg-slate-800 rounded-lg border border-purple-200 dark:border-purple-800/70 p-2.5">
            <div className="flex items-center justify-between mb-0.5">
              <span className="text-[11px] font-bold text-slate-500 uppercase">{t.sectors}</span>
              <Award className="w-3.5 h-3.5 text-purple-600" />
            </div>
            <div className="text-xl font-bold font-mono tabular-nums text-purple-800 dark:text-purple-300">
              {data.totalSectors}
            </div>
            <div className="text-[10px] text-slate-500">Total sectors</div>
          </div>

          <div className="bg-white dark:bg-slate-800 rounded-lg border border-amber-200 dark:border-amber-800/70 p-2.5">
            <div className="flex items-center justify-between mb-0.5">
              <span className="text-[11px] font-bold text-slate-500 uppercase">{t.avgPerDuty}</span>
              <Activity className="w-3.5 h-3.5 text-amber-600" />
            </div>
            <div className="text-xl font-bold font-mono tabular-nums text-amber-800 dark:text-amber-300">
              {data.duties.length ? fmtDuty(Math.round(data.totalDutyMin / data.duties.length)) : "00:00"}
            </div>
            <div className="text-[10px] text-slate-500">{data.duties.length} duties</div>
          </div>
        </div>

        {/* FULL FTL BREAKDOWN (Duty & FDP Sectors + FTL Calculation Summary) */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden bg-white dark:bg-slate-900">
          <div className="px-3 py-2 bg-slate-800 text-white flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-sky-400" />
              <span className="font-bold text-xs tracking-wide uppercase">
                FTL CALCULATIONS — {referenceDate}{!portalMode ? ` (${activeFtlCfg.standard})` : ""}
              </span>
              {detailedFtl && (
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                    detailedFtl.hasAnyViolation
                      ? "bg-rose-600 text-white"
                      : "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                  }`}
                >
                  {detailedFtl.hasAnyViolation ? "⚠️ Exceeded" : "✓ Legal / Within Limits"}
                </span>
              )}
            </div>

            {recentFlightDates.length > 0 && (
              <div className="flex items-center gap-1 flex-wrap">
                <span className="text-[10px] text-slate-400">{lbl("تواريخ النشاط:", "Active dates:")}</span>
                {recentFlightDates.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setReferenceDate(d)}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold transition cursor-pointer ${
                      referenceDate === d
                        ? "bg-sky-500 text-white"
                        : "bg-white/10 text-slate-200 hover:bg-white/20"
                    }`}
                  >
                    {d.slice(5)}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="p-3 grid lg:grid-cols-2 gap-3 text-xs">
            {/* 1. Duty & FDP Sectors Table */}
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-900 flex flex-col justify-between">
              <div>
                <div className="px-2.5 py-1.5 bg-[#e2e8f0]/60 dark:bg-slate-800/80 font-bold text-[11px] text-slate-700 dark:text-slate-300 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
                  <span>Duty & FDP Sectors ({referenceDate})</span>
                  <span className="font-mono text-[10px] text-sky-600 dark:text-sky-400 font-bold">
                    {detailedFtl?.sectorsCount || 0} Sector{(detailedFtl?.sectorsCount || 0) !== 1 ? "s" : ""}
                  </span>
                </div>

                {!detailedFtl?.sectors?.length ? (
                  <div className="p-6 text-center text-xs text-slate-400 space-y-2">
                    <div>
                      {lbl(
                        `لا توجد رحلات في تاريخ ${referenceDate} — يتم عرض التراكمي والراحة أدناه`,
                        `No flight sectors on ${referenceDate} — cumulative & rest summary shown`
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditFtlCrewId(member.id)}
                      className="px-3 py-1 rounded bg-sky-600 text-white text-[11px] font-bold hover:bg-sky-700 cursor-pointer"
                    >
                      + {lbl("إضافة سجل/ساعات يدوية", "Add Manual Log / Prior Hours")}
                    </button>
                  </div>
                ) : (
                  <table className="w-full text-[11px] border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-400 text-[10px]">
                        <th className="py-1 px-2 text-start font-bold w-20">Report On</th>
                        <th className="py-1 px-2 text-start font-bold">Schedule</th>
                        <th className="py-1 px-2 text-end font-bold w-20">Report Off</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className={`border-b border-slate-100 dark:border-slate-800/60 ${detailedFtl.restBeforeOk === false ? "bg-rose-500/15 text-rose-700" : "bg-slate-50/40 dark:bg-slate-900/40 text-slate-500"}`}>
                        <td colSpan={3} className="py-1 px-2 text-center text-[10px] font-mono">
                          <span className="inline-flex items-center gap-1 font-bold">
                            <span>Rest before: {detailedFtl.restBeforeStr}</span>
                            <Clock className="w-3 h-3" />
                          </span>
                        </td>
                      </tr>

                      {detailedFtl.sectors.map((sec, sIdx) => (
                        <React.Fragment key={sec.id || sIdx}>
                          <tr className="border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                            <td className="py-1.5 px-2 font-mono font-bold text-slate-600 dark:text-slate-400 align-top">
                              {sec.reportOnHhmm}
                            </td>
                            <td className="py-1.5 px-2 align-top">
                              <div className="font-mono font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1 flex-wrap">
                                <span className="text-slate-500">✈</span>
                                <span className="text-[10px] text-slate-400">{sec.flightNo}</span>
                                <span>{sec.std}</span>
                                <span className="text-sky-600 dark:text-sky-400">{sec.dep}</span>
                                <span>➔</span>
                                <span className="text-sky-600 dark:text-sky-400">{sec.arr}</span>
                                <span>{sec.sta}</span>
                              </div>
                              <div className="text-[9.5px] text-slate-500 font-mono mt-0.5">
                                cockpit count: {sec.cockpitCount} · cabin count: {sec.cabinCount}
                              </div>
                            </td>
                            <td className="py-1.5 px-2 font-mono font-bold text-slate-600 dark:text-slate-400 text-end align-top">
                              {sec.reportOffHhmm}
                            </td>
                          </tr>
                          {sec.hasBreak && (
                            <tr className="bg-amber-500/10 border-b border-amber-500/20">
                              <td colSpan={3} className="py-1 px-2 text-center">
                                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-400 text-slate-900">
                                  Possible break ({sec.turnaroundMin}m)
                                </span>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              {manualData.notes && (
                <div className="p-2 border-t border-slate-200 dark:border-slate-800 text-[11px] bg-amber-500/5 text-amber-700 dark:text-amber-300">
                  <strong>{lbl("ملاحظات FTL:", "FTL Notes:")}</strong> {manualData.notes}
                </div>
              )}
            </div>

            {/* 2. FTL Calculation Summary Table */}
            <FtlSummaryTable
              detailedFtl={detailedFtl}
              onViewSheet={() => setSheetModalData({ member, detailedFtl })}
              portalMode={portalMode}
            />
          </div>
        </div>

        {/* Cumulative Limits Cards */}
        <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
          <div className="bg-slate-800 px-3 py-2 text-white flex items-center justify-between">
            <h3 className="font-bold text-xs flex items-center gap-2">
              📋 {t.cumulativeLimits}
              {!portalMode && (
                <span className="text-[10px] bg-sky-500 px-1.5 py-0.5 rounded font-mono">{activeFtlCfg.standard}</span>
              )}
            </h3>
          </div>
          <div className="p-2.5 grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {Object.entries(L).map(([k, l]) => (
              <div key={k} className={`rounded-lg border p-2.5 ${getColor(l.status)}`}>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-bold uppercase opacity-80">
                    {l.label_en || l.label}
                  </span>
                  {l.status === "exceeded" && <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />}
                </div>
                <div className="flex items-end justify-between">
                  <div className="text-base font-bold font-mono tabular-nums">{fmtDuty(l.used)}</div>
                  <div className="text-[10px] font-mono opacity-75">/ {fmtDuty(l.max)}</div>
                </div>
                <div className="mt-1.5 h-1.5 bg-white/60 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{ width: Math.min(100, l.pct) + "%", background: getBarColor(l.status) }}
                  />
                </div>
                <div className="flex justify-between text-[10px] mt-1 font-mono">
                  <span className="font-bold">{l.pct}%</span>
                  <span className={l.status === "exceeded" ? "font-extrabold text-rose-600" : "opacity-80"}>
                    {l.status === "exceeded"
                      ? `⚠️ ${t.exceeded}`
                      : l.status === "critical"
                      ? t.critical
                      : l.status === "warning"
                      ? t.warning
                      : t.ok}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Daily Duties & Recent Flights */}
        <div className="grid lg:grid-cols-2 gap-3">
          <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
            <div className="bg-slate-800 px-3 py-2 text-white flex items-center justify-between">
              <h3 className="font-bold text-xs">📅 {t.dailyDuties}</h3>
              <span className="text-[10px] text-slate-300 font-mono">{data.duties.length} duty periods</span>
            </div>
            <div className="overflow-x-auto max-h-80">
              <table className="w-full text-[11px]">
                <thead className="bg-slate-100 dark:bg-slate-900 sticky top-0">
                  <tr>
                    <th className="px-2 py-1.5 text-start font-bold">{t.date}</th>
                    <th className="px-2 py-1.5 text-center font-bold">Sec</th>
                    <th className="px-2 py-1.5 text-center font-bold">{t.block}</th>
                    <th className="px-2 py-1.5 text-center font-bold">{t.dutyTime}</th>
                    <th className="px-2 py-1.5 text-center font-bold">{t.fdp}</th>
                    <th className="px-2 py-1.5 text-center font-bold">{t.status}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.duties.length === 0 ? (
                    <tr>
                      <td colSpan="6" className="p-6 text-center text-slate-400 text-xs">
                        No duties in this period
                      </td>
                    </tr>
                  ) : (
                    data.duties.map((d, i) => (
                      <tr
                        key={i}
                        onClick={() => setReferenceDate(String(d.date).slice(0, 10))}
                        className={`border-t border-slate-200 dark:border-slate-700 cursor-pointer ${
                          d.fdpExceeded
                            ? "bg-rose-500/15 text-rose-700 dark:text-rose-300 font-bold"
                            : "hover:bg-sky-50/50 dark:hover:bg-slate-700/40"
                        }`}
                      >
                        <td className="px-2 py-1.5 font-mono">{d.date}</td>
                        <td className="px-2 py-1.5 text-center font-mono font-bold">{d.sectors}</td>
                        <td className="px-2 py-1.5 text-center font-mono">{fmtDuty(d.blockMin)}</td>
                        <td className="px-2 py-1.5 text-center font-mono font-bold text-amber-700 dark:text-amber-400">
                          {fmtDuty(d.dutyMin)}
                        </td>
                        <td className="px-2 py-1.5 text-center font-mono text-sky-700 dark:text-sky-400">
                          {fmtDuty(d.fdpMin)}
                        </td>
                        <td className="px-2 py-1.5 text-center">
                          {d.fdpExceeded ? (
                            <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[9.5px] font-bold">
                              ⚠️ Exceeded
                            </span>
                          ) : (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900 text-emerald-700 dark:text-emerald-300 text-[9.5px] font-bold">
                              ✓
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
            <div className="bg-slate-800 px-3 py-2 text-white">
              <h3 className="font-bold text-xs">
                ✈️ {t.recentFlightsFt} ({(data.crewFlights || []).length})
              </h3>
            </div>
            <div className="max-h-80 overflow-auto divide-y divide-slate-100 dark:divide-slate-700">
              {(data.crewFlights || [])
                .slice()
                .reverse()
                .slice(0, 30)
                .map((flight, i) => {
                  const calc = calcFlightDuty(flight);
                  const hasJL = flight.actual && (flight.actual.std || flight.actual.sta);
                  return (
                    <div
                      key={i}
                      onClick={() => {
                        const fDate = String(flight.date || flight.std || "").slice(0, 10);
                        if (/^\d{4}-\d{2}-\d{2}$/.test(fDate)) setReferenceDate(fDate);
                      }}
                      className="p-2 flex items-center gap-2.5 hover:bg-sky-50/50 dark:hover:bg-slate-700/40 cursor-pointer"
                    >
                      <div className="w-7 h-7 rounded bg-sky-100 dark:bg-sky-950 flex items-center justify-center flex-shrink-0">
                        <Plane className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="font-bold text-xs flex items-center gap-1.5 text-slate-800 dark:text-slate-100">
                          <span className="font-mono">{flight.flightNo}</span>
                          {hasJL && <span className="text-[9px] text-emerald-600 font-bold">✓ JL</span>}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                          {flight.dep} → {flight.arr} · {flight.acft || "—"}
                        </div>
                      </div>
                      <div className="text-end font-mono">
                        <div className="text-[10.5px] text-slate-700 dark:text-slate-300">{fmtDate(flight.std)}</div>
                        <div className="text-[10px] text-slate-500">
                          B:{fmtDuty(calc.blockMin)} · D:{fmtDuty(calc.dutyMin)}
                        </div>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>

        {sheetModalData && (
          <FtlSheetModal
            member={sheetModalData.member}
            detailedFtl={sheetModalData.detailedFtl}
            settings={effectiveSettings}
            onClose={() => setSheetModalData(null)}
            portalMode={portalMode}
          />
        )}

        {editingCrewMember && (
          <PilotFtlDataModal
            member={editingCrewMember}
            onSave={(nextData) => handleSavePilotFtlData(editingCrewMember.id, nextData)}
            onClose={() => setEditFtlCrewId(null)}
          />
        )}
      </div>
    );
  }

  /* ═══════════ الشاشة الرئيسية المنظمة لقسم FTL ═══════════ */
  return (
    <div className="space-y-2.5 fade-in">
      {/* Header + KPI Strip */}
      <div
        className="p-3 rounded-xl space-y-2.5"
        style={{
          backgroundColor: "var(--bg-card)",
          border: "1px solid var(--border-default)",
        }}
      >
        <div className="flex flex-wrap gap-2 items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div
              className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 bg-rose-600 text-white"
            >
              <Clock className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm md:text-base font-bold leading-tight" style={{ color: "var(--text-primary)" }}>
                  {t.ftlTitle || "Flight Time Limitations (FTL)"}
                </h2>
                {!portalMode && (
                  <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-sky-500/15 text-sky-600 dark:text-sky-400">
                    {activeFtlCfg.standard}
                  </span>
                )}
              </div>
              <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                {lbl("متابعة حدود الطيارين والخدمة التراكمية", "Pilot & Crew FTL Compliance Tracking")} · {filteredCrew.length} / {crew.length}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 items-center">
            {!portalMode && (
              <div
                className="flex items-center p-0.5 rounded-lg border text-[10.5px] font-mono font-bold"
                style={{ borderColor: "var(--border-default)", backgroundColor: "var(--bg-app)" }}
                title={lbl("التبديل الفوري لمعيار الحساب والمقارنة", "Quick switch calculation standard")}
              >
                {[
                  { id: "EASA", label: "EASA" },
                  { id: "FAA", label: "FAA" },
                  { id: "CUSTOM", label: "CUSTOM" },
                ].map((opt) => {
                  const isActive = activeFtlCfg.standard === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setStandardOverride(opt.id)}
                      className={`h-6 px-2 rounded-md transition cursor-pointer ${
                        isActive
                          ? "bg-sky-600 text-white shadow-2xs"
                          : "text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-800"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              onClick={() => setCalcModalOpen(true)}
              className="h-7 px-2.5 rounded-lg border border-indigo-500/40 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold flex items-center gap-1 transition cursor-pointer"
            >
              <Calculator className="w-3.5 h-3.5" />
              <span>{lbl("حاسبة FDP / مقارنة", "FDP Calc")}</span>
            </button>

            {crew.length > 0 && (
              <button
                type="button"
                onClick={() => setEditFtlCrewId(filteredCrew[0]?.id || crew[0]?.id)}
                className="h-7 px-2.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-bold flex items-center gap-1 transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{lbl("إضافة / تحديث بيانات طيار", "Add / Update Pilot FTL")}</span>
              </button>
            )}

            <input
              type="date"
              value={referenceDate}
              onChange={(e) => setReferenceDate(e.target.value)}
              className="h-7 px-2 rounded border text-[11px] font-mono bg-transparent"
              style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
              title={lbl("تاريخ الحساب", "Reference date")}
            />

            <select
              value={periodDays}
              onChange={(e) => setPeriodDays(+e.target.value)}
              className="h-7 px-2 rounded border text-[11px] font-semibold bg-transparent outline-none cursor-pointer"
              style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
            >
              <option value={7}>{t.last7days}</option>
              <option value={14}>{t.last14days}</option>
              <option value={28}>{t.last28days}</option>
              <option value={90}>{t.last90days}</option>
              <option value={365}>{t.lastYear}</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-7 px-2 rounded border text-[11px] font-semibold bg-transparent outline-none cursor-pointer"
              style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
            >
              <option value="all">{lbl("كل الحالات", "All Statuses")}</option>
              <option value="attention">{lbl("تحتاج متابعة", "Attention Needed")}</option>
              <option value="exceeded">{lbl("تجاوز الحد (أحمر)", "Exceeded Only")}</option>
            </select>

            <div className="relative">
              <Search
                className="w-3.5 h-3.5 absolute top-1/2 -translate-y-1/2 start-2"
                style={{ color: "var(--text-muted)" }}
              />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={lbl("بحث بالاسم، الكود...", "Search pilot/crew...")}
                className="ps-7 pe-2 h-7 rounded border text-[11px] bg-transparent outline-none w-36 sm:w-44"
                style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
              />
            </div>

            <div
              className="flex items-center p-0.5 rounded border"
              style={{ borderColor: "var(--border-default)", backgroundColor: "var(--bg-app)" }}
            >
              <button
                type="button"
                onClick={() => setViewMode("table")}
                className={`p-1 rounded transition cursor-pointer ${
                  viewMode === "table" ? "bg-sky-600 text-white" : "text-slate-500"
                }`}
                title={lbl("عرض جدول المتابعة الكامل", "Full Compliance Table")}
              >
                <Table2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode("cards")}
                className={`p-1 rounded transition cursor-pointer ${
                  viewMode === "cards" ? "bg-sky-600 text-white" : "text-slate-500"
                }`}
                title={lbl("عرض بطاقات", "Cards View")}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Summary KPI Metrics + Department Filter */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t" style={{ borderColor: "var(--border-default)" }}>
          <div className="flex flex-wrap items-center gap-1">
            {FTL_DEPARTMENTS.map((dept) => {
              const active = deptFilter === dept.id;
              return (
                <button
                  key={dept.id}
                  type="button"
                  onClick={() => setDeptFilter(dept.id)}
                  className="h-6 px-2.5 rounded-md text-[11px] font-semibold transition inline-flex items-center gap-1.5 cursor-pointer"
                  style={
                    active
                      ? { background: "var(--brand-gradient)", color: "white" }
                      : {
                          backgroundColor: "var(--bg-app)",
                          color: "var(--text-muted)",
                          border: "1px solid var(--border-default)",
                        }
                  }
                >
                  <span>{lbl(dept.ar, dept.en)}</span>
                  <span className="font-mono tabular-nums text-[10px] opacity-85">
                    {deptCounts[dept.id] || 0}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-3 text-[11px] font-mono tabular-nums">
            <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-bold">
              <CheckCircle2 className="w-3.5 h-3.5" /> {kpiSummary.okCount} OK
            </span>
            {kpiSummary.warnCount > 0 && (
              <span className="font-bold text-amber-600 dark:text-amber-400">
                {kpiSummary.warnCount} Warn
              </span>
            )}
            <span
              className={`flex items-center gap-1 font-extrabold px-2 py-0.5 rounded ${
                kpiSummary.exceededCount > 0
                  ? "bg-rose-600 text-white"
                  : "text-slate-500"
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5" /> {kpiSummary.exceededCount} {lbl("تجاوز", "Exceeded")}
            </span>
          </div>
        </div>
      </div>

      {/* VIEW MODE 1: FULL FTL MATRIX TABLE (All Metrics + Red Exceedance Highlighting) */}
      {viewMode === "table" && (
        <div
          className="rounded-xl border overflow-hidden"
          style={{
            backgroundColor: "var(--bg-card)",
            borderColor: "var(--border-default)",
          }}
        >
          <div className="overflow-x-auto">
            <table className="w-full text-[11px] font-mono tabular-nums border-collapse">
              <thead>
                <tr
                  className="border-b text-[10px] font-bold"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    borderColor: "var(--border-default)",
                    color: "var(--text-muted)",
                  }}
                >
                  <th className="py-2 px-2.5 text-start font-sans">{lbl("الطيار / العضو", "Pilot / Crew")}</th>
                  <th className="py-2 px-1.5 text-center">Rest Bef</th>
                  <th className="py-2 px-1.5 text-center">Block</th>
                  <th className="py-2 px-1.5 text-center">FDP / Max</th>
                  <th className="py-2 px-1.5 text-center">Duty</th>
                  <th className="py-2 px-1.5 text-center">Rest Aft</th>
                  <th className="py-2 px-1.5 text-center">Next EOBT</th>
                  <th className="py-2 px-1.5 text-center">Acclim</th>
                  <th className="py-2 px-1.5 text-center">7d Duty</th>
                  <th className="py-2 px-1.5 text-center">14d Duty</th>
                  <th className="py-2 px-1.5 text-center">28d Duty</th>
                  <th className="py-2 px-1.5 text-center">28d Blk</th>
                  <th className="py-2 px-1.5 text-center">Yr Blk</th>
                  <th className="py-2 px-1.5 text-center">12M Blk</th>
                  <th className="py-2 px-1.5 text-center">Off 7d</th>
                  <th className="py-2 px-1.5 text-center">Recov.</th>
                  <th className="py-2 px-2 text-center font-sans">{lbl("الحالة / إجراء", "Status / Actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: "var(--border-default)" }}>
                {filteredCrew.length === 0 ? (
                  <tr>
                    <td colSpan={17} className="p-8 text-center font-sans text-xs" style={{ color: "var(--text-muted)" }}>
                      {lbl("لا يوجد طاقم مطابق للفلتر المحدد", "No crew members match current filters")}
                    </td>
                  </tr>
                ) : (
                  filteredCrew.map((c) => {
                    const sum = crewSummaries[c.id];
                    if (!sum) return null;
                    const exceeded = sum.hasAnyViolation;
                    const badCell = (ok) =>
                      ok === false
                        ? "bg-rose-600/20 text-rose-700 dark:text-rose-300 font-black"
                        : "";

                    return (
                      <tr
                        key={c.id}
                        onClick={() => setSelectedCrew(c.id)}
                        className={`cursor-pointer transition ${
                          exceeded
                            ? "bg-rose-500/10 hover:bg-rose-500/15"
                            : "hover:bg-sky-500/5"
                        }`}
                      >
                        <td className="py-1.5 px-2.5 font-sans">
                          <div className="flex items-center gap-2 min-w-[145px]">
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${
                                exceeded ? "bg-rose-600" : "bg-emerald-500"
                              }`}
                            />
                            <div className="min-w-0">
                              <div className="font-bold text-xs truncate" style={{ color: "var(--text-primary)" }}>
                                {c.fullName}
                              </div>
                              <div className="text-[10px] font-mono" style={{ color: "var(--text-muted)" }}>
                                #{c.empNo || "—"} · {t[c.role] || c.role}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className={`py-1.5 px-1.5 text-center whitespace-nowrap ${badCell(sum.restBeforeOk)}`}>
                          {sum.restBeforeStr}
                        </td>
                        <td className="py-1.5 px-1.5 text-center whitespace-nowrap">
                          {sum.totalBlockStr}
                        </td>
                        <td className={`py-1.5 px-1.5 text-center whitespace-nowrap ${badCell(sum.fdpOk)}`}>
                          {sum.fdpStr} / {sum.maxFdpStr}
                        </td>
                        <td className={`py-1.5 px-1.5 text-center whitespace-nowrap ${badCell(sum.dailyDutyOk)}`}>
                          {sum.dutyStr}
                        </td>
                        <td className={`py-1.5 px-1.5 text-center whitespace-nowrap ${badCell(sum.restAfterOk)}`}>
                          {sum.restAfterStr}
                        </td>
                        <td className="py-1.5 px-1.5 text-center whitespace-nowrap text-[10px] text-sky-600 dark:text-sky-400">
                          {sum.nextEobtStr}
                        </td>
                        <td className="py-1.5 px-1.5 text-center whitespace-nowrap">
                          {sum.acclimatisation}
                        </td>
                        <td className={`py-1.5 px-1.5 text-center whitespace-nowrap ${badCell(sum.cumulativeDuty?.d7?.ok)}`}>
                          {sum.cumulativeDuty?.d7?.actual}
                        </td>
                        <td className={`py-1.5 px-1.5 text-center whitespace-nowrap ${badCell(sum.cumulativeDuty?.d14?.ok)}`}>
                          {sum.cumulativeDuty?.d14?.actual}
                        </td>
                        <td className={`py-1.5 px-1.5 text-center whitespace-nowrap ${badCell(sum.cumulativeDuty?.d28?.ok)}`}>
                          {sum.cumulativeDuty?.d28?.actual}
                        </td>
                        <td className={`py-1.5 px-1.5 text-center whitespace-nowrap ${badCell(sum.cumulativeBlock?.d28?.ok)}`}>
                          {sum.cumulativeBlock?.d28?.actual}
                        </td>
                        <td className={`py-1.5 px-1.5 text-center whitespace-nowrap ${badCell(sum.cumulativeBlock?.year?.ok)}`}>
                          {sum.cumulativeBlock?.year?.actual}
                        </td>
                        <td className={`py-1.5 px-1.5 text-center whitespace-nowrap ${badCell(sum.cumulativeBlock?.m12?.ok)}`}>
                          {sum.cumulativeBlock?.m12?.actual}
                        </td>
                        <td className={`py-1.5 px-1.5 text-center whitespace-nowrap ${badCell(sum.cumulativeDaysOff?.d7?.ok)}`}>
                          {sum.cumulativeDaysOff?.d7?.actual}
                        </td>
                        <td className={`py-1.5 px-1.5 text-center whitespace-nowrap ${badCell(sum.recoveryRest?.ok)}`}>
                          {sum.recoveryRest?.actual}
                        </td>
                        <td
                          className="py-1.5 px-2 text-center font-sans whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center gap-1">
                            {exceeded ? (
                              <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold inline-flex items-center gap-0.5">
                                <AlertTriangle className="w-3 h-3" /> {lbl("تجاوز", "Exceeded")}
                              </span>
                            ) : (
                              <span className="text-emerald-600 dark:text-emerald-400 font-bold text-[10.5px]">
                                ✓ OK
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => setEditFtlCrewId(c.id)}
                              className="p-1 rounded border hover:bg-sky-500/15 text-sky-600 dark:text-sky-400 cursor-pointer"
                              style={{ borderColor: "var(--border-default)" }}
                              title={lbl("تحديث بيانات FTL", "Edit Pilot FTL Data")}
                            >
                              <Edit3 className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setSheetModalData({ member: c, detailedFtl: sum })}
                              className="p-1 rounded border hover:bg-sky-500/15 text-slate-600 dark:text-slate-300 cursor-pointer"
                              style={{ borderColor: "var(--border-default)" }}
                              title="View FTL Sheet"
                            >
                              <FileText className="w-3 h-3" />
                            </button>
                          </div>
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

      {/* VIEW MODE 2: COMPACT CREW CARDS */}
      {viewMode === "cards" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2">
          {filteredCrew.map((c) => {
            const dept = getCrewDepartment(c);
            const data = crewStats[c.id] || {
              limits: {},
              totalDutyMin: 0,
              totalFlightMin: 0,
              totalSectors: 0,
            };
            const L = data.limits || {};
            const duty28 = L.duty28 || { used: 0, max: activeFtlCfg.cumDuty28dHours * 60, pct: 0, status: "ok" };
            const ftl28 = L.flight28 || { used: 0, max: activeFtlCfg.cumBlock28dHours * 60, pct: 0, status: "ok" };
            const dailyFtl = crewSummaries[c.id];
            const worstStatus = getWorstCrewStatus(c.id);

            const borderColor = {
              exceeded: "border-rose-500 bg-rose-500/10 dark:bg-rose-950/40",
              critical: "border-orange-400 bg-orange-50/60 dark:bg-orange-950/30",
              warning: "border-amber-400 bg-amber-50/60 dark:bg-amber-950/30",
              ok: "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800",
            }[worstStatus];

            return (
              <div
                key={c.id}
                onClick={() => setSelectedCrew(c.id)}
                className={`text-start rounded-lg border p-2.5 hover:border-sky-500/60 transition cursor-pointer flex flex-col justify-between ${borderColor}`}
              >
                <div className="space-y-2 w-full">
                  <div className="flex items-start gap-2">
                    <div className="w-9 h-9 rounded-full overflow-hidden bg-slate-100 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 flex-shrink-0">
                      {toDisplayImageUrl(c.avatar) ? (
                        <img src={toDisplayImageUrl(c.avatar)} alt={c.fullName} className="w-full h-full object-cover" />
                      ) : (
                        <User className="w-full h-full p-2 text-slate-400" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <CrewContactCard member={c} flights={flights}>
                          <div className="font-bold text-xs truncate text-slate-800 dark:text-slate-100 hover:text-blue-500">
                            {c.fullName}
                          </div>
                        </CrewContactCard>
                        {worstStatus === "exceeded" ? (
                          <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[9px] font-bold shrink-0">
                            ⚠️ Exceeded
                          </span>
                        ) : (
                          <span className="w-2.5 h-2.5 rounded-full shrink-0 bg-emerald-500" />
                        )}
                      </div>
                      <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate font-mono">
                        {t[c.role] || c.role} · #{c.empNo || "—"}
                      </div>
                      <div className="flex items-center gap-1 mt-0.5 flex-wrap">
                        <span className="text-[9px] font-semibold text-slate-500">
                          {getDeptLabel(dept, langMode)}
                        </span>
                        {dailyFtl && dailyFtl.sectorsCount > 0 && (
                          <span className={`text-[9px] font-mono font-bold ${dailyFtl.fdpOk ? "text-sky-600 dark:text-sky-400" : "text-rose-600"}`}>
                            · FDP {dailyFtl.fdpStr}/{dailyFtl.maxFdpStr}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-1 text-[10.5px]">
                    <div className="p-1.5 bg-slate-100/70 dark:bg-slate-900/70 rounded">
                      <div className="text-slate-500 text-[9px]">Duty 28d</div>
                      <div className={`font-bold font-mono tabular-nums ${duty28.status === "exceeded" ? "text-rose-600" : "text-slate-800 dark:text-slate-100"}`}>
                        {fmtDutyHM(duty28.used)}
                      </div>
                    </div>
                    <div className="p-1.5 bg-slate-100/70 dark:bg-slate-900/70 rounded">
                      <div className="text-slate-500 text-[9px]">Blk 28d</div>
                      <div className={`font-bold font-mono tabular-nums ${ftl28.status === "exceeded" ? "text-rose-600" : "text-slate-800 dark:text-slate-100"}`}>
                        {fmtDutyHM(ftl28.used)}
                      </div>
                    </div>
                    <div className="p-1.5 bg-slate-100/70 dark:bg-slate-900/70 rounded">
                      <div className="text-slate-500 text-[9px]">Off 7d</div>
                      <div className={`font-bold font-mono tabular-nums ${dailyFtl?.cumulativeDaysOff?.d7?.ok === false ? "text-rose-600" : "text-slate-800 dark:text-slate-100"}`}>
                        {dailyFtl?.cumulativeDaysOff?.d7?.actual ?? "7"}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <div className="flex justify-between text-[9.5px] text-slate-500 mb-0.5">
                        <span>Duty</span>
                        <span className="font-mono font-bold">{duty28.pct}%</span>
                      </div>
                      <div className="h-1 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: Math.min(100, duty28.pct) + "%",
                            background:
                              duty28.status === "exceeded"
                                ? "#e11d48"
                                : duty28.status === "critical"
                                ? "#f97316"
                                : duty28.status === "warning"
                                ? "#f59e0b"
                                : "#22c55e",
                          }}
                        />
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between text-[9.5px] text-slate-500 mb-0.5">
                        <span>Block</span>
                        <span className="font-mono font-bold">{ftl28.pct}%</span>
                      </div>
                      <div className="h-1 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: Math.min(100, ftl28.pct) + "%",
                            background:
                              ftl28.status === "exceeded"
                                ? "#e11d48"
                                : ftl28.status === "critical"
                                ? "#f97316"
                                : ftl28.status === "warning"
                                ? "#f59e0b"
                                : "#22c55e",
                          }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {sheetModalData && (
        <FtlSheetModal
          member={sheetModalData.member}
          detailedFtl={sheetModalData.detailedFtl}
          settings={effectiveSettings}
          onClose={() => setSheetModalData(null)}
        />
      )}

      {editingCrewMember && (
        <PilotFtlDataModal
          member={editingCrewMember}
          allCrew={crew}
          onSelectMember={(nextId) => setEditFtlCrewId(nextId)}
          onSave={(nextData) => handleSavePilotFtlData(editingCrewMember.id, nextData)}
          onClose={() => setEditFtlCrewId(null)}
        />
      )}

      {calcModalOpen && (
        <AdvancedFdpCalculatorModal
          customConfig={getActiveFtlConfig(effectiveSettings)}
          onClose={() => setCalcModalOpen(false)}
        />
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
 * MODAL: ADD / UPDATE PILOT FTL DATA (Prior Hours + Manual Logs + Rest)
 * ═══════════════════════════════════════════════════════════ */
function PilotFtlDataModal({
  member,
  allCrew = [],
  onSelectMember,
  onSave,
  onClose,
}) {
  const lbl = useBiText();
  const initial = useMemo(() => getCrewFtlManualData(member), [member]);

  const [priorDuty7d, setPriorDuty7d] = useState(() => minsToHhmmInput(initial.priorDuty7dMin));
  const [priorDuty14d, setPriorDuty14d] = useState(() => minsToHhmmInput(initial.priorDuty14dMin));
  const [priorDuty28d, setPriorDuty28d] = useState(() => minsToHhmmInput(initial.priorDuty28dMin));
  const [priorBlock28d, setPriorBlock28d] = useState(() => minsToHhmmInput(initial.priorBlock28dMin));
  const [priorBlockYr, setPriorBlockYr] = useState(() => minsToHhmmInput(initial.priorBlockYearMin));
  const [priorBlock12m, setPriorBlock12m] = useState(() => minsToHhmmInput(initial.priorBlock12mMin));

  const [acclim, setAcclim] = useState(initial.acclimatisationOffset || "");
  const [restBeforeH, setRestBeforeH] = useState(
    initial.manualRestBeforeMin != null ? String(Math.round((initial.manualRestBeforeMin / 60) * 10) / 10) : ""
  );
  const [restAfterH, setRestAfterH] = useState(
    initial.manualRestAfterMin != null ? String(Math.round((initial.manualRestAfterMin / 60) * 10) / 10) : ""
  );
  const [recoveryRestH, setRecoveryRestH] = useState(
    initial.manualRecoveryRestMin != null ? String(Math.round((initial.manualRecoveryRestMin / 60) * 10) / 10) : ""
  );
  const [daysOff7d, setDaysOff7d] = useState(
    initial.manualDaysOff7d != null ? String(initial.manualDaysOff7d) : ""
  );
  const [notes, setNotes] = useState(initial.notes || "");
  const [manualLogs, setManualLogs] = useState(initial.manualLogs || []);
  const [acclimatised, setAcclimatised] = useState(initial.acclimatised ?? true);
  const [standbyType, setStandbyType] = useState(initial.standbyType || "NONE");
  const [standbyDurationMin, setStandbyDurationMin] = useState(
    initial.standbyDurationMin ? String(initial.standbyDurationMin) : ""
  );
  const [splitBreakMin, setSplitBreakMin] = useState(
    initial.splitBreakMin ? String(initial.splitBreakMin) : ""
  );
  const [splitHasAccommodation, setSplitHasAccommodation] = useState(
    Boolean(initial.splitHasAccommodation)
  );
  const [splitNonCreditableMin, setSplitNonCreditableMin] = useState(
    initial.splitNonCreditableMin ? String(initial.splitNonCreditableMin) : ""
  );
  const [plannedExtensionMin, setPlannedExtensionMin] = useState(
    initial.plannedExtensionMin ? String(initial.plannedExtensionMin) : ""
  );

  // Sync state if switched to another pilot inside modal
  useEffect(() => {
    const next = getCrewFtlManualData(member);
    setPriorDuty7d(minsToHhmmInput(next.priorDuty7dMin));
    setPriorDuty14d(minsToHhmmInput(next.priorDuty14dMin));
    setPriorDuty28d(minsToHhmmInput(next.priorDuty28dMin));
    setPriorBlock28d(minsToHhmmInput(next.priorBlock28dMin));
    setPriorBlockYr(minsToHhmmInput(next.priorBlockYearMin));
    setPriorBlock12m(minsToHhmmInput(next.priorBlock12mMin));
    setAcclim(next.acclimatisationOffset || "");
    setRestBeforeH(next.manualRestBeforeMin != null ? String(Math.round((next.manualRestBeforeMin / 60) * 10) / 10) : "");
    setRestAfterH(next.manualRestAfterMin != null ? String(Math.round((next.manualRestAfterMin / 60) * 10) / 10) : "");
    setRecoveryRestH(next.manualRecoveryRestMin != null ? String(Math.round((next.manualRecoveryRestMin / 60) * 10) / 10) : "");
    setDaysOff7d(next.manualDaysOff7d != null ? String(next.manualDaysOff7d) : "");
    setNotes(next.notes || "");
    setManualLogs(next.manualLogs || []);
    setAcclimatised(next.acclimatised ?? true);
    setStandbyType(next.standbyType || "NONE");
    setStandbyDurationMin(next.standbyDurationMin ? String(next.standbyDurationMin) : "");
    setSplitBreakMin(next.splitBreakMin ? String(next.splitBreakMin) : "");
    setSplitHasAccommodation(Boolean(next.splitHasAccommodation));
    setSplitNonCreditableMin(next.splitNonCreditableMin ? String(next.splitNonCreditableMin) : "");
    setPlannedExtensionMin(next.plannedExtensionMin ? String(next.plannedExtensionMin) : "");
  }, [member]);

  const [newLogDate, setNewLogDate] = useState(todayISO());
  const [newLogBlock, setNewLogBlock] = useState("02:00");
  const [newLogDuty, setNewLogDuty] = useState("04:00");
  const [newLogSectors, setNewLogSectors] = useState("1");
  const [newLogNote, setNewLogNote] = useState("");
  const [saving, setSaving] = useState(false);

  const addManualLog = () => {
    const blockMin = parseHhmmOrHoursToMins(newLogBlock);
    const dutyMin = parseHhmmOrHoursToMins(newLogDuty);
    if (!newLogDate || (blockMin <= 0 && dutyMin <= 0)) {
      showToast(lbl("أدخل التاريخ والساعات", "Enter date and hours"), "warning");
      return;
    }
    setManualLogs((prev) => [
      ...prev,
      {
        id: `mlog_${Date.now()}`,
        date: newLogDate,
        blockMin,
        dutyMin: Math.max(blockMin, dutyMin),
        fdpMin: Math.max(blockMin, dutyMin),
        sectors: Math.max(0, Number(newLogSectors) || 1),
        note: newLogNote.trim(),
      },
    ]);
    setNewLogNote("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({
        priorDuty7dMin: parseHhmmOrHoursToMins(priorDuty7d),
        priorDuty14dMin: parseHhmmOrHoursToMins(priorDuty14d),
        priorDuty28dMin: parseHhmmOrHoursToMins(priorDuty28d),
        priorBlock28dMin: parseHhmmOrHoursToMins(priorBlock28d),
        priorBlockYearMin: parseHhmmOrHoursToMins(priorBlockYr),
        priorBlock12mMin: parseHhmmOrHoursToMins(priorBlock12m),
        acclimatisationOffset: acclim.trim(),
        manualRestBeforeMin: restBeforeH.trim() !== "" ? Math.round(Number(restBeforeH) * 60) : null,
        manualRestAfterMin: restAfterH.trim() !== "" ? Math.round(Number(restAfterH) * 60) : null,
        manualRecoveryRestMin: recoveryRestH.trim() !== "" ? Math.round(Number(recoveryRestH) * 60) : null,
        manualDaysOff7d: daysOff7d.trim() !== "" ? Number(daysOff7d) : null,
        manualLogs,
        acclimatised,
        standbyType,
        standbyDurationMin: Number(standbyDurationMin) || 0,
        splitBreakMin: Number(splitBreakMin) || 0,
        splitHasAccommodation,
        splitNonCreditableMin: Number(splitNonCreditableMin) || 0,
        plannedExtensionMin: Number(plannedExtensionMin) || 0,
        notes: notes.trim(),
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[220] bg-black/70 backdrop-blur-xs flex items-center justify-center p-3"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-xl border shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        style={{
          backgroundColor: "var(--bg-card)",
          borderColor: "var(--border-default)",
        }}
      >
        <div
          className="px-4 py-2.5 border-b flex items-center justify-between gap-2"
          style={{ borderColor: "var(--border-default)", backgroundColor: "var(--bg-app)" }}
        >
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-sky-600" />
            <h3 className="text-xs md:text-sm font-extrabold" style={{ color: "var(--text-primary)" }}>
              {lbl("إضافة / تحديث بيانات FTL للطيار", "Add / Update Pilot FTL Data")}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-lg border flex items-center justify-center cursor-pointer"
            style={{ borderColor: "var(--border-default)", color: "var(--text-muted)" }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3.5 overflow-y-auto space-y-3 text-xs">
          {allCrew.length > 1 && onSelectMember && (
            <div>
              <label className="text-[10.5px] font-bold block mb-1" style={{ color: "var(--text-muted)" }}>
                {lbl("اختر الطيار / عضو الطاقم", "Select Pilot / Crew Member")}
              </label>
              <select
                value={member.id}
                onChange={(e) => onSelectMember(e.target.value)}
                className="w-full h-8 px-2 rounded border text-xs font-bold bg-transparent"
                style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
              >
                {allCrew.map((c) => (
                  <option key={c.id} value={c.id} className="text-slate-900">
                    #{c.empNo || "—"} — {c.fullName} ({c.role})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Section 1: Prior Cumulative Carry-forward */}
          <div className="p-2.5 rounded-lg border space-y-2" style={{ borderColor: "var(--border-default)", backgroundColor: "var(--bg-app)" }}>
            <div className="font-bold text-[11px]" style={{ color: "var(--text-primary)" }}>
              {lbl("أرصدة ساعات سابقة (تُضاف للتراكمي — بصيغة HH:MM)", "Prior Carry-Forward Hours (HH:MM)")}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 font-mono">
              {[
                ["Duty 7 Days Prior", priorDuty7d, setPriorDuty7d],
                ["Duty 14 Days Prior", priorDuty14d, setPriorDuty14d],
                ["Duty 28 Days Prior", priorDuty28d, setPriorDuty28d],
                ["Block 28 Days Prior", priorBlock28d, setPriorBlock28d],
                ["Block Cal. Year Prior", priorBlockYr, setPriorBlockYr],
                ["Block 12 Months Prior", priorBlock12m, setPriorBlock12m],
              ].map(([label, val, setter]) => (
                <div key={label}>
                  <label className="text-[10px] block mb-0.5 font-sans" style={{ color: "var(--text-muted)" }}>
                    {label}
                  </label>
                  <input
                    type="text"
                    value={val}
                    onChange={(e) => setter(e.target.value)}
                    placeholder="00:00"
                    className="w-full h-7 px-2 rounded border text-xs font-mono text-center bg-white dark:bg-slate-900"
                    style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Section 2: Rest, Acclimatisation & Days Off Overrides */}
          <div className="p-2.5 rounded-lg border space-y-2" style={{ borderColor: "var(--border-default)", backgroundColor: "var(--bg-app)" }}>
            <div className="font-bold text-[11px]" style={{ color: "var(--text-primary)" }}>
              {lbl("تعديل يدوي للراحة والتأقلم (اتركه فارغاً للحساب التلقائي)", "Rest, Acclimatisation & Days Off Overrides (blank = auto)")}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              <div>
                <label className="text-[10px] block mb-0.5" style={{ color: "var(--text-muted)" }}>Acclimatisation</label>
                <input
                  type="text"
                  value={acclim}
                  onChange={(e) => setAcclim(e.target.value)}
                  placeholder="+02:00"
                  className="w-full h-7 px-2 rounded border text-xs font-mono text-center bg-white dark:bg-slate-900"
                  style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                />
              </div>
              <div>
                <label className="text-[10px] block mb-0.5" style={{ color: "var(--text-muted)" }}>Rest Bef (h)</label>
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  value={restBeforeH}
                  onChange={(e) => setRestBeforeH(e.target.value)}
                  placeholder="Auto"
                  className="w-full h-7 px-2 rounded border text-xs font-mono text-center bg-white dark:bg-slate-900"
                  style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                />
              </div>
              <div>
                <label className="text-[10px] block mb-0.5" style={{ color: "var(--text-muted)" }}>Rest Aft (h)</label>
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  value={restAfterH}
                  onChange={(e) => setRestAfterH(e.target.value)}
                  placeholder="Auto"
                  className="w-full h-7 px-2 rounded border text-xs font-mono text-center bg-white dark:bg-slate-900"
                  style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                />
              </div>
              <div>
                <label className="text-[10px] block mb-0.5" style={{ color: "var(--text-muted)" }}>Days Off 7d</label>
                <input
                  type="number"
                  min={0}
                  max={7}
                  value={daysOff7d}
                  onChange={(e) => setDaysOff7d(e.target.value)}
                  placeholder="Auto"
                  className="w-full h-7 px-2 rounded border text-xs font-mono text-center bg-white dark:bg-slate-900"
                  style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                />
              </div>
              <div>
                <label className="text-[10px] block mb-0.5" style={{ color: "var(--text-muted)" }}>Recovery (h)</label>
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  value={recoveryRestH}
                  onChange={(e) => setRecoveryRestH(e.target.value)}
                  placeholder="Auto"
                  className="w-full h-7 px-2 rounded border text-xs font-mono text-center bg-white dark:bg-slate-900"
                  style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                />
              </div>
            </div>
          </div>

          {/* Section 2B: Standby, Split Duty & Planned Extension */}
          <div className="p-2.5 rounded-lg border space-y-2" style={{ borderColor: "var(--border-default)", backgroundColor: "var(--bg-app)" }}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-bold text-[11px]" style={{ color: "var(--text-primary)" }}>
                {lbl("الاحتياط (Standby)، العمل المتقطع (Split Duty) والتمديد المخطط", "Standby, Split Duty & Planned Extension")}
              </div>
              <label className="flex items-center gap-1.5 text-[10.5px] font-semibold cursor-pointer" style={{ color: "var(--text-primary)" }}>
                <input
                  type="checkbox"
                  checked={acclimatised}
                  onChange={(e) => setAcclimatised(e.target.checked)}
                  className="w-3.5 h-3.5 accent-sky-600"
                />
                <span>{lbl("الطاقم متأقلم (Acclimatised)", "Acclimatised")}</span>
              </label>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 items-end">
              <div>
                <label className="text-[10px] block mb-0.5" style={{ color: "var(--text-muted)" }}>Standby Type</label>
                <select
                  value={standbyType}
                  onChange={(e) => setStandbyType(e.target.value)}
                  className="w-full h-7 px-1.5 rounded border text-xs font-bold bg-white dark:bg-slate-900"
                  style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                >
                  <option value="NONE">NONE</option>
                  <option value="AIRPORT">AIRPORT</option>
                  <option value="HOME">HOME</option>
                </select>
              </div>
              <div>
                <label className="text-[10px] block mb-0.5" style={{ color: "var(--text-muted)" }}>SBY (min)</label>
                <input
                  type="number"
                  min={0}
                  step="15"
                  value={standbyDurationMin}
                  onChange={(e) => setStandbyDurationMin(e.target.value)}
                  placeholder="0"
                  className="w-full h-7 px-2 rounded border text-xs font-mono text-center bg-white dark:bg-slate-900"
                  style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                />
              </div>
              <div>
                <label className="text-[10px] block mb-0.5" style={{ color: "var(--text-muted)" }}>Split Break (min)</label>
                <input
                  type="number"
                  min={0}
                  step="15"
                  value={splitBreakMin}
                  onChange={(e) => setSplitBreakMin(e.target.value)}
                  placeholder="0"
                  className="w-full h-7 px-2 rounded border text-xs font-mono text-center bg-white dark:bg-slate-900"
                  style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                />
              </div>
              <div>
                <label className="text-[10px] block mb-0.5" style={{ color: "var(--text-muted)" }}>Non-Credit (min)</label>
                <input
                  type="number"
                  min={0}
                  step="5"
                  value={splitNonCreditableMin}
                  onChange={(e) => setSplitNonCreditableMin(e.target.value)}
                  placeholder="0"
                  className="w-full h-7 px-2 rounded border text-xs font-mono text-center bg-white dark:bg-slate-900"
                  style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                />
              </div>
              <div>
                <label className="text-[10px] block mb-0.5" style={{ color: "var(--text-muted)" }}>Planned Ext (min)</label>
                <input
                  type="number"
                  min={0}
                  max={60}
                  step="15"
                  value={plannedExtensionMin}
                  onChange={(e) => setPlannedExtensionMin(e.target.value)}
                  placeholder="0"
                  className="w-full h-7 px-2 rounded border text-xs font-mono text-center bg-white dark:bg-slate-900"
                  style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                />
              </div>
              <label className="flex items-center gap-1.5 h-7 px-1.5 rounded border text-[10px] font-bold cursor-pointer bg-white dark:bg-slate-900" style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}>
                <input
                  type="checkbox"
                  checked={splitHasAccommodation}
                  onChange={(e) => setSplitHasAccommodation(e.target.checked)}
                  className="w-3.5 h-3.5 accent-sky-600"
                />
                <span>{lbl("سكن متوفر", "Accomm.")}</span>
              </label>
            </div>
          </div>

          {/* Section 3: Add Manual Duty / Block Log */}
          <div className="p-2.5 rounded-lg border space-y-2" style={{ borderColor: "var(--border-default)", backgroundColor: "var(--bg-app)" }}>
            <div className="font-bold text-[11px]" style={{ color: "var(--text-primary)" }}>
              {lbl("إضافة سجل خدمة/طيران يدوي (تدريب / خارج المنظومة)", "Add Manual Duty / Flight Log Entry")}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-1.5 items-end">
              <div className="sm:col-span-2">
                <label className="text-[10px] block mb-0.5" style={{ color: "var(--text-muted)" }}>{lbl("التاريخ", "Date")}</label>
                <input
                  type="date"
                  value={newLogDate}
                  onChange={(e) => setNewLogDate(e.target.value)}
                  className="w-full h-7 px-2 rounded border text-xs font-mono bg-white dark:bg-slate-900"
                  style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                />
              </div>
              <div>
                <label className="text-[10px] block mb-0.5" style={{ color: "var(--text-muted)" }}>Block</label>
                <input
                  type="text"
                  value={newLogBlock}
                  onChange={(e) => setNewLogBlock(e.target.value)}
                  placeholder="02:00"
                  className="w-full h-7 px-1.5 rounded border text-xs font-mono text-center bg-white dark:bg-slate-900"
                  style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                />
              </div>
              <div>
                <label className="text-[10px] block mb-0.5" style={{ color: "var(--text-muted)" }}>Duty</label>
                <input
                  type="text"
                  value={newLogDuty}
                  onChange={(e) => setNewLogDuty(e.target.value)}
                  placeholder="04:00"
                  className="w-full h-7 px-1.5 rounded border text-xs font-mono text-center bg-white dark:bg-slate-900"
                  style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                />
              </div>
              <div>
                <label className="text-[10px] block mb-0.5" style={{ color: "var(--text-muted)" }}>Sectors</label>
                <input
                  type="number"
                  min={0}
                  value={newLogSectors}
                  onChange={(e) => setNewLogSectors(e.target.value)}
                  className="w-full h-7 px-1.5 rounded border text-xs font-mono text-center bg-white dark:bg-slate-900"
                  style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                />
              </div>
              <button
                type="button"
                onClick={addManualLog}
                className="h-7 px-2.5 rounded bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> {lbl("إضافة", "Add")}
              </button>
            </div>
            <input
              type="text"
              value={newLogNote}
              onChange={(e) => setNewLogNote(e.target.value)}
              placeholder={lbl("ملاحظة السجل (مثال: Simulator / Positioning)...", "Log note (e.g. Simulator / Positioning)...")}
              className="w-full h-7 px-2 rounded border text-xs bg-white dark:bg-slate-900"
              style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
            />

            {manualLogs.length > 0 && (
              <div className="max-h-28 overflow-y-auto divide-y rounded border bg-white dark:bg-slate-900" style={{ borderColor: "var(--border-default)" }}>
                {manualLogs.map((log, i) => (
                  <div key={log.id || i} className="px-2 py-1 flex items-center justify-between gap-2 text-[11px] font-mono">
                    <div>
                      <span className="font-bold">{log.date}</span> · Blk:{fmtDuty(log.blockMin)} · Duty:{fmtDuty(log.dutyMin)} · Sec:{log.sectors}
                      {log.note ? <span className="font-sans text-slate-500"> ({log.note})</span> : ""}
                    </div>
                    <button
                      type="button"
                      onClick={() => setManualLogs((prev) => prev.filter((_, idx) => idx !== i))}
                      className="p-1 text-rose-500 hover:bg-rose-500/10 rounded cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <label className="text-[10.5px] font-bold block mb-1" style={{ color: "var(--text-muted)" }}>
              {lbl("ملاحظات عامة", "Notes")}
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={lbl("ملاحظات على سجل FTL...", "General FTL notes...")}
              className="w-full h-8 px-2 rounded border text-xs bg-transparent"
              style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
            />
          </div>
        </div>

        <div
          className="px-4 py-2.5 border-t flex items-center justify-end gap-2"
          style={{ borderColor: "var(--border-default)", backgroundColor: "var(--bg-app)" }}
        >
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3 rounded-lg border text-xs font-bold cursor-pointer"
            style={{ borderColor: "var(--border-default)", color: "var(--text-muted)" }}
          >
            {lbl("إلغاء", "Cancel")}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="h-8 px-4 rounded-lg text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            style={{ background: "var(--brand-gradient)" }}
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? lbl("جاري الحفظ...", "Saving...") : lbl("حفظ بيانات الطيار", "Save Pilot FTL")}</span>
          </button>
        </div>
      </form>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
 * MODAL: INTERACTIVE FDP CALCULATOR & EASA / FAA / CUSTOM COMPARATOR
 * Uses calculateMaxFdp / compareFdpAcrossProfiles directly
 * ═══════════════════════════════════════════════════════════ */
function AdvancedFdpCalculatorModal({ customConfig, onClose }) {
  const lbl = useBiText();
  const langMode = useLangMode();
  const isEn = langMode === "en";

  const [reportHHMM, setReportHHMM] = useState("08:00");
  const [sectors, setSectors] = useState(2);
  const [acclimatised, setAcclimatised] = useState(true);
  const [plannedExtMin, setPlannedExtMin] = useState(0);
  const [absMaxMin, setAbsMaxMin] = useState(
    Math.round(Number(customConfig?.absoluteMaxFdpHours || 16) * 60)
  );
  const [standbyType, setStandbyType] = useState("NONE");
  const [standbyDurMin, setStandbyDurMin] = useState(0);
  const [homeThresholdMin, setHomeThresholdMin] = useState(
    Number(customConfig?.homeStandbyThresholdMin || 360)
  );
  const [useSplitDuty, setUseSplitDuty] = useState(false);
  const [splitBreakMin, setSplitBreakMin] = useState(240);
  const [splitHasAccomm, setSplitHasAccomm] = useState(false);
  const [splitNonCreditMin, setSplitNonCreditMin] = useState(0);

  const reportTimeMinutes = useMemo(() => {
    const [hh, mm] = String(reportHHMM || "08:00").split(":").map(Number);
    return Math.max(0, Math.min(1439, (Number.isFinite(hh) ? hh : 8) * 60 + (Number.isFinite(mm) ? mm : 0)));
  }, [reportHHMM]);

  const comparison = useMemo(
    () =>
      compareFdpAcrossProfiles(
        {
          reportTimeMinutes,
          sectors: Math.max(1, Number(sectors) || 1),
          acclimatised,
          plannedExtensionMinutes: Math.max(0, Number(plannedExtMin) || 0),
          absoluteMaxFdpMinutes: Math.max(60, Number(absMaxMin) || 960),
          standby: {
            type: standbyType,
            durationMinutes: Math.max(0, Number(standbyDurMin) || 0),
            homeReductionThresholdMinutes: Math.max(0, Number(homeThresholdMin) || 360),
          },
          splitDuty: useSplitDuty
            ? {
                breakMinutes: Math.max(0, Number(splitBreakMin) || 0),
                hasAccommodation: splitHasAccomm,
                nonCreditableMinutes: Math.max(0, Number(splitNonCreditMin) || 0),
              }
            : undefined,
        },
        customConfig
      ),
    [
      reportTimeMinutes,
      sectors,
      acclimatised,
      plannedExtMin,
      absMaxMin,
      standbyType,
      standbyDurMin,
      homeThresholdMin,
      useSplitDuty,
      splitBreakMin,
      splitHasAccomm,
      splitNonCreditMin,
      customConfig,
    ]
  );

  const cards = [
    { id: "EASA", titleAr: "EASA (ORO.FTL)", titleEn: "EASA (ORO.FTL)", accent: "#0284c7" },
    { id: "FAA", titleAr: "FAA (Part 117)", titleEn: "FAA (Part 117)", accent: "#7c3aed" },
    { id: "CUSTOM", titleAr: "CUSTOM (OM-A)", titleEn: "CUSTOM (OM-A)", accent: "#059669" },
  ];

  return (
    <div
      className="fixed inset-0 z-[230] bg-black/70 backdrop-blur-xs flex items-center justify-center p-3"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)" }}
      >
        <div
          className="px-4 py-3 border-b flex items-center justify-between gap-2"
          style={{ borderColor: "var(--border-default)", backgroundColor: "var(--bg-app)" }}
        >
          <div className="flex items-center gap-2">
            <Calculator className="w-4 h-4 text-indigo-600" />
            <div>
              <h3 className="text-sm font-extrabold" style={{ color: "var(--text-primary)" }}>
                {lbl("حاسبة FDP المتقدمة والمقارنة الفورية (EASA / FAA / CUSTOM)", "Advanced FDP Calculator & Live Comparator")}
              </h3>
              <p className="text-[10.5px]" style={{ color: "var(--text-muted)" }}>
                {lbl("تشمل Standby (المطار/المنزل)، Split Duty، التمديد المخطط، والتأقلم", "Includes Standby (Airport/Home), Split Duty, Planned Extension & Acclimatisation")}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-lg border flex items-center justify-center cursor-pointer"
            style={{ borderColor: "var(--border-default)", color: "var(--text-muted)" }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-4 text-xs">
          {/* Inputs Panel */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2.5 p-3 rounded-xl border" style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}>
            <div>
              <label className="text-[10.5px] font-bold block mb-1" style={{ color: "var(--text-muted)" }}>
                {lbl("وقت الحضور المحلي (HH:MM)", "Report Time (Local)")}
              </label>
              <input
                type="time"
                value={reportHHMM}
                onChange={(e) => setReportHHMM(e.target.value)}
                className="w-full h-8 px-2 rounded border font-mono font-bold bg-white dark:bg-slate-900"
                style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
              />
            </div>

            <div>
              <label className="text-[10.5px] font-bold block mb-1" style={{ color: "var(--text-muted)" }}>
                {lbl("عدد القطاعات (Sectors)", "Sectors")}
              </label>
              <input
                type="number"
                min={1}
                max={12}
                value={sectors}
                onChange={(e) => setSectors(Number(e.target.value) || 1)}
                className="w-full h-8 px-2 rounded border font-mono font-bold bg-white dark:bg-slate-900"
                style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
              />
            </div>

            <div>
              <label className="text-[10.5px] font-bold block mb-1" style={{ color: "var(--text-muted)" }}>
                {lbl("تمديد مخطط (دقيقة)", "Planned Ext (min)")}
              </label>
              <input
                type="number"
                min={0}
                max={120}
                step="15"
                value={plannedExtMin}
                onChange={(e) => setPlannedExtMin(Number(e.target.value) || 0)}
                className="w-full h-8 px-2 rounded border font-mono font-bold bg-white dark:bg-slate-900"
                style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
              />
            </div>

            <div>
              <label className="text-[10.5px] font-bold block mb-1" style={{ color: "var(--text-muted)" }}>
                {lbl("السقف الأقصى المطلق (دقيقة)", "Absolute Max Cap (min)")}
              </label>
              <input
                type="number"
                min={480}
                max={1200}
                step="30"
                value={absMaxMin}
                onChange={(e) => setAbsMaxMin(Number(e.target.value) || 960)}
                className="w-full h-8 px-2 rounded border font-mono font-bold bg-white dark:bg-slate-900"
                style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
              />
            </div>

            <div>
              <label className="text-[10.5px] font-bold block mb-1" style={{ color: "var(--text-muted)" }}>
                {lbl("نوع الانتظار (Standby)", "Standby Type")}
              </label>
              <select
                value={standbyType}
                onChange={(e) => setStandbyType(e.target.value)}
                className="w-full h-8 px-2 rounded border font-bold bg-white dark:bg-slate-900"
                style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
              >
                <option value="NONE">NONE ({lbl("بدون", "None")})</option>
                <option value="AIRPORT">AIRPORT ({lbl("المطار", "Airport")})</option>
                <option value="HOME">HOME ({lbl("المنزل", "Home")})</option>
              </select>
            </div>

            <div>
              <label className="text-[10.5px] font-bold block mb-1" style={{ color: "var(--text-muted)" }}>
                {lbl("مدة Standby (دقيقة)", "Standby Duration (min)")}
              </label>
              <input
                type="number"
                min={0}
                step="15"
                disabled={standbyType === "NONE"}
                value={standbyDurMin}
                onChange={(e) => setStandbyDurMin(Number(e.target.value) || 0)}
                className="w-full h-8 px-2 rounded border font-mono font-bold bg-white dark:bg-slate-900 disabled:opacity-50"
                style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
              />
            </div>

            <div>
              <label className="text-[10.5px] font-bold block mb-1" style={{ color: "var(--text-muted)" }}>
                {lbl("عتبة تخفيض Home SBY (د)", "Home SBY Threshold (min)")}
              </label>
              <input
                type="number"
                min={60}
                step="30"
                disabled={standbyType !== "HOME"}
                value={homeThresholdMin}
                onChange={(e) => setHomeThresholdMin(Number(e.target.value) || 360)}
                className="w-full h-8 px-2 rounded border font-mono font-bold bg-white dark:bg-slate-900 disabled:opacity-50"
                style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
              />
            </div>

            <div className="flex flex-col justify-end gap-1.5">
              <label className="flex items-center gap-2 font-bold cursor-pointer" style={{ color: "var(--text-primary)" }}>
                <input
                  type="checkbox"
                  checked={acclimatised}
                  onChange={(e) => setAcclimatised(e.target.checked)}
                  className="w-4 h-4 accent-sky-600"
                />
                <span>{lbl("الطاقم متأقلم (Acclimatised)", "Acclimatised")}</span>
              </label>
              <label className="flex items-center gap-2 font-bold cursor-pointer" style={{ color: "var(--text-primary)" }}>
                <input
                  type="checkbox"
                  checked={useSplitDuty}
                  onChange={(e) => setUseSplitDuty(e.target.checked)}
                  className="w-4 h-4 accent-indigo-600"
                />
                <span>{lbl("تفعيل Split Duty", "Enable Split Duty")}</span>
              </label>
            </div>

            {useSplitDuty && (
              <>
                <div>
                  <label className="text-[10.5px] font-bold block mb-1" style={{ color: "var(--text-muted)" }}>
                    {lbl("مدة التوقف (دقيقة)", "Break Duration (min)")}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="15"
                    value={splitBreakMin}
                    onChange={(e) => setSplitBreakMin(Number(e.target.value) || 0)}
                    className="w-full h-8 px-2 rounded border font-mono font-bold bg-white dark:bg-slate-900"
                    style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                  />
                </div>
                <div>
                  <label className="text-[10.5px] font-bold block mb-1" style={{ color: "var(--text-muted)" }}>
                    {lbl("دقائق غير محتسبة", "Non-Creditable (min)")}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="15"
                    value={splitNonCreditMin}
                    onChange={(e) => setSplitNonCreditMin(Number(e.target.value) || 0)}
                    className="w-full h-8 px-2 rounded border font-mono font-bold bg-white dark:bg-slate-900"
                    style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                  />
                </div>
                <div className="sm:col-span-2 flex items-end pb-1.5">
                  <label className="flex items-center gap-2 font-bold cursor-pointer" style={{ color: "var(--text-primary)" }}>
                    <input
                      type="checkbox"
                      checked={splitHasAccomm}
                      onChange={(e) => setSplitHasAccomm(e.target.checked)}
                      className="w-4 h-4 accent-emerald-600"
                    />
                    <span>{lbl("تم توفير سكن / إقامة مناسبة (Accommodation)", "Suitable Accommodation Provided")}</span>
                  </label>
                </div>
              </>
            )}
          </div>

          {/* Live Comparison Cards */}
          <div className="grid md:grid-cols-3 gap-3">
            {cards.map((c) => {
              const res = comparison[c.id];
              const warns = isEn ? res.warningsEn : res.warnings;
              return (
                <div
                  key={c.id}
                  className="rounded-xl border overflow-hidden flex flex-col"
                  style={{
                    borderColor: "var(--border-default)",
                    borderTopWidth: 4,
                    borderTopColor: c.accent,
                    backgroundColor: "var(--bg-app)",
                  }}
                >
                  <div className="p-3 border-b flex items-center justify-between" style={{ borderColor: "var(--border-default)" }}>
                    <span className="font-extrabold text-xs" style={{ color: c.accent }}>
                      {lbl(c.titleAr, c.titleEn)}
                    </span>
                    <Sliders className="w-3.5 h-3.5 opacity-60" />
                  </div>
                  <div className="p-3 space-y-2 flex-1">
                    <div className="text-center py-2 rounded-lg border bg-white dark:bg-slate-900" style={{ borderColor: "var(--border-default)" }}>
                      <div className="text-[10px] font-bold" style={{ color: "var(--text-muted)" }}>
                        {lbl("أقصى FDP فعلي", "Effective Max FDP")}
                      </div>
                      <div className="text-2xl font-black font-mono tabular-nums" style={{ color: c.accent }}>
                        {formatMinutesAsHHMM(res.effectiveMaxFdpMinutes)}
                      </div>
                      <div className="text-[10px] font-mono" style={{ color: "var(--text-muted)" }}>
                        ({res.effectiveMaxFdpMinutes} min)
                      </div>
                    </div>

                    <div className="space-y-1 font-mono text-[11px] tabular-nums">
                      <div className="flex justify-between">
                        <span style={{ color: "var(--text-muted)" }}>Base Max FDP:</span>
                        <span className="font-bold">{formatMinutesAsHHMM(res.baseMaxFdpMinutes)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span style={{ color: "var(--text-muted)" }}>Standby Adj:</span>
                        <span className={res.standbyAdjustmentMinutes < 0 ? "font-bold text-rose-600" : "font-bold"}>
                          {res.standbyAdjustmentMinutes} min
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span style={{ color: "var(--text-muted)" }}>Split Duty Ext:</span>
                        <span className={res.splitDutyExtensionMinutes > 0 ? "font-bold text-emerald-600" : "font-bold"}>
                          +{res.splitDutyExtensionMinutes} min
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span style={{ color: "var(--text-muted)" }}>Planned Ext:</span>
                        <span className={res.plannedExtensionMinutes > 0 ? "font-bold text-indigo-600" : "font-bold"}>
                          +{res.plannedExtensionMinutes} min
                        </span>
                      </div>
                      <div className="flex justify-between pt-1 border-t" style={{ borderColor: "var(--border-default)" }}>
                        <span style={{ color: "var(--text-muted)" }}>FDP Start Ref:</span>
                        <span className="font-bold">
                          {formatMinutesAsHHMM(((res.fdpStartOffsetMinutes % 1440) + 1440) % 1440)}
                        </span>
                      </div>
                    </div>

                    {warns.length > 0 && (
                      <div className="rounded-lg border border-amber-400/60 bg-amber-50 dark:bg-amber-950/40 p-2 space-y-1 text-[10px] text-amber-800 dark:text-amber-300 font-semibold">
                        {warns.map((w, i) => (
                          <div key={i} className="flex items-start gap-1">
                            <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
                            <span>{w}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

export default FTLModule;
