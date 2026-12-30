import React, { useState, useMemo, useEffect } from "react";
import {
  Compass,
  ArrowUpRight,
  TrendingDown,
  TrendingUp,
  Clock,
  Fuel,
  Sliders,
  CheckCircle2,
  AlertTriangle,
  Plane,
  Save,
  RotateCcw,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Navigation,
  Check,
  Copy,
  Layers,
  Sparkles,
} from "lucide-react";
import { Input } from "./ui/Input";
import { Select } from "./ui/Select";
import { showToast } from "../utils/dialog";
import {
  AIRCRAFT_FP_PRESETS,
  KNOWN_AIRWAYS_FIXES,
  getAircraftPerfProfile,
  parseAtsRouteString,
  rebuildWaypointsSequence,
  readFlightPlanActuals,
  saveFlightPlanAircraftProfiles,
  saveFlightPlanActuals,
} from "../utils/flightPlanService";

const cardStyle = {
  backgroundColor: "var(--bg-card)",
  borderColor: "var(--border-default)",
  borderWidth: "1px",
  borderStyle: "solid",
};

const innerStyle = {
  backgroundColor: "var(--bg-app)",
  borderColor: "var(--border-default)",
  borderWidth: "1px",
  borderStyle: "solid",
};

/* ═══════════════════════════════════════════════════════════
 * 1. ALTITUDE & FLIGHT LEVEL OPTIMIZER VIEW
 * ═══════════════════════════════════════════════════════════ */
export function PpsAltitudeOptimizerView({
  ofp,
  cruiseFlOverride,
  onChangeCruiseFl,
  lbl,
}) {
  const opt = ofp?.altitudeOptimizer;
  if (!opt) {
    return (
      <div className="rounded-xl p-8 text-center" style={cardStyle}>
        <Plane className="w-8 h-8 mx-auto mb-2 opacity-40 text-sky-500" />
        <div className="text-xs font-semibold" style={{ color: "var(--text-muted)" }}>
          {lbl("جارٍ حساب خيارات الارتفاع وتحليل الرياح...", "Computing altitude optimization...")}
        </div>
      </div>
    );
  }

  const activeLevel = Number(cruiseFlOverride || ofp.cruiseFl) || 300;

  return (
    <div className="space-y-4">
      {/* Semi-Circular Rule Banner (ICAO Eastbound ODD / Westbound EVEN) */}
      <div
        className="rounded-xl p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-3"
        style={{
          backgroundColor: opt.isCompliant ? "rgba(16, 185, 129, 0.08)" : "rgba(245, 158, 11, 0.08)",
          borderColor: opt.isCompliant ? "rgba(16, 185, 129, 0.35)" : "rgba(245, 158, 11, 0.35)",
          borderWidth: "1px",
          borderStyle: "solid",
        }}
      >
        <div className="flex items-start gap-3">
          <div
            className={`p-2 rounded-lg mt-0.5 ${
              opt.isCompliant ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" : "bg-amber-500/15 text-amber-600 dark:text-amber-400"
            }`}
          >
            {opt.isCompliant ? <CheckCircle2 className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
                {lbl("قاعدة الارتفاع نصف الدائرية لـ ICAO", "ICAO Semi-Circular Flight Level Rule")}
              </span>
              <span
                className={`text-[10.5px] font-bold px-2 py-0.5 rounded-full ${
                  opt.isCompliant
                    ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                    : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                }`}
              >
                {opt.isCompliant ? lbl("مطابق للمواصفات القياسية", "STANDARD (Compliant)") : lbl("غير قياسي (Non-Standard)", "NON-STANDARD")}
              </span>
            </div>
            <p className="text-[11.5px] mt-1 leading-relaxed" style={{ color: "var(--text-muted)" }}>
              {lbl(
                `مسار الرحلة الحقيقي ${opt.trackDeg}° (${opt.ruleDirection === "Eastbound (000°–179°)" ? "اتجاه شرقي" : "اتجاه غربي"}) يتطلب مستويات طيران ${opt.ruleRequiredType === "ODD" ? "فردية (ODD)" : "زوجية (EVEN)"}. الارتفاع المختار حالياً FL${activeLevel}.`,
                `Flight track ${opt.trackDeg}° (${opt.ruleDirection}) requires ${opt.ruleRequiredType} Flight Levels. Currently selected level is FL${activeLevel}.`
              )}
            </p>
          </div>
        </div>

        {!opt.isCompliant && opt.optimumFl && (
          <button
            type="button"
            onClick={() => {
              onChangeCruiseFl(opt.optimumFl);
              showToast(lbl(`تم تطبيق FL${opt.optimumFl} القياسي`, `Applied standard FL${opt.optimumFl}`), "success");
            }}
            className="px-3 py-1.5 rounded-lg text-xs font-bold text-white whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
            style={{ background: "var(--brand-gradient)" }}
          >
            {lbl(`تطبيق المستوى القياسي FL${opt.optimumFl}`, `Apply Standard FL${opt.optimumFl}`)}
          </button>
        )}
      </div>

      {/* Top 3 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {/* Current Active FL */}
        <div className="rounded-xl p-3.5 space-y-1.5" style={cardStyle}>
          <div className="text-[11px] font-semibold" style={{ color: "var(--text-muted)" }}>
            {lbl("الارتفاع النشط حالياً", "Current Active Level")}
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-xl font-bold font-mono text-sky-500">FL{activeLevel}</span>
            <span className="text-xs font-mono tabular-nums" style={{ color: "var(--text-primary)" }}>
              {ofp.fuelPlan?.trip?.wt} {ofp.weightUnit}
            </span>
          </div>
          <div className="text-[11px] font-mono text-slate-400">
            EET: {ofp.fuelPlan?.trip?.time} · TAS {ofp.perfProfile?.cruiseTas || 450} kt
          </div>
        </div>

        {/* Optimum Level (Lowest Fuel) */}
        <div className="rounded-xl p-3.5 space-y-1.5 border-emerald-500/40 relative overflow-hidden" style={cardStyle}>
          <div className="flex items-center justify-between">
            <div className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
              <Fuel className="w-3.5 h-3.5" />
              <span>{lbl("الارتفاع الأوفر وقوداً (Optimum)", "Optimum Level (Lowest Fuel)")}</span>
            </div>
            {opt.optimumFl !== activeLevel && (
              <button
                type="button"
                onClick={() => {
                  onChangeCruiseFl(opt.optimumFl);
                  showToast(lbl(`تم تفعيل FL${opt.optimumFl}`, `Applied FL${opt.optimumFl}`), "success");
                }}
                className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500 text-white cursor-pointer hover:bg-emerald-600"
              >
                {lbl("تطبيق", "Apply")}
              </button>
            )}
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-xl font-bold font-mono text-emerald-600 dark:text-emerald-400">
              FL{opt.optimumFl}
            </span>
            <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
              {opt.optimumFuelSavingKg > 0 ? `-${opt.optimumFuelSavingKg} kg` : lbl("الأمثل حالياً", "Optimal")}
            </span>
          </div>
          <div className="text-[11px] font-mono text-slate-400">
            {lbl("أقل استهلاك وقود للرحلة بناءً على سرعة الرياح", "Minimum calculated trip burn")}
          </div>
        </div>

        {/* Fastest Level (Minimum Time) */}
        <div className="rounded-xl p-3.5 space-y-1.5 border-sky-500/40" style={cardStyle}>
          <div className="flex items-center justify-between">
            <div className="text-[11px] font-bold text-sky-600 dark:text-sky-400 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              <span>{lbl("الارتفاع الأسرع زمناً (Fastest)", "Fastest Level (Min Time)")}</span>
            </div>
            {opt.fastestFl !== activeLevel && (
              <button
                type="button"
                onClick={() => {
                  onChangeCruiseFl(opt.fastestFl);
                  showToast(lbl(`تم تفعيل FL${opt.fastestFl}`, `Applied FL${opt.fastestFl}`), "success");
                }}
                className="text-[10px] font-bold px-2 py-0.5 rounded bg-sky-500 text-white cursor-pointer hover:bg-sky-600"
              >
                {lbl("تطبيق", "Apply")}
              </button>
            )}
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-xl font-bold font-mono text-sky-600 dark:text-sky-400">
              FL{opt.fastestFl}
            </span>
            <span className="text-xs font-bold text-sky-600 dark:text-sky-400">
              {opt.fastestTimeSavingMin > 0 ? `-${opt.fastestTimeSavingMin} min` : lbl("الأسرع حالياً", "Fastest")}
            </span>
          </div>
          <div className="text-[11px] font-mono text-slate-400">
            {lbl("أقصر زمن طيران مع الاستفادة من التيارات الهوائية", "Minimum flight time with tailwind")}
          </div>
        </div>
      </div>

      {/* Altitude Comparison Matrix Table */}
      <div className="rounded-xl p-4 space-y-3" style={cardStyle}>
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-sky-500" />
            <h4 className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
              {lbl("جدول مقارنة مستويات الطيران (Flight Level Optimization Matrix)", "Altitude Optimization Matrix")}
            </h4>
          </div>
          <span className="text-[11px] font-mono text-slate-400">
            {lbl("الرياح مأخوذة من شبكة Open-Meteo الحية لطبقات الجو العليا", "Wind data from live upper-air forecast")}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-start">
            <thead>
              <tr className="border-b text-[11px] font-bold uppercase" style={{ borderColor: "var(--border-default)", color: "var(--text-muted)" }}>
                <th className="py-2 px-2 text-start">{lbl("المستوى", "FL")}</th>
                <th className="py-2 px-2 text-center">{lbl("القاعدة", "Rule")}</th>
                <th className="py-2 px-2 text-start">{lbl("الرياح / الحرارة", "Wind / Temp")}</th>
                <th className="py-2 px-2 text-center">{lbl("مركبة الرياح", "Wind Comp")}</th>
                <th className="py-2 px-2 text-center">{lbl("TAS", "TAS")}</th>
                <th className="py-2 px-2 text-center">{lbl("GS", "GS")}</th>
                <th className="py-2 px-2 text-center">{lbl("زمن الرحلة", "EET")}</th>
                <th className="py-2 px-2 text-end">{lbl("وقود الرحلة", "Trip Fuel")}</th>
                <th className="py-2 px-2 text-end">{lbl("الفارق", "Fuel Delta")}</th>
                <th className="py-2 px-2 text-center">{lbl("الإجراء", "Action")}</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: "var(--border-default)" }}>
              {opt.candidates.map((c) => {
                const isSelected = c.isActive;
                return (
                  <tr
                    key={c.fl}
                    className={`transition-colors ${
                      isSelected ? "bg-sky-500/10 font-bold" : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    }`}
                  >
                    <td className="py-2 px-2 font-mono font-bold text-sky-600 dark:text-sky-400">
                      FL{c.fl}
                      {c.isOptimum && (
                        <span className="ms-1.5 text-[9.5px] px-1.5 py-0.2 rounded bg-emerald-500 text-white font-sans">
                          OPT
                        </span>
                      )}
                      {c.isFastest && !c.isOptimum && (
                        <span className="ms-1.5 text-[9.5px] px-1.5 py-0.2 rounded bg-sky-500 text-white font-sans">
                          FAST
                        </span>
                      )}
                    </td>

                    <td className="py-2 px-2 text-center">
                      <span
                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                          c.isCompliant
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                            : "bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300"
                        }`}
                      >
                        {c.isCompliant ? "STD" : "NON-STD"}
                      </span>
                    </td>

                    <td className="py-2 px-2 font-mono text-[11px]">
                      {c.windStr} · {c.tempC}°C
                    </td>

                    <td className="py-2 px-2 text-center font-mono text-[11px]">
                      <span
                        className={
                          c.wcSigned < 0
                            ? "text-rose-500 font-semibold"
                            : c.wcSigned > 0
                            ? "text-emerald-500 font-semibold"
                            : ""
                        }
                      >
                        {c.wcLabel}
                      </span>
                    </td>

                    <td className="py-2 px-2 text-center font-mono tabular-nums">{c.tas} kt</td>
                    <td className="py-2 px-2 text-center font-mono tabular-nums font-semibold">{c.gs} kt</td>
                    <td className="py-2 px-2 text-center font-mono tabular-nums">{c.tripTimeStr}</td>

                    <td className="py-2 px-2 text-end font-mono tabular-nums font-bold">
                      {c.tripFuelDisplay.toLocaleString()} {ofp.weightUnit}
                    </td>

                    <td className="py-2 px-2 text-end font-mono tabular-nums text-[11px]">
                      {c.fuelDeltaKg === 0 ? (
                        <span className="text-slate-400">—</span>
                      ) : c.fuelDeltaKg < 0 ? (
                        <span className="text-emerald-500 font-bold">{c.fuelDeltaDisplay}</span>
                      ) : (
                        <span className="text-rose-500 font-bold">+{c.fuelDeltaDisplay}</span>
                      )}
                    </td>

                    <td className="py-2 px-2 text-center">
                      {isSelected ? (
                        <span className="text-[11px] font-bold text-sky-500 flex items-center justify-center gap-1">
                          <Check className="w-3.5 h-3.5" />
                          <span>{lbl("مفعّل", "Active")}</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            onChangeCruiseFl(c.fl);
                            showToast(lbl(`تم تفعيل مستوى FL${c.fl}`, `Active cruise level set to FL${c.fl}`), "success");
                          }}
                          className="px-2.5 py-1 rounded text-[11px] font-semibold border cursor-pointer hover:bg-sky-50 dark:hover:bg-slate-800"
                          style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                        >
                          {lbl("اختيار", "Select")}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
 * 2. ROUTE EDITOR & ATS WAYPOINT SEQUENCE
 * ═══════════════════════════════════════════════════════════ */
export function PpsRouteEditorView({
  ofp,
  atcRouteOverride,
  onChangeAtcRoute,
  customWaypoints,
  onUpdateCustomWaypoints,
  lbl,
}) {
  const [routeText, setRouteText] = useState(atcRouteOverride || ofp?.atcRoute || "");
  useEffect(() => {
    setRouteText(atcRouteOverride ?? ofp?.atcRoute ?? "");
  }, [atcRouteOverride, ofp?.flightNo, ofp?.dep?.icao, ofp?.dest?.icao]);

  const [selectedFixIdent, setSelectedFixIdent] = useState("");
  const [customIdent, setCustomIdent] = useState("");
  const [customLat, setCustomLat] = useState("");
  const [customLon, setCustomLon] = useState("");
  const [customAirway, setCustomAirway] = useState("DCT");

  const waypointsList = useMemo(() => {
    if (Array.isArray(customWaypoints) && customWaypoints.length >= 2) {
      return customWaypoints;
    }
    return ofp?.pointsRaw || [];
  }, [customWaypoints, ofp?.pointsRaw]);

  // Handle parsing entered route string
  const handleParseRoute = () => {
    if (!routeText.trim()) return;
    const parsed = parseAtsRouteString(routeText, ofp.dep, ofp.dest);
    onUpdateCustomWaypoints(parsed);
    onChangeAtcRoute(routeText.toUpperCase());
    showToast(lbl("تم تحليل المسار وتحديث نقاط العبور", "Route parsed and waypoints updated"), "success");
  };

  // Add a waypoint from known catalog
  const handleAddKnownFix = () => {
    if (!selectedFixIdent || !ofp) return;
    const fix = KNOWN_AIRWAYS_FIXES.find((f) => f.ident === selectedFixIdent);
    if (!fix) return;

    const baseList = waypointsList.filter((w) => w.ident !== "-TOC-" && w.ident !== "-TOD-");
    if (baseList.length < 2) return;
    const dest = baseList[baseList.length - 1];
    const rest = baseList.slice(0, baseList.length - 1);

    const updated = [
      ...rest,
      {
        ident: fix.ident,
        airway: customAirway || "DCT",
        lat: fix.lat,
        lon: fix.lon,
        freq: fix.freq || "",
        phase: "CRZ",
      },
      dest,
    ];

    const rebuilt = rebuildWaypointsSequence(updated, ofp.dep, ofp.dest);
    onUpdateCustomWaypoints(rebuilt);
    onChangeAtcRoute(null);
    setSelectedFixIdent("");
    showToast(lbl(`تمت إضافة ${fix.ident}`, `Added waypoint ${fix.ident}`), "success");
  };

  // Add custom manual waypoint
  const handleAddManualFix = () => {
    if (!ofp) return;
    const ident = customIdent.trim().toUpperCase();
    const lat = Number(customLat);
    const lon = Number(customLon);
    if (!ident || !Number.isFinite(lat) || !Number.isFinite(lon)) {
      showToast(lbl("يرجى إدخال اسم وإحداثيات صحيحة", "Enter valid ident and lat/lon"), "warning");
      return;
    }

    const baseList = waypointsList.filter((w) => w.ident !== "-TOC-" && w.ident !== "-TOD-");
    if (baseList.length < 2) return;
    const dest = baseList[baseList.length - 1];
    const rest = baseList.slice(0, baseList.length - 1);

    const updated = [
      ...rest,
      {
        ident,
        airway: customAirway || "DCT",
        lat,
        lon,
        freq: "",
        phase: "CRZ",
      },
      dest,
    ];

    const rebuilt = rebuildWaypointsSequence(updated, ofp.dep, ofp.dest);
    onUpdateCustomWaypoints(rebuilt);
    onChangeAtcRoute(null);
    setCustomIdent("");
    setCustomLat("");
    setCustomLon("");
    showToast(lbl(`تمت إضافة ${ident}`, `Added custom waypoint ${ident}`), "success");
  };

  // Move waypoint up in sequence
  const handleMoveUp = (index) => {
    if (!ofp) return;
    const baseList = waypointsList.filter((w) => w.ident !== "-TOC-" && w.ident !== "-TOD-");
    if (index <= 1 || index >= baseList.length - 1) return;
    const temp = [...baseList];
    const item = temp[index];
    temp[index] = temp[index - 1];
    temp[index - 1] = item;
    const rebuilt = rebuildWaypointsSequence(temp, ofp.dep, ofp.dest);
    onUpdateCustomWaypoints(rebuilt);
    onChangeAtcRoute(null);
  };

  // Move waypoint down in sequence
  const handleMoveDown = (index) => {
    if (!ofp) return;
    const baseList = waypointsList.filter((w) => w.ident !== "-TOC-" && w.ident !== "-TOD-");
    if (index < 1 || index >= baseList.length - 2) return;
    const temp = [...baseList];
    const item = temp[index];
    temp[index] = temp[index + 1];
    temp[index + 1] = item;
    const rebuilt = rebuildWaypointsSequence(temp, ofp.dep, ofp.dest);
    onUpdateCustomWaypoints(rebuilt);
    onChangeAtcRoute(null);
  };

  // Delete waypoint
  const handleDeleteWaypoint = (index) => {
    if (!ofp) return;
    const baseList = waypointsList.filter((w) => w.ident !== "-TOC-" && w.ident !== "-TOD-");
    if (index === 0 || index === baseList.length - 1) {
      showToast(lbl("لا يمكن حذف نقطة الإقلاع أو الوصول", "Cannot delete departure or arrival"), "warning");
      return;
    }
    const filtered = baseList.filter((_, idx) => idx !== index);
    const rebuilt = rebuildWaypointsSequence(filtered, ofp.dep, ofp.dest);
    onUpdateCustomWaypoints(rebuilt);
    onChangeAtcRoute(null);
    showToast(lbl("تم حذف النقطة", "Waypoint removed"), "info");
  };

  // Reset to Great Circle direct route
  const handleResetDirect = () => {
    onUpdateCustomWaypoints(null);
    onChangeAtcRoute(null);
    setRouteText("");
    showToast(lbl("تمت إعادة تعيين المسار المباشر", "Reset to direct Great Circle"), "info");
  };

  const cleanDisplayList = waypointsList.filter((w) => w.ident !== "-TOC-" && w.ident !== "-TOD-");

  return (
    <div className="space-y-4">
      {/* Route Text & Action Bar */}
      <div className="rounded-xl p-4 space-y-3" style={cardStyle}>
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <Compass className="w-4 h-4 text-sky-500" />
            <h4 className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
              {lbl("محرر مسار الـ ATS (Route String Editor)", "ATS Route String Editor")}
            </h4>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleResetDirect}
              className="px-2.5 py-1 rounded text-xs font-semibold border flex items-center gap-1 cursor-pointer"
              style={{ borderColor: "var(--border-default)", color: "var(--text-muted)" }}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{lbl("إعادة تعيين المسار", "Reset Route")}</span>
            </button>
            <button
              type="button"
              onClick={handleParseRoute}
              className="px-3 py-1 rounded text-xs font-bold text-white flex items-center gap-1 cursor-pointer shadow-xs"
              style={{ background: "var(--brand-gradient)" }}
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>{lbl("تطبيق وتحليل المسار", "Parse & Apply Route")}</span>
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <Input
            value={routeText}
            onChange={(e) => setRouteText(e.target.value.toUpperCase())}
            placeholder="e.g. TRO A18 IZD DCT DERJE"
            className="font-mono text-xs uppercase"
          />
          <div className="flex items-center gap-2 flex-wrap text-[11px]" style={{ color: "var(--text-muted)" }}>
            <span>{lbl("قوالب مسارات جاهزة:", "Quick Presets:")}</span>
            <button
              type="button"
              onClick={() => setRouteText("DCT")}
              className="hover:underline font-mono text-sky-500 cursor-pointer"
            >
              [Direct DCT]
            </button>
            <span>·</span>
            <button
              type="button"
              onClick={() => setRouteText("TRO A18 IZD DCT")}
              className="hover:underline font-mono text-sky-500 cursor-pointer"
            >
              [Via A18 Coast]
            </button>
            <span>·</span>
            <button
              type="button"
              onClick={() => setRouteText("TRO DCT SRT DCT BNA")}
              className="hover:underline font-mono text-sky-500 cursor-pointer"
            >
              [Tripoli-Sirte-Benghazi]
            </button>
            <span>·</span>
            <button
              type="button"
              onClick={() => setRouteText("TRO DCT SEB DCT KUF")}
              className="hover:underline font-mono text-sky-500 cursor-pointer"
            >
              [Southern Corridor]
            </button>
          </div>
        </div>
      </div>

      {/* Add Waypoints Bar */}
      <div className="rounded-xl p-4 space-y-3" style={cardStyle}>
        <h4 className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
          {lbl("إضافة نقطة عبور للمسار (Add Waypoint)", "Add Route Waypoint")}
        </h4>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          {/* Select Known Regional Fix */}
          <div className="md:col-span-5 space-y-1">
            <label className="text-[11px] font-semibold" style={{ color: "var(--text-muted)" }}>
              {lbl("اختر نقطة إقليمية معروفة (VOR / FIX)", "Known Regional Navaid / Fix")}
            </label>
            <div className="flex items-center gap-1.5">
              <Select
                value={selectedFixIdent}
                onChange={(e) => setSelectedFixIdent(e.target.value)}
                className="text-xs font-mono h-8"
              >
                <option value="">{lbl("— اختر نقطة —", "— Select Waypoint —")}</option>
                {KNOWN_AIRWAYS_FIXES.map((f, idx) => (
                  <option key={`${f.ident}-${f.type || ""}-${idx}`} value={f.ident}>
                    {f.ident} ({f.type}) — {f.name}
                  </option>
                ))}
              </Select>
              <button
                type="button"
                onClick={handleAddKnownFix}
                disabled={!selectedFixIdent}
                className="px-3 py-1.5 h-8 rounded text-xs font-bold text-white shrink-0 cursor-pointer disabled:opacity-40"
                style={{ background: "var(--brand-gradient)" }}
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Or Manual Coordinates */}
          <div className="md:col-span-7 space-y-1">
            <label className="text-[11px] font-semibold" style={{ color: "var(--text-muted)" }}>
              {lbl("أو أدخل نقطة مخصصة (اسم + إحداثيات)", "Or Custom Waypoint (Ident + Lat/Lon)")}
            </label>
            <div className="grid grid-cols-4 gap-1.5">
              <Input
                placeholder="Ident"
                value={customIdent}
                onChange={(e) => setCustomIdent(e.target.value.toUpperCase())}
                className="text-xs font-mono h-8"
              />
              <Input
                placeholder="Airway"
                value={customAirway}
                onChange={(e) => setCustomAirway(e.target.value.toUpperCase())}
                className="text-xs font-mono h-8"
              />
              <Input
                placeholder="Lat e.g. 31.4"
                value={customLat}
                onChange={(e) => setCustomLat(e.target.value)}
                className="text-xs font-mono h-8"
              />
              <div className="flex items-center gap-1">
                <Input
                  placeholder="Lon e.g. 14.2"
                  value={customLon}
                  onChange={(e) => setCustomLon(e.target.value)}
                  className="text-xs font-mono h-8"
                />
                <button
                  type="button"
                  onClick={handleAddManualFix}
                  className="px-2.5 py-1.5 h-8 rounded text-xs font-bold text-white shrink-0 cursor-pointer"
                  style={{ background: "var(--brand-gradient)" }}
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Waypoint Table */}
      <div className="rounded-xl p-4 space-y-3" style={cardStyle}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Navigation className="w-4 h-4 text-sky-500" />
            <h4 className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
              {lbl("تسلسل نقاط مسار الرحلة (Flight Waypoints Sequence)", "Route Waypoints Sequence")}
            </h4>
          </div>
          <span className="text-[11px] font-mono text-slate-400">
            {cleanDisplayList.length} {lbl("نقاط", "Waypoints")} · {ofp.routeDistNm} NM
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-start">
            <thead>
              <tr className="border-b text-[11px] font-bold uppercase" style={{ borderColor: "var(--border-default)", color: "var(--text-muted)" }}>
                <th className="py-2 px-2 text-start">#</th>
                <th className="py-2 px-2 text-start">{lbl("المعرف", "Ident")}</th>
                <th className="py-2 px-2 text-start">{lbl("الممر الجوي", "Airway")}</th>
                <th className="py-2 px-2 text-center">{lbl("المرحلة", "Phase")}</th>
                <th className="py-2 px-2 text-center">{lbl("الإحداثيات", "Coordinates")}</th>
                <th className="py-2 px-2 text-end">{lbl("المسافة (NM)", "Leg Dist")}</th>
                <th className="py-2 px-2 text-center">{lbl("الترتيب والإجراءات", "Reorder & Delete")}</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: "var(--border-default)" }}>
              {cleanDisplayList.map((wp, idx) => {
                const isStart = idx === 0;
                const isEnd = idx === cleanDisplayList.length - 1;
                return (
                  <tr key={`${wp.ident}-${idx}`} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2 px-2 font-mono text-slate-400">{idx + 1}</td>
                    <td className="py-2 px-2 font-mono font-bold text-sky-600 dark:text-sky-400">
                      {wp.ident}
                      {isStart && <span className="ms-1.5 text-[9.5px] px-1 rounded bg-emerald-500 text-white font-sans">DEP</span>}
                      {isEnd && <span className="ms-1.5 text-[9.5px] px-1 rounded bg-rose-500 text-white font-sans">ARR</span>}
                    </td>
                    <td className="py-2 px-2 font-mono">{wp.airway || (isStart ? "SID" : isEnd ? "STAR" : "DCT")}</td>
                    <td className="py-2 px-2 text-center font-mono text-[11px]">{wp.phase || (isStart ? "DEP" : isEnd ? "ARR" : "CRZ")}</td>
                    <td className="py-2 px-2 text-center font-mono text-[11px] text-slate-400">
                      {Number(wp.lat).toFixed(3)}°, {Number(wp.lon).toFixed(3)}°
                    </td>
                    <td className="py-2 px-2 text-end font-mono tabular-nums">{wp.legDist || 0} NM</td>
                    <td className="py-2 px-2 text-center">
                      {!isStart && !isEnd ? (
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleMoveUp(idx)}
                            disabled={idx <= 1}
                            className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-20 cursor-pointer"
                            title="Move Up"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveDown(idx)}
                            disabled={idx >= cleanDisplayList.length - 2}
                            className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-20 cursor-pointer"
                            title="Move Down"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteWaypoint(idx)}
                            className="p-1 rounded text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                            title="Remove"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <span className="text-[10px] text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
 * 3. ACTUAL TIMES & FUEL PERFORMANCE LOGGER VIEW
 * ═══════════════════════════════════════════════════════════ */
export function PpsActualTimesLoggerView({
  ofp,
  sector,
  actualTimesInput,
  onUpdateActualTimes,
  lbl,
}) {
  const currentActuals = actualTimesInput || ofp?.actualPerformance?.raw || {};
  const flightKey = sector?.key || ofp?.flightNo || "";

  const [form, setForm] = useState({
    out: currentActuals.bloff || currentActuals.out || "",
    off: currentActuals.takeoff || currentActuals.off || "",
    on: currentActuals.on || currentActuals.landing || currentActuals.onTouch || currentActuals.ab || "",
    in: currentActuals.blon || currentActuals.in || "",
    rampFuel: currentActuals.rampFuel ?? "",
    takeoffFuel: currentActuals.takeoffFuel ?? "",
    landingFuel: currentActuals.landingFuel ?? "",
    blockInFuel: currentActuals.blockInFuel ?? currentActuals.remain ?? "",
  });

  useEffect(() => {
    const src = actualTimesInput || ofp?.actualPerformance?.raw || {};
    setForm({
      out: src.bloff || src.out || "",
      off: src.takeoff || src.off || "",
      on: src.on || src.landing || src.onTouch || src.ab || "",
      in: src.blon || src.in || "",
      rampFuel: src.rampFuel ?? "",
      takeoffFuel: src.takeoffFuel ?? "",
      landingFuel: src.landingFuel ?? "",
      blockInFuel: src.blockInFuel ?? src.remain ?? "",
    });
  }, [flightKey]);

  const perf = ofp?.actualPerformance;

  const handleChange = (k, v) => {
    setForm((prev) => {
      const updated = { ...prev, [k]: v };
      onUpdateActualTimes(updated);
      return updated;
    });
  };

  const handleSaveActuals = () => {
    if (flightKey) {
      const existing = readFlightPlanActuals();
      saveFlightPlanActuals({ ...existing, [flightKey]: form });
      showToast(lbl("تم حفظ الأزمنة والوقود الفعلي في الفلايت بلان", "Actual times and fuel saved to flight plan"), "success");
    }
  };

  const handleClear = () => {
    const empty = { out: "", off: "", on: "", in: "", rampFuel: "", takeoffFuel: "", landingFuel: "", blockInFuel: "" };
    setForm(empty);
    onUpdateActualTimes(empty);
    showToast(lbl("تمت إعادة ضبط الأزمنة", "Actuals cleared"), "info");
  };

  return (
    <div className="space-y-4">
      {/* Flight Info Header */}
      <div className="rounded-xl p-4 flex flex-wrap items-center justify-between gap-2" style={cardStyle}>
        <div>
          <div className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
            {lbl("تسجيل زمن الرحلة والوقود الفعلي (Actuals & Fuel Burn Engine)", "Flight Times & Fuel Actuals Engine")}
          </div>
          <div className="text-[11px] font-mono mt-0.5" style={{ color: "var(--text-muted)" }}>
            {ofp.flightNo} · {ofp.dep.icao} ➔ {ofp.dest.icao} · Planned EET: {ofp.fuelPlan?.trip?.time} · Planned Trip Burn: {ofp.fuelPlan?.trip?.wt} {ofp.weightUnit}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleClear}
            className="px-2.5 py-1 rounded text-xs font-semibold border cursor-pointer"
            style={{ borderColor: "var(--border-default)", color: "var(--text-muted)" }}
          >
            <RotateCcw className="w-3.5 h-3.5 inline me-1" />
            <span>{lbl("مسح", "Clear")}</span>
          </button>
          <button
            type="button"
            onClick={handleSaveActuals}
            className="px-3 py-1 rounded text-xs font-bold text-white flex items-center gap-1 cursor-pointer shadow-xs"
            style={{ background: "var(--brand-gradient)" }}
          >
            <Save className="w-3.5 h-3.5" />
            <span>{lbl("حفظ في خطة الطيران", "Save to OFP")}</span>
          </button>
        </div>
      </div>

      {/* KPI Calculated Indicators */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {/* Airborne Flight Time */}
        <div className="rounded-xl p-3.5 space-y-1" style={cardStyle}>
          <div className="text-[11px] font-semibold" style={{ color: "var(--text-muted)" }}>
            {lbl("زمن الطيران الفعلي (FLT / Airborne)", "Actual Airborne Time")}
          </div>
          <div className="text-xl font-bold font-mono text-sky-500">
            {perf?.airborneTimeStr || "—"}
          </div>
          <div className="text-[11px] font-mono text-slate-400">
            {lbl("فارق المخطط:", "Plan Variance:")}{" "}
            <span
              className={
                (perf?.flightTimeVarianceMin || 0) > 0
                  ? "text-rose-500 font-bold"
                  : (perf?.flightTimeVarianceMin || 0) < 0
                  ? "text-emerald-500 font-bold"
                  : ""
              }
            >
              {perf?.flightTimeVarianceStr || "—"}
            </span>
          </div>
        </div>

        {/* Block Time */}
        <div className="rounded-xl p-3.5 space-y-1" style={cardStyle}>
          <div className="text-[11px] font-semibold" style={{ color: "var(--text-muted)" }}>
            {lbl("زمن البلوك الإجمالي (Block Time)", "Total Block Time (IN - OUT)")}
          </div>
          <div className="text-xl font-bold font-mono" style={{ color: "var(--text-primary)" }}>
            {perf?.blockTimeStr || "—"}
          </div>
          <div className="text-[11px] font-mono text-slate-400">
            Taxi Out: {perf?.taxiOutMin != null ? `${perf.taxiOutMin}m` : "—"} · In: {perf?.taxiInMin != null ? `${perf.taxiInMin}m` : "—"}
          </div>
        </div>

        {/* Actual Airborne Fuel Burn */}
        <div className="rounded-xl p-3.5 space-y-1" style={cardStyle}>
          <div className="text-[11px] font-semibold" style={{ color: "var(--text-muted)" }}>
            {lbl("استهلاك الوقود الفعلي (Airborne Burn)", "Actual Airborne Burn")}
          </div>
          <div className="text-xl font-bold font-mono text-emerald-500">
            {perf?.actualAirborneBurnDisplay != null ? `${perf.actualAirborneBurnDisplay.toLocaleString()} ${ofp.weightUnit}` : "—"}
          </div>
          <div className="text-[11px] font-mono text-slate-400">
            {lbl("فارق المخطط:", "Delta:")}{" "}
            {perf?.fuelVarianceDisplay != null ? (
              <span className={perf.fuelVarianceDisplay > 0 ? "text-rose-500 font-bold" : "text-emerald-500 font-bold"}>
                {perf.fuelVarianceDisplay > 0 ? `+${perf.fuelVarianceDisplay}` : perf.fuelVarianceDisplay} {ofp.weightUnit}
              </span>
            ) : "—"}
          </div>
        </div>

        {/* Average Fuel Flow Rate */}
        <div className="rounded-xl p-3.5 space-y-1" style={cardStyle}>
          <div className="text-[11px] font-semibold" style={{ color: "var(--text-muted)" }}>
            {lbl("معدل الحرق بالساعة (Avg Fuel Flow)", "Avg Fuel Flow Rate")}
          </div>
          <div className="text-xl font-bold font-mono" style={{ color: "var(--text-primary)" }}>
            {perf?.avgBurnPerHour ? `${perf.avgBurnPerHour.toLocaleString()} ${ofp.weightUnit}/h` : "—"}
          </div>
          <div className="text-[11px] font-mono text-slate-400">
            {lbl("المخطط:", "Planned:")} {ofp.perfProfile?.hourlyBurnKg} kg/h
          </div>
        </div>
      </div>

      {/* Input Form Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Actual Times Input Card */}
        <div className="rounded-xl p-4 space-y-3" style={cardStyle}>
          <div className="flex items-center gap-2 pb-2 border-b" style={{ borderColor: "var(--border-default)" }}>
            <Clock className="w-4 h-4 text-sky-500" />
            <h4 className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
              {lbl("أزمنة الرحلة الفعلية (OOOI Times)", "Actual Flight OOOI Times")}
            </h4>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block text-[11px] mb-1 font-semibold" style={{ color: "var(--text-muted)" }}>
                {lbl("OUT (بداية الحركة / Chocks Off)", "OUT (Chocks Off)")}
              </label>
              <Input
                type="time"
                value={form.out}
                onChange={(e) => handleChange("out", e.target.value)}
                className="font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] mb-1 font-semibold" style={{ color: "var(--text-muted)" }}>
                {lbl("OFF (الإقلاع / Wheels Up)", "OFF (Airborne / TO)")}
              </label>
              <Input
                type="time"
                value={form.off}
                onChange={(e) => handleChange("off", e.target.value)}
                className="font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] mb-1 font-semibold" style={{ color: "var(--text-muted)" }}>
                {lbl("ON (الهبوط / Touchdown)", "ON (Touchdown / LDG)")}
              </label>
              <Input
                type="time"
                value={form.on}
                onChange={(e) => handleChange("on", e.target.value)}
                className="font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] mb-1 font-semibold" style={{ color: "var(--text-muted)" }}>
                {lbl("IN (نهاية الحركة / Chocks On)", "IN (Chocks On)")}
              </label>
              <Input
                type="time"
                value={form.in}
                onChange={(e) => handleChange("in", e.target.value)}
                className="font-mono text-xs"
              />
            </div>
          </div>
        </div>

        {/* Actual Fuel Input Card */}
        <div className="rounded-xl p-4 space-y-3" style={cardStyle}>
          <div className="flex items-center gap-2 pb-2 border-b" style={{ borderColor: "var(--border-default)" }}>
            <Fuel className="w-4 h-4 text-emerald-500" />
            <h4 className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
              {lbl("كميات الوقود الفعلية (Actual Fuel Stages)", "Actual Fuel Stages")} ({ofp.weightUnit})
            </h4>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block text-[11px] mb-1 font-semibold" style={{ color: "var(--text-muted)" }}>
                {lbl("وقود الرامب (Ramp / Block Fuel)", "Ramp / Initial Fuel")}
              </label>
              <Input
                type="number"
                placeholder={String(ofp.fuelPlan?.plan?.wt || "")}
                value={form.rampFuel}
                onChange={(e) => handleChange("rampFuel", e.target.value)}
                className="font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] mb-1 font-semibold" style={{ color: "var(--text-muted)" }}>
                {lbl("وقود الإقلاع (Takeoff Fuel)", "Takeoff Fuel")}
              </label>
              <Input
                type="number"
                placeholder={String(ofp.massTable?.toFuel || "")}
                value={form.takeoffFuel}
                onChange={(e) => handleChange("takeoffFuel", e.target.value)}
                className="font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] mb-1 font-semibold" style={{ color: "var(--text-muted)" }}>
                {lbl("وقود الهبوط (Landing Fuel)", "Landing Fuel")}
              </label>
              <Input
                type="number"
                placeholder={String((ofp.massTable?.toFuel || 0) - (ofp.fuelPlan?.trip?.wt || 0))}
                value={form.landingFuel}
                onChange={(e) => handleChange("landingFuel", e.target.value)}
                className="font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] mb-1 font-semibold" style={{ color: "var(--text-muted)" }}>
                {lbl("وقود التوقف (Shutdown / Remain)", "Block In / Remain Fuel")}
              </label>
              <Input
                type="number"
                value={form.blockInFuel}
                onChange={(e) => handleChange("blockInFuel", e.target.value)}
                className="font-mono text-xs"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
 * 4. PER-AIRCRAFT FLIGHT PLANNING SETTINGS VIEW
 * ═══════════════════════════════════════════════════════════ */
export function PpsAircraftProfilesSettingsView({
  fleet = [],
  selectedReg,
  fpAircraftProfiles = {},
  onSaveProfiles,
  lbl,
}) {
  const [activeReg, setActiveReg] = useState(selectedReg || fleet[0]?.reg || "");

  const buildFormForReg = (reg) => {
    const ac = fleet.find((a) => a.reg === reg) || fleet[0];
    const custom = fpAircraftProfiles[reg] || {};
    const preset = getAircraftPerfProfile(ac);
    return {
      cruiseTas: custom.cruiseTas ?? preset.cruiseTas,
      climbTas: custom.climbTas ?? preset.climbTas,
      descentTas: custom.descentTas ?? preset.descentTas,
      hourlyBurnKg: custom.hourlyBurnKg ?? preset.hourlyBurnKg,
      climbBurnPerHr: custom.climbBurnPerHr ?? preset.climbBurnPerHr,
      descentBurnPerHr: custom.descentBurnPerHr ?? preset.descentBurnPerHr,
      taxiBurnPerMin: custom.taxiBurnPerMin ?? preset.taxiBurnPerMin,
      defaultFl: custom.defaultFl ?? preset.defaultFl,
      maxCeilingFl: custom.maxCeilingFl ?? preset.maxCeilingFl,
      fuelBiasPct: custom.fuelBiasPct ?? 0,
      cruiseSpeedLabel: custom.cruiseSpeedLabel ?? preset.cruiseSpeedLabel,
      equip: custom.equip ?? preset.equip,
      pbn: custom.pbn ?? preset.pbn,
      transponder: custom.transponder ?? preset.transponder ?? "SB1",
      color: custom.color ?? preset.color ?? "WHITE",
      reserveMin: custom.reserveMin ?? preset.reserveMin ?? 30,
      contingencyPct: custom.contingencyPct ?? preset.contingencyPct ?? 5,
    };
  };

  const [form, setForm] = useState(() => buildFormForReg(activeReg));

  useEffect(() => {
    const targetReg = selectedReg && fleet.some((a) => a.reg === selectedReg)
      ? selectedReg
      : activeReg || fleet[0]?.reg || "";
    if (targetReg && targetReg !== activeReg) {
      setActiveReg(targetReg);
    }
    setForm(buildFormForReg(targetReg));
  }, [selectedReg, fpAircraftProfiles, fleet.length]);

  // When activeReg changes, load that aircraft's values
  const handleSelectReg = (reg) => {
    setActiveReg(reg);
    setForm(buildFormForReg(reg));
  };

  const handleApplyPreset = (presetKey) => {
    const p = AIRCRAFT_FP_PRESETS[presetKey];
    if (!p) return;
    setForm((prev) => ({
      ...prev,
      cruiseTas: p.cruiseTas,
      climbTas: p.climbTas,
      descentTas: p.descentTas,
      hourlyBurnKg: p.hourlyBurnKg,
      climbBurnPerHr: p.climbBurnPerHr,
      descentBurnPerHr: p.descentBurnPerHr,
      taxiBurnPerMin: p.taxiBurnPerMin,
      defaultFl: p.defaultFl,
      maxCeilingFl: p.maxCeilingFl,
      cruiseSpeedLabel: p.cruiseSpeedLabel,
      equip: p.equip,
      pbn: p.pbn,
      transponder: p.transponder || "SB1",
      color: p.color || "WHITE",
    }));
    showToast(lbl(`تم تحميل قالب ${p.label}`, `Loaded ${p.label} preset`), "success");
  };

  const handleSave = () => {
    if (!activeReg) return;
    const updated = {
      ...fpAircraftProfiles,
      [activeReg]: {
        ...form,
        updatedAt: new Date().toISOString(),
      },
    };
    saveFlightPlanAircraftProfiles(updated);
    onSaveProfiles(updated);
    showToast(lbl(`تم حفظ إعدادات أداء الطائرة ${activeReg}`, `Aircraft ${activeReg} flight planning settings saved`), "success");
  };

  return (
    <div className="space-y-4">
      {/* Header Selector & Actions */}
      <div className="rounded-xl p-4 flex flex-wrap items-center justify-between gap-3" style={cardStyle}>
        <div className="flex items-center gap-3">
          <Plane className="w-5 h-5 text-sky-500" />
          <div>
            <h3 className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
              {lbl("إعدادات أداء الطائرات في خطة الطيران (Aircraft Profiles)", "Aircraft Performance Profiles")}
            </h3>
            <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
              {lbl("تخصيص سرعات العبور، معدلات استهلاك الوقود، وانحراف الوقود لكل طائرة مسجلة", "Custom speeds, fuel burns, and fuel bias for each aircraft")}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-semibold" style={{ color: "var(--text-muted)" }}>
              {lbl("الطائرة:", "Aircraft:")}
            </span>
            <Select
              value={activeReg}
              onChange={(e) => handleSelectReg(e.target.value)}
              className="h-8 text-xs font-mono font-bold py-0"
            >
              {fleet.map((a) => (
                <option key={a.reg} value={a.reg}>
                  {a.reg} — {a.type || a.icaoCode || "Jet"}
                </option>
              ))}
            </Select>
          </div>

          <button
            type="button"
            onClick={handleSave}
            className="px-3.5 py-1.5 rounded-lg text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer shadow-xs"
            style={{ background: "var(--brand-gradient)" }}
          >
            <Save className="w-3.5 h-3.5" />
            <span>{lbl("حفظ إعدادات الطائرة", "Save Profile")}</span>
          </button>
        </div>
      </div>

      {/* Preset Loader */}
      <div className="rounded-xl p-3.5 flex items-center justify-between gap-2 flex-wrap" style={innerStyle}>
        <div className="text-xs font-bold flex items-center gap-1.5" style={{ color: "var(--text-primary)" }}>
          <Sparkles className="w-4 h-4 text-amber-500" />
          <span>{lbl("تحميل قالب قياسي لطراز الطائرة:", "Load Aircraft Preset:")}</span>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          {Object.keys(AIRCRAFT_FP_PRESETS).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => handleApplyPreset(k)}
              className="px-2.5 py-1 rounded text-[11px] font-semibold border cursor-pointer hover:bg-sky-50 dark:hover:bg-slate-800"
              style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
            >
              {AIRCRAFT_FP_PRESETS[k].label}
            </button>
          ))}
        </div>
      </div>

      {/* Grouped Parameters Form */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Group 1: Speeds & Altitudes */}
        <div className="rounded-xl p-4 space-y-3" style={cardStyle}>
          <div className="flex items-center gap-2 pb-2 border-b" style={{ borderColor: "var(--border-default)" }}>
            <Compass className="w-4 h-4 text-sky-500" />
            <h4 className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
              {lbl("السرعات والارتفاعات", "Speeds & Flight Levels")}
            </h4>
          </div>

          <div className="space-y-2.5 text-xs">
            <div>
              <label className="block text-[11px] mb-1 font-semibold" style={{ color: "var(--text-muted)" }}>
                {lbl("مستوى العبور الافتراضي (Default FL)", "Default Cruise FL")}
              </label>
              <Input
                type="number"
                value={form.defaultFl}
                onChange={(e) => setForm({ ...form, defaultFl: Number(e.target.value) })}
                className="font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] mb-1 font-semibold" style={{ color: "var(--text-muted)" }}>
                {lbl("أقصى ارتفاع معتمد (Max Ceiling FL)", "Max Certified Ceiling FL")}
              </label>
              <Input
                type="number"
                value={form.maxCeilingFl}
                onChange={(e) => setForm({ ...form, maxCeilingFl: Number(e.target.value) })}
                className="font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] mb-1 font-semibold" style={{ color: "var(--text-muted)" }}>
                {lbl("رمز جدول السرعة (Cruise Speed Mode)", "Cruise Speed Schedule")}
              </label>
              <Input
                value={form.cruiseSpeedLabel}
                onChange={(e) => setForm({ ...form, cruiseSpeedLabel: e.target.value })}
                className="font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] mb-1 font-semibold" style={{ color: "var(--text-muted)" }}>
                {lbl("سرعة العبور الحقيقية (Cruise TAS kt)", "Cruise TAS (kt)")}
              </label>
              <Input
                type="number"
                value={form.cruiseTas}
                onChange={(e) => setForm({ ...form, cruiseTas: Number(e.target.value) })}
                className="font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] mb-1 font-semibold" style={{ color: "var(--text-muted)" }}>
                {lbl("سرعة الصعود الحقيقية (Climb TAS kt)", "Climb TAS (kt)")}
              </label>
              <Input
                type="number"
                value={form.climbTas}
                onChange={(e) => setForm({ ...form, climbTas: Number(e.target.value) })}
                className="font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] mb-1 font-semibold" style={{ color: "var(--text-muted)" }}>
                {lbl("سرعة النزول الحقيقية (Descent TAS kt)", "Descent TAS (kt)")}
              </label>
              <Input
                type="number"
                value={form.descentTas}
                onChange={(e) => setForm({ ...form, descentTas: Number(e.target.value) })}
                className="font-mono text-xs"
              />
            </div>
          </div>
        </div>

        {/* Group 2: Fuel Consumption & Fuel Bias */}
        <div className="rounded-xl p-4 space-y-3" style={cardStyle}>
          <div className="flex items-center gap-2 pb-2 border-b" style={{ borderColor: "var(--border-default)" }}>
            <Fuel className="w-4 h-4 text-emerald-500" />
            <h4 className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
              {lbl("معدلات استهلاك الوقود وانحراف المحرك", "Fuel Flow & Fuel Bias Factor")}
            </h4>
          </div>

          <div className="space-y-2.5 text-xs">
            <div>
              <label className="block text-[11px] mb-1 font-semibold text-sky-600 dark:text-sky-400 font-bold">
                {lbl("انحراف الوقود (Engine Fuel Bias %)", "Fuel Bias Factor % (Engine Degradation)")}
              </label>
              <div className="flex items-center gap-1.5">
                <Input
                  type="number"
                  step="0.5"
                  value={form.fuelBiasPct}
                  onChange={(e) => setForm({ ...form, fuelBiasPct: Number(e.target.value) })}
                  className="font-mono text-xs font-bold"
                />
                <span className="text-xs font-bold font-mono">%</span>
              </div>
              <p className="text-[10px] text-slate-400 mt-0.5">
                {lbl("معامل تدهور المحركات القديمة (e.g. +3.0% لاستهلاك وقود إضافي)", "Compensates for engine age/wear")}
              </p>
            </div>
            <div>
              <label className="block text-[11px] mb-1 font-semibold" style={{ color: "var(--text-muted)" }}>
                {lbl("استهلاك العبور بالساعة (Hourly Cruise Burn kg/h)", "Hourly Cruise Burn (kg/h)")}
              </label>
              <Input
                type="number"
                value={form.hourlyBurnKg}
                onChange={(e) => setForm({ ...form, hourlyBurnKg: Number(e.target.value) })}
                className="font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] mb-1 font-semibold" style={{ color: "var(--text-muted)" }}>
                {lbl("استهلاك الصعود بالساعة (Climb Burn kg/h)", "Climb Burn (kg/h)")}
              </label>
              <Input
                type="number"
                value={form.climbBurnPerHr}
                onChange={(e) => setForm({ ...form, climbBurnPerHr: Number(e.target.value) })}
                className="font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] mb-1 font-semibold" style={{ color: "var(--text-muted)" }}>
                {lbl("استهلاك النزول بالساعة (Descent Burn kg/h)", "Descent Burn (kg/h)")}
              </label>
              <Input
                type="number"
                value={form.descentBurnPerHr}
                onChange={(e) => setForm({ ...form, descentBurnPerHr: Number(e.target.value) })}
                className="font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] mb-1 font-semibold" style={{ color: "var(--text-muted)" }}>
                {lbl("استهلاك التاكسي بالدقيقة (Taxi Burn kg/min)", "Taxi Burn (kg/min)")}
              </label>
              <Input
                type="number"
                step="0.1"
                value={form.taxiBurnPerMin}
                onChange={(e) => setForm({ ...form, taxiBurnPerMin: Number(e.target.value) })}
                className="font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] mb-1 font-semibold" style={{ color: "var(--text-muted)" }}>
                {lbl("الاحتياطي النهائي (Final Reserve min)", "Final Reserve (min)")}
              </label>
              <Input
                type="number"
                value={form.reserveMin}
                onChange={(e) => setForm({ ...form, reserveMin: Number(e.target.value) })}
                className="font-mono text-xs"
              />
            </div>
          </div>
        </div>

        {/* Group 3: ICAO Flight Plan Identifiers */}
        <div className="rounded-xl p-4 space-y-3" style={cardStyle}>
          <div className="flex items-center gap-2 pb-2 border-b" style={{ borderColor: "var(--border-default)" }}>
            <Sliders className="w-4 h-4 text-amber-500" />
            <h4 className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
              {lbl("مواصفات وتجهيزات الـ ICAO", "ICAO Equipment & Specs")}
            </h4>
          </div>

          <div className="space-y-2.5 text-xs">
            <div>
              <label className="block text-[11px] mb-1 font-semibold" style={{ color: "var(--text-muted)" }}>
                {lbl("أجهزة الملاحة (Item 10a Equipment)", "Item 10a Equipment")}
              </label>
              <Input
                value={form.equip}
                onChange={(e) => setForm({ ...form, equip: e.target.value.toUpperCase() })}
                className="font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] mb-1 font-semibold" style={{ color: "var(--text-muted)" }}>
                {lbl("مواصفات الملاحة (Item 18 PBN)", "Item 18 PBN Capabilities")}
              </label>
              <Input
                value={form.pbn}
                onChange={(e) => setForm({ ...form, pbn: e.target.value.toUpperCase() })}
                className="font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] mb-1 font-semibold" style={{ color: "var(--text-muted)" }}>
                {lbl("جهاز الإرسال (Transponder Type)", "Transponder Mode")}
              </label>
              <Input
                value={form.transponder}
                onChange={(e) => setForm({ ...form, transponder: e.target.value.toUpperCase() })}
                className="font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] mb-1 font-semibold" style={{ color: "var(--text-muted)" }}>
                {lbl("لون وعلامات الطائرة (Aircraft Color)", "Color & Markings")}
              </label>
              <Input
                value={form.color}
                onChange={(e) => setForm({ ...form, color: e.target.value.toUpperCase() })}
                className="font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] mb-1 font-semibold" style={{ color: "var(--text-muted)" }}>
                {lbl("نسبة الوقود الطارئ (Contingency %)", "Contingency Fuel %")}
              </label>
              <Input
                type="number"
                value={form.contingencyPct}
                onChange={(e) => setForm({ ...form, contingencyPct: Number(e.target.value) })}
                className="font-mono text-xs"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
