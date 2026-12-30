/* ═══════════════════════════════════════════════════════════
 * DEDICATED LOADSHEET WORKSPACE VIEW (Full-Page Mass & Balance + Limit CG Envelope + Archive)
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useMemo } from "react";
import {
  Scale,
  Printer,
  Save,
  AlertTriangle,
  CheckCircle2,
  History,
  Eye,
  Trash2,
  Briefcase,
  FileText,
  Users,
  Package,
  Fuel,
  Plane,
} from "lucide-react";
import { Input } from "./ui/Input";
import { showToast } from "../utils/dialog";

const cardStyle = {
  backgroundColor: "var(--bg-card)",
  border: "1px solid var(--border-default)",
};

export function LoadsheetWorkspaceView({
  selectedReg,
  selectedAircraft,
  activeConfig,
  input,
  setInput,
  result,
  ofp,
  records = [],
  canCreate,
  canPrint,
  canDelete,
  canStamp,
  handleEqualDistributePax,
  handleSaveLoadsheet,
  handlePrintLoadsheet,
  handleDeleteRecord,
  onLoadRecord,
  onOpenCompletePackage,
  CgEnvelopeChartComponent,
  lbl,
}) {
  const [subView, setSubView] = useState("calc"); // "calc" | "archive"

  const density = Number(activeConfig?.fuelDensity) || 0.8;
  const displayFuel = (kgVal) =>
    input.fuelInputMode === "L"
      ? Math.round((Number(kgVal) || 0) / density)
      : Math.round(Number(kgVal) || 0);
  const parseFuelToKg = (val) => {
    const n = Math.max(0, Number(val) || 0);
    return input.fuelInputMode === "L" ? Math.round(n * density) : Math.round(n);
  };

  const maxCabinPax = useMemo(
    () =>
      ofp?.configMaxPax ||
      (result.zoneBreakdown || []).reduce((s, z) => s + (Number(z.maxPax) || 0), 0),
    [ofp, result.zoneBreakdown]
  );

  const totalZoneMoment = useMemo(
    () =>
      (result.zoneBreakdown || []).reduce(
        (s, z) => s + (Number(z.weight) || 0) * (Number(z.arm) || 0),
        0
      ),
    [result.zoneBreakdown]
  );

  const totalHoldMax = useMemo(
    () => (result.holdBreakdown || []).reduce((s, h) => s + (Number(h.maxKg) || 0), 0),
    [result.holdBreakdown]
  );

  const totalHoldMoment = useMemo(
    () =>
      (result.holdBreakdown || []).reduce(
        (s, h) => s + (Number(h.weight) || 0) * (Number(h.arm) || 0),
        0
      ),
    [result.holdBreakdown]
  );

  const zfwMargin = activeConfig?.mzfw ? activeConfig.mzfw - result.zfw : null;
  const towMargin = activeConfig?.mtow ? activeConfig.mtow - result.tow : null;
  const lwMargin = activeConfig?.mlw ? activeConfig.mlw - result.lw : null;
  const rwLimit = activeConfig?.mrw || activeConfig?.mtow || null;
  const rwMargin = rwLimit ? rwLimit - result.rw : null;

  const fullBreakdownRows = [
    {
      label: "BEW",
      desc: lbl("الوزن الفارغ", "Basic Empty"),
      wt: result.bew,
      max: null,
      margin: null,
      arm: activeConfig?.bewArm ?? null,
      cg: null,
      bounds: null,
      ok: true,
    },
    {
      label: "DOW",
      desc: lbl("التشغيلي الجاف", "Dry Operating"),
      wt: result.dow,
      max: null,
      margin: null,
      arm: result.dowArm,
      cg: result.dowCg,
      bounds: null,
      ok: true,
    },
    {
      label: "ZFW",
      desc: lbl("بدون وقود", "Zero Fuel"),
      wt: result.zfw,
      max: activeConfig?.mzfw || null,
      margin: zfwMargin,
      arm: result.zfwArm,
      cg: result.zfwCg,
      bounds: result.zfwBounds,
      ok: result.zfwCgOk && (!activeConfig?.mzfw || result.zfw <= activeConfig.mzfw),
    },
    {
      label: "RW",
      desc: lbl("التاكسي", "Ramp Wt"),
      wt: result.rw,
      max: rwLimit,
      margin: rwMargin,
      arm: null,
      cg: null,
      bounds: null,
      ok: !(rwLimit > 0 && result.rw > rwLimit),
    },
    {
      label: "TOW",
      desc: lbl("الإقلاع", "Takeoff Wt"),
      wt: result.tow,
      max: activeConfig?.mtow || null,
      margin: towMargin,
      arm: result.towArm,
      cg: result.towCg,
      bounds: result.towBounds,
      ok: result.towCgOk && (!activeConfig?.mtow || result.tow <= activeConfig.mtow),
    },
    {
      label: "LW",
      desc: lbl("الهبوط", "Landing Wt"),
      wt: result.lw,
      max: activeConfig?.mlw || null,
      margin: lwMargin,
      arm: result.lwArm,
      cg: result.lwCg,
      bounds: result.lwBounds,
      ok: result.lwCgOk && (!activeConfig?.mlw || result.lw <= activeConfig.mlw),
    },
  ];

  const unit = result.weightUnit || "kg";
  const cgUnit = result.cgUnit || "%MAC";

  return (
    <div className="flex flex-col gap-2 fade-in">
      {/* Slim Full-Width Top Control Ribbon */}
      <div
        className="rounded-lg px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2"
        style={cardStyle}
      >
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <Scale className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
            <span className="text-[12px] font-extrabold truncate" style={{ color: "var(--text-primary)" }}>
              {lbl("مركز الوزن والتوازن والإنفلوب", "Mass & Balance / Loadsheet Workbench")}
            </span>
            <span className="text-[11px] font-mono hidden md:inline" style={{ color: "var(--text-muted)" }}>
              · {selectedReg} ({selectedAircraft?.type || activeConfig?.presetKey || "ACFT"}) · {input.flightNo || "FLT"} · {input.dep || "DEP"}➔{input.arr || "ARR"}
            </span>
          </div>

          <div
            className="flex items-center gap-0.5 p-0.5 rounded-md border shrink-0"
            style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
          >
            <button
              type="button"
              onClick={() => setSubView("calc")}
              className={`px-2.5 py-0.5 rounded text-[11px] font-bold cursor-pointer transition whitespace-nowrap ${
                subView === "calc" ? "bg-[#16325c] text-white" : ""
              }`}
              style={subView === "calc" ? undefined : { color: "var(--text-muted)" }}
            >
              {lbl("الحساب والتوزيع الكامل", "Full Loadsheet")}
            </button>
            <button
              type="button"
              onClick={() => setSubView("archive")}
              className={`px-2.5 py-0.5 rounded text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition whitespace-nowrap ${
                subView === "archive" ? "bg-[#16325c] text-white" : ""
              }`}
              style={subView === "archive" ? undefined : { color: "var(--text-muted)" }}
            >
              <History className="w-3 h-3" />
              <span className="font-mono tabular-nums">{lbl(`الأرشيف (${records.length})`, `Archive (${records.length})`)}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap px-2 py-0.5 rounded border ${
              result.withinLimits
                ? "text-emerald-600 dark:text-emerald-400 border-emerald-500/30 bg-emerald-500/10"
                : "text-rose-500 border-rose-500/30 bg-rose-500/10"
            }`}
          >
            {result.withinLimits ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
            <span>
              {result.withinLimits
                ? lbl("ضمن الحدود المسموحة", "WITHIN LIMITS")
                : lbl("تحذير: تجاوز حد", "LIMIT ALERT")}
            </span>
          </span>

          {canCreate && (
            <button
              type="button"
              onClick={handleSaveLoadsheet}
              className="h-7 px-2.5 rounded-md text-[11px] font-bold border inline-flex items-center gap-1 cursor-pointer hover:bg-slate-500/10 whitespace-nowrap"
              style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
            >
              <Save className="w-3 h-3 text-emerald-500" />
              <span>{lbl("حفظ", "Save")}</span>
            </button>
          )}

          {canPrint && (
            <button
              type="button"
              onClick={() => handlePrintLoadsheet(null, canStamp)}
              className="h-7 px-2.5 rounded-md text-[11px] font-bold bg-[#16325c] hover:bg-[#1e437a] text-white inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3 h-3" />
              <span>{lbl("طباعة + الإنفلوب", "Print + Envelope")}</span>
            </button>
          )}

          {ofp && onOpenCompletePackage && (
            <button
              type="button"
              onClick={onOpenCompletePackage}
              className="h-7 px-2.5 rounded-md text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Briefcase className="w-3 h-3" />
              <span>{lbl("ملف الرحلة", "Dossier")}</span>
            </button>
          )}
        </div>
      </div>

      {subView === "archive" ? (
        <div className="rounded-lg overflow-auto min-h-[460px]" style={cardStyle}>
          {records.length === 0 ? (
            <div className="py-12 text-center text-xs" style={{ color: "var(--text-muted)" }}>
              {lbl("لا توجد سجلات لودشيت محفوظة بعد", "No saved loadsheets yet")}
            </div>
          ) : (
            <table className="w-full text-[11.5px]">
              <thead style={{ backgroundColor: "var(--bg-app)", borderBottom: "1px solid var(--border-default)" }}>
                <tr>
                  {[
                    lbl("التسجيل", "Aircraft"),
                    lbl("الرحلة", "Flight"),
                    lbl("المسار", "Route"),
                    lbl("التاريخ", "Date"),
                    "PAX / Cargo",
                    "DOW",
                    "ZFW",
                    "TOW",
                    "LW",
                    lbl("الحالة", "Status"),
                    lbl("بواسطة", "Prepared By"),
                    lbl("إجراءات", "Actions"),
                  ].map((h, i) => (
                    <th key={i} className="px-2.5 py-1.5 text-start font-bold whitespace-nowrap" style={{ color: "var(--text-primary)" }}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {records.map((r) => (
                  <tr key={r.id} style={{ borderTop: "1px solid var(--border-default)" }} className="hover:bg-slate-500/5">
                    <td className="px-2.5 py-1.5 font-mono font-bold" style={{ color: "var(--text-primary)" }}>{r.reg}</td>
                    <td className="px-2.5 py-1.5 font-mono" style={{ color: "var(--text-primary)" }}>{r.flightNo || "—"}</td>
                    <td className="px-2.5 py-1.5 font-mono" style={{ color: "var(--text-muted)" }}>{r.dep || "—"} → {r.arr || "—"}</td>
                    <td className="px-2.5 py-1.5 font-mono tabular-nums" style={{ color: "var(--text-muted)" }}>{r.date}</td>
                    <td className="px-2.5 py-1.5 font-mono tabular-nums" style={{ color: "var(--text-muted)" }}>{r.result?.totalPax || 0} / {r.result?.totalCargoWeight || 0}</td>
                    <td className="px-2.5 py-1.5 font-mono tabular-nums">{r.result?.dow?.toLocaleString() || "—"}</td>
                    <td className="px-2.5 py-1.5 font-mono font-bold tabular-nums">{r.result?.zfw?.toLocaleString()}</td>
                    <td className="px-2.5 py-1.5 font-mono font-bold tabular-nums">{r.result?.tow?.toLocaleString()}</td>
                    <td className="px-2.5 py-1.5 font-mono font-bold tabular-nums">{r.result?.lw?.toLocaleString()}</td>
                    <td className="px-2.5 py-1.5 font-bold">
                      <span className={r.result?.withinLimits ? "text-emerald-600 dark:text-emerald-400" : "text-rose-500"}>
                        {r.result?.withinLimits ? "OK" : "LIMIT"}
                      </span>
                    </td>
                    <td className="px-2.5 py-1.5" style={{ color: "var(--text-muted)" }}>{r.preparedBy || "—"}</td>
                    <td className="px-2.5 py-1.5">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            onLoadRecord?.(r);
                            setSubView("calc");
                          }}
                          className="p-1 rounded bg-sky-500/15 text-sky-500 cursor-pointer"
                          title={lbl("تحميل لبيئة اللودشيت", "Load into Loadsheet")}
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        {canPrint && (
                          <button
                            type="button"
                            onClick={() => handlePrintLoadsheet(r, canStamp)}
                            className="p-1 rounded bg-emerald-500/15 text-emerald-500 cursor-pointer"
                            title={lbl("طباعة اللودشيت مع الإنفلوب", "Print Loadsheet with Limit Envelope")}
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => handleDeleteRecord(r)}
                            className="p-1 rounded bg-rose-500/15 text-rose-500 cursor-pointer"
                            title={lbl("حذف", "Delete")}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ) : (
        <>
          {/* Full-Page 6-KPI Aviation Weights & Balance Strip */}
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2">
            {/* 1. DOW */}
            <div className="rounded-lg px-2.5 py-2" style={cardStyle}>
              <div className="flex items-center justify-between text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
                <span>DOW</span>
                <span className="font-mono">CG {result.dowCg}{cgUnit}</span>
              </div>
              <div className="text-[15px] font-extrabold font-mono tabular-nums mt-0.5" style={{ color: "var(--text-primary)" }}>
                {result.dow.toLocaleString()} <span className="text-[10.5px] font-normal">{unit}</span>
              </div>
              <div className="text-[10px] font-mono tabular-nums truncate" style={{ color: "var(--text-muted)" }}>
                BEW {result.bew.toLocaleString()} + Crew/Pan {(result.crewWeight + result.pantryWt).toLocaleString()}
              </div>
            </div>

            {/* 2. ZFW */}
            <div className="rounded-lg px-2.5 py-2" style={cardStyle}>
              <div className="flex items-center justify-between text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
                <span className="text-amber-600 dark:text-amber-400">■ ZFW / MZFW</span>
                <span className="font-mono">{result.zfwCg}{cgUnit}</span>
              </div>
              <div
                className={`text-[15px] font-extrabold font-mono tabular-nums mt-0.5 ${
                  result.zfwCgOk && (!activeConfig?.mzfw || result.zfw <= activeConfig.mzfw)
                    ? ""
                    : "text-rose-500"
                }`}
                style={
                  result.zfwCgOk && (!activeConfig?.mzfw || result.zfw <= activeConfig.mzfw)
                    ? { color: "var(--text-primary)" }
                    : undefined
                }
              >
                {result.zfw.toLocaleString()} <span className="text-[10.5px] font-normal">{unit}</span>
              </div>
              <div className="text-[10px] font-mono tabular-nums truncate" style={{ color: "var(--text-muted)" }}>
                Max {activeConfig?.mzfw ? activeConfig.mzfw.toLocaleString() : "—"} · Mgn {zfwMargin != null ? `${zfwMargin >= 0 ? "+" : ""}${zfwMargin.toLocaleString()}` : "—"}
              </div>
            </div>

            {/* 3. TOW */}
            <div className="rounded-lg px-2.5 py-2" style={cardStyle}>
              <div className="flex items-center justify-between text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
                <span className="text-sky-600 dark:text-sky-400">◎ TOW / MTOW</span>
                <span className="font-mono">{result.towCg}{cgUnit}</span>
              </div>
              <div
                className={`text-[15px] font-extrabold font-mono tabular-nums mt-0.5 ${
                  result.towCgOk && (!activeConfig?.mtow || result.tow <= activeConfig.mtow)
                    ? ""
                    : "text-rose-500"
                }`}
                style={
                  result.towCgOk && (!activeConfig?.mtow || result.tow <= activeConfig.mtow)
                    ? { color: "var(--text-primary)" }
                    : undefined
                }
              >
                {result.tow.toLocaleString()} <span className="text-[10.5px] font-normal">{unit}</span>
              </div>
              <div className="text-[10px] font-mono tabular-nums truncate" style={{ color: "var(--text-muted)" }}>
                Max {activeConfig?.mtow ? activeConfig.mtow.toLocaleString() : "—"} · Mgn {towMargin != null ? `${towMargin >= 0 ? "+" : ""}${towMargin.toLocaleString()}` : "—"}
              </div>
            </div>

            {/* 4. LW */}
            <div className="rounded-lg px-2.5 py-2" style={cardStyle}>
              <div className="flex items-center justify-between text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
                <span className="text-emerald-600 dark:text-emerald-400">▲ LW / MLW</span>
                <span className="font-mono">{result.lwCg}{cgUnit}</span>
              </div>
              <div
                className={`text-[15px] font-extrabold font-mono tabular-nums mt-0.5 ${
                  result.lwCgOk && (!activeConfig?.mlw || result.lw <= activeConfig.mlw)
                    ? ""
                    : "text-rose-500"
                }`}
                style={
                  result.lwCgOk && (!activeConfig?.mlw || result.lw <= activeConfig.mlw)
                    ? { color: "var(--text-primary)" }
                    : undefined
                }
              >
                {result.lw.toLocaleString()} <span className="text-[10.5px] font-normal">{unit}</span>
              </div>
              <div className="text-[10px] font-mono tabular-nums truncate" style={{ color: "var(--text-muted)" }}>
                Max {activeConfig?.mlw ? activeConfig.mlw.toLocaleString() : "—"} · Mgn {lwMargin != null ? `${lwMargin >= 0 ? "+" : ""}${lwMargin.toLocaleString()}` : "—"}
              </div>
            </div>

            {/* 5. FUEL & RAMP */}
            <div className="rounded-lg px-2.5 py-2" style={cardStyle}>
              <div className="flex items-center justify-between text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
                <span>{lbl("الوقود", "BLOCK FUEL")}</span>
                <span className="font-mono">RW {result.rw.toLocaleString()}</span>
              </div>
              <div className="text-[15px] font-extrabold font-mono tabular-nums mt-0.5" style={{ color: "var(--text-primary)" }}>
                {result.blockFuel.toLocaleString()} <span className="text-[10.5px] font-normal">{unit}</span>
              </div>
              <div className="text-[10px] font-mono tabular-nums truncate" style={{ color: "var(--text-muted)" }}>
                TO {result.takeoffFuel.toLocaleString()} · Trip {result.tripFuel.toLocaleString()} · Rem {result.landingFuel.toLocaleString()}
              </div>
            </div>

            {/* 6. TRAFFIC LOAD & UNDERLOAD */}
            <div className="rounded-lg px-2.5 py-2" style={cardStyle}>
              <div className="flex items-center justify-between text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
                <span>{lbl("الحمولة المتبقية", "TRAFFIC / UNDERLOAD")}</span>
                <span className="font-mono">{result.totalPax}/{maxCabinPax} PAX</span>
              </div>
              <div className="text-[15px] font-extrabold font-mono tabular-nums mt-0.5" style={{ color: "var(--text-primary)" }}>
                {result.payload.toLocaleString()} <span className="text-[10.5px] font-normal">{unit}</span>
              </div>
              <div className="text-[10px] font-mono tabular-nums truncate">
                <span style={{ color: "var(--text-muted)" }}>PAX {result.totalPaxWeight} + Bag {result.totalCargoWeight} · </span>
                <b className={result.underload >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-500"}>
                  UL {result.underload >= 0 ? `+${result.underload.toLocaleString()}` : result.underload.toLocaleString()}
                </b>
              </div>
            </div>
          </div>

          {/* Main Full-Page Dual Workspace: All Inputs Visible Left + Envelope & Full Margins Right */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-2.5 items-start">
            {/* LEFT COLUMN: Complete Simultaneous Loading & Operating Data (No Hidden Tabs!) */}
            <div className="xl:col-span-5 space-y-2.5">
              {/* 1. Flight Sector & Operating Weights / Crew / Pantry */}
              <div className="rounded-lg p-2.5 space-y-2" style={cardStyle}>
                <div className="flex items-center justify-between border-b pb-1.5" style={{ borderColor: "var(--border-default)" }}>
                  <div className="flex items-center gap-1.5 text-[11.5px] font-extrabold" style={{ color: "var(--text-primary)" }}>
                    <Plane className="w-3.5 h-3.5 text-sky-500" />
                    <span>{lbl("بيانات الرحلة والطاقم والأوزان التشغيلية", "Flight, Crew & Operating Weights")}</span>
                  </div>
                  <span className="text-[10px] font-mono tabular-nums" style={{ color: "var(--text-muted)" }}>
                    BEW {result.bew.toLocaleString()} · DOW {result.dow.toLocaleString()} {unit}
                  </span>
                </div>

                {/* Flight Metadata Row */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  <div>
                    <div className="text-[10px] font-bold mb-0.5" style={{ color: "var(--text-muted)" }}>{lbl("رقم الرحلة", "Flight No")}</div>
                    <Input
                      value={input.flightNo || ""}
                      onChange={(e) => setInput({ ...input, flightNo: e.target.value.toUpperCase() })}
                      className="h-7 text-[11px] font-mono"
                    />
                  </div>
                  <div>
                    <div className="text-[10px] font-bold mb-0.5" style={{ color: "var(--text-muted)" }}>DEP</div>
                    <Input
                      value={input.dep || ""}
                      onChange={(e) => setInput({ ...input, dep: e.target.value.toUpperCase() })}
                      className="h-7 text-[11px] font-mono"
                    />
                  </div>
                  <div>
                    <div className="text-[10px] font-bold mb-0.5" style={{ color: "var(--text-muted)" }}>ARR</div>
                    <Input
                      value={input.arr || ""}
                      onChange={(e) => setInput({ ...input, arr: e.target.value.toUpperCase() })}
                      className="h-7 text-[11px] font-mono"
                    />
                  </div>
                  <div>
                    <div className="text-[10px] font-bold mb-0.5" style={{ color: "var(--text-muted)" }}>{lbl("التاريخ", "Date")}</div>
                    <Input
                      type="date"
                      value={input.date || ""}
                      onChange={(e) => setInput({ ...input, date: e.target.value })}
                      className="h-7 text-[11px] font-mono"
                    />
                  </div>
                </div>

                {/* Crew & Pantry & PAX Std Wt Row */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  <div>
                    <div className="text-[10px] font-bold mb-0.5" style={{ color: "var(--text-muted)" }}>{lbl("طاقم القيادة", "Cockpit")}</div>
                    <Input
                      type="number"
                      min={0}
                      value={input.cockpitCrewCount}
                      onChange={(e) => setInput({ ...input, cockpitCrewCount: Math.max(0, +e.target.value) })}
                      className="h-7 text-[11px] font-mono"
                    />
                  </div>
                  <div>
                    <div className="text-[10px] font-bold mb-0.5" style={{ color: "var(--text-muted)" }}>{lbl("طاقم الضيافة", "Cabin")}</div>
                    <Input
                      type="number"
                      min={0}
                      value={input.cabinCrewCount}
                      onChange={(e) => setInput({ ...input, cabinCrewCount: Math.max(0, +e.target.value) })}
                      className="h-7 text-[11px] font-mono"
                    />
                  </div>
                  <div>
                    <div className="text-[10px] font-bold mb-0.5" style={{ color: "var(--text-muted)" }}>{lbl("التموين Pantry", "Pantry Wt")}</div>
                    <Input
                      type="number"
                      min={0}
                      value={input.pantryWt}
                      onChange={(e) => setInput({ ...input, pantryWt: Math.max(0, +e.target.value) })}
                      className="h-7 text-[11px] font-mono"
                    />
                  </div>
                  <div>
                    <div className="text-[10px] font-bold mb-0.5" style={{ color: "var(--text-muted)" }}>{lbl("وزن الراكب", "Std PAX Wt")}</div>
                    <Input
                      type="number"
                      min={1}
                      value={input.paxAvgWeight}
                      onChange={(e) => setInput({ ...input, paxAvgWeight: Math.max(1, +e.target.value) })}
                      className="h-7 text-[11px] font-mono"
                    />
                  </div>
                </div>

                <div
                  className="rounded px-2 py-1 text-[10.5px] font-mono tabular-nums flex flex-wrap items-center justify-between gap-2"
                  style={{ backgroundColor: "var(--bg-app)", color: "var(--text-muted)" }}
                >
                  <span>Crew: <b style={{ color: "var(--text-primary)" }}>{result.crewWeight} {unit}</b></span>
                  <span>Pantry: <b style={{ color: "var(--text-primary)" }}>{result.pantryWt} {unit}</b></span>
                  <span>DOW Arm: <b style={{ color: "var(--text-primary)" }}>{result.dowArm}m</b></span>
                  <span>DOW CG: <b className="text-sky-600 dark:text-sky-400">{result.dowCg}{cgUnit}</b></span>
                </div>
              </div>

              {/* 2. Cabin Zones & Moments Table (Always Visible) */}
              <div className="rounded-lg overflow-hidden" style={cardStyle}>
                <div
                  className="px-2.5 py-1.5 border-b flex flex-wrap items-center justify-between gap-2"
                  style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
                >
                  <div className="flex items-center gap-1.5 text-[11.5px] font-extrabold" style={{ color: "var(--text-primary)" }}>
                    <Users className="w-3.5 h-3.5 text-sky-500" />
                    <span>{lbl("توزيع الركاب والمناطق (Zones & Moments)", "Cabin Zones & Moments")}</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[10.5px]">
                    <span className="font-semibold" style={{ color: "var(--text-muted)" }}>
                      {lbl("توزيع إجمالي:", "Distribute PAX:")}
                    </span>
                    <Input
                      type="number"
                      min={0}
                      value={result.totalPax}
                      onChange={(e) => handleEqualDistributePax(e.target.value)}
                      className="h-6 w-16 text-[11px] font-mono text-center"
                    />
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-[11px]">
                    <thead style={{ backgroundColor: "var(--bg-app)", borderBottom: "1px solid var(--border-default)", color: "var(--text-muted)" }}>
                      <tr>
                        <th className="py-1 px-2 text-start font-bold">{lbl("المنطقة", "Zone")}</th>
                        <th className="py-1 px-2 text-end font-bold">Max</th>
                        <th className="py-1 px-2 text-end font-bold">Act</th>
                        <th className="py-1 px-2 text-end font-bold">Arm (m)</th>
                        <th className="py-1 px-2 text-end font-bold">Mass</th>
                        <th className="py-1 px-2 text-end font-bold">Moment</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y font-mono tabular-nums" style={{ borderColor: "var(--border-default)" }}>
                      {(result.zoneBreakdown || []).map((z) => (
                        <tr key={z.id} className="hover:bg-slate-500/5">
                          <td className="py-1 px-2 font-sans font-semibold" style={{ color: z.overCapacity ? "#e11d48" : "var(--text-primary)" }}>
                            {z.name || z.id}
                          </td>
                          <td className="py-1 px-2 text-end" style={{ color: "var(--text-muted)" }}>{z.maxPax}</td>
                          <td className="py-1 px-2 text-end">
                            <Input
                              type="number"
                              min={0}
                              value={z.count}
                              onChange={(e) =>
                                setInput({
                                  ...input,
                                  zonePax: { ...input.zonePax, [z.id]: Math.max(0, Number(e.target.value)) },
                                })
                              }
                              className="h-6 w-14 text-[11px] font-mono text-end ms-auto"
                            />
                          </td>
                          <td className="py-1 px-2 text-end" style={{ color: "var(--text-muted)" }}>{Number(z.arm || 0).toFixed(2)}</td>
                          <td className="py-1 px-2 text-end font-bold">{z.weight.toLocaleString()}</td>
                          <td className="py-1 px-2 text-end" style={{ color: "var(--text-muted)" }}>
                            {Math.round(z.weight * (Number(z.arm) || 0)).toLocaleString()}
                          </td>
                        </tr>
                      ))}
                      <tr className="font-bold border-t" style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}>
                        <td className="py-1 px-2 font-sans">{lbl("الإجمالي", "Total PAX")}</td>
                        <td className="py-1 px-2 text-end">{maxCabinPax}</td>
                        <td className="py-1 px-2 text-end">{result.totalPax}</td>
                        <td className="py-1 px-2 text-end">—</td>
                        <td className="py-1 px-2 text-end">{result.totalPaxWeight.toLocaleString()}</td>
                        <td className="py-1 px-2 text-end">{Math.round(totalZoneMoment).toLocaleString()}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* 3. Cargo & Baggage Holds Table (Always Visible) */}
              <div className="rounded-lg overflow-hidden" style={cardStyle}>
                <div
                  className="px-2.5 py-1.5 border-b flex items-center justify-between"
                  style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
                >
                  <div className="flex items-center gap-1.5 text-[11.5px] font-extrabold" style={{ color: "var(--text-primary)" }}>
                    <Package className="w-3.5 h-3.5 text-amber-500" />
                    <span>{lbl("مخازن الشحن والحقائب (Cargo Holds)", "Cargo & Baggage Compartments")}</span>
                  </div>
                  <span className="text-[10.5px] font-mono tabular-nums font-bold" style={{ color: "var(--text-muted)" }}>
                    {result.totalCargoWeight.toLocaleString()} / {totalHoldMax.toLocaleString()} {unit}
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-[11px]">
                    <thead style={{ backgroundColor: "var(--bg-app)", borderBottom: "1px solid var(--border-default)", color: "var(--text-muted)" }}>
                      <tr>
                        <th className="py-1 px-2 text-start font-bold">{lbl("المخزن", "Hold")}</th>
                        <th className="py-1 px-2 text-end font-bold">Max ({unit})</th>
                        <th className="py-1 px-2 text-end font-bold">Arm (m)</th>
                        <th className="py-1 px-2 text-end font-bold">Actual ({unit})</th>
                        <th className="py-1 px-2 text-end font-bold">Moment</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y font-mono tabular-nums" style={{ borderColor: "var(--border-default)" }}>
                      {(result.holdBreakdown || []).map((h) => (
                        <tr key={h.id} className="hover:bg-slate-500/5">
                          <td className="py-1 px-2 font-sans font-semibold" style={{ color: h.overCapacity ? "#e11d48" : "var(--text-primary)" }}>
                            {h.name}
                          </td>
                          <td className="py-1 px-2 text-end" style={{ color: "var(--text-muted)" }}>{h.maxKg}</td>
                          <td className="py-1 px-2 text-end" style={{ color: "var(--text-muted)" }}>{Number(h.arm || 0).toFixed(2)}</td>
                          <td className="py-1 px-2 text-end">
                            <Input
                              type="number"
                              min={0}
                              value={h.weight}
                              onChange={(e) =>
                                setInput({
                                  ...input,
                                  holdWeights: { ...input.holdWeights, [h.id]: Math.max(0, Number(e.target.value)) },
                                })
                              }
                              className="h-6 w-20 text-[11px] font-mono text-end ms-auto"
                            />
                          </td>
                          <td className="py-1 px-2 text-end" style={{ color: "var(--text-muted)" }}>
                            {Math.round(h.weight * (Number(h.arm) || 0)).toLocaleString()}
                          </td>
                        </tr>
                      ))}
                      <tr className="font-bold border-t" style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}>
                        <td className="py-1 px-2 font-sans">{lbl("إجمالي الشحن", "Total Cargo")}</td>
                        <td className="py-1 px-2 text-end">{totalHoldMax.toLocaleString()}</td>
                        <td className="py-1 px-2 text-end">—</td>
                        <td className="py-1 px-2 text-end">{result.totalCargoWeight.toLocaleString()}</td>
                        <td className="py-1 px-2 text-end">{Math.round(totalHoldMoment).toLocaleString()}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* 4. Fuel Plan & Loadsheet Remarks (Always Visible) */}
              <div className="rounded-lg p-2.5 space-y-2" style={cardStyle}>
                <div className="flex items-center justify-between border-b pb-1.5" style={{ borderColor: "var(--border-default)" }}>
                  <div className="flex items-center gap-1.5 text-[11.5px] font-extrabold" style={{ color: "var(--text-primary)" }}>
                    <Fuel className="w-3.5 h-3.5 text-sky-500" />
                    <span>{lbl("خطة الوقود والملاحظات", "Fuel Plan & Remarks")}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono tabular-nums" style={{ color: "var(--text-muted)" }}>
                      Density {density} kg/L · Max {activeConfig?.maxFuelKg ? `${activeConfig.maxFuelKg.toLocaleString()} kg` : "—"}
                    </span>
                    <div className="flex items-center gap-0.5">
                      {["kg", "L"].map((u) => (
                        <button
                          key={u}
                          type="button"
                          onClick={() => setInput({ ...input, fuelInputMode: u })}
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                            input.fuelInputMode === u ? "bg-[#16325c] text-white" : "border"
                          }`}
                          style={input.fuelInputMode === u ? undefined : { borderColor: "var(--border-default)", color: "var(--text-muted)" }}
                        >
                          {u}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  <div>
                    <div className="text-[10px] font-bold mb-0.5" style={{ color: "var(--text-muted)" }}>Block ({input.fuelInputMode})</div>
                    <Input
                      type="number"
                      min={0}
                      value={displayFuel(input.blockFuelKg)}
                      onChange={(e) => setInput({ ...input, blockFuelKg: parseFuelToKg(e.target.value) })}
                      className="h-7 text-[11px] font-mono"
                    />
                  </div>
                  <div>
                    <div className="text-[10px] font-bold mb-0.5" style={{ color: "var(--text-muted)" }}>Taxi ({input.fuelInputMode})</div>
                    <Input
                      type="number"
                      min={0}
                      value={displayFuel(input.taxiFuelKg)}
                      onChange={(e) => setInput({ ...input, taxiFuelKg: parseFuelToKg(e.target.value) })}
                      className="h-7 text-[11px] font-mono"
                    />
                  </div>
                  <div>
                    <div className="text-[10px] font-bold mb-0.5" style={{ color: "var(--text-muted)" }}>Trip ({input.fuelInputMode})</div>
                    <Input
                      type="number"
                      min={0}
                      value={displayFuel(input.tripFuelKg)}
                      onChange={(e) => setInput({ ...input, tripFuelKg: parseFuelToKg(e.target.value) })}
                      className="h-7 text-[11px] font-mono"
                    />
                  </div>
                </div>

                <div
                  className="rounded px-2 py-1 text-[10.5px] font-mono tabular-nums flex flex-wrap items-center justify-between gap-2"
                  style={{ backgroundColor: "var(--bg-app)", color: "var(--text-muted)" }}
                >
                  <span>Takeoff Fuel: <b style={{ color: "var(--text-primary)" }}>{result.takeoffFuel.toLocaleString()} kg</b></span>
                  <span>Landing Fuel: <b style={{ color: "var(--text-primary)" }}>{result.landingFuel.toLocaleString()} kg</b></span>
                  <span>Fuel Arm: <b style={{ color: "var(--text-primary)" }}>{Number(activeConfig?.fuelArm || 0).toFixed(2)}m</b></span>
                </div>

                <div className="flex flex-col sm:flex-row gap-1.5 items-stretch sm:items-end pt-1">
                  <div className="flex-1">
                    <div className="text-[10px] font-bold mb-0.5" style={{ color: "var(--text-muted)" }}>{lbl("ملاحظات التحميل والاتزان", "Loadsheet / TRIM Remarks")}</div>
                    <Input
                      value={input.notes || ""}
                      onChange={(e) => setInput({ ...input, notes: e.target.value })}
                      placeholder={lbl("ملاحظات التحميل الخاصة...", "Special load / TRIM remarks...")}
                      className="h-7 text-[11px]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      showToast(
                        result.withinLimits
                          ? lbl("اللودشيت والإنفلوب ضمن الحدود المسموحة", "Loadsheet & Limit Envelope verified OK")
                          : lbl("تحذير: يرجى مراجعة تنبيهات الوزن أو الاتزان", "Alert: check weight/CG limits"),
                        result.withinLimits ? "success" : "warning"
                      )
                    }
                    className="h-7 px-3 rounded-md text-[11px] font-bold bg-[#16325c] hover:bg-[#1e437a] text-white cursor-pointer inline-flex items-center justify-center gap-1 whitespace-nowrap"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>{lbl("تحقق وحساب اللودشيت", "Verify Loadsheet")}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: Professional Flight Envelope + Full Structural Breakdown + Alerts */}
            <div className="xl:col-span-7 space-y-2.5">
              {CgEnvelopeChartComponent && (
                <CgEnvelopeChartComponent config={activeConfig} result={result} lbl={lbl} />
              )}

              {/* Full 6-Condition Weight, Limit, Arm, CG & Envelope Margin Table */}
              <div className="rounded-lg overflow-hidden" style={cardStyle}>
                <div
                  className="px-2.5 py-1.5 text-[11.5px] font-extrabold border-b flex items-center justify-between"
                  style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                >
                  <span>{lbl("جدول حدود الأوزان وتفاصيل الاتزان الكامل", "Complete Structural Weights, Arm & CG Limits Breakdown")}</span>
                  <span className="font-mono text-[10.5px]" style={{ color: "var(--text-muted)" }}>
                    {unit} · {cgUnit} · {lbl("الهامش المتبقي", "Remaining Margin")}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-[11px]">
                    <thead style={{ backgroundColor: "var(--bg-app)", borderBottom: "1px solid var(--border-default)", color: "var(--text-muted)" }}>
                      <tr>
                        <th className="py-1.5 px-2.5 text-start font-bold">{lbl("المرحلة", "Condition")}</th>
                        <th className="py-1.5 px-2 text-end font-bold">{lbl("الفعلي", "Actual")}</th>
                        <th className="py-1.5 px-2 text-end font-bold">{lbl("الحد الأقصى", "Max Limit")}</th>
                        <th className="py-1.5 px-2 text-end font-bold">{lbl("الهامش", "Margin")}</th>
                        <th className="py-1.5 px-2 text-end font-bold">Arm (m)</th>
                        <th className="py-1.5 px-2 text-end font-bold">CG ({cgUnit})</th>
                        <th className="py-1.5 px-2 text-end font-bold">FWD–AFT</th>
                        <th className="py-1.5 px-2.5 text-center font-bold">{lbl("الحالة", "Status")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y font-mono tabular-nums" style={{ borderColor: "var(--border-default)" }}>
                      {fullBreakdownRows.map((row) => (
                        <tr key={row.label} className="hover:bg-slate-500/5">
                          <td className="py-1.5 px-2.5">
                            <div className="font-bold" style={{ color: "var(--text-primary)" }}>{row.label}</div>
                            <div className="font-sans text-[10px]" style={{ color: "var(--text-muted)" }}>{row.desc}</div>
                          </td>
                          <td className="py-1.5 px-2 text-end font-bold">{row.wt != null ? row.wt.toLocaleString() : "—"}</td>
                          <td className="py-1.5 px-2 text-end" style={{ color: "var(--text-muted)" }}>
                            {row.max ? Number(row.max).toLocaleString() : "—"}
                          </td>
                          <td
                            className={`py-1.5 px-2 text-end font-bold ${
                              row.margin == null
                                ? ""
                                : row.margin >= 0
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-rose-500"
                            }`}
                            style={row.margin == null ? { color: "var(--text-muted)" } : undefined}
                          >
                            {row.margin != null ? `${row.margin >= 0 ? "+" : ""}${Math.round(row.margin).toLocaleString()}` : "—"}
                          </td>
                          <td className="py-1.5 px-2 text-end" style={{ color: "var(--text-muted)" }}>
                            {row.arm != null ? Number(row.arm).toFixed(2) : "—"}
                          </td>
                          <td className="py-1.5 px-2 text-end font-bold text-sky-600 dark:text-sky-400">
                            {row.cg != null ? row.cg : "—"}
                          </td>
                          <td className="py-1.5 px-2 text-end text-[10.5px]" style={{ color: "var(--text-muted)" }}>
                            {row.bounds?.fwd != null ? `${row.bounds.fwd.toFixed(1)}–${row.bounds.aft.toFixed(1)}` : "—"}
                          </td>
                          <td className="py-1.5 px-2.5 text-center font-bold">
                            <span
                              className={`inline-flex items-center gap-1 text-[10.5px] ${
                                row.ok ? "text-emerald-600 dark:text-emerald-400" : "text-rose-500"
                              }`}
                            >
                              {row.ok ? "OK" : "LIMIT"}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {result.alerts.length > 0 && (
                <div className="rounded-lg p-2.5 bg-rose-500/10 border border-rose-500/35 space-y-1">
                  <div className="text-[11px] font-extrabold text-rose-500 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>{lbl("تنبيهات حدود الوزن والاتزان", "Weight & Balance Limit Alerts")}</span>
                  </div>
                  {result.alerts.map((al, i) => (
                    <div key={i} className="text-[11px] text-rose-500 font-semibold flex items-center gap-1.5">
                      <span>·</span>
                      <span>{lbl(al.ar, al.en)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default LoadsheetWorkspaceView;
