import React, { useState, useMemo, useEffect } from "react";
import {
  Search,
  Plus,
  Minus,
  CheckCircle2,
  AlertCircle,
  Compass,
  Navigation,
  RotateCcw,
  Save,
  Trash2,
  ArrowUp,
  ArrowDown,
  Sparkles,
  Sliders,
  Globe,
  Copy,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { Input } from "./ui/Input";
import { Select } from "./ui/Select";
import { showToast } from "../utils/dialog";
import {
  KNOWN_AIRWAYS_FIXES,
  JEPPESEN_AIRWAYS,
  generateCandidateRoutesForSector,
  parseAtsRouteString,
  rebuildWaypointsSequence,
  saveCompanyRoutes,
} from "../utils/flightPlanService";
import { mergeJeppesenNavaids, fetchRealAutoRoutes } from "../utils/jeppesenNavService";

export function PpsRouteSelectorPanel({
  ofp,
  routeMode = "auto",
  onChangeRouteMode,
  selectedAutoRouteId,
  onSelectAutoRoute,
  atcRouteOverride,
  onChangeAtcRoute,
  customWaypoints,
  onUpdateCustomWaypoints,
  onChangeCruiseFl,
  routeWeather,
  companyRoutes = [],
  onUpdateCompanyRoutes,
  liveNavaids = [],
  lbl,
}) {
  const [targetSubTab, setTargetSubTab] = useState("dest"); // "dest" | "altn1"
  const [searchQuery, setSearchQuery] = useState("");
  const [sourceFilter, setSourceFilter] = useState("ALL");
  const [expandedRowId, setExpandedRowId] = useState(null);
  const [showFirTable, setShowFirTable] = useState(true);

  // Custom route editor state
  const [routeText, setRouteText] = useState(atcRouteOverride || ofp?.atcRoute || "");
  useEffect(() => {
    setRouteText(atcRouteOverride ?? ofp?.atcRoute ?? "");
  }, [atcRouteOverride, ofp?.atcRoute, ofp?.flightNo, ofp?.dep?.icao, ofp?.dest?.icao]);

  const [selectedFixIdent, setSelectedFixIdent] = useState("");
  const [fixFilterText, setFixFilterText] = useState("");
  const [customIdent, setCustomIdent] = useState("");
  const [customLat, setCustomLat] = useState("");
  const [customLon, setCustomLon] = useState("");
  const [customAirway, setCustomAirway] = useState("DCT");
  const [companyRemarks, setCompanyRemarks] = useState("");

  const allFixes = useMemo(
    () => mergeJeppesenNavaids(KNOWN_AIRWAYS_FIXES, liveNavaids),
    [liveNavaids]
  );

  const [liveAutoRoutes, setLiveAutoRoutes] = useState([]);
  const [loadingRealRoutes, setLoadingRealRoutes] = useState(false);

  const activeDepObj = targetSubTab === "dest" ? ofp?.dep : ofp?.dest;
  const activeArrObj = targetSubTab === "dest" ? ofp?.dest : ofp?.altn1;
  const activeDepIcao = activeDepObj?.icao || "";
  const activeArrIcao = activeArrObj?.icao || "";

  useEffect(() => {
    let cancelled = false;
    if (!activeDepIcao || !activeArrIcao || activeDepIcao === activeArrIcao) {
      setLiveAutoRoutes([]);
      return undefined;
    }
    setLoadingRealRoutes(true);
    fetchRealAutoRoutes({
      from: activeDepIcao,
      to: activeArrIcao,
      depLat: activeDepObj?.lat,
      depLon: activeDepObj?.lon,
      arrLat: activeArrObj?.lat,
      arrLon: activeArrObj?.lon,
    })
      .then((routes) => {
        if (!cancelled) setLiveAutoRoutes(Array.isArray(routes) ? routes : []);
      })
      .finally(() => {
        if (!cancelled) setLoadingRealRoutes(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeDepIcao, activeArrIcao, activeDepObj?.lat, activeDepObj?.lon, activeArrObj?.lat, activeArrObj?.lon]);

  // Generate candidate routes for Destination & ALTN1
  const candidateRoutes = useMemo(() => {
    if (!ofp) return [];
    const depObj = targetSubTab === "dest" ? ofp.dep : ofp.dest;
    const arrObj = targetSubTab === "dest" ? ofp.dest : ofp.altn1;
    return generateCandidateRoutesForSector({
      depInfo: depObj,
      arrInfo: arrObj,
      activeFl: targetSubTab === "dest" ? ofp.cruiseFl : ofp.altn1Fl || 270,
      perf: ofp.perfProfile,
      routeWeather,
      companyRoutes,
      targetType: targetSubTab,
      liveNavaids,
      liveAutoRoutes,
    });
  }, [ofp, targetSubTab, routeWeather, companyRoutes, liveNavaids, liveAutoRoutes]);

  const bestCandidate = useMemo(
    () => candidateRoutes.find((r) => r.isBestRoute) || candidateRoutes[0] || null,
    [candidateRoutes]
  );

  const dctCandidate = useMemo(
    () => candidateRoutes.find((r) => r.atcRoute === "DCT") || null,
    [candidateRoutes]
  );

  const filteredFixes = useMemo(() => {
    const q = fixFilterText.trim().toUpperCase();
    if (!q) return allFixes.slice(0, 120);
    return allFixes
      .filter(
        (f) =>
          f.ident.includes(q) ||
          (f.name || "").toUpperCase().includes(q) ||
          (f.defaultAirway || "").includes(q) ||
          (f.country || "").toUpperCase().includes(q)
      )
      .slice(0, 120);
  }, [fixFilterText, allFixes]);

  const filteredCandidates = useMemo(() => {
    const q = searchQuery.trim().toUpperCase();
    return candidateRoutes.filter((r) => {
      if (sourceFilter === "COMPANY" && !r.isCompany) return false;
      if (sourceFilter === "AUTO" && r.isCompany) return false;
      if (q) {
        const wpsMatch = (r.waypoints || []).some((w) => (w.ident || "").toUpperCase().includes(q));
        return (
          wpsMatch ||
          r.atcRoute.toUpperCase().includes(q) ||
          r.source.toUpperCase().includes(q) ||
          (r.firSummaryStr || "").toUpperCase().includes(q) ||
          (r.remarks || "").toUpperCase().includes(q)
        );
      }
      return true;
    });
  }, [candidateRoutes, searchQuery, sourceFilter]);

  const activeRouteRowId = selectedAutoRouteId || candidateRoutes[0]?.id;

  const waypointsList = useMemo(() => {
    if (Array.isArray(customWaypoints) && customWaypoints.length >= 2) {
      return customWaypoints;
    }
    return ofp?.pointsRaw || [];
  }, [customWaypoints, ofp?.pointsRaw]);

  const cleanDisplayList = waypointsList.filter(
    (w) => w.ident !== "-TOC-" && w.ident !== "-TOD-"
  );

  const handleUseAutoRoute = (r) => {
    if (!r) return;
    if (targetSubTab === "dest") {
      onChangeRouteMode("auto");
      onSelectAutoRoute(r);
      showToast(
        lbl(`تم تفعيل المسار التلقائي (${r.distNm} NM)`, `Activated route (${r.distNm} NM)`),
        "success"
      );
    } else {
      showToast(
        lbl(`مسار المطار البديل ${ofp?.altn1?.icao}: ${r.distNm} NM`, `Alternate route: ${r.distNm} NM`),
        "info"
      );
    }
  };

  const handleParseCustomRoute = () => {
    if (!routeText.trim() || !ofp) return;
    const parsed = parseAtsRouteString(routeText, ofp.dep, ofp.dest, allFixes);
    onChangeRouteMode("custom");
    onUpdateCustomWaypoints(parsed);
    onChangeAtcRoute(routeText.toUpperCase());
    showToast(lbl("تم تطبيق المسار المخصص وتحديث الخريطة و FIR", "Custom route applied & FIRs updated"), "success");
  };

  const handleAddKnownFix = () => {
    if (!selectedFixIdent || !ofp) return;
    const fix = allFixes.find(
      (f) =>
        `${f.ident}|${Number(f.lat).toFixed(3)}|${Number(f.lon).toFixed(3)}` === selectedFixIdent ||
        f.ident === selectedFixIdent
    );
    if (!fix) return;
    const baseList = waypointsList.filter((w) => w.ident !== "-TOC-" && w.ident !== "-TOD-");
    if (baseList.length < 2) return;
    const dest = baseList[baseList.length - 1];
    const rest = baseList.slice(0, baseList.length - 1);
    const rebuilt = rebuildWaypointsSequence(
      [
        ...rest,
        { ident: fix.ident, airway: customAirway || fix.defaultAirway || "DCT", lat: fix.lat, lon: fix.lon, freq: fix.freq || "", phase: "CRZ" },
        dest,
      ],
      ofp.dep,
      ofp.dest
    );
    onChangeRouteMode("custom");
    onUpdateCustomWaypoints(rebuilt);
    onChangeAtcRoute(null);
    setSelectedFixIdent("");
    showToast(lbl(`تمت إضافة ${fix.ident}`, `Added ${fix.ident}`), "success");
  };

  const handleAddManualFix = () => {
    if (!ofp) return;
    const ident = customIdent.trim().toUpperCase();
    const lat = Number(customLat);
    const lon = Number(customLon);
    if (!ident || !Number.isFinite(lat) || !Number.isFinite(lon)) {
      showToast(lbl("يرجى إدخال اسم وإحداثيات صحيحة", "Enter valid ident & coordinates"), "warning");
      return;
    }
    const baseList = waypointsList.filter((w) => w.ident !== "-TOC-" && w.ident !== "-TOD-");
    if (baseList.length < 2) return;
    const dest = baseList[baseList.length - 1];
    const rest = baseList.slice(0, baseList.length - 1);
    const rebuilt = rebuildWaypointsSequence(
      [
        ...rest,
        { ident, airway: customAirway || "DCT", lat, lon, freq: "", phase: "CRZ" },
        dest,
      ],
      ofp.dep,
      ofp.dest
    );
    onChangeRouteMode("custom");
    onUpdateCustomWaypoints(rebuilt);
    onChangeAtcRoute(null);
    setCustomIdent("");
    setCustomLat("");
    setCustomLon("");
    showToast(lbl(`تمت إضافة ${ident}`, `Added ${ident}`), "success");
  };

  const handleMove = (index, dir) => {
    if (!ofp) return;
    const baseList = waypointsList.filter((w) => w.ident !== "-TOC-" && w.ident !== "-TOD-");
    const target = index + dir;
    if (index <= 0 || index >= baseList.length - 1 || target <= 0 || target >= baseList.length - 1) return;
    const next = [...baseList];
    const tmp = next[index];
    next[index] = next[target];
    next[target] = tmp;
    const rebuilt = rebuildWaypointsSequence(next, ofp.dep, ofp.dest);
    onChangeRouteMode("custom");
    onUpdateCustomWaypoints(rebuilt);
    onChangeAtcRoute(null);
  };

  const handleDeleteWaypoint = (index) => {
    if (!ofp) return;
    const baseList = waypointsList.filter((w) => w.ident !== "-TOC-" && w.ident !== "-TOD-");
    if (index === 0 || index === baseList.length - 1) return;
    const rebuilt = rebuildWaypointsSequence(
      baseList.filter((_, idx) => idx !== index),
      ofp.dep,
      ofp.dest
    );
    onChangeRouteMode("custom");
    onUpdateCustomWaypoints(rebuilt);
    onChangeAtcRoute(null);
  };

  const handleSaveAsCompanyRoute = () => {
    if (!ofp) return;
    const entry = {
      id: `comp_${Date.now()}`,
      dep: ofp.dep.icao,
      arr: ofp.dest.icao,
      atcRoute: ofp.atcRoute,
      fl: ofp.cruiseFl,
      remarks: companyRemarks.trim() || `Saved ${ofp.dep.icao}-${ofp.dest.icao}`,
      waypoints: waypointsList,
      createdAt: new Date().toISOString(),
    };
    const next = saveCompanyRoutes([entry, ...(companyRoutes || [])]);
    onUpdateCompanyRoutes(next);
    setCompanyRemarks("");
    showToast(lbl("تم حفظ المسار ضمن مسارات الشركة", "Saved to Company Routes"), "success");
  };

  const handleDeleteCompanyRoute = (id) => {
    const next = saveCompanyRoutes((companyRoutes || []).filter((r) => r.id !== id));
    onUpdateCompanyRoutes(next);
    showToast(lbl("تم حذف المسار المحفوظ", "Company route deleted"), "info");
  };

  const handleResetAuto = async () => {
    onChangeRouteMode("auto");
    onUpdateCustomWaypoints(null);
    onChangeAtcRoute(null);
    let freshReal = liveAutoRoutes;
    if (activeDepIcao && activeArrIcao && activeDepIcao !== activeArrIcao) {
      setLoadingRealRoutes(true);
      try {
        freshReal = await fetchRealAutoRoutes({
          from: activeDepIcao,
          to: activeArrIcao,
          depLat: activeDepObj?.lat,
          depLon: activeDepObj?.lon,
          arrLat: activeArrObj?.lat,
          arrLon: activeArrObj?.lon,
        });
        setLiveAutoRoutes(freshReal);
      } finally {
        setLoadingRealRoutes(false);
      }
    }
    const recomputed = ofp
      ? generateCandidateRoutesForSector({
          depInfo: activeDepObj,
          arrInfo: activeArrObj,
          activeFl: targetSubTab === "dest" ? ofp.cruiseFl : ofp.altn1Fl || 270,
          perf: ofp.perfProfile,
          routeWeather,
          companyRoutes,
          targetType: targetSubTab,
          liveNavaids,
          liveAutoRoutes: freshReal,
        })
      : candidateRoutes;
    const best = recomputed.find((r) => r.isBestRoute) || recomputed[0];
    if (best && targetSubTab === "dest") {
      onSelectAutoRoute(best);
    }
    showToast(lbl("تم تحديث أفضل مسار حقيقي ومناطق FIR", "Best real route & FIRs recomputed"), "success");
  };

  if (!ofp) return null;

  const firList = ofp.firsCrossed || [];

  return (
    <div className="space-y-2.5">
      {/* Top Bar: Destination Routes / ALTN1 Routes + Auto vs Custom Route Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b" style={{ borderColor: "var(--border-default)" }}>
        <div className="flex items-center gap-1">
          {[
            { id: "dest", label: lbl("مسارات الوجهة (Destination Routes)", "Destination Routes") },
            { id: "altn1", label: lbl("مسارات البديل (ALTN1 Routes)", "ALTN1 Routes") },
          ].map((tb) => {
            const active = targetSubTab === tb.id;
            return (
              <button
                key={tb.id}
                type="button"
                onClick={() => setTargetSubTab(tb.id)}
                className={`px-3 py-1.5 rounded-t-md text-xs font-semibold transition cursor-pointer whitespace-nowrap border-b-2 ${
                  active
                    ? "border-[#16325c] text-[#16325c] dark:border-sky-400 dark:text-sky-400 bg-sky-500/8"
                    : "border-transparent"
                }`}
                style={active ? undefined : { color: "var(--text-muted)" }}
              >
                {tb.label}
              </button>
            );
          })}
        </div>

        {/* Auto Route vs Custom Route Switcher */}
        <div
          className="flex items-center gap-1 p-0.5 rounded-lg border"
          style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
        >
          <button
            type="button"
            onClick={handleResetAuto}
            className={`px-2.5 py-1 rounded text-[11px] font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition ${
              routeMode === "auto" ? "bg-[#16325c] text-white" : ""
            }`}
            style={routeMode === "auto" ? undefined : { color: "var(--text-muted)" }}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{lbl("مسار تلقائي (Auto Route)", "Auto Route")}</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeRouteMode("custom")}
            className={`px-2.5 py-1 rounded text-[11px] font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition ${
              routeMode === "custom" ? "bg-[#16325c] text-white" : ""
            }`}
            style={routeMode === "custom" ? undefined : { color: "var(--text-muted)" }}
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>{lbl("مسار مخصص (Custom Route)", "Custom Route")}</span>
          </button>
        </div>
      </div>

      {/* Automatic Active Route + FIR Airspace Crossings Summary */}
      <div
        className="rounded-lg border p-2.5 space-y-2"
        style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
                {lbl("المسار الفعال:", "ACTIVE ATC ROUTE:")}
              </span>
              <span className="font-mono text-[11px] font-bold text-sky-600 dark:text-sky-400 break-all">
                {ofp.atcRoute}
              </span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(ofp.atcRoute).then(() =>
                    showToast(lbl("تم نسخ مسار ATC", "ATC route copied"), "success")
                  );
                }}
                className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                title={lbl("نسخ", "Copy")}
              >
                <Copy className="w-3 h-3" style={{ color: "var(--text-muted)" }} />
              </button>
            </div>
            <div className="text-[10.5px] font-mono tabular-nums mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5" style={{ color: "var(--text-muted)" }}>
              <span>DIST: <b style={{ color: "var(--text-primary)" }}>{ofp.routeDistNm} NM</b></span>
              <span>EET: <b style={{ color: "var(--text-primary)" }}>{ofp.fuelPlan?.trip?.time}</b></span>
              <span>FL: <b style={{ color: "var(--text-primary)" }}>FL{ofp.cruiseFl}</b></span>
              <span>WIND: <b style={{ color: "var(--text-primary)" }}>{ofp.avgWcLabel}</b></span>
              <span>TRIP FUEL: <b style={{ color: "var(--text-primary)" }}>{ofp.fuelPlan?.trip?.wt} {ofp.weightUnit}</b></span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleResetAuto}
              className="h-7 px-2.5 rounded text-[10.5px] font-bold border inline-flex items-center gap-1 cursor-pointer"
              style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
            >
              <RotateCcw className="w-3 h-3 text-sky-500" />
              <span>{lbl("حساب تلقائي", "Auto-Compute")}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowFirTable((v) => !v)}
              className="h-7 px-2.5 rounded text-[10.5px] font-bold border inline-flex items-center gap-1 cursor-pointer"
              style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
            >
              <Globe className="w-3 h-3 text-sky-500" />
              <span>FIRs ({firList.length})</span>
              {showFirTable ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>
          </div>
        </div>

        {/* FIR Crossing Compact Sequence & Breakdown Table */}
        {showFirTable && (
          <div className="rounded border overflow-x-auto" style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)" }}>
            <table className="w-full text-[10.5px] font-mono tabular-nums">
              <thead
                className="text-[10px] border-b"
                style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)", color: "var(--text-muted)" }}
              >
                <tr>
                  <th className="py-1 px-2 text-start">FIR</th>
                  <th className="py-1 px-2 text-start font-sans">{lbl("منطقة المعلومات", "Region / ACC")}</th>
                  <th className="py-1 px-2 text-start">FREQ</th>
                  <th className="py-1 px-2 text-center">LIMITS</th>
                  <th className="py-1 px-2 text-end">ENTRY NM</th>
                  <th className="py-1 px-2 text-center">ENTRY EET / ETO</th>
                  <th className="py-1 px-2 text-end">TIME IN FIR</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: "var(--border-default)" }}>
                {firList.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-2 text-center text-slate-400">
                      {lbl("لا توجد بيانات عبور FIR", "No FIR crossings computed")}
                    </td>
                  </tr>
                ) : (
                  firList.map((f, idx) => (
                    <tr key={`${f.firCode}-${idx}`} className="hover:bg-slate-500/5">
                      <td className="py-1 px-2 font-bold" style={{ color: f.color || "#0284c7" }}>
                        {f.firCode}
                      </td>
                      <td className="py-1 px-2 font-sans font-semibold" style={{ color: "var(--text-primary)" }}>
                        {f.firName}
                      </td>
                      <td className="py-1 px-2" style={{ color: "var(--text-muted)" }}>
                        {f.freq}
                      </td>
                      <td className="py-1 px-2 text-center" style={{ color: "var(--text-muted)" }}>
                        {f.limits}
                      </td>
                      <td className="py-1 px-2 text-end">{f.entryDistNm} NM</td>
                      <td className="py-1 px-2 text-center">
                        {f.entryEetStr} · <b>{f.entryEtoStr}Z</b>
                      </td>
                      <td className="py-1 px-2 text-end font-bold text-emerald-600 dark:text-emerald-400">
                        {f.durationStr}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Best Route Finder Highlight Banner */}
      {bestCandidate && (
        <div
          className="rounded-lg border px-3 py-2 flex flex-wrap items-center justify-between gap-2"
          style={{
            backgroundColor: "rgba(16, 185, 129, 0.08)",
            borderColor: "rgba(16, 185, 129, 0.35)",
          }}
        >
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex items-center gap-2 flex-wrap text-xs">
              <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold inline-flex items-center gap-1">
                <Sparkles className="w-3 h-3" />
                {bestCandidate.isRealAirac
                  ? lbl("أفضل روت حقيقي (AIRAC)", "Best Real Route (AIRAC)")
                  : lbl("أفضل روت موصى به", "Best Recommended Route")}
              </span>
              <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300 text-[11px] truncate">
                {bestCandidate.atcRoute}
              </span>
              {loadingRealRoutes && (
                <span className="text-[10px] text-emerald-700/70 dark:text-emerald-300/70 font-medium">
                  {lbl("جاري التحقق من المسارات الحقيقية...", "Checking real AIRAC routes...")}
                </span>
              )}
            </div>
            <div className="text-[10.5px] font-mono tabular-nums flex flex-wrap items-center gap-x-3" style={{ color: "var(--text-muted)" }}>
              <span>FL{bestCandidate.fl}</span>
              <span>{bestCandidate.distNm} NM</span>
              {typeof bestCandidate.detourNm === "number" && (
                <span>{bestCandidate.detourNm === 0 ? "DIRECT" : `+${bestCandidate.detourNm} NM vs DCT`}</span>
              )}
              <span>EET {bestCandidate.eetStr}</span>
              <span>WC {bestCandidate.wcLabel || "0"}</span>
              <span>
                FUEL: <b className="text-emerald-700 dark:text-emerald-300">{bestCandidate.fuelKg} {ofp.weightUnit}</b>
                {dctCandidate && dctCandidate.fuelKg > bestCandidate.fuelKg
                  ? ` (-${dctCandidate.fuelKg - bestCandidate.fuelKg} vs DCT)`
                  : ""}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              onChangeRouteMode("auto");
              onUpdateCustomWaypoints(null);
              onChangeAtcRoute(null);
              handleUseAutoRoute(bestCandidate);
            }}
            className="h-7 px-3 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{lbl("بحث وتفعيل أفضل روت", "Activate Best Route")}</span>
          </button>
        </div>
      )}

      {/* MODE A: AUTO ROUTE TABLE */}
      {routeMode === "auto" && (
        <div className="space-y-2">
          {/* Search + Source Filter Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
            <div className="sm:col-span-6 relative">
              <Search className="w-3.5 h-3.5 absolute start-2.5 top-2.5 text-slate-400 pointer-events-none" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={lbl("ابحث عن نقطة، ممر جوي (A18, M727)، أو FIR...", "Search fix, airway (A18, M727), or FIR...")}
                className="ps-8 h-8 text-xs"
              />
            </div>
            <div className="sm:col-span-4">
              <Select
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value)}
                className="h-8 text-xs py-0"
              >
                <option value="ALL">{lbl("كل المصادر (Route Sources)", "Route Sources: All")}</option>
                <option value="AUTO">{lbl("مسارات جيبسن الآلية (Auto Route)", "Jeppesen Auto Routes")}</option>
                <option value="COMPANY">{lbl("مسارات الشركة (Company Routes)", "Company Routes Only")}</option>
              </Select>
            </div>
            <div className="sm:col-span-2 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  onChangeRouteMode("custom");
                  showToast(lbl("انتقلت لإنشاء مسار مخصص", "Opened Custom Route builder"), "info");
                }}
                className="h-8 px-2.5 rounded text-[11px] font-bold border cursor-pointer whitespace-nowrap"
                style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
              >
                + {lbl("مخصص", "Custom")}
              </button>
            </div>
          </div>

          {/* Route Table */}
          <div
            className="rounded-lg overflow-x-auto border"
            style={{ borderColor: "var(--border-default)", backgroundColor: "var(--bg-card)" }}
          >
            <table className="w-full text-xs text-start">
              <thead
                className="text-[11px] font-semibold border-b"
                style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)", color: "var(--text-muted)" }}
              >
                <tr>
                  <th className="py-1.5 px-2 w-7"></th>
                  <th className="py-1.5 px-2 text-center w-10">{lbl("اختيار", "Use")}</th>
                  <th className="py-1.5 px-2 text-start">{lbl("المصدر", "Source")}</th>
                  <th className="py-1.5 px-2 text-start">{lbl("مسار الـ ATC", "ATC Route")}</th>
                  <th className="py-1.5 px-2 text-start">FIRs</th>
                  <th className="py-1.5 px-2 text-center">FL</th>
                  <th className="py-1.5 px-2 text-center">WC</th>
                  <th className="py-1.5 px-2 text-end">{lbl("المسافة", "Dist")}</th>
                  <th className="py-1.5 px-2 text-center">{lbl("الزمن", "Time")}</th>
                  <th className="py-1.5 px-2 text-end">{lbl("الوقود", "Fuel")}</th>
                  <th className="py-1.5 px-2 w-8"></th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: "var(--border-default)" }}>
                {filteredCandidates.map((r) => {
                  const isUsed = targetSubTab === "dest" && activeRouteRowId === r.id;
                  const isExp = expandedRowId === r.id;
                  return (
                    <React.Fragment key={r.id}>
                      <tr
                        className={`transition-colors ${
                          isUsed ? "bg-sky-500/8" : r.isBestRoute ? "bg-emerald-500/5" : "hover:bg-slate-500/5"
                        }`}
                      >
                        <td className="py-1.5 px-2 text-center">
                          <button
                            type="button"
                            onClick={() => setExpandedRowId(isExp ? null : r.id)}
                            className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                            title="Expand Waypoints & FIRs"
                          >
                            {isExp ? <Minus className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                          </button>
                        </td>
                        <td className="py-1.5 px-2 text-center">
                          <input
                            type="radio"
                            name={`route-use-${targetSubTab}`}
                            checked={isUsed}
                            onChange={() => handleUseAutoRoute(r)}
                            className="w-4 h-4 accent-[#16325c] cursor-pointer"
                          />
                        </td>
                        <td className="py-1.5 px-2 text-[11px] font-medium whitespace-nowrap" style={{ color: "var(--text-primary)" }}>
                          <div className="flex items-center gap-1">
                            <span>{r.source}</span>
                            {r.isBestRoute && (
                              <span className="px-1 py-0.2 rounded bg-emerald-600 text-white text-[9px] font-bold">
                                BEST
                              </span>
                            )}
                          </div>
                          <div className="text-[9.5px] truncate max-w-[140px]" style={{ color: "var(--text-muted)" }}>
                            {r.remarks || "—"}
                          </div>
                        </td>
                        <td className="py-1.5 px-2 font-mono text-[11px] max-w-[210px]">
                          <div className="flex items-center gap-1.5">
                            {r.valid ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                            ) : (
                              <AlertCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                            )}
                            <span className="truncate font-semibold" style={{ color: "var(--text-primary)" }} title={r.atcRoute}>
                              {r.atcRoute}
                            </span>
                          </div>
                        </td>
                        <td className="py-1.5 px-2 font-mono text-[10.5px] whitespace-nowrap text-sky-600 dark:text-sky-400 font-semibold">
                          {r.firSummaryStr || "—"}
                        </td>
                        <td className="py-1.5 px-2 text-center font-mono tabular-nums">{r.fl}</td>
                        <td className="py-1.5 px-2 text-center font-mono tabular-nums text-[10.5px]" style={{ color: Number(r.wcSigned) >= 0 ? "#10b981" : "#f59e0b" }}>
                          {r.wcLabel || "0"}
                        </td>
                        <td className="py-1.5 px-2 text-end font-mono tabular-nums whitespace-nowrap">{r.distNm} NM</td>
                        <td className="py-1.5 px-2 text-center font-mono tabular-nums">{r.eetStr}</td>
                        <td className="py-1.5 px-2 text-end font-mono tabular-nums whitespace-nowrap">
                          {r.fuelKg} {ofp.weightUnit}
                        </td>
                        <td className="py-1.5 px-2 text-center">
                          {r.isCompany ? (
                            <button
                              type="button"
                              onClick={() => handleDeleteCompanyRoute(r.id)}
                              className="p-1 text-rose-500 hover:bg-rose-500/10 rounded cursor-pointer"
                              title={lbl("حذف", "Delete")}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                onChangeRouteMode("custom");
                                onUpdateCustomWaypoints(r.waypoints);
                                onChangeAtcRoute(r.atcRoute);
                              }}
                              className="px-1.5 py-0.5 text-[10px] font-bold rounded hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                              style={{ color: "var(--text-muted)" }}
                              title={lbl("تعديل هذا المسار", "Customize this route")}
                            >
                              ...
                            </button>
                          )}
                        </td>
                      </tr>
                      {isExp && (
                        <tr style={{ backgroundColor: "var(--bg-app)" }}>
                          <td colSpan={11} className="px-4 py-2 text-[11px] font-mono space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-sky-600 dark:text-sky-400">
                                {lbl("نقاط المسار:", "Waypoints:")}
                              </span>
                              {r.waypoints
                                .filter((w) => w.ident !== "-TOC-" && w.ident !== "-TOD-")
                                .map((w, idx, arr) => (
                                  <span key={`${w.ident}-${idx}`}>
                                    <b>{w.ident}</b>
                                    {idx < arr.length - 1 ? ` (${w.legDist || 0}NM) → ` : ""}
                                  </span>
                                ))}
                            </div>
                            {Array.isArray(r.firsCrossed) && r.firsCrossed.length > 0 && (
                              <div className="flex flex-wrap items-center gap-2 text-[10.5px]" style={{ color: "var(--text-muted)" }}>
                                <span className="font-bold text-emerald-600 dark:text-emerald-400">FIR:</span>
                                {r.firsCrossed.map((fc, i) => (
                                  <span key={`${fc.firCode}-${i}`}>
                                    <b>{fc.firCode}</b> ({fc.entryEetStr}–{fc.exitEetStr})
                                    {i < r.firsCrossed.length - 1 ? " → " : ""}
                                  </span>
                                ))}
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODE B: CUSTOM ROUTE EDITOR */}
      {routeMode === "custom" && (
        <div className="space-y-3">
          {/* Active ATS Route String Editor */}
          <div
            className="rounded-lg p-3 space-y-2 border"
            style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)" }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold flex items-center gap-1.5" style={{ color: "var(--text-primary)" }}>
                <Compass className="w-4 h-4 text-sky-500" />
                <span>{lbl("كتابة وتعديل مسار الـ ATS المخصص", "Custom ATS Route Editor")}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleResetAuto}
                  className="px-2.5 py-1 rounded text-xs font-semibold border flex items-center gap-1 cursor-pointer"
                  style={{ borderColor: "var(--border-default)", color: "var(--text-muted)" }}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{lbl("العودة للتلقائي", "Use Auto")}</span>
                </button>
                <button
                  type="button"
                  onClick={handleParseCustomRoute}
                  className="px-3 py-1 rounded text-xs font-bold text-white flex items-center gap-1 cursor-pointer bg-[#16325c] hover:bg-[#1d4278]"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  <span>{lbl("تطبيق على الخريطة", "Apply to Map")}</span>
                </button>
              </div>
            </div>

            <Input
              value={routeText}
              onChange={(e) => setRouteText(e.target.value.toUpperCase())}
              placeholder="e.g. TRO A18 IZD M727 SEB DCT"
              className="font-mono text-xs uppercase"
            />

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2 flex-wrap text-[11px]" style={{ color: "var(--text-muted)" }}>
                <span>{lbl("ممرات جيبسن:", "Jeppesen Airways:")}</span>
                {JEPPESEN_AIRWAYS.slice(0, 6).map((aw) => (
                  <button
                    key={aw.id}
                    type="button"
                    onClick={() => setRouteText(aw.points.slice(0, 4).join(` ${aw.id} `))}
                    className="font-mono text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                    title={`${aw.id} (${aw.level} · MEA FL${aw.meaFl}): ${aw.points.join(" - ")}`}
                  >
                    [{aw.id}]
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <Input
                  value={companyRemarks}
                  onChange={(e) => setCompanyRemarks(e.target.value)}
                  placeholder={lbl("اسم المسار للحفظ...", "Route label...")}
                  className="h-7 text-[11px] w-36"
                />
                <button
                  type="button"
                  onClick={handleSaveAsCompanyRoute}
                  className="h-7 px-2.5 rounded text-[11px] font-bold border flex items-center gap-1 cursor-pointer"
                  style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                >
                  <Save className="w-3 h-3 text-emerald-500" />
                  <span>{lbl("حفظ كمسار شركة", "Save Route")}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Add Known Fix / Manual Waypoint */}
          <div
            className="rounded-lg p-3 space-y-2 border"
            style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)" }}
          >
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
              <div className="md:col-span-5 space-y-1">
                <label className="text-[11px] font-semibold" style={{ color: "var(--text-muted)" }}>
                  {lbl("إضافة نقطة جيبسن حقيقية (VOR / FIX)", "Real Jeppesen VOR / Waypoint")}
                </label>
                <div className="flex items-center gap-1.5">
                  <Input
                    value={fixFilterText}
                    onChange={(e) => setFixFilterText(e.target.value)}
                    placeholder={lbl("تصفية...", "Filter...")}
                    className="h-8 text-xs font-mono w-24 shrink-0"
                  />
                  <Select
                    value={selectedFixIdent}
                    onChange={(e) => setSelectedFixIdent(e.target.value)}
                    className="h-8 text-xs font-mono py-0 flex-1"
                  >
                    <option value="">{lbl(`— اختر نقطة (${filteredFixes.length}) —`, `— Select Fix (${filteredFixes.length}) —`)}</option>
                    {filteredFixes.map((f, idx) => {
                      const val = `${f.ident}|${Number(f.lat).toFixed(3)}|${Number(f.lon).toFixed(3)}`;
                      return (
                        <option key={`${val}-${f.type || ""}-${idx}`} value={val}>
                          {f.ident} ({f.type}{f.freq ? ` ${f.freq}` : ""}) — {f.name}{f.country ? ` [${f.country}]` : ""}
                        </option>
                      );
                    })}
                  </Select>
                  <button
                    type="button"
                    onClick={handleAddKnownFix}
                    disabled={!selectedFixIdent}
                    className="h-8 px-2.5 rounded text-xs font-bold text-white bg-[#16325c] disabled:opacity-40 cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="md:col-span-7 space-y-1">
                <label className="text-[11px] font-semibold" style={{ color: "var(--text-muted)" }}>
                  {lbl("أو إدخال نقطة بإحداثيات مخصصة", "Or Custom Waypoint (Ident + Lat/Lon)")}
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  <Input
                    placeholder="Ident"
                    value={customIdent}
                    onChange={(e) => setCustomIdent(e.target.value.toUpperCase())}
                    className="h-8 text-xs font-mono"
                  />
                  <Input
                    placeholder="Airway"
                    value={customAirway}
                    onChange={(e) => setCustomAirway(e.target.value.toUpperCase())}
                    className="h-8 text-xs font-mono"
                  />
                  <Input
                    placeholder="Lat 31.4"
                    value={customLat}
                    onChange={(e) => setCustomLat(e.target.value)}
                    className="h-8 text-xs font-mono"
                  />
                  <div className="flex items-center gap-1">
                    <Input
                      placeholder="Lon 13.0"
                      value={customLon}
                      onChange={(e) => setCustomLon(e.target.value)}
                      className="h-8 text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={handleAddManualFix}
                      className="h-8 px-2.5 rounded text-xs font-bold text-white bg-[#16325c] cursor-pointer shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Waypoints Sequence Table */}
          <div
            className="rounded-lg overflow-x-auto border"
            style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)" }}
          >
            <table className="w-full text-xs text-start">
              <thead
                className="text-[11px] font-semibold border-b"
                style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)", color: "var(--text-muted)" }}
              >
                <tr>
                  <th className="py-2 px-2">#</th>
                  <th className="py-2 px-2 text-start">Ident</th>
                  <th className="py-2 px-2 text-start">Airway</th>
                  <th className="py-2 px-2 text-center">Phase</th>
                  <th className="py-2 px-2 text-center">Coordinates</th>
                  <th className="py-2 px-2 text-end">Leg NM</th>
                  <th className="py-2 px-2 text-center">{lbl("تحكم", "Order")}</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: "var(--border-default)" }}>
                {cleanDisplayList.map((wp, idx) => {
                  const isStart = idx === 0;
                  const isEnd = idx === cleanDisplayList.length - 1;
                  return (
                    <tr key={`${wp.ident}-${idx}`} className="hover:bg-slate-500/5">
                      <td className="py-1.5 px-2 font-mono text-slate-400">{idx + 1}</td>
                      <td className="py-1.5 px-2 font-mono font-bold text-[#16325c] dark:text-sky-400">
                        {wp.ident}
                      </td>
                      <td className="py-1.5 px-2 font-mono">{wp.airway || "DCT"}</td>
                      <td className="py-1.5 px-2 text-center font-mono text-[11px]">{wp.phase}</td>
                      <td className="py-1.5 px-2 text-center font-mono text-[11px] tabular-nums" style={{ color: "var(--text-muted)" }}>
                        {Number(wp.lat).toFixed(3)}°, {Number(wp.lon).toFixed(3)}°
                      </td>
                      <td className="py-1.5 px-2 text-end font-mono tabular-nums">{wp.legDist || 0} NM</td>
                      <td className="py-1.5 px-2 text-center">
                        {!isStart && !isEnd ? (
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleMove(idx, -1)}
                              disabled={idx <= 1}
                              className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-25 cursor-pointer"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMove(idx, 1)}
                              disabled={idx >= cleanDisplayList.length - 2}
                              className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-25 cursor-pointer"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteWaypoint(idx)}
                              className="p-1 rounded text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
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
      )}
    </div>
  );
}
export default PpsRouteSelectorPanel;
