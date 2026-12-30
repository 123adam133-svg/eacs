/* ═══════════════════════════════════════════════════════════
 * CALENDAR VIEW — Modern Mobile Aviation Schedule Grid & Smooth Swipe
 * Clean Leon-inspired month matrix (top-end day numbers, Today badge,
 * smooth horizontal touch swipe, stacked clean flight rows below)
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useMemo, useRef } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Plane,
  RefreshCw,
  FileText,
} from "lucide-react";
import { useBiText, useLangMode } from "../contexts";
import { MONTHS_EN, MONTHS_AR } from "../config/constants";
import { fmtTime, safeArray, todayISO } from "../utils/helpers";

/* Monday-first week header matching international aviation rosters */
const WEEK_DAYS = ["M", "T", "W", "T", "F", "S", "S"];
const WEEK_DAYS_AR = ["إث", "ثل", "أر", "خم", "جم", "سب", "أح"];

export function CalendarView({
  flights,
  selectedDate,
  setSelectedDate,
  timeMode = "UTC",
  isPast,
  crew = [],
  onSelectFlight,
  jlPhotoCountsByFlight = {},
  ftlPhotoCountsByFlight = {},
  onAirportClick,
}) {
  const lbl = useBiText();
  const langMode = useLangMode();

  const [viewYear, setViewYear] = useState(() => {
    return parseInt(selectedDate?.slice(0, 4)) || new Date().getFullYear();
  });
  const [viewMonth, setViewMonth] = useState(() => {
    return parseInt(selectedDate?.slice(5, 7)) - 1 || new Date().getMonth();
  });

  const [activeDay, setActiveDay] = useState(() => {
    return selectedDate || todayISO();
  });

  /* Smooth touch-swipe gesture & directional slide transition state */
  const touchStartRef = useRef({ x: 0, y: 0, active: false, movedHoriz: false });
  const [dragOffsetX, setDragOffsetX] = useState(0);
  const [slideAnim, setSlideAnim] = useState({ key: 0, dir: "" });

  const monthLabel = (mIdx) => lbl(MONTHS_AR[mIdx], MONTHS_EN[mIdx]);
  const weekDayNames = useMemo(
    () =>
      WEEK_DAYS_AR.map((ar, i) =>
        langMode === "ar" ? ar : WEEK_DAYS[i]
      ),
    [langMode]
  );

  /* Index flights by date (YYYY-MM-DD) */
  const flightsByDate = useMemo(() => {
    const map = {};
    (flights || []).forEach((f) => {
      if (!f?.std) return;
      const dateKey = String(f.std).slice(0, 10);
      if (!map[dateKey]) map[dateKey] = [];
      map[dateKey].push(f);
    });
    Object.keys(map).forEach((k) => {
      map[k].sort((a, b) => String(a.std).localeCompare(String(b.std)));
    });
    return map;
  }, [flights]);

  /* 42-cell Monday-first grid */
  const calendarGrid = useMemo(() => {
    const firstDay = new Date(Date.UTC(viewYear, viewMonth, 1));
    const lastDay = new Date(Date.UTC(viewYear, viewMonth + 1, 0));
    const firstWeekDay = (firstDay.getUTCDay() + 6) % 7;
    const daysInMonth = lastDay.getUTCDate();

    const cells = [];
    const prevMonthLastDay = new Date(Date.UTC(viewYear, viewMonth, 0)).getUTCDate();

    for (let i = firstWeekDay - 1; i >= 0; i--) {
      cells.push({
        day: prevMonthLastDay - i,
        date: new Date(Date.UTC(viewYear, viewMonth - 1, prevMonthLastDay - i)),
        currentMonth: false,
      });
    }

    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({
        day: d,
        date: new Date(Date.UTC(viewYear, viewMonth, d)),
        currentMonth: true,
      });
    }

    const remaining = 42 - cells.length;
    for (let i = 1; i <= remaining; i++) {
      cells.push({
        day: i,
        date: new Date(Date.UTC(viewYear, viewMonth + 1, i)),
        currentMonth: false,
      });
    }

    return cells;
  }, [viewYear, viewMonth]);

  const today = todayISO();

  const shiftMonth = (delta) => {
    const d = new Date(Date.UTC(viewYear, viewMonth + delta, 1));
    setViewYear(d.getUTCFullYear());
    setViewMonth(d.getUTCMonth());
    setSlideAnim((prev) => ({
      key: prev.key + 1,
      dir: delta >= 0 ? "next" : "prev",
    }));
  };

  const handleTouchStart = (e) => {
    const t0 = e.touches?.[0];
    if (!t0) return;
    touchStartRef.current = {
      x: t0.clientX,
      y: t0.clientY,
      time: Date.now(),
      active: true,
      movedHoriz: false,
    };
    setDragOffsetX(0);
  };

  const handleTouchMove = (e) => {
    if (!touchStartRef.current.active) return;
    const t0 = e.touches?.[0];
    if (!t0) return;
    const dx = t0.clientX - touchStartRef.current.x;
    const dy = t0.clientY - touchStartRef.current.y;
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 8) {
      touchStartRef.current.movedHoriz = true;
      const clamped = Math.max(-110, Math.min(110, dx * 0.72));
      setDragOffsetX(clamped);
    }
  };

  const handleTouchEnd = (e) => {
    if (!touchStartRef.current.active) return;
    const t0 = e.changedTouches?.[0];
    const startX = touchStartRef.current.x;
    const startY = touchStartRef.current.y;
    const elapsed = Math.max(1, Date.now() - (touchStartRef.current.time || Date.now()));
    touchStartRef.current.active = false;
    setDragOffsetX(0);
    if (!t0) return;

    const dx = t0.clientX - startX;
    const dy = t0.clientY - startY;
    const velocity = Math.abs(dx) / elapsed;
    const thresholdMet = Math.abs(dx) >= 42 || (Math.abs(dx) >= 24 && velocity > 0.35);

    if (thresholdMet && Math.abs(dx) > Math.abs(dy) * 1.1) {
      const isRtl = langMode === "ar";
      const delta = isRtl ? (dx > 0 ? 1 : -1) : (dx < 0 ? 1 : -1);
      shiftMonth(delta);
    }
  };

  const goToday = () => {
    const now = new Date();
    const targetY = now.getUTCFullYear();
    const targetM = now.getUTCMonth();
    const deltaSign =
      targetY * 12 + targetM - (viewYear * 12 + viewMonth);
    setViewYear(targetY);
    setViewMonth(targetM);
    if (deltaSign !== 0) {
      setSlideAnim((prev) => ({
        key: prev.key + 1,
        dir: deltaSign > 0 ? "next" : "prev",
      }));
    }
    const iso = todayISO();
    setActiveDay(iso);
    setSelectedDate?.(iso);
  };

  const handleSelectDay = (cell) => {
    if (!cell.currentMonth) {
      const y = cell.date.getUTCFullYear();
      const m = cell.date.getUTCMonth();
      const deltaSign = y * 12 + m - (viewYear * 12 + viewMonth);
      setViewYear(y);
      setViewMonth(m);
      if (deltaSign !== 0) {
        setSlideAnim((prev) => ({
          key: prev.key + 1,
          dir: deltaSign > 0 ? "next" : "prev",
        }));
      }
    }
    const iso = cell.date.toISOString().slice(0, 10);
    setActiveDay(iso);
    setSelectedDate?.(iso);
  };

  const activeFlights = flightsByDate[activeDay] || [];

  const slideClass =
    slideAnim.dir === "next"
      ? "cal-slide-next"
      : slideAnim.dir === "prev"
      ? "cal-slide-prev"
      : "";

  return (
    <div
      dir={langMode === "en" ? "ltr" : "rtl"}
      className="rounded-2xl overflow-hidden border shadow-sm"
      style={{
        backgroundColor: "var(--bg-card)",
        borderColor: "var(--border-default)",
      }}
    >
      {/* ═══ Clean Month Header Bar (Swipeable) ═══ */}
      <div
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className="px-3 sm:px-4 py-2.5 flex items-center justify-between gap-2 border-b touch-pan-y select-none"
        style={{
          backgroundColor: "var(--bg-card)",
          borderColor: "var(--border-default)",
        }}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            className="min-h-[36px] min-w-[34px] flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
            style={{ color: "#1b365d" }}
            aria-label={lbl("الشهر السابق", "Previous Month")}
          >
            <ChevronLeft className="w-4 h-4 dark:text-sky-400" />
          </button>

          <h2
            key={`title-${viewYear}-${viewMonth}`}
            className="text-base sm:text-lg font-bold tracking-tight truncate text-[#1b365d] dark:text-slate-100"
          >
            {monthLabel(viewMonth)} {viewYear}
          </h2>

          <button
            type="button"
            onClick={() => shiftMonth(1)}
            className="min-h-[36px] min-w-[34px] flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
            style={{ color: "#1b365d" }}
            aria-label={lbl("الشهر القادم", "Next Month")}
          >
            <ChevronRight className="w-4 h-4 dark:text-sky-400" />
          </button>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={goToday}
            className="min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-bold uppercase tracking-wider text-[#1b365d] dark:text-sky-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition flex items-center gap-1.5 cursor-pointer"
            title={lbl("العودة إلى اليوم", "Jump to Today")}
          >
            <RefreshCw className="w-3 h-3 opacity-75" />
            <span>{lbl("محدّث · اليوم", "UP TO DATE")}</span>
          </button>
        </div>
      </div>

      {/* ═══ Weekday Header Row (M T W T F S S) ═══ */}
      <div
        className="grid grid-cols-7 text-center border-b"
        style={{
          backgroundColor: "var(--bg-card)",
          borderColor: "var(--border-default)",
        }}
      >
        {weekDayNames.map((d, i) => (
          <div
            key={i}
            className="py-1.5 text-[11.5px] font-bold uppercase text-[#1b365d] dark:text-slate-300"
          >
            {d}
          </div>
        ))}
      </div>

      {/* ═══ Smooth Swipeable 42-Cell Calendar Matrix ═══ */}
      <div
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className="overflow-hidden touch-pan-y select-none border-b"
        style={{ borderColor: "var(--border-default)" }}
      >
        <div
          key={slideAnim.key}
          className={slideClass}
          style={{
            transform: dragOffsetX ? `translate3d(${dragOffsetX}px, 0, 0)` : undefined,
            opacity: dragOffsetX ? Math.max(0.6, 1 - Math.abs(dragOffsetX) / 260) : 1,
            transition: dragOffsetX ? "none" : "transform 220ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease",
          }}
        >
          <div className="grid grid-cols-7">
            {calendarGrid.map((cell, idx) => {
              const iso = cell.date.toISOString().slice(0, 10);
              const dayFlights = flightsByDate[iso] || [];
              const hasFlights = dayFlights.length > 0;
              const isToday = iso === today;
              const isActive = iso === activeDay;
              const past = iso < today || (isPast ? isPast({ std: cell.date.toISOString() }) : false);

              let cellBgClass = "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100";
              if (!cell.currentMonth) {
                cellBgClass = hasFlights
                  ? "bg-[#daf3bc] dark:bg-emerald-950/45 text-slate-500 dark:text-emerald-300"
                  : "bg-slate-50/70 dark:bg-slate-950/40 text-slate-400 dark:text-slate-600";
              } else if (hasFlights) {
                cellBgClass =
                  "bg-[#7bd932] dark:bg-emerald-600 text-slate-900 dark:text-white font-semibold";
              } else if (past) {
                cellBgClass =
                  "bg-[#cbcbcb]/75 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300";
              }

              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleSelectDay(cell)}
                  className={`relative h-12 sm:h-14 transition-colors duration-150 cursor-pointer ${cellBgClass}`}
                  style={{
                    borderInlineEnd: (idx + 1) % 7 !== 0 ? "1px solid var(--border-default)" : "none",
                    borderBottom: idx < 35 ? "1px solid var(--border-default)" : "none",
                    boxShadow: isActive
                      ? "inset 0 -3px 0 0 #1b365d"
                      : undefined,
                  }}
                >
                  {/* Top-End Day Number (with Blue Circle on Today matching reference UI) */}
                  <span
                    className={`absolute top-1 end-1.5 font-mono tabular-nums text-[11.5px] sm:text-xs flex items-center justify-center ${
                      isToday
                        ? "w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-blue-600 text-white font-bold shadow-xs"
                        : "leading-none"
                    }`}
                  >
                    {cell.day}
                  </span>

                  {/* Multi-flight subtle count at bottom-start */}
                  {hasFlights && dayFlights.length > 1 && cell.currentMonth && (
                    <span className="absolute bottom-1 start-1.5 font-mono tabular-nums text-[9.5px] font-bold px-1 rounded bg-black/10 dark:bg-black/25 text-slate-900 dark:text-white">
                      {dayFlights.length}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ═══ Clean Stacked Flight Rows Directly Underneath (Matching Screenshot) ═══ */}
      <div
        className="divide-y"
        style={{
          backgroundColor: "var(--bg-card)",
          borderColor: "var(--border-default)",
        }}
      >
        {activeFlights.length === 0 ? (
          <div className="py-8 px-4 text-center space-y-1.5">
            <Plane className="w-7 h-7 mx-auto text-slate-300 dark:text-slate-600" />
            <p className="text-xs font-medium text-slate-400">
              {lbl("لا توجد رحلات مجدولة في هذا اليوم", "No flights scheduled for this day")}
            </p>
          </div>
        ) : (
          activeFlights.map((f) => {
            const crewSlots = safeArray(f.crewSlots);
            const crewCodes = crewSlots
              .map((slot) => {
                const member = crew.find((c) => String(c.id) === String(slot.crewId));
                return member ? member.empNo || member.code || member.id : null;
              })
              .filter(Boolean);

            const status = String(f.status || "SCHEDULED").toUpperCase();
            const hasJl = Boolean(
              !f?.actual?.cancelled &&
                status !== "CANCELLED" &&
                ((f?.actual?.std && f?.actual?.sta) ||
                  (f?.actual?.flightLogRef && String(f.actual.flightLogRef).trim()) ||
                  status === "ARRIVED")
            );
            const isPastFlight = isPast ? isPast(f) : false;

            const dotColorClass =
              hasJl || status === "ARRIVED"
                ? "bg-emerald-500"
                : status === "DELAYED"
                ? "bg-amber-500"
                : "bg-red-500";

            const docCount = Array.isArray(f.flightDocuments) ? f.flightDocuments.length : 0;
            const photoCount = Number(jlPhotoCountsByFlight?.[String(f.id)] || 0);
            const ftlCount = Number(ftlPhotoCountsByFlight?.[String(f.id)] || 0);

            return (
              <div
                key={f.id}
                role="button"
                tabIndex={0}
                onClick={() => onSelectFlight?.(f)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectFlight?.(f);
                  }
                }}
                className={`px-3.5 py-2.5 transition-colors cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40 active:bg-slate-100 dark:active:bg-slate-800/60 border-s-[3px] ${
                  hasJl
                    ? "border-s-emerald-500"
                    : isPastFlight
                    ? "border-s-slate-300 dark:border-s-slate-700"
                    : "border-s-[#7bd932]"
                }`}
              >
                {/* Line 1: FLIGHTNO  STD UTC  DEP  ARR  STA UTC   ACFT */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 sm:gap-3 flex-wrap min-w-0 font-mono tabular-nums text-[12.5px] sm:text-sm">
                    <span className="font-bold text-sky-600 dark:text-sky-400">
                      {f.flightNo}
                    </span>

                    <span className="font-bold text-slate-900 dark:text-slate-100">
                      {fmtTime(f.std, timeMode)}
                      <span className="text-[9.5px] font-medium text-slate-500 ms-0.5">
                        {timeMode}
                      </span>
                    </span>

                    <span className="inline-flex items-center gap-1.5 font-bold text-slate-900 dark:text-slate-100">
                      <span
                        onClick={(e) => {
                          if (typeof onAirportClick === "function") {
                            e.stopPropagation();
                            onAirportClick(f.dep, f.std);
                          }
                        }}
                        className="hover:text-sky-600 dark:hover:text-sky-400"
                      >
                        {f.dep || "—"}
                      </span>
                      <span className="text-slate-400 text-[11px]">→</span>
                      <span
                        onClick={(e) => {
                          if (typeof onAirportClick === "function") {
                            e.stopPropagation();
                            onAirportClick(f.arr, f.std);
                          }
                        }}
                        className="hover:text-sky-600 dark:hover:text-sky-400"
                      >
                        {f.arr || "—"}
                      </span>
                    </span>

                    <span className="font-bold text-slate-900 dark:text-slate-100">
                      {fmtTime(f.sta, timeMode)}
                      <span className="text-[9.5px] font-medium text-slate-500 ms-0.5">
                        {timeMode}
                      </span>
                    </span>
                  </div>

                  <span className="font-mono text-xs sm:text-[13px] font-semibold text-slate-600 dark:text-slate-300 shrink-0">
                    {f.acft || "—"}
                  </span>
                </div>

                {/* Line 2: Airplane Icon + Crew: CODES (or Crew not assigned) + trailing status dot */}
                <div className="flex items-center justify-between gap-2 mt-1">
                  <div className="flex items-center gap-2 min-w-0 text-xs text-slate-500 dark:text-slate-400">
                    <Plane className="w-3.5 h-3.5 text-[#1b365d] dark:text-sky-400 shrink-0" />
                    <span className="truncate font-mono text-[11.5px]">
                      {crewCodes.length > 0
                        ? `${lbl("الطاقم:", "Crew:")} ${crewCodes.join("-")}`
                        : lbl("لم يُعيّن طاقم", "Crew not assigned")}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {docCount > 0 && (
                      <span
                        className="inline-flex items-center gap-0.5 text-[10px] font-mono font-bold text-amber-600 dark:text-amber-400"
                        title={lbl("مستندات الرحلة المرفقة", "Flight Documents Attached")}
                      >
                        <FileText className="w-3 h-3" />
                        <span>{docCount}</span>
                      </span>
                    )}
                    {(photoCount > 0 || ftlCount > 0) && (
                      <span className="text-[10px] font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        JL✓
                      </span>
                    )}
                    <span
                      className={`w-3 h-3 rounded-full shrink-0 ${dotColorClass}`}
                      title={status}
                    />
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
