import React, { useEffect, useMemo, useState } from "react";
import { X, Play, Pause, RotateCcw, CheckCircle2, Clock, Circle } from "lucide-react";
import { useBiText, useLangMode } from "../contexts";
import {
  GROUND_SERVICE_DEFS,
  normalizeServiceRounds,
  summarizeServiceFromRounds,
} from "../utils/groundHandlingSheet";

function fmtTime(val) {
  if (!val) return "";
  const s = String(val).trim();
  if (/^\d{2}:\d{2}$/.test(s)) return s;
  if (s.includes("T") && s.length >= 16) return s.slice(11, 16) + "Z";
  return s.slice(0, 10);
}

function buildProcedureSteps(flight, legIdx, lbl) {
  const sector =
    legIdx >= 0 && Array.isArray(flight?.legs) && flight.legs[legIdx]
      ? flight.legs[legIdx]
      : flight || {};

  const gs = flight?.groundServices || {};
  const mov = gs.movement || {};
  const svcs = gs.services || {};
  const actual = sector?.actual || flight?.actual || {};

  const dep = String(sector?.dep || flight?.dep || "---").toUpperCase();
  const arr = String(sector?.arr || flight?.arr || "---").toUpperCase();
  const std = fmtTime(sector?.std || flight?.std);
  const sta = fmtTime(sector?.sta || flight?.sta);
  const atd = fmtTime(actual?.std || mov?.airborne || mov?.chocksOff || gs?.atd);
  const ata = fmtTime(actual?.sta || mov?.chocksOn || mov?.touchdown || gs?.ata);

  const hasPermits = Boolean(
    String(sector?.landingPermit || flight?.landingPermit || "").trim() ||
      String(sector?.overflightPermit || flight?.overflightPermit || "").trim() ||
      String(sector?.permits || flight?.permits || "").trim()
  );
  const permitDetails = [
    sector?.landingPermit || flight?.landingPermit
      ? `LND: ${sector?.landingPermit || flight?.landingPermit}`
      : "",
    sector?.overflightPermit || flight?.overflightPermit
      ? `OVF: ${sector?.overflightPermit || flight?.overflightPermit}`
      : "",
    sector?.permits || flight?.permits || "",
  ]
    .filter(Boolean)
    .join(" · ");

  const depHandling = String(sector?.depHandling || flight?.depHandling || "").trim();
  const arrHandling = String(sector?.arrHandling || flight?.arrHandling || "").trim();
  const hasHandling = Boolean(depHandling || arrHandling);
  const handlingText = [
    depHandling ? `${dep}: ${depHandling}` : "",
    arrHandling ? `${arr}: ${arrHandling}` : "",
  ]
    .filter(Boolean)
    .join(" · ");

  const crewArr = Array.isArray(sector?.crewIds) && sector.crewIds.length > 0
    ? sector.crewIds
    : Array.isArray(flight?.crewIds)
    ? flight.crewIds
    : [];
  const hasCrew = Boolean(
    crewArr.length > 0 ||
      String(flight?.pic || "").trim() ||
      String(flight?.sic || "").trim() ||
      (Array.isArray(flight?.crew) && flight.crew.length > 0)
  );

  // 1. FIRST: Operations Procedures (إجراءات العمليات)
  const opsSteps = [
    {
      id: "ops_schedule",
      group: "OPS",
      label: lbl("الجدولة وخطة الرحلة", "Flight Plan & Schedule"),
      status: dep && arr ? "COMPLETED" : "IDLE",
      time: std || "",
      detail: `${dep} → ${arr}`,
    },
    {
      id: "ops_permits",
      group: "OPS",
      label: lbl("تصاريح الإقلاع والعبور والهبوط", "Takeoff / OVF / Landing Permits"),
      status: hasPermits ? "COMPLETED" : "IDLE",
      time: "",
      detail: permitDetails || lbl("بانتظار التصريح", "Pending permit"),
    },
    {
      id: "ops_handling",
      group: "OPS",
      label: lbl("تعيين شركات المناولة", "Handling Agency Assignment"),
      status: hasHandling ? "COMPLETED" : "IDLE",
      time: "",
      detail: handlingText || lbl("غير معينة بعد", "Not assigned"),
    },
    {
      id: "ops_crew",
      group: "OPS",
      label: lbl("تعيين الطاقم", "Crew Assignment"),
      status: hasCrew ? "COMPLETED" : "IDLE",
      time: "",
      detail: hasCrew
        ? `${crewArr.length || flight?.crew?.length || ""} ${lbl("طاقم", "crew")}`.trim()
        : lbl("لم يُعيّن الطاقم", "Crew not assigned"),
    },
    {
      id: "ops_dispatch",
      group: "OPS",
      label: lbl("الإطلاق والملاحظات التشغيلية", "Dispatch & Flight Notes"),
      status: String(flight?.notes || sector?.notes || "").trim() ? "COMPLETED" : "IDLE",
      time: "",
      detail: String(flight?.notes || sector?.notes || "").trim() || lbl("لا توجد ملاحظات", "No notes"),
    },
    {
      id: "ops_dep",
      group: "OPS",
      label: lbl("الإقلاع (ATD / Airborne)", "Departure (ATD / Airborne)"),
      status: atd ? "COMPLETED" : mov?.taxi ? "IN_PROGRESS" : "IDLE",
      time: atd || std || "",
      detail: atd ? lbl("تم الإقلاع", "Departed") : std ? `STD ${std}` : "",
    },
    {
      id: "ops_arr",
      group: "OPS",
      label: lbl("الهبوط (ATA / Touchdown)", "Arrival (ATA / Touchdown)"),
      status: ata ? "COMPLETED" : mov?.touchdown ? "IN_PROGRESS" : "IDLE",
      time: ata || sta || "",
      detail: ata ? lbl("تم الهبوط", "Arrived") : sta ? `STA ${sta}` : "",
    },
  ];

  // 2. SECOND: Ground Services Procedures (إجراءات الخدمات الأرضية)
  const fuel = gs.fueling || {};
  const fuelSummary = summarizeServiceFromRounds(normalizeServiceRounds(fuel), fuel.status);
  const serviceSteps = [
    {
      id: "srv_fueling",
      group: "SRV",
      label: lbl("تعبئة الوقود", "Fueling"),
      status: fuelSummary.status || "IDLE",
      time: fuelSummary.endTime || fuelSummary.startTime || fuelSummary.requestTime || "",
      detail: fuel.quantity ? `${fuel.quantity}` : "",
    },
    ...GROUND_SERVICE_DEFS.map((def) => {
      const s = svcs[def.key] || {};
      const sum = summarizeServiceFromRounds(normalizeServiceRounds(s), s.status);
      return {
        id: `srv_${def.key}`,
        group: "SRV",
        label: lbl(def.ar, def.en),
        status: sum.status || "IDLE",
        time: sum.endTime || sum.startTime || sum.requestTime || "",
        detail: "",
      };
    }),
    {
      id: "srv_door_close",
      group: "SRV",
      label: lbl("إغلاق الباب", "Door Close"),
      status: mov?.doorClose ? "COMPLETED" : "IDLE",
      time: mov?.doorClose || "",
      detail: "",
    },
    {
      id: "srv_chocks_off",
      group: "SRV",
      label: lbl("إزالة الصدّادات (Chocks Off)", "Chocks Off"),
      status: mov?.chocksOff ? "COMPLETED" : "IDLE",
      time: mov?.chocksOff || "",
      detail: "",
    },
    {
      id: "srv_pushback",
      group: "SRV",
      label: lbl("الدفع الخلفي (Pushback)", "Pushback"),
      status: mov?.pushBack ? "COMPLETED" : "IDLE",
      time: mov?.pushBack || "",
      detail: "",
    },
    {
      id: "srv_chocks_on",
      group: "SRV",
      label: lbl("وضع الصدّادات (Chocks On)", "Chocks On"),
      status: mov?.chocksOn ? "COMPLETED" : "IDLE",
      time: mov?.chocksOn || "",
      detail: "",
    },
  ];

  // Combine in requested order: Operations FIRST, Ground Services SECOND
  const allSteps = [...opsSteps, ...serviceSteps].map((step, idx, arr) => ({
    ...step,
    positionPct: arr.length > 1 ? (idx / (arr.length - 1)) * 100 : 0,
  }));

  // Compute live progress pointer along the 2D blue track based on latest completed/active step
  let livePct = 0;
  for (let i = 0; i < allSteps.length; i++) {
    if (allSteps[i].status === "COMPLETED" || allSteps[i].status === "IN_PROGRESS" || allSteps[i].status === "REQUESTED") {
      livePct = allSteps[i].positionPct;
    }
  }

  return {
    dep,
    arr,
    std,
    sta,
    atd,
    ata,
    flightNo: String(sector?.flightNo || flight?.flightNo || "FLT"),
    reg: String(sector?.acft || flight?.acft || "—").toUpperCase(),
    opsSteps: allSteps.filter((s) => s.group === "OPS"),
    serviceSteps: allSteps.filter((s) => s.group === "SRV"),
    allSteps,
    livePct,
  };
}

function StatusMark({ status }) {
  if (status === "COMPLETED") {
    return <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />;
  }
  if (status === "IN_PROGRESS") {
    return <Clock className="w-4 h-4 text-sky-500 shrink-0" />;
  }
  if (status === "REQUESTED") {
    return <Clock className="w-4 h-4 text-amber-500 shrink-0" />;
  }
  return <Circle className="w-4 h-4 opacity-30 shrink-0" style={{ color: "var(--text-muted)" }} />;
}

export function Flight2DSimulationModal({ flight, legIdx = -1, onClose }) {
  const lbl = useBiText();
  const langMode = useLangMode();
  const isRtl = langMode !== "en";

  const data = useMemo(
    () => buildProcedureSteps(flight, legIdx, lbl),
    [flight, legIdx, lbl]
  );

  const [progress, setProgress] = useState(data.livePct);
  const [isPlaying, setIsPlaying] = useState(false);

  useEffect(() => {
    setProgress(data.livePct);
    setIsPlaying(false);
  }, [flight?.id, legIdx, data.livePct]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    if (!isPlaying) return undefined;
    const timer = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) {
          setIsPlaying(false);
          return 100;
        }
        return Math.min(100, prev + 1.2);
      });
    }, 80);
    return () => clearInterval(timer);
  }, [isPlaying]);

  const activeStep = useMemo(() => {
    let closest = data.allSteps[0];
    let minDiff = Infinity;
    for (const s of data.allSteps) {
      const d = Math.abs(s.positionPct - progress);
      if (d < minDiff) {
        minDiff = d;
        closest = s;
      }
    }
    return closest;
  }, [data.allSteps, progress]);

  const statusText = (st) => {
    if (st === "COMPLETED") return lbl("مكتمل", "Done");
    if (st === "IN_PROGRESS") return lbl("جاري", "Active");
    if (st === "REQUESTED") return lbl("مطلوب", "Requested");
    return lbl("انتظار", "Pending");
  };

  if (!flight) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-4 bg-slate-950/60"
      onClick={onClose}
      dir={isRtl ? "rtl" : "ltr"}
    >
      <div
        className="w-full max-w-2xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        style={{
          backgroundColor: "var(--bg-card)",
          borderColor: "var(--border-default)",
          color: "var(--text-primary)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Clean Header */}
        <div
          className="px-4 py-3 border-b flex items-center justify-between gap-3"
          style={{
            backgroundColor: "var(--bg-app)",
            borderColor: "var(--border-default)",
          }}
        >
          <div className="min-w-0 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
            <span className="font-mono font-black text-sky-600 dark:text-sky-400">
              {data.flightNo}
            </span>
            <span style={{ color: "var(--text-muted)" }}>·</span>
            <span className="font-mono font-bold text-xs">{data.reg}</span>
            <span style={{ color: "var(--text-muted)" }}>·</span>
            <span className="text-xs font-semibold" style={{ color: "var(--text-muted)" }}>
              {lbl("محاكاة المسار والإجراءات", "2D Route & Procedures Simulation")}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
            aria-label={lbl("إغلاق", "Close")}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {/* ═══ 2D BLUE LINE ROUTE STRIP ═══ */}
          <div
            className="rounded-xl border p-4 space-y-4"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-default)",
            }}
          >
            {/* Airports Row */}
            <div className="flex items-end justify-between gap-4">
              <div className="text-start">
                <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                  {lbl("مطار المغادرة", "Departure")}
                </div>
                <div className="font-mono font-black text-xl text-sky-600 dark:text-sky-400">
                  {data.dep}
                </div>
                <div className="font-mono text-[11px] tabular-nums" style={{ color: "var(--text-muted)" }}>
                  {data.atd || data.std || "—"}
                </div>
              </div>

              <div className="text-center pb-1">
                <div className="text-[11px] font-semibold" style={{ color: "var(--text-primary)" }}>
                  {activeStep?.label}
                </div>
                <div className="text-[10.5px]" style={{ color: "var(--text-muted)" }}>
                  {activeStep?.group === "OPS"
                    ? lbl("1 · إجراءات العمليات", "1 · Operations")
                    : lbl("2 · إجراءات الخدمات الأرضية", "2 · Ground Services")}
                </div>
              </div>

              <div className="text-end">
                <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                  {lbl("مطار الهبوط", "Arrival")}
                </div>
                <div className="font-mono font-black text-xl text-sky-600 dark:text-sky-400">
                  {data.arr}
                </div>
                <div className="font-mono text-[11px] tabular-nums" style={{ color: "var(--text-muted)" }}>
                  {data.ata || data.sta || "—"}
                </div>
              </div>
            </div>

            {/* Flat 2D Blue Line + Sliding 2D Aircraft */}
            <div className="relative pt-7 pb-5 px-2 select-none">
              {/* Base Blue Line */}
              <div className="relative h-2 rounded-full bg-sky-200 dark:bg-sky-950 overflow-hidden">
                <div
                  className="absolute top-0 bottom-0 bg-sky-600 dark:bg-sky-500 rounded-full transition-all duration-100"
                  style={{
                    width: `${progress}%`,
                    [isRtl ? "right" : "left"]: 0,
                  }}
                />
              </div>

              {/* Endpoint Dots */}
              <span
                className="w-4 h-4 rounded-full bg-sky-600 border-2 border-white dark:border-slate-900 absolute top-[24px] -translate-y-0"
                style={{ [isRtl ? "right" : "left"]: 0 }}
              />
              <span
                className="w-4 h-4 rounded-full bg-sky-600 border-2 border-white dark:border-slate-900 absolute top-[24px]"
                style={{ [isRtl ? "left" : "right"]: 0 }}
              />

              {/* Procedure Marker Ticks */}
              {data.allSteps.map((st) => {
                const isDone = st.status === "COMPLETED";
                const isOps = st.group === "OPS";
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      setProgress(st.positionPct);
                    }}
                    title={st.label}
                    className={`absolute top-[27px] w-2.5 h-2.5 rounded-full -translate-x-1/2 cursor-pointer transition-transform hover:scale-125 ${
                      isDone
                        ? "bg-emerald-500"
                        : isOps
                        ? "bg-sky-400"
                        : "bg-slate-400 dark:bg-slate-600"
                    }`}
                    style={{
                      [isRtl ? "right" : "left"]: `${st.positionPct}%`,
                      transform: isRtl ? "translateX(50%)" : "translateX(-50%)",
                    }}
                  />
                );
              })}

              {/* 2D Airplane Icon Riding the Blue Line */}
              <div
                className="absolute top-0 pointer-events-none transition-all duration-100"
                style={{
                  [isRtl ? "right" : "left"]: `calc(${progress}% - 14px)`,
                }}
              >
                <svg
                  width="28"
                  height="28"
                  viewBox="0 0 24 24"
                  fill="none"
                  className="text-sky-600 dark:text-sky-400 drop-shadow-sm"
                  style={{
                    transform: isRtl ? "scaleX(-1)" : "none",
                  }}
                >
                  <path
                    d="M21 12L14 10.5L9.5 4H7.5L10 10.5L5.2 11.2L3.5 9H2L3 12L2 15H3.5L5.2 12.8L10 13.5L7.5 20H9.5L14 13.5L21 12Z"
                    fill="currentColor"
                  />
                </svg>
              </div>
            </div>

            {/* Playback Controls + Scrubber */}
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  if (progress >= 100) setProgress(0);
                  setIsPlaying((v) => !v);
                }}
                className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{isPlaying ? lbl("إيقاف", "Pause") : lbl("تشغيل المحاكاة", "Play")}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setProgress(data.livePct);
                }}
                className="p-1.5 rounded-lg border hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer shrink-0"
                style={{ borderColor: "var(--border-default)" }}
                title={lbl("العودة للحالة الحية", "Reset to Live Progress")}
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <input
                type="range"
                min={0}
                max={100}
                step={0.5}
                value={progress}
                onChange={(e) => {
                  setIsPlaying(false);
                  setProgress(Number(e.target.value));
                }}
                className="flex-1 h-1.5 accent-sky-600 cursor-pointer"
              />
              <span className="font-mono text-[11px] tabular-nums w-9 text-end" style={{ color: "var(--text-muted)" }}>
                {Math.round(progress)}%
              </span>
            </div>
          </div>

          {/* ═══ 1. FIRST: OPERATIONS PROCEDURES (إجراءات العمليات) ═══ */}
          <div className="space-y-2">
            <h3 className="text-xs font-bold text-sky-700 dark:text-sky-400">
              {lbl("1. إجراءات العمليات", "1. Operations Procedures")}
            </h3>
            <div
              className="rounded-xl border divide-y overflow-hidden"
              style={{ borderColor: "var(--border-default)" }}
            >
              {data.opsSteps.map((st) => {
                const isActive = activeStep?.id === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      setProgress(st.positionPct);
                    }}
                    className={`w-full px-3 py-2.5 flex items-center justify-between gap-2 text-start cursor-pointer transition-colors ${
                      isActive
                        ? "bg-sky-500/10"
                        : "hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                    }`}
                    style={{ borderColor: "var(--border-default)" }}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <StatusMark status={st.status} />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">{st.label}</div>
                        {st.detail ? (
                          <div className="text-[11px] truncate" style={{ color: "var(--text-muted)" }}>
                            {st.detail}
                          </div>
                        ) : null}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 text-[11px]">
                      {st.time ? (
                        <span className="font-mono tabular-nums" style={{ color: "var(--text-muted)" }}>
                          {st.time}
                        </span>
                      ) : null}
                      <span
                        className={`font-semibold ${
                          st.status === "COMPLETED"
                            ? "text-emerald-600 dark:text-emerald-400"
                            : st.status === "IN_PROGRESS"
                            ? "text-sky-600 dark:text-sky-400"
                            : "text-slate-400"
                        }`}
                      >
                        {statusText(st.status)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* ═══ 2. SECOND: GROUND SERVICES PROCEDURES (إجراءات الخدمات الأرضية) ═══ */}
          <div className="space-y-2">
            <h3 className="text-xs font-bold text-sky-700 dark:text-sky-400">
              {lbl("2. إجراءات الخدمات الأرضية", "2. Ground Services Procedures")}
            </h3>
            <div
              className="rounded-xl border divide-y overflow-hidden"
              style={{ borderColor: "var(--border-default)" }}
            >
              {data.serviceSteps.map((st) => {
                const isActive = activeStep?.id === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      setProgress(st.positionPct);
                    }}
                    className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-start cursor-pointer transition-colors ${
                      isActive
                        ? "bg-sky-500/10"
                        : "hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                    }`}
                    style={{ borderColor: "var(--border-default)" }}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <StatusMark status={st.status} />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">{st.label}</div>
                        {st.detail ? (
                          <div className="text-[11px] font-mono truncate" style={{ color: "var(--text-muted)" }}>
                            {st.detail}
                          </div>
                        ) : null}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 text-[11px]">
                      {st.time ? (
                        <span className="font-mono tabular-nums" style={{ color: "var(--text-muted)" }}>
                          {st.time}
                        </span>
                      ) : null}
                      <span
                        className={`font-semibold ${
                          st.status === "COMPLETED"
                            ? "text-emerald-600 dark:text-emerald-400"
                            : st.status === "IN_PROGRESS"
                            ? "text-sky-600 dark:text-sky-400"
                            : st.status === "REQUESTED"
                            ? "text-amber-600 dark:text-amber-400"
                            : "text-slate-400"
                        }`}
                      >
                        {statusText(st.status)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Flight2DSimulationModal;
