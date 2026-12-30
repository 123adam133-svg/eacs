/* ═══════════════════════════════════════════════════════════
 * CREW PORTAL AIRCRAFT PERFORMANCE & RTOW VIEW
 * Supports both "From Flight" (auto-linked loadsheet & flight)
 * and "Manual" (any fleet/custom aircraft, any DEP ICAO, manual TOW/LW)
 * + Live Airport METAR Sync + Multi-Runway RTOW Analysis.
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useMemo, useEffect, useCallback } from "react";
import { Gauge, Plane, PlaneTakeoff, Radio, SlidersHorizontal, RefreshCw } from "lucide-react";
import { AIRPORTS } from "../airports";
import { normalizeReg } from "../utils/fleetCamoSync";
import {
  buildDefaultAircraftLoadsheetConfig,
  readLoadsheetConfigs,
  readLoadsheetRecords,
  hydrateLoadsheetFromSheet,
  LOADSHEET_UPDATED_EVENT,
} from "../utils/loadsheetService";
import {
  readFlightPlanAircraftProfiles,
  hydrateFlightPlanAircraftProfilesFromSheet,
  FP_PROFILES_UPDATED_EVENT,
} from "../utils/flightPlanService";
import {
  AIRCRAFT_RTOW_PRESETS,
  KNOWN_AIRPORT_RUNWAYS,
} from "../utils/rtowPerformanceService";
import { AircraftPerformanceRtowView } from "./AircraftPerformanceRtowView";

export function PortalAircraftPerformanceView({
  fleet = [],
  flights = [],
  myFlights = [],
  assignedAircraftRegs = [],
  rawAssignedAircrafts = [],
  user = null,
  settings = {},
  darkMode = false,
  langMode = "bi",
  lbl,
  canStamp = false,
  canPrint = true,
}) {
  const [entryMode, setEntryMode] = useState("from_flight"); // "from_flight" | "manual"
  const [configsMap, setConfigsMap] = useState(() => readLoadsheetConfigs());
  const [records, setRecords] = useState(() => readLoadsheetRecords());
  const [fpAircraftProfiles, setFpAircraftProfiles] = useState(() =>
    readFlightPlanAircraftProfiles()
  );

  // Hydrate configs, loadsheet records & profiles
  useEffect(() => {
    let active = true;
    hydrateLoadsheetFromSheet()
      .then(({ configs, records: recs }) => {
        if (!active) return;
        if (configs && Object.keys(configs).length > 0) setConfigsMap(configs);
        if (Array.isArray(recs) && recs.length > 0) setRecords(recs);
      })
      .catch(() => {});
    hydrateFlightPlanAircraftProfilesFromSheet()
      .then((res) => {
        if (active && res && typeof res === "object") setFpAircraftProfiles(res);
      })
      .catch(() => {});
    const onUpdated = () => {
      setRecords(readLoadsheetRecords());
      setConfigsMap(readLoadsheetConfigs());
    };
    const onFpUpdated = () => setFpAircraftProfiles(readFlightPlanAircraftProfiles());
    window.addEventListener(LOADSHEET_UPDATED_EVENT, onUpdated);
    window.addEventListener(FP_PROFILES_UPDATED_EVENT, onFpUpdated);
    return () => {
      active = false;
      window.removeEventListener(LOADSHEET_UPDATED_EVENT, onUpdated);
      window.removeEventListener(FP_PROFILES_UPDATED_EVENT, onFpUpdated);
    };
  }, []);

  // Build available flight options (prioritizing crew member's own flights, then all non-cancelled flights)
  const flightOptions = useMemo(() => {
    const myIds = new Set((myFlights || []).map((f) => String(f?.id || "")));
    const list = (flights || []).filter((f) => {
      if (!f) return false;
      return String(f.status || "").toUpperCase() !== "CANCELLED";
    });
    return [...list].sort((a, b) => {
      const aMine = myIds.has(String(a.id || "")) ? 1 : 0;
      const bMine = myIds.has(String(b.id || "")) ? 1 : 0;
      if (aMine !== bMine) return bMine - aMine;
      return new Date(b.std || b.date || 0).getTime() - new Date(a.std || a.date || 0).getTime();
    });
  }, [flights, myFlights]);

  const initialFleetReg = useMemo(() => {
    if (Array.isArray(assignedAircraftRegs) && assignedAircraftRegs.length > 0) {
      const match = (fleet || []).find((a) => normalizeReg(a?.reg) === assignedAircraftRegs[0]);
      if (match?.reg) return match.reg;
      return rawAssignedAircrafts[0] || assignedAircraftRegs[0];
    }
    return fleet?.[0]?.reg || "MANUAL";
  }, [assignedAircraftRegs, rawAssignedAircrafts, fleet]);

  const [selectedFlightId, setSelectedFlightId] = useState(
    () => String(flightOptions[0]?.id || "")
  );
  const [selectedReg, setSelectedReg] = useState(initialFleetReg);
  const [manualPresetKey, setManualPresetKey] = useState("B738");
  const [manualCustomReg, setManualCustomReg] = useState("5A-OPS");
  const [manualMtowKg, setManualMtowKg] = useState(38329);
  const [depIcao, setDepIcao] = useState(
    () => String(flightOptions[0]?.dep || "HLLM").toUpperCase()
  );
  const [flightNo, setFlightNo] = useState(
    () => String(flightOptions[0]?.flightNo || "")
  );
  const [towKg, setTowKg] = useState(32500);
  const [lwKg, setLwKg] = useState(30600);

  // Sync preset MTOW default when switching custom preset
  useEffect(() => {
    const presetCfg = buildDefaultAircraftLoadsheetConfig({ reg: manualCustomReg }, manualPresetKey);
    if (selectedReg === "MANUAL" && presetCfg?.mtow) {
      setManualMtowKg(presetCfg.mtow);
    }
  }, [manualPresetKey, selectedReg]);

  const selectedAircraft = useMemo(() => {
    if (selectedReg === "MANUAL") {
      return {
        reg: manualCustomReg || "MANUAL",
        type: manualPresetKey,
        icaoCode: manualPresetKey,
        mtowKg: Number(manualMtowKg) || 38329,
      };
    }
    const norm = normalizeReg(selectedReg);
    return (
      (fleet || []).find((a) => normalizeReg(a?.reg) === norm) || {
        reg: selectedReg || "N/A",
        type: "",
        icaoCode: "",
      }
    );
  }, [selectedReg, fleet, manualCustomReg, manualPresetKey, manualMtowKg]);

  const activeConfig = useMemo(() => {
    if (selectedReg === "MANUAL") {
      const cfg = buildDefaultAircraftLoadsheetConfig(selectedAircraft, manualPresetKey);
      if (Number(manualMtowKg) > 0) {
        cfg.mtow = Number(manualMtowKg);
        cfg.mlw = Math.round(Number(manualMtowKg) * 0.89);
      }
      return cfg;
    }
    const reg = selectedAircraft?.reg || selectedReg || "";
    const norm = normalizeReg(reg);
    const directMatch =
      configsMap[reg] ||
      Object.entries(configsMap || {}).find(([k]) => normalizeReg(k) === norm)?.[1];
    if (directMatch) return directMatch;
    return buildDefaultAircraftLoadsheetConfig(selectedAircraft || { reg });
  }, [configsMap, selectedAircraft, selectedReg, manualPresetKey, manualMtowKg]);

  // Apply chosen flight's aircraft, departure ICAO & loadsheet/estimated TOW & LW
  const applyFlightSelection = useCallback(
    (fltId) => {
      const flt = flightOptions.find((f) => String(f.id) === String(fltId));
      if (!flt) return;
      const fltReg = String(flt.acft || "").trim();
      const normFltReg = normalizeReg(fltReg);
      const fleetMatch = (fleet || []).find((a) => normalizeReg(a?.reg) === normFltReg);
      const resolvedReg = fleetMatch?.reg || fltReg || selectedReg;
      const resolvedDep = String(flt.dep || "HLLM").toUpperCase().trim() || "HLLM";

      setSelectedReg(resolvedReg);
      setDepIcao(resolvedDep);
      setFlightNo(String(flt.flightNo || ""));

      // Try matching a saved Loadsheet record for this flight/aircraft
      const matchedLs = (records || []).find((r) => {
        if (!r) return false;
        if (r.flightId && String(r.flightId) === String(flt.id)) return true;
        const rNo = String(r.flightNo || "").trim().toUpperCase();
        const fNo = String(flt.flightNo || "").trim().toUpperCase();
        const rReg = normalizeReg(r.reg || "");
        return Boolean(fNo && rNo === fNo && (!rReg || rReg === normFltReg));
      });

      const cfgForReg =
        configsMap[resolvedReg] ||
        Object.entries(configsMap || {}).find(([k]) => normalizeReg(k) === normFltReg)?.[1] ||
        buildDefaultAircraftLoadsheetConfig(fleetMatch || { reg: resolvedReg });

      const mtow = Number(cfgForReg?.mtow) || Number(fleetMatch?.mtowKg) || 38329;
      const mlw = Number(cfgForReg?.mlw) || Math.round(mtow * 0.89);

      if (matchedLs && Number(matchedLs.tow) > 0) {
        setTowKg(Math.round(Number(matchedLs.tow)));
        setLwKg(Math.round(Number(matchedLs.lw || matchedLs.tow * 0.93)));
      } else if (Number(flt.tow) > 0) {
        setTowKg(Math.round(Number(flt.tow)));
        setLwKg(Math.round(Number(flt.lw || flt.tow * 0.93)));
      } else {
        setTowKg(Math.round(mtow * 0.86));
        setLwKg(Math.round(Math.min(mlw, mtow * 0.8)));
      }
    },
    [flightOptions, fleet, records, configsMap, selectedReg]
  );

  // Sync initial flight when switching to from_flight or first load
  useEffect(() => {
    if (entryMode === "from_flight" && flightOptions.length > 0) {
      const targetId = selectedFlightId && flightOptions.some((f) => String(f.id) === String(selectedFlightId))
        ? selectedFlightId
        : String(flightOptions[0].id);
      setSelectedFlightId(targetId);
      applyFlightSelection(targetId);
    }
  }, [entryMode]);

  // Adjust default TOW/LW when switching aircraft in manual mode
  const handleManualAircraftChange = (val) => {
    setSelectedReg(val);
    if (val === "MANUAL") {
      const cfg = buildDefaultAircraftLoadsheetConfig({ reg: manualCustomReg }, manualPresetKey);
      setManualMtowKg(cfg.mtow);
      setTowKg(Math.round(cfg.mtow * 0.85));
      setLwKg(Math.round((cfg.mlw || cfg.mtow * 0.89) * 0.9));
      return;
    }
    const norm = normalizeReg(val);
    const matched = (fleet || []).find((a) => normalizeReg(a?.reg) === norm);
    const cfg =
      configsMap[val] ||
      Object.entries(configsMap || {}).find(([k]) => normalizeReg(k) === norm)?.[1] ||
      buildDefaultAircraftLoadsheetConfig(matched || { reg: val });
    const mtow = Number(cfg?.mtow) || Number(matched?.mtowKg) || 38329;
    setTowKg(Math.round(mtow * 0.86));
    setLwKg(Math.round((Number(cfg?.mlw) || mtow * 0.89) * 0.9));
  };

  // Live METAR / Airport Intel Fetcher
  const [intelMap, setIntelMap] = useState({});
  const [loadingIntel, setLoadingIntel] = useState(false);

  const fetchDepIntel = useCallback(async (icaoInput) => {
    const code = String(icaoInput || depIcao || "").toUpperCase().trim();
    if (code.length < 3) return;
    setLoadingIntel(true);
    try {
      const res = await fetch(`/api/airport-intel/${encodeURIComponent(code)}`);
      if (res.ok) {
        const json = await res.json();
        setIntelMap((prev) => ({ ...prev, [code]: json }));
      }
    } catch {
      // Ignore offline errors; manual weather remains editable
    } finally {
      setLoadingIntel(false);
    }
  }, [depIcao]);

  useEffect(() => {
    const code = String(depIcao || "").toUpperCase().trim();
    if (code.length === 4 && !intelMap[code]) {
      fetchDepIntel(code);
    }
  }, [depIcao]);

  const airportSuggestions = useMemo(() => {
    const map = new Map();
    Object.keys(KNOWN_AIRPORT_RUNWAYS).forEach((code) => {
      map.set(code, code);
    });
    (AIRPORTS || []).slice(0, 260).forEach((ap) => {
      if (ap?.icao) {
        map.set(ap.icao.toUpperCase(), `${ap.icao.toUpperCase()} — ${ap.name || ap.city || ""}`);
      }
    });
    return Array.from(map.entries());
  }, []);

  const currentMetar = intelMap[depIcao]?.metar?.rawOb || intelMap[depIcao]?.metarRaw || "";

  return (
    <div className="space-y-2.5 fade-in">
      {/* Top Mode & Source Selector Card */}
      <div
        className="rounded-xl p-3 space-y-2.5"
        style={{
          backgroundColor: "var(--bg-card)",
          border: "1px solid var(--border-default)",
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#16325c] text-white flex items-center justify-center shrink-0">
              <Gauge className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-extrabold truncate" style={{ color: "var(--text-primary)" }}>
                {lbl("تحليل أداء الطائرة والمدرج (RTOW)", "Aircraft Performance & Runway Analysis (RTOW)")}
              </div>
              <div className="text-[11px] truncate" style={{ color: "var(--text-muted)" }}>
                {lbl(
                  "اختر من الرحلات المجدولة أو أدخل المعطيات يدوياً مع سحب طقس المطار الحقيقي",
                  "Compute from a scheduled flight or enter aircraft/runway data manually with live METAR"
                )}
              </div>
            </div>
          </div>

          {/* Entry Mode Toggle */}
          <div
            className="inline-flex rounded-lg p-0.5 border shrink-0"
            style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
          >
            <button
              type="button"
              onClick={() => setEntryMode("from_flight")}
              className={`h-7 px-3 rounded-md text-[11px] font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                entryMode === "from_flight"
                  ? "bg-[#16325c] text-white"
                  : "hover:bg-black/5 dark:hover:bg-white/5"
              }`}
              style={entryMode === "from_flight" ? undefined : { color: "var(--text-muted)" }}
            >
              <PlaneTakeoff className="w-3.5 h-3.5" />
              <span>{lbl("من رحلة", "From Flight")}</span>
            </button>
            <button
              type="button"
              onClick={() => setEntryMode("manual")}
              className={`h-7 px-3 rounded-md text-[11px] font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                entryMode === "manual"
                  ? "bg-[#16325c] text-white"
                  : "hover:bg-black/5 dark:hover:bg-white/5"
              }`}
              style={entryMode === "manual" ? undefined : { color: "var(--text-muted)" }}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>{lbl("إدخال يدوي", "Manual")}</span>
            </button>
          </div>
        </div>

        {/* Inputs Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2 pt-2 border-t" style={{ borderColor: "var(--border-default)" }}>
          {entryMode === "from_flight" ? (
            <div className="col-span-2 sm:col-span-2 lg:col-span-2">
              <label className="block text-[10px] font-bold mb-1" style={{ color: "var(--text-muted)" }}>
                {lbl("الرحلة", "Select Flight")}
              </label>
              <select
                value={selectedFlightId}
                onChange={(e) => {
                  setSelectedFlightId(e.target.value);
                  applyFlightSelection(e.target.value);
                }}
                className="w-full h-8 px-2 rounded-lg border text-xs font-bold outline-none"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: "var(--border-default)",
                  color: "var(--text-primary)",
                }}
              >
                {flightOptions.length === 0 ? (
                  <option value="">{lbl("لا توجد رحلات متاحة", "No flights available")}</option>
                ) : (
                  flightOptions.slice(0, 60).map((f) => (
                    <option key={f.id} value={String(f.id)}>
                      {f.flightNo || "FLT"} · {f.dep || "---"}→{f.arr || "---"} · {f.acft || "-"} ({String(f.std || f.date || "").slice(0, 10)})
                    </option>
                  ))
                )}
              </select>
            </div>
          ) : (
            <div className="col-span-2 sm:col-span-2 lg:col-span-2">
              <label className="block text-[10px] font-bold mb-1" style={{ color: "var(--text-muted)" }}>
                {lbl("الطائرة / الطراز", "Aircraft / Type")}
              </label>
              <select
                value={selectedReg}
                onChange={(e) => handleManualAircraftChange(e.target.value)}
                className="w-full h-8 px-2 rounded-lg border text-xs font-bold outline-none"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: "var(--border-default)",
                  color: "var(--text-primary)",
                }}
              >
                {(fleet || []).map((a) => (
                  <option key={a.reg} value={a.reg}>
                    {a.reg} {a.type ? `(${a.type})` : ""}
                  </option>
                ))}
                <option value="MANUAL">{lbl("طائرة مخصصة (إدخال يدوي)", "Custom Aircraft Preset")}</option>
              </select>
            </div>
          )}

          {entryMode === "manual" && selectedReg === "MANUAL" && (
            <>
              <div>
                <label className="block text-[10px] font-bold mb-1" style={{ color: "var(--text-muted)" }}>
                  {lbl("الفئة", "Preset Type")}
                </label>
                <select
                  value={manualPresetKey}
                  onChange={(e) => setManualPresetKey(e.target.value)}
                  className="w-full h-8 px-2 rounded-lg border text-xs font-mono font-bold outline-none"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    borderColor: "var(--border-default)",
                    color: "var(--text-primary)",
                  }}
                >
                  {Object.keys(AIRCRAFT_RTOW_PRESETS).map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold mb-1" style={{ color: "var(--text-muted)" }}>
                  {lbl("التسجيل", "Reg / Callsign")}
                </label>
                <input
                  type="text"
                  value={manualCustomReg}
                  onChange={(e) => setManualCustomReg(e.target.value.toUpperCase())}
                  className="w-full h-8 px-2 rounded-lg border text-xs font-mono font-bold outline-none uppercase"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    borderColor: "var(--border-default)",
                    color: "var(--text-primary)",
                  }}
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-[10px] font-bold mb-1" style={{ color: "var(--text-muted)" }}>
              {lbl("مطار الإقلاع (ICAO)", "DEP Airport (ICAO)")}
            </label>
            <div className="flex items-center gap-1">
              <input
                type="text"
                list="portal-rtow-airports"
                maxLength={4}
                value={depIcao}
                onChange={(e) => setDepIcao(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
                placeholder="HLLM"
                className="w-full h-8 px-2 rounded-lg border text-xs font-mono font-bold outline-none uppercase"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: "var(--border-default)",
                  color: "var(--text-primary)",
                }}
              />
              <button
                type="button"
                onClick={() => fetchDepIntel(depIcao)}
                title={lbl("تحديث METAR", "Fetch METAR")}
                className="h-8 w-8 rounded-lg border flex items-center justify-center shrink-0 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
              >
                <RefreshCw className={`w-3.5 h-3.5 text-sky-500 ${loadingIntel ? "animate-spin" : ""}`} />
              </button>
            </div>
            <datalist id="portal-rtow-airports">
              {airportSuggestions.map(([code, labelText]) => (
                <option key={code} value={code}>
                  {labelText}
                </option>
              ))}
            </datalist>
          </div>

          <div>
            <label className="block text-[10px] font-bold mb-1" style={{ color: "var(--text-muted)" }}>
              {lbl("وزن الإقلاع TOW (kg)", "Actual TOW (kg)")}
            </label>
            <input
              type="number"
              min={1000}
              step={50}
              value={towKg}
              onChange={(e) => setTowKg(Math.max(0, Number(e.target.value) || 0))}
              className="w-full h-8 px-2 rounded-lg border text-xs font-mono font-bold tabular-nums outline-none"
              style={{
                backgroundColor: "var(--bg-app)",
                borderColor: "var(--border-default)",
                color: "var(--text-primary)",
              }}
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold mb-1" style={{ color: "var(--text-muted)" }}>
              {lbl("وزن الهبوط LW (kg)", "Est. LW (kg)")}
            </label>
            <input
              type="number"
              min={1000}
              step={50}
              value={lwKg}
              onChange={(e) => setLwKg(Math.max(0, Number(e.target.value) || 0))}
              className="w-full h-8 px-2 rounded-lg border text-xs font-mono font-bold tabular-nums outline-none"
              style={{
                backgroundColor: "var(--bg-app)",
                borderColor: "var(--border-default)",
                color: "var(--text-primary)",
              }}
            />
          </div>

          {entryMode === "manual" && selectedReg === "MANUAL" && (
            <div>
              <label className="block text-[10px] font-bold mb-1" style={{ color: "var(--text-muted)" }}>
                {lbl("أقصى وزن MTOW (kg)", "MTOW (kg)")}
              </label>
              <input
                type="number"
                min={2000}
                step={100}
                value={manualMtowKg}
                onChange={(e) => setManualMtowKg(Math.max(1000, Number(e.target.value) || 0))}
                className="w-full h-8 px-2 rounded-lg border text-xs font-mono font-bold tabular-nums outline-none"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: "var(--border-default)",
                  color: "var(--text-primary)",
                }}
              />
            </div>
          )}
        </div>

        {/* Live METAR Strip */}
        <div
          className="rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px] border"
          style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Radio className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
            <span className="font-bold shrink-0" style={{ color: "var(--text-muted)" }}>
              METAR {depIcao}:
            </span>
            <span className="font-mono truncate" style={{ color: "var(--text-primary)" }}>
              {currentMetar ||
                (loadingIntel
                  ? lbl("جاري سحب الطقس...", "Fetching METAR...")
                  : lbl("لا توجد نشرة METAR حالياً — يمكنك تعديل القيم يدوياً", "No METAR loaded — manual weather editable below"))}
            </span>
          </div>
          {selectedReg && selectedReg !== "MANUAL" && (
            <span className="text-[10.5px] font-mono tabular-nums shrink-0" style={{ color: "var(--text-muted)" }}>
              MTOW {(activeConfig?.mtow || 0).toLocaleString()} kg
            </span>
          )}
        </div>
      </div>

      {/* Full RTOW Runway Performance Engine */}
      <AircraftPerformanceRtowView
        selectedReg={selectedAircraft?.reg || selectedReg}
        selectedAircraft={selectedAircraft}
        activeConfig={activeConfig}
        fpAircraftProfiles={fpAircraftProfiles}
        result={{ tow: towKg, lw: lwKg }}
        ofp={{
          flightNo: entryMode === "from_flight" ? flightNo : "",
          dep: { icao: depIcao || "HLLM" },
        }}
        intelMap={intelMap}
        onRefreshLive={() => fetchDepIntel(depIcao)}
        loadingIntel={loadingIntel}
        settings={settings}
        langMode={langMode}
        canStamp={canStamp}
        canPrint={canPrint}
        lbl={lbl}
      />
    </div>
  );
}

export default PortalAircraftPerformanceView;
