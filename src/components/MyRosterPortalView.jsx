/* ═══════════════════════════════════════════════════════════
 * MY ROSTER PORTAL VIEW — Crew & User Personal Roster Hub
 * عرض جدول الروستر الشخصي ومعلومات الواجبات والمناوبات والراحات في بوابة الطاقم
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useMemo, useEffect, useCallback } from "react";
import {
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  Plane,
  Info,
  Users,
  Building2,
} from "lucide-react";
import {
  ROSTER_TYPES,
  DAYS_EN,
  DAYS_AR,
  MONTHS_EN,
  MONTHS_AR,
  calcEasaStandby,
  timeToMinutes,
} from "../config/constants";
import { rosterAPI, standbyAPI, readSheetCache, writeSheetCache } from "../api";
import { safeArray, todayISO } from "../utils/helpers";
import { useBiText, useLangMode } from "../contexts";

const shiftIso = (iso, days) => {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

const getWeekDates = (dateStr) => {
  const d = new Date(dateStr + "T00:00:00Z");
  const start = new Date(d);
  start.setUTCDate(start.getUTCDate() - d.getUTCDay());
  const out = [];
  for (let i = 0; i < 7; i += 1) {
    const x = new Date(start);
    x.setUTCDate(x.getUTCDate() + i);
    out.push(x.toISOString().slice(0, 10));
  }
  return out;
};

const getMonthDates = (dateStr) => {
  const d = new Date(dateStr + "T00:00:00Z");
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth();
  const firstDay = new Date(Date.UTC(y, m, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const out = [];
  for (let i = 0; i < firstDay; i += 1) out.push(null);
  for (let i = 1; i <= daysInMonth; i += 1) {
    out.push(
      `${y}-${String(m + 1).padStart(2, "0")}-${String(i).padStart(2, "0")}`
    );
  }
  return out;
};

const calcShiftMin = (startTime, endTime) => {
  if (!startTime || !endTime) return 0;
  const s = timeToMinutes(startTime);
  const e = timeToMinutes(endTime);
  if (e > s) return e - s;
  if (e < s) return 24 * 60 - s + e;
  return 0;
};

const resolveCrewDepartment = (member) => {
  if (!member) return "other";
  const explicit = String(member.department || member.dept || member.group || member.section || "").trim();
  if (explicit) return explicit;
  const r = String(member.role || member.position || "").toLowerCase();
  if (/capt|cpt|fo|first\s*officer|pilot|flight\s*deck|cockpit|sfo|tre|tri/.test(r)) {
    return "FLIGHT_DECK";
  }
  if (/cabin|cc|purser|fa|flight\s*attendant|hostess|steward/.test(r)) {
    return "CABIN_CREW";
  }
  if (/dispatch|ops|operation|occ|planner|schedule/.test(r)) {
    return "OPERATIONS";
  }
  if (/camo|maint|eng|tech|mech|crs/.test(r)) {
    return "MAINTENANCE";
  }
  if (/ground|handling|ramp|station|agent/.test(r)) {
    return "GROUND_SERVICES";
  }
  if (/admin|manager|director|gm|ceo|exec|management/.test(r)) {
    return "MANAGEMENT";
  }
  return "OTHER";
};

export function MyRosterPortalView({
  roster = [],
  setRoster,
  standby = [],
  leave = [],
  flights = [],
  crew = [],
  myCrewData = {},
  targetUser = {},
  canViewAllRoster = false,
  THEME,
}) {
  const lbl = useBiText();
  const langMode = useLangMode();
  // Default ALWAYS starts on personal roster ("mine"); managers with permission can switch to "all"
  const [scope, setScope] = useState("mine");
  const [selectedDept, setSelectedDept] = useState("ALL");
  const [selectedCrewId, setSelectedCrewId] = useState("");
  const [viewMode, setViewMode] = useState("month"); // "week" | "month"
  const [currentDate, setCurrentDate] = useState(() => todayISO());
  const [selectedDay, setSelectedDay] = useState(() => todayISO());
  const [typeFilter, setTypeFilter] = useState("ALL");

  // Local-first cache hydration so My Roster works immediately offline
  const [localRoster, setLocalRoster] = useState(() => {
    const incoming = safeArray(roster);
    return incoming.length > 0 ? incoming : safeArray(readSheetCache("Roster", []));
  });
  const [localStandby, setLocalStandby] = useState(() => {
    const incoming = safeArray(standby);
    return incoming.length > 0 ? incoming : safeArray(readSheetCache("Standby", []));
  });

  useEffect(() => {
    const incoming = safeArray(roster);
    if (incoming.length > 0) {
      setLocalRoster(incoming);
      try {
        writeSheetCache("Roster", incoming);
      } catch {}
    }
  }, [roster]);

  useEffect(() => {
    const incoming = safeArray(standby);
    if (incoming.length > 0) {
      setLocalStandby(incoming);
      try {
        writeSheetCache("Standby", incoming);
      } catch {}
    }
  }, [standby]);

  const effectiveRoster = safeArray(roster).length > 0 ? roster : localRoster;
  const effectiveStandby = safeArray(standby).length > 0 ? standby : localStandby;

  // Match roster/standby/leave entries strictly for the logged-in user/crew member
  const matchesTargetUser = useCallback(
    (entryCrewId, entryCrewName) => {
      const eId = String(entryCrewId || "").trim();
      const eName = String(entryCrewName || "").trim().toLowerCase();
      const candidateIds = new Set(
        [myCrewData?.id, targetUser?.crewId, targetUser?.id]
          .filter(Boolean)
          .map((x) => String(x).trim())
      );
      if (eId && candidateIds.has(eId)) return true;
      const candidateNames = new Set(
        [myCrewData?.fullName, targetUser?.fullName, targetUser?.username]
          .filter(Boolean)
          .map((x) => String(x).trim().toLowerCase())
      );
      if (eName && candidateNames.has(eName)) return true;
      return false;
    },
    [myCrewData?.id, myCrewData?.fullName, targetUser?.crewId, targetUser?.id, targetUser?.fullName, targetUser?.username]
  );

  // Silent automatic local + cloud background sync (no manual button needed)
  const autoSyncRoster = useCallback(async () => {
    if (typeof navigator !== "undefined" && navigator.onLine === false) return;
    try {
      const [freshRoster, freshStandby] = await Promise.all([
        rosterAPI.list().catch(() => null),
        standbyAPI.list().catch(() => null),
      ]);
      if (Array.isArray(freshRoster)) {
        setLocalRoster(freshRoster);
        try {
          writeSheetCache("Roster", freshRoster);
        } catch {}
        if (typeof setRoster === "function") setRoster(freshRoster);
      }
      if (Array.isArray(freshStandby)) {
        setLocalStandby(freshStandby);
        try {
          writeSheetCache("Standby", freshStandby);
        } catch {}
      }
    } catch {
      // Silent fallback to local cached roster
    }
  }, [setRoster]);

  useEffect(() => {
    autoSyncRoster();
    const interval = window.setInterval(autoSyncRoster, 2 * 60 * 1000);
    const onOnline = () => autoSyncRoster();
    const onVisible = () => {
      if (document.visibilityState === "visible") autoSyncRoster();
    };
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [autoSyncRoster]);

  const dates = useMemo(
    () =>
      viewMode === "week"
        ? getWeekDates(currentDate)
        : getMonthDates(currentDate),
    [viewMode, currentDate]
  );

  const validDates = useMemo(() => dates.filter(Boolean), [dates]);

  const shiftPeriod = (delta) => {
    const d = new Date(currentDate + "T00:00:00Z");
    if (viewMode === "week") d.setUTCDate(d.getUTCDate() + delta * 7);
    else d.setUTCMonth(d.getUTCMonth() + delta);
    setCurrentDate(d.toISOString().slice(0, 10));
  };

  const monthTitle = useMemo(() => {
    const d = new Date(currentDate + "T00:00:00Z");
    const mIdx = d.getUTCMonth();
    return `${lbl(MONTHS_AR[mIdx], MONTHS_EN[mIdx])} ${d.getUTCFullYear()}`;
  }, [currentDate, lbl]);

  const activeScope = canViewAllRoster ? scope : "mine";

  const formatDeptLabel = useCallback(
    (code) => {
      switch (code) {
        case "FLIGHT_DECK":
          return lbl("طاقم القيادة (Pilots)", "Flight Deck");
        case "CABIN_CREW":
          return lbl("طاقم الضيافة (Cabin)", "Cabin Crew");
        case "OPERATIONS":
          return lbl("العمليات والترحيل (OPS)", "Operations / Dispatch");
        case "MAINTENANCE":
          return lbl("الصيانة والصلاحية (CAMO)", "Maintenance & CAMO");
        case "GROUND_SERVICES":
          return lbl("الخدمات الأرضية", "Ground Services");
        case "MANAGEMENT":
          return lbl("الإدارة", "Management");
        case "OTHER":
          return lbl("أقسام أخرى", "Other");
        default:
          return code;
      }
    },
    [lbl]
  );

  const crewById = useMemo(() => {
    const map = new Map();
    safeArray(crew).forEach((c) => {
      if (c?.id) map.set(String(c.id), c);
    });
    return map;
  }, [crew]);

  const crewByName = useMemo(() => {
    const map = new Map();
    safeArray(crew).forEach((c) => {
      const n = String(c?.fullName || "").trim().toLowerCase();
      if (n) map.set(n, c);
    });
    return map;
  }, [crew]);

  const availableDepartments = useMemo(() => {
    const set = new Set();
    safeArray(crew).forEach((c) => {
      if (c?.status === "inactive") return;
      set.add(resolveCrewDepartment(c));
    });
    const order = [
      "FLIGHT_DECK",
      "CABIN_CREW",
      "OPERATIONS",
      "MAINTENANCE",
      "GROUND_SERVICES",
      "MANAGEMENT",
    ];
    return [...set].sort((a, b) => {
      const ia = order.indexOf(a);
      const ib = order.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return String(a).localeCompare(String(b));
    });
  }, [crew]);

  const filteredCrewOptions = useMemo(() => {
    return safeArray(crew).filter((c) => {
      if (c?.status === "inactive") return false;
      if (selectedDept !== "ALL" && resolveCrewDepartment(c) !== selectedDept) {
        return false;
      }
      return true;
    });
  }, [crew, selectedDept]);

  // Reset selected crew when department changes if no longer inside that dept
  useEffect(() => {
    if (
      selectedCrewId &&
      !filteredCrewOptions.some((c) => String(c.id) === String(selectedCrewId))
    ) {
      setSelectedCrewId("");
    }
  }, [selectedDept, filteredCrewOptions, selectedCrewId]);

  const getEntryDepartment = useCallback(
    (cid, cname) => {
      const byId = cid ? crewById.get(String(cid)) : null;
      if (byId) return resolveCrewDepartment(byId);
      const byN = cname ? crewByName.get(String(cname).trim().toLowerCase()) : null;
      if (byN) return resolveCrewDepartment(byN);
      return "OTHER";
    },
    [crewById, crewByName]
  );

  // Build unified day entries (My Roster by default, or All Departments for authorized managers)
  const dayDataMap = useMemo(() => {
    const map = new Map();

    const belongsToScope = (cid, cname) => {
      if (activeScope === "mine") return matchesTargetUser(cid, cname);
      if (selectedCrewId && String(cid || "") !== String(selectedCrewId)) {
        return false;
      }
      if (selectedDept !== "ALL" && getEntryDepartment(cid, cname) !== selectedDept) {
        return false;
      }
      return true;
    };

    const ensureBucket = (d) => {
      if (!map.has(d)) {
        map.set(d, {
          date: d,
          rosterEntries: [],
          flights: [],
          standbys: [],
          leaves: [],
        });
      }
      return map.get(d);
    };

    safeArray(effectiveRoster).forEach((r) => {
      if (!r?.date) return;
      if (!belongsToScope(r.crewId, r.crewName)) return;
      ensureBucket(r.date).rosterEntries.push(r);
    });

    safeArray(effectiveStandby).forEach((s) => {
      if (!s?.date) return;
      if (!belongsToScope(s.crewId, s.crewName)) return;
      ensureBucket(s.date).standbys.push(s);
    });

    safeArray(leave).forEach((lv) => {
      const status = String(lv?.status || "approved").toLowerCase();
      if (status === "rejected" || status === "cancelled") return;
      if (!belongsToScope(lv.crewId, lv.crewName)) return;
      const start = String(lv.startDate || lv.fromDate || "").slice(0, 10);
      const end = String(lv.endDate || lv.toDate || start).slice(0, 10);
      if (!start) return;
      validDates.forEach((d) => {
        if (d >= start && d <= end) {
          ensureBucket(d).leaves.push(lv);
        }
      });
    });

    safeArray(flights).forEach((f) => {
      const std = f?.actual?.std || f?.std;
      if (!std) return;
      const d = String(std).slice(0, 10);
      const slots = safeArray(f.crewSlots);
      const matched =
        activeScope === "mine"
          ? slots.some((sl) => matchesTargetUser(sl.crewId, sl.crewName))
          : selectedCrewId || selectedDept !== "ALL"
          ? slots.some((sl) => belongsToScope(sl.crewId, sl.crewName))
          : true;
      if (matched) {
        ensureBucket(d).flights.push(f);
      }
    });

    return map;
  }, [
    effectiveRoster,
    effectiveStandby,
    leave,
    flights,
    validDates,
    activeScope,
    selectedDept,
    selectedCrewId,
    matchesTargetUser,
    getEntryDepartment,
  ]);

  // Helper to resolve primary display item for a date
  const resolvePrimaryDutyForDate = (dateIso) => {
    const bucket = dayDataMap.get(dateIso);
    if (!bucket) return null;
    if (bucket.rosterEntries.length > 0) {
      const r = bucket.rosterEntries[0];
      return {
        type: r.type || "FLIGHT",
        startTime: r.startTime || "",
        endTime: r.endTime || "",
        notes: r.notes || "",
        crewName: r.crewName || "",
        count: bucket.rosterEntries.length,
        source: "roster",
      };
    }
    if (bucket.leaves.length > 0) {
      const lv = bucket.leaves[0];
      return {
        type: "LEAVE",
        startTime: "",
        endTime: "",
        notes: lv.type || lv.reason || lbl("إجازة", "Leave"),
        crewName: lv.crewName || "",
        count: bucket.leaves.length,
        source: "leave",
      };
    }
    if (bucket.standbys.length > 0) {
      const sb = bucket.standbys[0];
      return {
        type: "STANDBY",
        startTime: sb.startTime || "",
        endTime: sb.endTime || "",
        notes: sb.type || lbl("احتياطي", "Standby"),
        crewName: sb.crewName || "",
        count: bucket.standbys.length,
        source: "standby",
      };
    }
    if (bucket.flights.length > 0) {
      const f = bucket.flights[0];
      return {
        type: "FLIGHT",
        startTime: String(f.actual?.std || f.std || "").slice(11, 16),
        endTime: String(f.actual?.sta || f.sta || "").slice(11, 16),
        notes: `${f.flightNo || ""} ${f.dep || ""}→${f.arr || ""}`,
        crewName: "",
        count: bucket.flights.length,
        source: "flights",
      };
    }
    return null;
  };

  // Period KPI Summary
  const periodStats = useMemo(() => {
    const acc = {
      FLIGHT: 0,
      STANDBY: 0,
      OFF: 0,
      LEAVE: 0,
      TRAINING: 0,
      SICK: 0,
      dutyMinutes: 0,
    };
    validDates.forEach((d) => {
      const bucket = dayDataMap.get(d);
      if (!bucket) return;
      if (bucket.rosterEntries.length > 0) {
        bucket.rosterEntries.forEach((r) => {
          if (acc[r.type] !== undefined) acc[r.type] += 1;
          if (r.type === "FLIGHT" || r.type === "TRAINING") {
            acc.dutyMinutes += calcShiftMin(r.startTime, r.endTime);
          } else if (r.type === "STANDBY") {
            acc.dutyMinutes += calcEasaStandby(
              calcShiftMin(r.startTime, r.endTime) || 480
            ).countMin;
          }
        });
      } else {
        const primary = resolvePrimaryDutyForDate(d);
        if (primary && acc[primary.type] !== undefined) {
          acc[primary.type] += 1;
          if (primary.type === "FLIGHT") {
            acc.dutyMinutes += calcShiftMin(primary.startTime, primary.endTime);
          } else if (primary.type === "STANDBY") {
            acc.dutyMinutes += calcEasaStandby(
              calcShiftMin(primary.startTime, primary.endTime) || 480
            ).countMin;
          }
        }
      }
    });
    return acc;
  }, [validDates, dayDataMap]);

  const today = todayISO();
  const todayDuty = resolvePrimaryDutyForDate(today);
  const nextDuty = useMemo(() => {
    for (let i = 1; i <= 14; i += 1) {
      const d = shiftIso(today, i);
      const p = resolvePrimaryDutyForDate(d);
      if (p && (p.type === "FLIGHT" || p.type === "STANDBY" || p.type === "TRAINING")) {
        return { date: d, ...p };
      }
    }
    return null;
  }, [today, dayDataMap]);

  const selectedBucket = dayDataMap.get(selectedDay) || {
    date: selectedDay,
    rosterEntries: [],
    flights: [],
    standbys: [],
    leaves: [],
  };

  const todayMeta = todayDuty ? ROSTER_TYPES[todayDuty.type] : null;
  const dayLabels = useMemo(
    () =>
      DAYS_AR.map((ar, i) =>
        langMode === "ar" ? ar : langMode === "en" ? DAYS_EN[i] : `${ar} / ${DAYS_EN[i]}`
      ),
    [langMode]
  );

  return (
    <div className="space-y-3">
      {/* Top Hero Card: User Roster Info & Today Duty */}
      <div
        className="rounded-2xl border p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
        style={{
          backgroundColor: THEME.card,
          borderColor: THEME.borderLight,
        }}
      >
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div
            className="w-11 h-11 rounded-xl flex items-center justify-center text-white shrink-0 shadow-xs"
            style={{ background: THEME.gradient }}
          >
            <CalendarDays className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm sm:text-base font-bold truncate" style={{ color: THEME.text }}>
                {myCrewData?.fullName || targetUser?.fullName || lbl("المستخدم", "User")}
              </h3>
              <span className="text-[11px] font-mono" style={{ color: THEME.textMuted }}>
                {myCrewData?.empNo ? `#${myCrewData.empNo} · ` : ""}
                {myCrewData?.role || targetUser?.role || lbl("عضو بوابة", "Portal User")}
              </span>
            </div>

            <div className="text-xs mt-1 flex flex-wrap items-center gap-2" style={{ color: THEME.textMuted }}>
              <span>{lbl("واجب اليوم:", "Today's Duty:")}</span>
              {todayDuty ? (
                <span className={`px-2 py-0.5 rounded-md border text-[11px] font-bold ${todayMeta?.color || ""}`}>
                  {todayMeta?.icon} {lbl(todayMeta?.label_ar, todayMeta?.label_en)}
                  {todayDuty.startTime && todayDuty.endTime
                    ? ` · ${todayDuty.startTime}–${todayDuty.endTime} UTC`
                    : ""}
                </span>
              ) : (
                <span className="font-semibold" style={{ color: THEME.text }}>
                  {lbl("لا يوجد واجب مجدول اليوم", "No scheduled duty today")}
                </span>
              )}
              {nextDuty && (
                <span className="text-[11px] font-mono">
                  · {lbl("القادم:", "Next:")} {nextDuty.date} ({nextDuty.type})
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canViewAllRoster ? (
            <div
              className="flex rounded-lg overflow-hidden border"
              style={{ borderColor: THEME.borderLight }}
            >
              <button
                type="button"
                onClick={() => setScope("mine")}
                className="px-2.5 py-1.5 text-xs font-bold transition cursor-pointer whitespace-nowrap"
                style={
                  activeScope === "mine"
                    ? { background: THEME.gradient, color: "#fff" }
                    : { backgroundColor: THEME.surfaceSubtle, color: THEME.textMuted }
                }
              >
                {lbl("روستري فقط", "My Roster")}
              </button>
              <button
                type="button"
                onClick={() => setScope("all")}
                className="px-2.5 py-1.5 text-xs font-bold transition cursor-pointer whitespace-nowrap flex items-center gap-1"
                style={
                  activeScope === "all"
                    ? { background: THEME.gradient, color: "#fff" }
                    : { backgroundColor: THEME.surfaceSubtle, color: THEME.textMuted }
                }
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>{lbl("جميع الأقسام", "All Departments")}</span>
              </button>
            </div>
          ) : (
            <span className="text-[11px] font-bold" style={{ color: THEME.textMuted }}>
              {lbl("ماي روستر (مزامنة تلقائية محلية)", "My Roster · Auto Local Sync")}
            </span>
          )}

          {canViewAllRoster && activeScope === "all" && (
            <>
              <select
                value={selectedDept}
                onChange={(e) => setSelectedDept(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border text-xs outline-none max-w-[180px]"
                style={{
                  backgroundColor: THEME.surfaceSubtle,
                  borderColor: THEME.borderLight,
                  color: THEME.text,
                }}
              >
                <option value="ALL">{lbl("كل الأقسام", "All Departments")}</option>
                {availableDepartments.map((code) => (
                  <option key={code} value={code}>
                    {formatDeptLabel(code)}
                  </option>
                ))}
              </select>

              {filteredCrewOptions.length > 0 && (
                <select
                  value={selectedCrewId}
                  onChange={(e) => setSelectedCrewId(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border text-xs outline-none max-w-[180px]"
                  style={{
                    backgroundColor: THEME.surfaceSubtle,
                    borderColor: THEME.borderLight,
                    color: THEME.text,
                  }}
                >
                  <option value="">{lbl("كل الموظفين والطاقم", "All Staff & Crew")}</option>
                  {filteredCrewOptions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName}
                    </option>
                  ))}
                </select>
              )}
            </>
          )}
        </div>
      </div>

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {[
          {
            label: lbl("أيام الطيران", "Flight Days"),
            val: periodStats.FLIGHT,
            accent: "text-sky-600 dark:text-sky-400",
          },
          {
            label: lbl("مناوبات الاحتياطي", "Standby Shifts"),
            val: periodStats.STANDBY,
            accent: "text-indigo-600 dark:text-indigo-400",
          },
          {
            label: lbl("أيام الراحة (OFF)", "Days Off"),
            val: periodStats.OFF,
            accent: "text-emerald-600 dark:text-emerald-400",
          },
          {
            label: lbl("إجازات وتدريب", "Leave & Training"),
            val: periodStats.LEAVE + periodStats.TRAINING + periodStats.SICK,
            accent: "text-amber-600 dark:text-amber-400",
          },
          {
            label: lbl("ساعات الخدمة المقدرة", "Est. Duty Hours"),
            val: `${Math.round((periodStats.dutyMinutes / 60) * 10) / 10}h`,
            accent: "text-slate-700 dark:text-slate-200",
          },
        ].map((k, idx) => (
          <div
            key={idx}
            className="rounded-xl border p-2.5"
            style={{
              backgroundColor: THEME.card,
              borderColor: THEME.borderLight,
            }}
          >
            <div className="text-[11px] font-bold truncate" style={{ color: THEME.textMuted }}>
              {k.label}
            </div>
            <div className={`text-xl font-bold font-mono tabular-nums mt-0.5 ${k.accent}`}>
              {k.val}
            </div>
          </div>
        ))}
      </div>

      {/* Navigation & Filter Toolbar */}
      <div
        className="rounded-xl border p-2.5 flex flex-wrap items-center justify-between gap-2"
        style={{
          backgroundColor: THEME.card,
          borderColor: THEME.borderLight,
        }}
      >
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => shiftPeriod(-1)}
            className="p-1.5 rounded-lg border transition hover:opacity-80"
            style={{
              backgroundColor: THEME.surfaceSubtle,
              borderColor: THEME.borderLight,
              color: THEME.text,
            }}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              const tISO = todayISO();
              setCurrentDate(tISO);
              setSelectedDay(tISO);
            }}
            className="px-3 py-1.5 rounded-lg text-xs font-bold"
            style={{
              backgroundColor: "rgba(2, 132, 199, 0.14)",
              color: "#0284c7",
            }}
          >
            {lbl("اليوم", "Today")}
          </button>
          <button
            type="button"
            onClick={() => shiftPeriod(1)}
            className="p-1.5 rounded-lg border transition hover:opacity-80"
            style={{
              backgroundColor: THEME.surfaceSubtle,
              borderColor: THEME.borderLight,
              color: THEME.text,
            }}
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <span className="text-xs sm:text-sm font-bold mx-2 font-mono" style={{ color: THEME.text }}>
            {viewMode === "week"
              ? `${validDates[0] || ""} – ${validDates[validDates.length - 1] || ""}`
              : monthTitle}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border text-xs outline-none"
            style={{
              backgroundColor: THEME.surfaceSubtle,
              borderColor: THEME.borderLight,
              color: THEME.text,
            }}
          >
            <option value="ALL">{lbl("كل أنواع الواجبات", "All Duty Types")}</option>
            {Object.entries(ROSTER_TYPES).map(([k, v]) => (
              <option key={k} value={k}>
                {v.icon} {lbl(v.label_ar, v.label_en)}
              </option>
            ))}
          </select>

          <div
            className="flex rounded-lg overflow-hidden border"
            style={{ borderColor: THEME.borderLight }}
          >
            <button
              type="button"
              onClick={() => setViewMode("week")}
              className="px-3 py-1.5 text-xs font-bold transition"
              style={
                viewMode === "week"
                  ? { background: THEME.gradient, color: "#fff" }
                  : { backgroundColor: THEME.surfaceSubtle, color: THEME.textMuted }
              }
            >
              {lbl("أسبوعي", "Week")}
            </button>
            <button
              type="button"
              onClick={() => setViewMode("month")}
              className="px-3 py-1.5 text-xs font-bold transition"
              style={
                viewMode === "month"
                  ? { background: THEME.gradient, color: "#fff" }
                  : { backgroundColor: THEME.surfaceSubtle, color: THEME.textMuted }
              }
            >
              {lbl("شهري", "Month")}
            </button>
          </div>
        </div>
      </div>

      {/* Calendar Grid + Day Detail Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <div
          className="lg:col-span-2 rounded-2xl border p-3"
          style={{
            backgroundColor: THEME.card,
            borderColor: THEME.borderLight,
          }}
        >
          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-1.5 mb-2">
            {dayLabels.map((lbl, idx) => (
              <div
                key={idx}
                className="text-center text-[11px] font-bold py-1"
                style={{ color: THEME.textMuted }}
              >
                {lbl}
              </div>
            ))}
          </div>

          {/* Calendar Cells */}
          <div className="grid grid-cols-7 gap-1.5">
            {dates.map((d, idx) => {
              if (!d) {
                return (
                  <div
                    key={`empty-${idx}`}
                    className="min-h-[68px] sm:min-h-[84px] rounded-xl opacity-30"
                    style={{ backgroundColor: THEME.surfaceSubtle }}
                  />
                );
              }
              const duty = resolvePrimaryDutyForDate(d);
              const showDuty =
                duty && (typeFilter === "ALL" || duty.type === typeFilter);
              const meta = showDuty ? ROSTER_TYPES[duty.type] : null;
              const isToday = d === today;
              const isSelected = d === selectedDay;

              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => setSelectedDay(d)}
                  className="min-h-[68px] sm:min-h-[84px] rounded-xl border p-1.5 flex flex-col justify-between text-start transition hover:opacity-90"
                  style={{
                    backgroundColor: isSelected
                      ? "rgba(2, 132, 199, 0.1)"
                      : THEME.surfaceSubtle,
                    borderColor: isSelected
                      ? THEME.border
                      : isToday
                      ? "#0284c7"
                      : THEME.borderLight,
                    borderWidth: isSelected || isToday ? "2px" : "1px",
                  }}
                >
                  <div className="flex items-center justify-between w-full">
                    <span
                      className={`text-xs font-bold font-mono tabular-nums ${
                        isToday ? "text-sky-600 dark:text-sky-400" : ""
                      }`}
                    >
                      {d.slice(8)}
                    </span>
                    {showDuty && duty.count > 1 && (
                      <span className="text-[9px] font-mono px-1 rounded bg-slate-500/20">
                        ×{duty.count}
                      </span>
                    )}
                  </div>

                  {showDuty ? (
                    <div
                      className={`w-full rounded-md border px-1 py-0.5 text-[10px] font-bold truncate ${
                        meta?.color || ""
                      }`}
                    >
                      <span>{meta?.icon} </span>
                      <span className="hidden sm:inline">
                        {lbl(meta?.label_ar, meta?.label_en)}
                      </span>
                      <span className="sm:hidden">{duty.type.slice(0, 3)}</span>
                      {duty.startTime && (
                        <div className="text-[9px] font-mono opacity-85 truncate">
                          {duty.startTime}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="text-[10px] opacity-35 text-center">—</div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Day Detail Card */}
        <div
          className="rounded-2xl border p-4 space-y-3"
          style={{
            backgroundColor: THEME.card,
            borderColor: THEME.borderLight,
          }}
        >
          <div className="flex items-center justify-between border-b pb-2.5" style={{ borderColor: THEME.borderLight }}>
            <div>
              <div className="text-xs font-bold" style={{ color: THEME.textMuted }}>
                {lbl("تفاصيل اليوم المحدد", "Selected Day Details")}
              </div>
              <div className="text-base font-bold font-mono mt-0.5" style={{ color: THEME.text }}>
                {selectedDay}
              </div>
            </div>
            <CalendarDays className="w-5 h-5 text-sky-500" />
          </div>

          {selectedBucket.rosterEntries.length === 0 &&
          selectedBucket.flights.length === 0 &&
          selectedBucket.standbys.length === 0 &&
          selectedBucket.leaves.length === 0 ? (
            <div className="py-8 text-center text-xs" style={{ color: THEME.textMuted }}>
              <Info className="w-7 h-7 mx-auto mb-2 opacity-40" />
              {lbl(
                "لا توجد واجبات أو رحلات مسجلة في هذا اليوم",
                "No roster duties or flights scheduled for this date"
              )}
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[380px] overflow-y-auto">
              {/* Roster Entries */}
              {selectedBucket.rosterEntries.map((r, i) => {
                const m = ROSTER_TYPES[r.type] || {};
                return (
                  <div
                    key={r.id || `r-${i}`}
                    className="rounded-xl border p-3 space-y-1"
                    style={{
                      backgroundColor: THEME.surfaceSubtle,
                      borderColor: THEME.borderLight,
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={`px-2 py-0.5 rounded-md border text-[11px] font-bold ${m.color || ""}`}>
                        {m.icon} {lbl(m.label_ar || r.type, m.label_en || r.type)}
                      </span>
                      {(r.startTime || r.endTime) && (
                        <span className="text-xs font-mono font-bold" style={{ color: THEME.text }}>
                          {r.startTime || "—"} – {r.endTime || "—"} UTC
                        </span>
                      )}
                    </div>
                    {r.crewName && activeScope === "all" && (
                      <div className="text-xs font-bold pt-0.5 flex items-center gap-1.5 flex-wrap" style={{ color: THEME.text }}>
                        <Users className="w-3 h-3 opacity-70" />
                        <span>{r.crewName}</span>
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-600 dark:text-sky-400">
                          {formatDeptLabel(getEntryDepartment(r.crewId, r.crewName))}
                        </span>
                      </div>
                    )}
                    {r.notes && (
                      <div className="text-[11px] leading-relaxed" style={{ color: THEME.textMuted }}>
                        {r.notes}
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Assigned Flights */}
              {selectedBucket.flights.map((f, i) => (
                <div
                  key={f.id || `f-${i}`}
                  className="rounded-xl border p-3 space-y-1"
                  style={{
                    backgroundColor: THEME.surfaceSubtle,
                    borderColor: THEME.borderLight,
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold font-mono text-sky-600 dark:text-sky-400 flex items-center gap-1">
                      <Plane className="w-3.5 h-3.5" />
                      {f.flightNo} · {f.dep} → {f.arr}
                    </span>
                    <span className="text-[11px] font-mono" style={{ color: THEME.textMuted }}>
                      {f.acft || ""}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono" style={{ color: THEME.textMuted }}>
                    STD {String(f.actual?.std || f.std || "").slice(11, 16)}Z · STA{" "}
                    {String(f.actual?.sta || f.sta || "").slice(11, 16)}Z
                  </div>
                </div>
              ))}

              {/* Standbys */}
              {selectedBucket.standbys.map((s, i) => (
                <div
                  key={s.id || `s-${i}`}
                  className="rounded-xl border p-3 text-xs space-y-1"
                  style={{
                    backgroundColor: THEME.surfaceSubtle,
                    borderColor: THEME.borderLight,
                  }}
                >
                  <div className="font-bold text-indigo-600 dark:text-indigo-400 flex items-center justify-between">
                    <span>⏰ {s.type || "STANDBY"}</span>
                    <span className="font-mono">
                      {s.startTime} – {s.endTime} UTC
                    </span>
                  </div>
                  {s.crewName && activeScope === "all" && (
                    <div className="text-[11px] font-semibold flex items-center gap-1.5 flex-wrap">
                      <Users className="w-3 h-3 opacity-70" />
                      <span>{s.crewName}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
                        {formatDeptLabel(getEntryDepartment(s.crewId, s.crewName))}
                      </span>
                    </div>
                  )}
                </div>
              ))}

              {/* Leaves */}
              {selectedBucket.leaves.map((lv, i) => (
                <div
                  key={lv.id || `l-${i}`}
                  className="rounded-xl border p-3 text-xs space-y-1"
                  style={{
                    backgroundColor: THEME.surfaceSubtle,
                    borderColor: THEME.borderLight,
                  }}
                >
                  <div className="font-bold text-amber-600 dark:text-amber-400">
                    🌴 {lv.type || lbl("إجازة", "Leave")} ({lv.status || "approved"})
                  </div>
                  {lv.crewName && activeScope === "all" && (
                    <div className="text-[11px] font-semibold flex items-center gap-1.5 flex-wrap">
                      <Users className="w-3 h-3 opacity-70" />
                      <span>{lv.crewName}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400">
                        {formatDeptLabel(getEntryDepartment(lv.crewId, lv.crewName))}
                      </span>
                    </div>
                  )}
                  {lv.reason && (
                    <div className="text-[11px]" style={{ color: THEME.textMuted }}>
                      {lv.reason}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default MyRosterPortalView;
