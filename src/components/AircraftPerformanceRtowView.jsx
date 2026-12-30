/* ═══════════════════════════════════════════════════════════
 * AIRCRAFT PERFORMANCE & RTOW (REGULATED TAKEOFF WEIGHT) VIEW
 * 4th Top-Level Section: Runway Limits, V-Speeds, FLEX Temp,
 * TODR/ASDA/LDR, Weather Sync & Multi-Runway Comparison.
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useMemo, useEffect } from "react";
import {
  Gauge,
  Wind,
  RefreshCw,
  Printer,
  AlertTriangle,
  CheckCircle2,
  Compass,
  Layers,
} from "lucide-react";
import { Input } from "./ui/Input";
import { Select } from "./ui/Select";
import { Field } from "./ui/Field";
import { showToast, openPreviewModal } from "../utils/dialog";
import {
  getAirportRunways,
  getAircraftRtowSpec,
  parseMetarForRtow,
  calculateRtowPerformance,
  buildRtowPrintableHtml,
} from "../utils/rtowPerformanceService";

const cardStyle = {
  backgroundColor: "var(--bg-card)",
  border: "1px solid var(--border-default)",
};

export function AircraftPerformanceRtowView({
  selectedReg,
  selectedAircraft,
  activeConfig,
  fpAircraftProfiles = {},
  result,
  ofp,
  intelMap = {},
  onRefreshLive,
  loadingIntel,
  settings,
  langMode,
  canStamp,
  canPrint = true,
  lbl,
}) {
  const depIcao = (ofp?.dep?.icao || "HLLM").toUpperCase();
  const airportRwyInfo = useMemo(() => getAirportRunways(depIcao), [depIcao]);
  const acftSpec = useMemo(
    () => getAircraftRtowSpec(selectedAircraft, fpAircraftProfiles[selectedReg], activeConfig),
    [selectedAircraft, fpAircraftProfiles, selectedReg, activeConfig]
  );

  const [selectedRwyId, setSelectedRwyId] = useState(() => airportRwyInfo.runways[0]?.id || "11");
  const activePresetRwy = useMemo(
    () => airportRwyInfo.runways.find((r) => r.id === selectedRwyId) || airportRwyInfo.runways[0],
    [airportRwyInfo, selectedRwyId]
  );

  const [rwyOverride, setRwyOverride] = useState(() => ({
    ...activePresetRwy,
    elevFt: airportRwyInfo.elevFt,
  }));

  const [envState, setEnvState] = useState({
    oatC: 24,
    qnhHpa: 1015,
    windDir: 290,
    windSpd: 10,
    surfaceCondition: "DRY",
    flapsSetting: acftSpec.defaultFlaps,
    bleeds: "ON",
    antiIce: "OFF",
    thrustMode: "FLEX",
    antiSkid: "OPERATIVE",
    obstaclePenaltyKg: 0,
  });

  // Sync runway specs when departure airport or selected runway changes
  useEffect(() => {
    const first = airportRwyInfo.runways.find((r) => r.id === selectedRwyId) || airportRwyInfo.runways[0];
    if (first) {
      setSelectedRwyId(first.id);
      setRwyOverride({ ...first, elevFt: airportRwyInfo.elevFt });
    }
  }, [depIcao, airportRwyInfo]);

  useEffect(() => {
    if (!acftSpec.flapsOptions.includes(envState.flapsSetting)) {
      setEnvState((prev) => ({ ...prev, flapsSetting: acftSpec.defaultFlaps }));
    }
  }, [selectedReg, acftSpec.defaultFlaps]);

  const handleSelectRunway = (rwyId) => {
    setSelectedRwyId(rwyId);
    const found = airportRwyInfo.runways.find((r) => r.id === rwyId);
    if (found) {
      setRwyOverride({ ...found, elevFt: airportRwyInfo.elevFt });
    }
  };

  const handleSyncMetar = () => {
    const metarStr = intelMap[depIcao]?.metar?.rawOb || intelMap[depIcao]?.metarRaw || "";
    if (!metarStr) {
      onRefreshLive?.();
      showToast(lbl("جاري جلب أحدث طقس METAR للمطار...", "Fetching live METAR for airport..."), "info");
      return;
    }
    const parsed = parseMetarForRtow(metarStr);
    setEnvState((prev) => ({
      ...prev,
      windDir: parsed.windDir,
      windSpd: parsed.windSpd,
      oatC: parsed.oatC,
      qnhHpa: parsed.qnhHpa,
      surfaceCondition: parsed.wetSuggested ? "WET" : prev.surfaceCondition,
    }));
    showToast(lbl(`تم استيراد بيانات الطقس من METAR ${depIcao}`, `Synced conditions from ${depIcao} METAR`), "success");
  };

  // Auto-sync once when METAR arrives for depIcao
  useEffect(() => {
    const metarStr = intelMap[depIcao]?.metar?.rawOb || intelMap[depIcao]?.metarRaw || "";
    if (metarStr) {
      const parsed = parseMetarForRtow(metarStr);
      setEnvState((prev) => ({
        ...prev,
        windDir: parsed.windDir,
        windSpd: parsed.windSpd,
        oatC: parsed.oatC,
        qnhHpa: parsed.qnhHpa,
      }));
    }
  }, [depIcao, intelMap[depIcao]?.metar?.rawOb]);

  const perfResult = useMemo(
    () =>
      calculateRtowPerformance({
        aircraft: selectedAircraft,
        fpProfile: fpAircraftProfiles[selectedReg],
        wbConfig: activeConfig,
        actualTowKg: result?.tow || 0,
        actualLwKg: result?.lw || 0,
        runway: rwyOverride,
        elevFt: rwyOverride.elevFt ?? airportRwyInfo.elevFt,
        oatC: envState.oatC,
        qnhHpa: envState.qnhHpa,
        windDir: envState.windDir,
        windSpd: envState.windSpd,
        surfaceCondition: envState.surfaceCondition,
        flapsSetting: envState.flapsSetting,
        bleeds: envState.bleeds,
        antiIce: envState.antiIce,
        thrustMode: envState.thrustMode,
        antiSkid: envState.antiSkid,
        obstacleClearancePenaltyKg: envState.obstaclePenaltyKg,
      }),
    [selectedAircraft, fpAircraftProfiles, selectedReg, activeConfig, result, rwyOverride, airportRwyInfo, envState]
  );

  // Compare all runways at departure airport simultaneously
  const allRunwaysComparison = useMemo(() => {
    return airportRwyInfo.runways.map((rwy) => {
      const calc = calculateRtowPerformance({
        aircraft: selectedAircraft,
        fpProfile: fpAircraftProfiles[selectedReg],
        wbConfig: activeConfig,
        actualTowKg: result?.tow || 0,
        actualLwKg: result?.lw || 0,
        runway: rwy,
        elevFt: airportRwyInfo.elevFt,
        oatC: envState.oatC,
        qnhHpa: envState.qnhHpa,
        windDir: envState.windDir,
        windSpd: envState.windSpd,
        surfaceCondition: envState.surfaceCondition,
        flapsSetting: envState.flapsSetting,
        bleeds: envState.bleeds,
        antiIce: envState.antiIce,
        thrustMode: envState.thrustMode,
        antiSkid: envState.antiSkid,
        obstacleClearancePenaltyKg: envState.obstaclePenaltyKg,
      });
      return { rwy, calc };
    });
  }, [airportRwyInfo, selectedAircraft, fpAircraftProfiles, selectedReg, activeConfig, result, envState]);

  const handlePrintRtow = () => {
    const html = buildRtowPrintableHtml({
      aircraft: selectedAircraft || { reg: selectedReg },
      flightNo: ofp?.flightNo || "",
      depIcao,
      runway: rwyOverride,
      env: { ...envState, elevFt: rwyOverride.elevFt ?? airportRwyInfo.elevFt },
      perfResult,
      settings,
      langMode,
      withStamp: canStamp,
    });
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    openPreviewModal({
      title: `RTOW — ${selectedReg} (${depIcao} RWY ${rwyOverride.id})`,
      html,
      blobUrl: url,
      fileName: `RTOW_${selectedReg}_${depIcao}_RWY${rwyOverride.id}.html`,
    });
  };

  const maxBarWt = Math.max(perfResult.spec.mtow * 1.05, ...perfResult.limitsBreakdown.map((l) => l.wtKg), perfResult.towKg);

  return (
    <div className="flex flex-col gap-1.5 fade-in h-full min-h-0">
      {/* Compact Single-Line Top Bar */}
      <div
        className="rounded-lg px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-1.5 shrink-0"
        style={cardStyle}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Gauge className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
          <span className="text-[11px] font-extrabold truncate" style={{ color: "var(--text-primary)" }}>
            {lbl("أداء الطائرة والـ RTOW", "Aircraft Performance (RTOW)")}
          </span>
          <span className="text-[10.5px] font-mono tabular-nums truncate" style={{ color: "var(--text-muted)" }}>
            · {selectedReg} ({selectedAircraft?.type || activeConfig?.presetKey}) · {depIcao} RWY {rwyOverride.id} · TOW {perfResult.towKg.toLocaleString()} kg
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap px-1.5 ${
              perfResult.withinRtow
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-rose-500"
            }`}
          >
            {perfResult.withinRtow ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
            <span>
              {perfResult.withinRtow
                ? lbl("RTOW سليم", "RTOW OK")
                : lbl("تنبيه حد", "PERF ALERT")}
            </span>
          </span>

          <button
            type="button"
            onClick={handleSyncMetar}
            className="h-7 px-2.5 rounded-md text-[11px] font-bold border inline-flex items-center gap-1 cursor-pointer hover:bg-slate-500/10 whitespace-nowrap"
            style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
          >
            <RefreshCw className={`w-3 h-3 text-sky-500 ${loadingIntel ? "animate-spin" : ""}`} />
            <span>{lbl("سحب METAR", "Sync METAR")}</span>
          </button>

          {canPrint && (
            <button
              type="button"
              onClick={handlePrintRtow}
              className="h-7 px-2.5 rounded-md text-[11px] font-bold bg-[#16325c] hover:bg-[#1e437a] text-white inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3 h-3" />
              <span>{lbl("طباعة RTOW", "Print RTOW")}</span>
            </button>
          )}
        </div>
      </div>

      {/* Compact Horizontal KPI Telemetry Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-1.5 shrink-0">
        <div className="rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-2" style={cardStyle}>
          <div className="min-w-0">
            <div className="text-[10px] font-semibold truncate" style={{ color: "var(--text-muted)" }}>
              {lbl("الحد المنظم RTOW", "Regulated RTOW")}
            </div>
            <div className="text-[10px] truncate" style={{ color: "var(--text-muted)" }}>
              {lbl("المحدد:", "Limit:")} <b className="text-amber-600 dark:text-amber-400">{lbl(perfResult.limiting.labelAr, perfResult.limiting.labelEn)}</b>
            </div>
          </div>
          <div className="text-sm font-extrabold font-mono tabular-nums text-[#16325c] dark:text-sky-400 shrink-0">
            {perfResult.rtowKg.toLocaleString()} <span className="text-[10px] font-semibold">kg</span>
          </div>
        </div>

        <div className="rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-2" style={cardStyle}>
          <div className="min-w-0">
            <div className="text-[10px] font-semibold truncate" style={{ color: "var(--text-muted)" }}>
              {lbl("هامش TOW", "TOW Margin")}
            </div>
            <div className="text-[10px] font-mono tabular-nums truncate" style={{ color: "var(--text-muted)" }}>
              Act {perfResult.towKg.toLocaleString()} kg
            </div>
          </div>
          <div className={`text-sm font-extrabold font-mono tabular-nums shrink-0 ${perfResult.marginKg >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-500"}`}>
            {perfResult.marginKg >= 0 ? `+${perfResult.marginKg.toLocaleString()}` : perfResult.marginKg.toLocaleString()} <span className="text-[10px] font-semibold">kg</span>
          </div>
        </div>

        <div className="rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-2" style={cardStyle}>
          <div className="min-w-0">
            <div className="text-[10px] font-semibold truncate" style={{ color: "var(--text-muted)" }}>
              V1 / VR / V2
            </div>
            <div className="text-[10px] font-mono tabular-nums truncate" style={{ color: "var(--text-muted)" }}>
              VREF {perfResult.vrefKt} kt
            </div>
          </div>
          <div className="text-sm font-extrabold font-mono tabular-nums shrink-0" style={{ color: "var(--text-primary)" }}>
            {perfResult.v1Kt}/{perfResult.vrKt}/{perfResult.v2Kt} <span className="text-[10px] font-normal">kt</span>
          </div>
        </div>

        <div className="rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-2" style={cardStyle}>
          <div className="min-w-0">
            <div className="text-[10px] font-semibold truncate" style={{ color: "var(--text-muted)" }}>
              {lbl("الدفع / المسافة", "Thrust / Dist")}
            </div>
            <div className="text-[10px] font-mono tabular-nums truncate" style={{ color: "var(--text-muted)" }}>
              TODR {perfResult.todrM}/{perfResult.toda}m
            </div>
          </div>
          <div className="text-sm font-extrabold font-mono tabular-nums text-sky-600 dark:text-sky-400 shrink-0">
            {envState.thrustMode === "FLEX" ? `FLEX ${perfResult.flexTempC}°C` : "TOGA"}
          </div>
        </div>
      </div>

      {/* Main Split: Compact Filter Inputs (Left 6) + Limiting Breakdown & Multi-Runway Matrix (Right 6) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-2 items-stretch flex-1 min-h-0">
        {/* LEFT COMPACT FILTERS & PARAMETERS */}
        <div className="xl:col-span-6 flex flex-col gap-2 min-h-0">
          {/* Runway Geometry Compact Box */}
          <div className="rounded-lg p-2.5 space-y-1.5" style={cardStyle}>
            <div className="flex items-center justify-between border-b pb-1" style={{ borderColor: "var(--border-default)" }}>
              <span className="text-[11px] font-bold flex items-center gap-1.5" style={{ color: "var(--text-primary)" }}>
                <Compass className="w-3.5 h-3.5 text-sky-500" />
                {lbl(`بيانات المدرج (${depIcao})`, `Runway Geometry (${depIcao})`)}
              </span>
              <span className="text-[10.5px] font-mono tabular-nums" style={{ color: "var(--text-muted)" }}>
                PA {perfResult.pressureAltFt} ft
              </span>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
              <Field label={lbl("المدرج", "RWY")} className="col-span-2 sm:col-span-2">
                <Select value={selectedRwyId} onChange={(e) => handleSelectRunway(e.target.value)} className="h-7 text-[11px] font-mono font-bold py-0">
                  {airportRwyInfo.runways.map((r) => (
                    <option key={r.id} value={r.id}>
                      RWY {r.id} ({r.tora}m)
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="TORA (m)">
                <Input type="number" value={rwyOverride.tora ?? 3000} onChange={(e) => setRwyOverride({ ...rwyOverride, tora: +e.target.value })} className="h-7 text-[11px] font-mono" />
              </Field>
              <Field label="TODA (m)">
                <Input type="number" value={rwyOverride.toda ?? 3000} onChange={(e) => setRwyOverride({ ...rwyOverride, toda: +e.target.value })} className="h-7 text-[11px] font-mono" />
              </Field>
              <Field label="ASDA (m)">
                <Input type="number" value={rwyOverride.asda ?? 3000} onChange={(e) => setRtowField(setRwyOverride, rwyOverride, "asda", +e.target.value)} className="h-7 text-[11px] font-mono" />
              </Field>
              <Field label={lbl("Slope%", "Slope%")}>
                <Input type="number" step="0.1" value={rwyOverride.slope ?? 0} onChange={(e) => setRwyOverride({ ...rwyOverride, slope: +e.target.value })} className="h-7 text-[11px] font-mono" />
              </Field>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
              <Field label={lbl("الارتفاع ft", "Elev ft")}>
                <Input type="number" value={rwyOverride.elevFt ?? 0} onChange={(e) => setRwyOverride({ ...rwyOverride, elevFt: +e.target.value })} className="h-7 text-[11px] font-mono" />
              </Field>
              <Field label={lbl("العوائق kg", "Obs Penalty")}>
                <Input type="number" min={0} value={envState.obstaclePenaltyKg} onChange={(e) => setEnvState({ ...envState, obstaclePenaltyKg: +e.target.value })} className="h-7 text-[11px] font-mono" />
              </Field>
              <Field label={lbl("السطح", "Surface")} className="col-span-2 sm:col-span-2">
                <Select value={envState.surfaceCondition} onChange={(e) => setEnvState({ ...envState, surfaceCondition: e.target.value })} className="h-7 text-[11px] py-0">
                  <option value="DRY">DRY (جاف)</option>
                  <option value="WET">WET (مبلل)</option>
                  <option value="SLUSH">SLUSH / WATER</option>
                  <option value="SNOW">COMPACTED SNOW</option>
                </Select>
              </Field>
              <Field label={lbl("الفلابس", "Flaps")} className="col-span-2 sm:col-span-2">
                <Select value={envState.flapsSetting} onChange={(e) => setEnvState({ ...envState, flapsSetting: e.target.value })} className="h-7 text-[11px] font-mono py-0">
                  {acftSpec.flapsOptions.map((f) => (
                    <option key={f} value={f}>{f}</option>
                  ))}
                </Select>
              </Field>
            </div>
          </div>

          {/* Weather & Takeoff Systems Compact Box */}
          <div className="rounded-lg p-2.5 space-y-1.5" style={cardStyle}>
            <div className="flex items-center justify-between border-b pb-1" style={{ borderColor: "var(--border-default)" }}>
              <span className="text-[11px] font-bold flex items-center gap-1.5" style={{ color: "var(--text-primary)" }}>
                <Wind className="w-3.5 h-3.5 text-emerald-500" />
                {lbl("الطقس وتجهيزات الإقلاع", "Weather & Takeoff Config")}
              </span>
              <span className="text-[10.5px] font-mono tabular-nums" style={{ color: "var(--text-muted)" }}>
                {perfResult.headwindKt >= 0 ? `HW +${perfResult.headwindKt} kt` : `TW ${perfResult.headwindKt} kt`} · XW {perfResult.crosswindKt} kt
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              <Field label={lbl("اتجاه الرياح", "Wind Dir (°)")}>
                <Input type="number" min={0} max={360} value={envState.windDir} onChange={(e) => setEnvState({ ...envState, windDir: +e.target.value })} className="h-7 text-[11px] font-mono" />
              </Field>
              <Field label={lbl("سرعة الرياح", "Wind Spd (kt)")}>
                <Input type="number" min={0} value={envState.windSpd} onChange={(e) => setEnvState({ ...envState, windSpd: +e.target.value })} className="h-7 text-[11px] font-mono" />
              </Field>
              <Field label={lbl("الحرارة OAT°C", "OAT (°C)")}>
                <Input type="number" value={envState.oatC} onChange={(e) => setEnvState({ ...envState, oatC: +e.target.value })} className="h-7 text-[11px] font-mono" />
              </Field>
              <Field label="QNH (hPa)">
                <Input type="number" value={envState.qnhHpa} onChange={(e) => setEnvState({ ...envState, qnhHpa: +e.target.value })} className="h-7 text-[11px] font-mono" />
              </Field>
              <Field label="Bleeds">
                <Select value={envState.bleeds} onChange={(e) => setEnvState({ ...envState, bleeds: e.target.value })} className="h-7 text-[11px] py-0">
                  <option value="ON">Bleeds ON</option>
                  <option value="OFF">Bleeds OFF</option>
                  <option value="APU">APU Bleed</option>
                </Select>
              </Field>
              <Field label="Anti-Ice">
                <Select value={envState.antiIce} onChange={(e) => setEnvState({ ...envState, antiIce: e.target.value })} className="h-7 text-[11px] py-0">
                  <option value="OFF">OFF</option>
                  <option value="ENG">ENG Anti-Ice</option>
                  <option value="ENG_WING">ENG + WING</option>
                </Select>
              </Field>
              <Field label={lbl("الدفع", "Thrust")}>
                <Select value={envState.thrustMode} onChange={(e) => setEnvState({ ...envState, thrustMode: e.target.value })} className="h-7 text-[11px] py-0">
                  <option value="FLEX">FLEX Temp</option>
                  <option value="TOGA">TOGA Max</option>
                </Select>
              </Field>
              <Field label="Anti-Skid">
                <Select value={envState.antiSkid} onChange={(e) => setEnvState({ ...envState, antiSkid: e.target.value })} className="h-7 text-[11px] py-0">
                  <option value="OPERATIVE">OPERATIVE</option>
                  <option value="INOP">INOP</option>
                </Select>
              </Field>
            </div>
          </div>

          {perfResult.alerts.length > 0 && (
            <div className="rounded-lg p-2 bg-rose-500/10 border border-rose-500/35 space-y-0.5">
              {perfResult.alerts.map((al, i) => (
                <div key={i} className="text-[11px] text-rose-500 font-semibold flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>{lbl(al.ar, al.en)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* RIGHT ANALYSIS: COMPACT LIMIT WEIGHTS + DISTANCES + MULTI-RUNWAY TABLE */}
        <div className="xl:col-span-6 flex flex-col gap-2 min-h-0">
          {/* 5 Limiting Weights Breakdown */}
          <div className="rounded-lg p-2.5 space-y-1.5" style={cardStyle}>
            <div className="flex items-center justify-between border-b pb-1" style={{ borderColor: "var(--border-default)" }}>
              <span className="text-[11px] font-bold flex items-center gap-1.5" style={{ color: "var(--text-primary)" }}>
                <Layers className="w-3.5 h-3.5 text-amber-500" />
                {lbl("تحليل حدود الوزن (RTOW Limiting Weights)", "RTOW Limiting Weight Breakdown")}
              </span>
              <span className="text-[10.5px] font-mono tabular-nums" style={{ color: "var(--text-muted)" }}>
                RTOW {perfResult.rtowKg.toLocaleString()} kg
              </span>
            </div>

            <div className="space-y-1.5">
              {perfResult.limitsBreakdown.map((item) => {
                const isLimiting = item.code === perfResult.limiting.code;
                const pct = Math.min(100, Math.max(12, Math.round((item.wtKg / maxBarWt) * 100)));
                const towPct = Math.min(100, Math.round((perfResult.towKg / maxBarWt) * 100));
                return (
                  <div key={item.code} className="space-y-0.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className={`font-semibold ${isLimiting ? "text-amber-600 dark:text-amber-400 font-bold" : ""}`} style={isLimiting ? undefined : { color: "var(--text-primary)" }}>
                        {lbl(item.labelAr, item.labelEn)} {isLimiting ? "★" : ""}
                      </span>
                      <span className="font-mono font-bold tabular-nums" style={{ color: "var(--text-primary)" }}>
                        {item.wtKg.toLocaleString()} kg
                      </span>
                    </div>
                    <div className="relative h-2 rounded-full overflow-hidden" style={{ backgroundColor: "var(--bg-app)" }}>
                      <div
                        className={`h-full rounded-full ${isLimiting ? "bg-amber-500" : "bg-[#16325c] dark:bg-sky-500"}`}
                        style={{ width: `${pct}%` }}
                      />
                      <div
                        className="absolute top-0 bottom-0 w-0.5 bg-emerald-500"
                        style={{ left: `${towPct}%` }}
                        title={`Actual TOW: ${perfResult.towKg} kg`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-3 gap-1.5 pt-1.5 border-t text-[11px] font-mono tabular-nums" style={{ borderColor: "var(--border-default)" }}>
              <div className="px-2 py-1 rounded border" style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}>
                <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>TODR / TODA</div>
                <div className={`font-bold ${perfResult.todrM > perfResult.toda ? "text-rose-500" : "text-emerald-600 dark:text-emerald-400"}`}>
                  {perfResult.todrM} / {perfResult.toda} m
                </div>
              </div>
              <div className="px-2 py-1 rounded border" style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}>
                <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>ASD / ASDA</div>
                <div className={`font-bold ${perfResult.asdM > perfResult.asda ? "text-rose-500" : "text-emerald-600 dark:text-emerald-400"}`}>
                  {perfResult.asdM} / {perfResult.asda} m
                </div>
              </div>
              <div className="px-2 py-1 rounded border" style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}>
                <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>LDR / LDA</div>
                <div className={`font-bold ${perfResult.ldrM > perfResult.lda ? "text-rose-500" : "text-emerald-600 dark:text-emerald-400"}`}>
                  {perfResult.ldrM} / {perfResult.lda} m
                </div>
              </div>
            </div>
          </div>

          {/* Multi-Runway Comparison Table */}
          <div className="rounded-lg overflow-hidden flex-1 min-h-0" style={cardStyle}>
            <div
              className="px-2.5 py-1.5 text-[11px] font-bold border-b"
              style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
            >
              {lbl(`مقارنة مدارج مطار ${depIcao} (اضغط للاختيار)`, `${depIcao} All-Runway RTOW Comparison (Click to Select)`)}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-[11px]">
                <thead style={{ backgroundColor: "var(--bg-app)", borderBottom: "1px solid var(--border-default)" }}>
                  <tr className="text-[10px]" style={{ color: "var(--text-muted)" }}>
                    <th className="py-1 px-2 text-start">RWY</th>
                    <th className="py-1 px-2 text-end">TORA</th>
                    <th className="py-1 px-2 text-end">Wind</th>
                    <th className="py-1 px-2 text-end">RTOW (kg)</th>
                    <th className="py-1 px-2 text-end">Margin</th>
                    <th className="py-1 px-2 text-end">V1/VR/V2</th>
                  </tr>
                </thead>
                <tbody className="divide-y font-mono tabular-nums" style={{ borderColor: "var(--border-default)" }}>
                  {allRunwaysComparison.map(({ rwy, calc }) => {
                    const active = rwy.id === selectedRwyId;
                    return (
                      <tr
                        key={rwy.id}
                        onClick={() => handleSelectRunway(rwy.id)}
                        className={`cursor-pointer transition ${active ? "bg-sky-500/12 font-bold" : "hover:bg-slate-500/5"}`}
                      >
                        <td className="py-1 px-2 font-bold" style={{ color: active ? "#0284c7" : "var(--text-primary)" }}>
                          RWY {rwy.id}
                        </td>
                        <td className="py-1 px-2 text-end">{rwy.tora}m</td>
                        <td className="py-1 px-2 text-end">{calc.headwindKt >= 0 ? `HW+${calc.headwindKt}` : `TW${calc.headwindKt}`}</td>
                        <td className="py-1 px-2 text-end font-bold">{calc.rtowKg.toLocaleString()}</td>
                        <td className={`py-1 px-2 text-end font-bold ${calc.marginKg >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-500"}`}>
                          {calc.marginKg >= 0 ? `+${calc.marginKg.toLocaleString()}` : calc.marginKg.toLocaleString()}
                        </td>
                        <td className="py-1 px-2 text-end">{calc.v1Kt}/{calc.vrKt}/{calc.v2Kt}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function setRtowField(setter, prev, key, val) {
  setter({ ...prev, [key]: val });
}

export default AircraftPerformanceRtowView;
