/* ═══════════════════════════════════════════════════════════
 * LOADSHEET & FLIGHT PLANNING WORKBENCH
 * Features:
 * - 3-Pane Flight Dispatch Interface (Guide + Input + Live Map/Envelope/ATC/OFP)
 * - Auto Route vs Custom Route selection synced live with Jeppesen Enroute Map
 * - Per-Aircraft Technical Settings managed in Settings → Fleet Setup
 * - Loadsheet Mass & Balance Calculator + Interactive CG Envelope
 * - 3-Page Operational Flight Plan (OFP) + Classic ICAO ATC Sheet
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useMemo, useEffect, useCallback } from "react";
import {
  Scale,
  Plane,
  Save,
  Printer,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Fuel,
  Users,
  Package,
  Sliders,
  Sparkles,
  FileText,
  MapPin,
  Cloud,
  Upload,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Navigation,
  Compass,
  Clock,
  Layers,
  Maximize2,
  Minimize2,
  Send,
  Route as RouteIcon,
  Briefcase,
  Download,
  Gauge,
} from "lucide-react";
import { useAuth, useBiText, useLangMode } from "../contexts";
import { can as checkPerm } from "../config/permissions";
import { Field } from "../components/ui/Field";
import { Input } from "../components/ui/Input";
import { Select } from "../components/ui/Select";
import { showToast, confirmAction, openPreviewModal } from "../utils/dialog";
import { logSafe } from "../utils/audit";
import { AIRPORTS } from "../airports";
import {
  buildDefaultAircraftLoadsheetConfig,
  readLoadsheetConfigs,
  saveLoadsheetConfigs,
  readLoadsheetRecords,
  saveLoadsheetRecords,
  hydrateLoadsheetFromSheet,
  calculateLoadsheet,
  buildLoadsheetPrintableHtml,
  getEnvelopeBoundsAtWeight,
  LOADSHEET_UPDATED_EVENT,
} from "../utils/loadsheetService";
import CgEnvelopeChart from "../components/CgEnvelopeChart";
export { CgEnvelopeChart };
import {
  extractAllScheduledSectors,
  resolveSectorCrew,
  computeOperationalFlightPlan,
  buildOperationalFlightPlanHtml,
  readFlightPlanDocs,
  saveFlightPlanDocs,
  hydrateFlightPlanDocsFromSheet,
  readFlightPlanAircraftProfiles,
  hydrateFlightPlanAircraftProfilesFromSheet,
  readFlightPlanActuals,
  hydrateFlightPlanActualsFromSheet,
  readFlightPlanRoutes,
  saveFlightPlanRoutes,
  hydrateFlightPlanRoutesFromSheet,
  readCompanyRoutes,
  saveCompanyRoutes,
  hydrateCompanyRoutesFromSheet,
  getCrewMemberCode,
  generateCandidateRoutesForSector,
  rebuildWaypointsSequence,
  FP_PROFILES_UPDATED_EVENT,
} from "../utils/flightPlanService";
import { fetchRealAutoRoutes } from "../utils/jeppesenNavService";
import { buildCompleteFlightPackageHtml } from "../utils/flightPackageExport";
import {
  FlightRouteLeafletMap,
  FlightMessagesPanel,
  OperationalFlightPlanLogView,
  WxBriefingPanel,
  NotamsBriefingPanel,
  WindTempChartsPanel,
  SwxChartsPanel,
  CrossSectionPanel,
  UploadedDocsPanel,
} from "../components/FlightPlanBriefingViews";
import {
  PpsAltitudeOptimizerView,
  PpsActualTimesLoggerView,
} from "../components/PpsFlightPlanningTools";
import { PpsRouteSelectorPanel } from "../components/PpsRouteSelectorPanel";
import { AtcSheetFormView } from "../components/AtcSheetFormView";
import { LoadsheetWorkspaceView } from "../components/LoadsheetWorkspaceView";
import { AircraftPerformanceRtowView } from "../components/AircraftPerformanceRtowView";

const cardStyle = {
  backgroundColor: "var(--bg-card)",
  border: "1px solid var(--border-default)",
};

const innerStyle = {
  backgroundColor: "var(--bg-app)",
  border: "1px solid var(--border-default)",
};


/* ═══ MAIN WORKBENCH MODULE ═══ */
export function LoadsheetModule({
  fleet = [],
  flights = [],
  crew = [],
  settings = {},
  setSyncStatus,
}) {
  const { user } = useAuth();
  const lbl = useBiText();
  const langMode = useLangMode();

  const canCreate =
    checkPerm(user, "loadsheet.create") || checkPerm(user, "loadsheet.view");
  const canDelete = checkPerm(user, "loadsheet.delete");
  const canPrint = checkPerm(user, "loadsheet.print") || checkPerm(user, "loadsheet.view");
  const canStamp =
    checkPerm(user, "schedule.gendec_stamp") ||
    checkPerm(user, "reports.print_with_stamp");

  // Top-level Page Mode: "flight_plan" | "loadsheet" | "performance"
  const [pageMode, setPageMode] = useState("flight_plan");

  // 3-Pane Flight Plan Workbench UI State
  const [guideStep, setGuideStep] = useState("flight_data"); // flight_data | route | crew | fuel | dispatch
  const [rightTab, setRightTab] = useState("map"); // map | log | wx | notams | atc_sheet | envelope | altitude | actuals | messages
  const [rightPaneOpen, setRightPaneOpen] = useState(true);
  const [centerExpanded, setCenterExpanded] = useState(false);

  // Fuel & Dispatch inner UI states
  const [contExpanded, setContExpanded] = useState(false);
  const [fuelPolicyMode, setFuelPolicyMode] = useState("min"); // min | max | custom
  const [climbMode, setClimbMode] = useState("240/270/M.56");
  const [cruiseMode, setCruiseMode] = useState("MSC");
  const [descentMode, setDescentMode] = useState("MMO/250/240");
  const [editingItem18, setEditingItem18] = useState(false);
  const [crewCollapsed, setCrewCollapsed] = useState({ pilots: false, cabin: false, acm: false });

  // Scheduled sectors
  const scheduledSectors = useMemo(() => extractAllScheduledSectors(flights), [flights]);
  const [selectedSectorKey, setSelectedSectorKey] = useState(
    () => scheduledSectors[0]?.key || ""
  );

  const currentSector = useMemo(() => {
    return (
      scheduledSectors.find((s) => s.key === selectedSectorKey) ||
      scheduledSectors[0] ||
      null
    );
  }, [scheduledSectors, selectedSectorKey]);

  // Persistent Maps
  const [configsMap, setConfigsMap] = useState(() => readLoadsheetConfigs());
  const [records, setRecords] = useState(() => readLoadsheetRecords());
  const [fpRoutesMap, setFpRoutesMap] = useState(() => readFlightPlanRoutes());
  const [fpDocsMap, setFpDocsMap] = useState(() => readFlightPlanDocs());
  const [fpAircraftProfiles, setFpAircraftProfiles] = useState(() =>
    readFlightPlanAircraftProfiles()
  );
  const [actualsMap, setActualsMap] = useState(() => readFlightPlanActuals());
  const [companyRoutes, setCompanyRoutes] = useState(() => readCompanyRoutes());

  useEffect(() => {
    let cancelled = false;
    hydrateLoadsheetFromSheet().then(({ configs, records: recs }) => {
      if (cancelled) return;
      if (configs && Object.keys(configs).length > 0) setConfigsMap(configs);
      if (Array.isArray(recs) && recs.length > 0) setRecords(recs);
    });
    hydrateFlightPlanDocsFromSheet().then((res) => {
      if (!cancelled && res && typeof res === "object") setFpDocsMap(res);
    });
    hydrateFlightPlanAircraftProfilesFromSheet().then((res) => {
      if (!cancelled && res && typeof res === "object") setFpAircraftProfiles(res);
    });
    hydrateFlightPlanActualsFromSheet().then((res) => {
      if (!cancelled && res && typeof res === "object") setActualsMap(res);
    });
    hydrateFlightPlanRoutesFromSheet().then((res) => {
      if (!cancelled && res && typeof res === "object") setFpRoutesMap(res);
    });
    hydrateCompanyRoutesFromSheet().then((res) => {
      if (!cancelled && Array.isArray(res)) setCompanyRoutes(res);
    });
    const onLoadsheetUpdated = () => {
      setRecords(readLoadsheetRecords());
      setConfigsMap(readLoadsheetConfigs());
    };
    const onFpProfilesUpdated = () => {
      setFpAircraftProfiles(readFlightPlanAircraftProfiles());
    };
    window.addEventListener(LOADSHEET_UPDATED_EVENT, onLoadsheetUpdated);
    window.addEventListener(FP_PROFILES_UPDATED_EVENT, onFpProfilesUpdated);
    return () => {
      cancelled = true;
      window.removeEventListener(LOADSHEET_UPDATED_EVENT, onLoadsheetUpdated);
      window.removeEventListener(FP_PROFILES_UPDATED_EVENT, onFpProfilesUpdated);
    };
  }, []);

  // Sync routes/sector when user clicks "Open in Flight Plan" from Tracking Maps
  useEffect(() => {
    const applyPendingTarget = () => {
      setFpRoutesMap(readFlightPlanRoutes());
      try {
        const raw = window.localStorage.getItem("aeroops.pendingFlightPlanTarget");
        if (raw) {
          const parsed = JSON.parse(raw);
          window.localStorage.removeItem("aeroops.pendingFlightPlanTarget");
          if (parsed?.sectorKey) {
            const match = scheduledSectors.find((s) => s.key === parsed.sectorKey);
            if (match) {
              setSelectedSectorKey(match.key);
            } else if (parsed.dep && parsed.arr) {
              setInput((prev) => ({
                ...prev,
                flightNo: parsed.flightNo || prev.flightNo,
                dep: parsed.dep,
                arr: parsed.arr,
              }));
            }
          } else if (parsed?.dep && parsed?.arr) {
            const match = scheduledSectors.find(
              (s) => s.dep === parsed.dep && s.arr === parsed.arr
            );
            if (match) {
              setSelectedSectorKey(match.key);
            } else {
              setInput((prev) => ({
                ...prev,
                flightNo: parsed.flightNo || prev.flightNo,
                dep: parsed.dep,
                arr: parsed.arr,
              }));
            }
          }
          setPageMode("flight_plan");
          setRightTab("map");
          setRightPaneOpen(true);
        }
      } catch {}
    };
    applyPendingTarget();
    window.addEventListener("aeroops:open-flight-plan", applyPendingTarget);
    return () => window.removeEventListener("aeroops:open-flight-plan", applyPendingTarget);
  }, [scheduledSectors]);

  const [selectedReg, setSelectedReg] = useState(
    () => currentSector?.acft || fleet[0]?.reg || ""
  );
  useEffect(() => {
    if ((!selectedReg || !fleet.some((a) => a.reg === selectedReg)) && fleet.length > 0) {
      setSelectedReg(
        currentSector?.acft && fleet.some((a) => a.reg === currentSector.acft)
          ? currentSector.acft
          : fleet[0].reg
      );
    }
  }, [fleet, selectedReg, currentSector]);

  const selectedAircraft = useMemo(
    () => fleet.find((a) => a.reg === selectedReg) || fleet[0] || null,
    [fleet, selectedReg]
  );

  const activeConfig = useMemo(() => {
    const reg = selectedAircraft?.reg || selectedReg || "";
    if (reg && configsMap[reg]) return configsMap[reg];
    return buildDefaultAircraftLoadsheetConfig(selectedAircraft || { reg });
  }, [configsMap, selectedAircraft, selectedReg]);

  // Loadsheet Calculation Inputs
  const buildEmptyInput = useCallback((cfg) => {
    const zMap = {};
    (cfg?.zones || []).forEach((z) => {
      zMap[z.id] = 0;
    });
    const hMap = {};
    (cfg?.holds || []).forEach((h) => {
      hMap[h.id] = 0;
    });
    return {
      flightId: "",
      flightNo: "",
      dep: "HLLM",
      arr: "HLWF",
      date: new Date().toISOString().slice(0, 10),
      cockpitCrewCount: 2,
      cabinCrewCount: 1,
      paxAvgWeight: cfg?.stdPaxWt || 84,
      pantryWt: cfg?.pantryWt ?? 150,
      zonePax: zMap,
      holdWeights: hMap,
      fuelInputMode: "kg",
      blockFuelKg: 3200,
      taxiFuelKg: 120,
      tripFuelKg: 1900,
      notes: "",
    };
  }, []);

  const [input, setInput] = useState(() => buildEmptyInput(activeConfig));

  useEffect(() => {
    setInput((prev) => {
      const zMap = {};
      (activeConfig.zones || []).forEach((z) => {
        zMap[z.id] = prev.zonePax?.[z.id] ?? 0;
      });
      const hMap = {};
      (activeConfig.holds || []).forEach((h) => {
        hMap[h.id] = prev.holdWeights?.[h.id] ?? 0;
      });
      return {
        ...prev,
        paxAvgWeight: prev.paxAvgWeight || activeConfig.stdPaxWt || 84,
        pantryWt: prev.pantryWt !== undefined ? prev.pantryWt : activeConfig.pantryWt,
        zonePax: zMap,
        holdWeights: hMap,
      };
    });
  }, [selectedReg, activeConfig]);

  // Extended Dispatch Overrides (Route mode, Alternates, Rules, Fuel extras, Crew slots, ATC Item 18)
  const [dispatchOverrides, setDispatchOverrides] = useState({
    std: "",
    altn1: "",
    altn2: "",
    toAltnCode: "",
    flightRules: "Y",
    flightType: "N",
    numAircraft: 1,
    windMode: "Forecast Winds",
    useOptimumFl: false,
    altn1Fl: 270,
    altn2Fl: 0,
    toAltnFl: 0,
    taxiTimeMin: 10,
    reserveMinOverride: null,
    additionalFuelKg: 0,
    companyFuelKg: 0,
    otherInfoItem18: "",
    enableEetItem18: true,
    dispatcherName: user?.fullName || user?.username || settings?.dispatcherName || "DISPATCH",
    freetext1: "",
    crewSlotsState: {
      pic: { custom: false, memberId: "", code: "", name: "", role: "PIC", gsm: "" },
      fo: { custom: false, memberId: "", code: "", name: "", role: "FO", gsm: "" },
      fwdCa: { custom: false, memberId: "", code: "", name: "", role: "FWD CA", gsm: "" },
      aftCa: { custom: false, memberId: "", code: "", name: "", role: "AFT CA", gsm: "" },
      acm: { custom: false, memberId: "", code: "", name: "", role: "ACM", gsm: "" },
    },
  });

  // Route Mode & Selection per flight
  const activeFlightKey = currentSector?.key || input.flightNo || "DEFAULT";
  const activeRouteState = fpRoutesMap[activeFlightKey] || {};
  const cruiseFlOverride = activeRouteState.cruiseFl ?? null;
  const atcRouteOverride = activeRouteState.atcRoute ?? null;
  const activeCustomWaypoints = activeRouteState.waypoints ?? null;
  const routeMode = activeRouteState.routeMode || "auto";
  const selectedAutoRouteId = activeRouteState.selectedAutoRouteId || "";

  const updateRouteState = useCallback(
    (patch) => {
      setFpRoutesMap((prev) => {
        const cur = prev[activeFlightKey] || {};
        const next = { ...prev, [activeFlightKey]: { ...cur, ...patch } };
        return saveFlightPlanRoutes(next);
      });
    },
    [activeFlightKey]
  );

  const setCruiseFlOverride = useCallback((fl) => updateRouteState({ cruiseFl: fl }), [updateRouteState]);
  const setAtcRouteOverride = useCallback((atcRoute) => updateRouteState({ atcRoute }), [updateRouteState]);
  const setCustomWaypointsForFlight = useCallback((waypoints) => updateRouteState({ waypoints }), [updateRouteState]);
  const setRouteMode = useCallback((m) => updateRouteState({ routeMode: m }), [updateRouteState]);

  const result = useMemo(
    () => calculateLoadsheet(activeConfig, input),
    [activeConfig, input]
  );

  // Sync selected scheduled sector into Loadsheet inputs + Dispatch overrides
  const syncFromSector = useCallback(
    (sec) => {
      if (!sec) return;
      if (sec.acft && fleet.some((a) => a.reg === sec.acft)) {
        setSelectedReg(sec.acft);
      }
      const cfg = (sec.acft && configsMap[sec.acft]) || activeConfig;
      const zones = cfg.zones || [];
      const totalPax = Math.max(0, Number(sec.pax) || 0);
      const zMap = {};
      if (zones.length > 0) {
        let rem = totalPax;
        zones.forEach((z, idx) => {
          if (idx === zones.length - 1) {
            zMap[z.id] = rem;
          } else {
            const share = Math.min(
              Number(z.maxPax) || Math.ceil(totalPax / zones.length),
              Math.floor(totalPax / zones.length)
            );
            zMap[z.id] = share;
            rem -= share;
          }
        });
      }
      const holds = cfg.holds || [];
      const cargo = Math.max(0, Number(sec.cargo) || 0);
      const hMap = {};
      holds.forEach((h, idx) => {
        hMap[h.id] = idx === 0 ? cargo : 0;
      });

      const resolved = resolveSectorCrew(sec, crew);
      const act = sec.actual || {};

      setInput((prev) => ({
        ...prev,
        flightId: sec.flightId,
        flightNo: sec.flightNo || prev.flightNo,
        dep: sec.dep || prev.dep,
        arr: sec.arr || prev.arr,
        date: sec.date ? String(sec.date).slice(0, 10) : prev.date,
        cockpitCrewCount: resolved.cockpitCount,
        cabinCrewCount: resolved.cabinCount,
        zonePax: zMap,
        holdWeights: hMap,
        blockFuelKg: Number(act.blockFuel) || prev.blockFuelKg,
        tripFuelKg: Number(act.fuelUsed) || prev.tripFuelKg,
      }));

      const findMemId = (entry) => entry?.member?.id || entry?.id || "";
      setDispatchOverrides((prev) => ({
        ...prev,
        std: sec.std ? String(sec.std).slice(-5) : "06:00",
        altn1: sec.altn || "",
        altn2: sec.altn2 || "",
        toAltnCode: sec.altn || "",
        crewSlotsState: {
          pic: {
            custom: false,
            memberId: findMemId(resolved.pic),
            code: resolved.pic?.code || "",
            name: resolved.pic?.name !== "TO BE ASSIGNED" ? resolved.pic?.name || "" : "",
            role: "PIC",
            gsm: resolved.pic?.member?.phone || resolved.pic?.member?.gsm || "",
          },
          fo: {
            custom: false,
            memberId: findMemId(resolved.fo),
            code: resolved.fo?.code || "",
            name: resolved.fo?.name !== "TO BE ASSIGNED" ? resolved.fo?.name || "" : "",
            role: "FO",
            gsm: resolved.fo?.member?.phone || resolved.fo?.member?.gsm || "",
          },
          fwdCa: {
            custom: false,
            memberId: findMemId(resolved.cabin?.[0]),
            code: resolved.cabin?.[0]?.code || "",
            name: resolved.cabin?.[0]?.name || "",
            role: "FWD CA",
            gsm: resolved.cabin?.[0]?.member?.phone || resolved.cabin?.[0]?.member?.gsm || "",
          },
          aftCa: {
            custom: false,
            memberId: findMemId(resolved.cabin?.[1]),
            code: resolved.cabin?.[1]?.code || "",
            name: resolved.cabin?.[1]?.name || "",
            role: "AFT CA",
            gsm: resolved.cabin?.[1]?.member?.phone || resolved.cabin?.[1]?.member?.gsm || "",
          },
          acm: { custom: false, memberId: "", code: "", name: "", role: "ACM", gsm: "" },
        },
      }));
    },
    [fleet, configsMap, activeConfig, crew]
  );

  useEffect(() => {
    if (currentSector) {
      syncFromSector(currentSector);
    }
  }, [selectedSectorKey]);

  // Live Weather, Radar, Navaids & Intel State
  const [intelMap, setIntelMap] = useState({});
  const [routeWeather, setRouteWeather] = useState(null);
  const [radarFlight, setRadarFlight] = useState(null);
  const [liveNavaids, setLiveNavaids] = useState([]);
  const [loadingIntel, setLoadingIntel] = useState(false);

  const fetchLiveIntel = useCallback(async () => {
    const depIcao = (input.dep || currentSector?.dep || "HLLM").toUpperCase();
    const arrIcao = (input.arr || currentSector?.arr || "HLWF").toUpperCase();
    const altnIcao = (dispatchOverrides.altn1 || currentSector?.altn || "HLLT").toUpperCase();
    const altn2Icao = (dispatchOverrides.altn2 || currentSector?.altn2 || "").toUpperCase();
    setLoadingIntel(true);

    const icaos = Array.from(new Set([depIcao, arrIcao, altnIcao, altn2Icao].filter(Boolean)));
    const intelPromises = icaos.map(async (icao) => {
      try {
        const res = await fetch(`/api/airport-intel/${icao}`);
        if (res.ok) {
          const json = await res.json();
          return { icao, data: json };
        }
      } catch {}
      return { icao, data: null };
    });

    const intelResults = await Promise.allSettled(intelPromises);
    const newIntel = {};
    intelResults.forEach((r) => {
      if (r.status === "fulfilled" && r.value?.data) {
        newIntel[r.value.icao] = r.value.data;
      }
    });
    setIntelMap((prev) => ({ ...prev, ...newIntel }));

    try {
      const dMeta = newIntel[depIcao]?.airportMeta || {};
      const aMeta = newIntel[arrIcao]?.airportMeta || {};
      const dLat = dMeta.lat ?? 32.6635;
      const dLon = dMeta.lon ?? 13.159;
      const aLat = aMeta.lat ?? 30.1114;
      const aLon = aMeta.lon ?? 31.4139;
      const wRes = await fetch(
        `/api/flight-plan-weather?depLat=${dLat}&depLon=${dLon}&arrLat=${aLat}&arrLon=${aLon}&refresh=1`
      );
      if (wRes.ok) {
        const wJson = await wRes.json();
        if (wJson.ok) setRouteWeather(wJson);
      }
    } catch {}

    try {
      const fltNo = (input.flightNo || currentSector?.flightNo || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
      const acReg = (selectedReg || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
      const rRes = await fetch("/api/radar-flights");
      if (rRes.ok) {
        const rJson = await rRes.json();
        const states = Array.isArray(rJson?.data?.states)
          ? rJson.data.states
          : Array.isArray(rJson?.states)
            ? rJson.states
            : [];
        const match = states.find((s) => {
          const callsign = String(s[1] || "").trim().toUpperCase();
          const icao24 = String(s[0] || "").trim().toUpperCase();
          return (
            (fltNo && callsign.includes(fltNo)) ||
            (acReg && (callsign.includes(acReg) || icao24.includes(acReg)))
          );
        });
        setRadarFlight(match || null);
      }
    } catch {}

    setLoadingIntel(false);
  }, [input.dep, input.arr, input.flightNo, dispatchOverrides.altn1, dispatchOverrides.altn2, currentSector, selectedReg]);

  useEffect(() => {
    fetchLiveIntel();
  }, [currentSector?.key, selectedReg, input.dep, input.arr]);

  // Build crewOverrides object from dispatchOverrides.crewSlotsState
  const crewOverrides = useMemo(() => {
    const cs = dispatchOverrides.crewSlotsState;
    return {
      pic: cs.pic?.name ? { id: cs.pic.memberId, code: cs.pic.code || "PIC", name: cs.pic.name, gsm: cs.pic.gsm } : null,
      fo: cs.fo?.name ? { id: cs.fo.memberId, code: cs.fo.code || "FO", name: cs.fo.name, gsm: cs.fo.gsm } : null,
      fwdCa: cs.fwdCa?.name ? { id: cs.fwdCa.memberId, code: cs.fwdCa.code || "CA1", name: cs.fwdCa.name, gsm: cs.fwdCa.gsm } : null,
      aftCa: cs.aftCa?.name ? { id: cs.aftCa.memberId, code: cs.aftCa.code || "CA2", name: cs.aftCa.name, gsm: cs.aftCa.gsm } : null,
      acm: cs.acm?.name ? { id: cs.acm.memberId, code: cs.acm.code || "ACM", name: cs.acm.name, gsm: cs.acm.gsm } : null,
    };
  }, [dispatchOverrides.crewSlotsState]);

  // Guard against stale waypoints when user changes DEP/DEST in Flight Data
  const currentDepCode = (input.dep || currentSector?.dep || "HLLM").toUpperCase();
  const currentArrCode = (input.arr || currentSector?.arr || "HLWF").toUpperCase();
  const validCustomWaypoints = useMemo(() => {
    if (!Array.isArray(activeCustomWaypoints) || activeCustomWaypoints.length < 2) return null;
    const first = String(activeCustomWaypoints[0]?.ident || "").toUpperCase();
    const last = String(activeCustomWaypoints[activeCustomWaypoints.length - 1]?.ident || "").toUpperCase();
    if (first === currentDepCode && last === currentArrCode) return activeCustomWaypoints;
    return null;
  }, [activeCustomWaypoints, currentDepCode, currentArrCode]);

  const effectiveAtcRouteOverride = validCustomWaypoints ? atcRouteOverride : null;

  // Real-time Reactive Operational Flight Plan (synced with Loadsheet + Route + Fuel + Crew + Dispatch)
  const ofp = useMemo(() => {
    return computeOperationalFlightPlan({
      sector: currentSector,
      aircraft: selectedAircraft,
      wbConfig: activeConfig,
      wbInput: input,
      wbResult: result,
      crewList: crew,
      settings,
      depIntel: intelMap[currentDepCode],
      arrIntel: intelMap[currentArrCode],
      altnIntel: intelMap[(dispatchOverrides.altn1 || currentSector?.altn || "HLLT").toUpperCase()],
      routeWeather,
      overrides: {
        dep: input.dep,
        arr: input.arr,
        altn: dispatchOverrides.altn1 || undefined,
        altn2: dispatchOverrides.altn2 || undefined,
        flightNo: input.flightNo,
        dof: input.date,
        std: dispatchOverrides.std,
        cruiseFl: cruiseFlOverride,
        atcRoute: effectiveAtcRouteOverride,
        altn1Fl: dispatchOverrides.altn1Fl,
        altn2Fl: dispatchOverrides.altn2Fl,
        toAltnCode: dispatchOverrides.toAltnCode,
        flightRules: dispatchOverrides.flightRules,
        flightType: dispatchOverrides.flightType,
        numAircraft: dispatchOverrides.numAircraft,
        taxiTimeMin: dispatchOverrides.taxiTimeMin,
        reserveMinOverride: dispatchOverrides.reserveMinOverride,
        additionalFuelKg: dispatchOverrides.additionalFuelKg,
        companyFuelKg: dispatchOverrides.companyFuelKg,
        otherInfoItem18: dispatchOverrides.otherInfoItem18,
        enableEetItem18: dispatchOverrides.enableEetItem18,
        dispatcherName: dispatchOverrides.dispatcherName,
        freetext1: dispatchOverrides.freetext1,
        cruiseSpeedMode: cruiseMode,
        crewOverrides,
      },
      fpAircraftProfiles,
      customWaypoints: validCustomWaypoints,
      actualTimesInput: actualsMap[activeFlightKey] || null,
    });
  }, [
    currentSector,
    selectedAircraft,
    activeConfig,
    input,
    result,
    crew,
    settings,
    intelMap,
    routeWeather,
    dispatchOverrides,
    cruiseMode,
    crewOverrides,
    cruiseFlOverride,
    atcRouteOverride,
    fpAircraftProfiles,
    activeCustomWaypoints,
    actualsMap,
    activeFlightKey,
  ]);

  // Apply Optimum FL if checkbox checked
  useEffect(() => {
    if (dispatchOverrides.useOptimumFl && ofp?.altitudeOptimizer?.optimumFl) {
      if (cruiseFlOverride !== ofp.altitudeOptimizer.optimumFl) {
        setCruiseFlOverride(ofp.altitudeOptimizer.optimumFl);
      }
    }
  }, [dispatchOverrides.useOptimumFl, ofp?.altitudeOptimizer?.optimumFl]);

  /* ═══ Handlers ═══ */
  const handleEqualDistributePax = (countVal) => {
    const total = Math.max(0, Number(countVal) || 0);
    const zones = activeConfig.zones || [];
    if (zones.length === 0) return;
    const zMap = {};
    let rem = total;
    zones.forEach((z, idx) => {
      if (idx === zones.length - 1) {
        zMap[z.id] = rem;
      } else {
        const take = Math.floor(total / zones.length);
        zMap[z.id] = take;
        rem -= take;
      }
    });
    setInput((prev) => ({ ...prev, zonePax: zMap }));
  };

  const handleSaveLoadsheet = () => {
    if (!canCreate) {
      showToast(lbl("ليس لديك صلاحية حفظ اللودشيت", "No permission to save loadsheet"), "warning");
      return;
    }
    const rec = {
      id: `ls_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      reg: selectedReg,
      aircraftType: selectedAircraft?.type || "",
      flightId: input.flightId || "",
      flightNo: input.flightNo || "UNLINKED",
      dep: input.dep || "",
      arr: input.arr || "",
      date: input.date || new Date().toISOString().slice(0, 10),
      cockpitCrewCount: input.cockpitCrewCount,
      cabinCrewCount: input.cabinCrewCount,
      input: JSON.parse(JSON.stringify(input)),
      result,
      preparedBy: user?.fullName || user?.username || "System",
      createdAt: new Date().toISOString(),
    };
    const next = [rec, ...records].slice(0, 80);
    setSyncStatus?.("syncing");
    setRecords(saveLoadsheetRecords(next));
    logSafe(user, "CREATE", "Loadsheet", rec.id, `${rec.reg} ${rec.flightNo}`, {
      zfw: result.zfw,
      tow: result.tow,
      lw: result.lw,
      withinLimits: result.withinLimits,
    });
    setSyncStatus?.("synced");
    showToast(lbl("تم حفظ كشف الوزن والتوازن (Loadsheet) بنجاح", "Loadsheet saved to archive"), "success");
  };

  const handlePrintLoadsheet = (customRecord = null, withStamp = false) => {
    if (!canPrint) return;
    const rec = customRecord || {
      reg: selectedReg,
      flightNo: input.flightNo,
      dep: input.dep,
      arr: input.arr,
      date: input.date,
      cockpitCrewCount: input.cockpitCrewCount,
      cabinCrewCount: input.cabinCrewCount,
      notes: input.notes,
      preparedBy: user?.fullName || user?.username || "",
    };
    const res = customRecord?.result || result;
    const cfg = (customRecord?.reg && configsMap[customRecord.reg]) || activeConfig;
    const acft = fleet.find((a) => a.reg === rec.reg) || selectedAircraft || {};

    const html = buildLoadsheetPrintableHtml({
      record: rec,
      result: res,
      config: cfg,
      aircraft: acft,
      settings,
      langMode,
      withStamp,
    });
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    openPreviewModal({
      title: `${lbl("لودشيت", "Loadsheet")} — ${rec.reg} ${rec.flightNo || ""}`,
      html,
      blobUrl: url,
      fileName: `Loadsheet_${rec.reg}_${rec.flightNo || rec.date}.html`,
    });
  };

  const handlePrintOfp = (withStamp = false) => {
    if (!ofp) return;
    const html = buildOperationalFlightPlanHtml(ofp, settings, withStamp);
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    openPreviewModal({
      title: `${lbl("خطة الطيران التشغيلية (3 صفحات OFP)", "Operational Flight Plan (3 Pages)")} — ${ofp.flightNo} ${ofp.dep.icao}-${ofp.dest.icao}`,
      html,
      blobUrl: url,
      fileName: `OFP_${ofp.flightNo}_${ofp.dep.icao}_${ofp.dest.icao}_${ofp.dofStr}.html`,
    });
  };

  const handleDownloadOfp = () => {
    if (!ofp) return;
    const html = buildOperationalFlightPlanHtml(ofp, settings, false);
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `OFP_${ofp.flightNo}_${ofp.dep.icao}_${ofp.dest.icao}_${ofp.dofStr}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(lbl("تم تنزيل ملف OFP بنجاح", "OFP downloaded successfully"), "success");
  };

  const handleOpenCompleteFlightPackage = (withStamp = canStamp) => {
    if (!ofp) return;
    const rec = {
      reg: selectedReg,
      flightNo: input.flightNo,
      dep: input.dep,
      arr: input.arr,
      date: input.date,
      cockpitCrewCount: input.cockpitCrewCount,
      cabinCrewCount: input.cabinCrewCount,
      notes: input.notes,
      preparedBy: user?.fullName || user?.username || "",
    };
    const acft = fleet.find((a) => a.reg === selectedReg) || selectedAircraft || {};
    const html = buildCompleteFlightPackageHtml({
      ofp,
      lsRecord: rec,
      lsResult: result,
      lsConfig: activeConfig,
      aircraft: acft,
      settings,
      langMode,
      intelMap,
      routeWeather,
      withStamp,
    });
    if (!html) return;
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    openPreviewModal({
      title: `${lbl("ملف الرحلة الكامل (OFP + Loadsheet + Envelope + ATC + WX + NOTAM)", "Complete Flight Dossier")} — ${ofp.flightNo} (${ofp.dep.icao}-${ofp.dest.icao})`,
      html,
      blobUrl: url,
      fileName: `FLIGHT_PACKAGE_${ofp.flightNo}_${ofp.dep.icao}_${ofp.dest.icao}_${ofp.dofStr}.html`,
    });
  };

  const handleUploadDoc = (flightKey, doc) => {
    const key = flightKey || ofp?.flightNo || "GENERAL";
    const next = { ...fpDocsMap, [key]: [doc, ...(fpDocsMap[key] || [])] };
    setFpDocsMap(saveFlightPlanDocs(next));
    showToast(lbl("تم رفع المستند إلى ملف الرحلة", "Document attached to flight"), "success");
  };

  const handleDeleteDoc = (flightKey, docId) => {
    const key = flightKey || ofp?.flightNo || "GENERAL";
    const next = { ...fpDocsMap, [key]: (fpDocsMap[key] || []).filter((d) => d.id !== docId) };
    setFpDocsMap(saveFlightPlanDocs(next));
    showToast(lbl("تم حذف المستند", "Document deleted"), "success");
  };

  const handleDeleteRecord = async (rec) => {
    if (!canDelete) return;
    const ok = await confirmAction(lbl("هل تريد حذف هذا اللودشيت من الأرشيف؟", "Delete this loadsheet record?"));
    if (!ok) return;
    const next = records.filter((r) => r.id !== rec.id);
    setRecords(saveLoadsheetRecords(next));
    showToast(lbl("تم الحذف", "Deleted"), "success");
  };

  const handleSaveCurrentRouteToCompany = () => {
    if (!ofp) return;
    const entry = {
      id: `comp_${Date.now()}`,
      dep: ofp.dep.icao,
      arr: ofp.dest.icao,
      atcRoute: ofp.atcRoute,
      fl: ofp.cruiseFl,
      remarks: `Saved ${ofp.flightNo}`,
      waypoints: ofp.pointsRaw,
      createdAt: new Date().toISOString(),
    };
    const next = saveCompanyRoutes([entry, ...companyRoutes]);
    setCompanyRoutes(next);
    showToast(lbl("تم حفظ المسار ضمن مسارات الشركة", "Saved current route to Company Routes"), "success");
  };

  const updateCrewSlot = (slotKey, patch) => {
    setDispatchOverrides((prev) => ({
      ...prev,
      crewSlotsState: {
        ...prev.crewSlotsState,
        [slotKey]: { ...prev.crewSlotsState[slotKey], ...patch },
      },
    }));
  };

  const selectCompanyCrewMember = (slotKey, memberId) => {
    const m = crew.find((c) => String(c.id) === String(memberId));
    if (!m) {
      updateCrewSlot(slotKey, { memberId: "", code: "", name: "", gsm: "" });
      return;
    }
    updateCrewSlot(slotKey, {
      memberId: m.id,
      code: getCrewMemberCode(m),
      name: m.fullName || m.name || "",
      gsm: m.phone || m.gsm || "",
    });
  };


  // Map-driven Jeppesen Fix insertion & Best Route optimization
  const handleAddFixToRouteFromMap = useCallback(
    (fixObj) => {
      if (!fixObj?.ident || !ofp) return;
      const ident = String(fixObj.ident).toUpperCase().trim();
      const baseRaw = (validCustomWaypoints || ofp.pointsRaw || []).filter(
        (w) => w && w.ident !== "-TOC-" && w.ident !== "-TOD-"
      );
      if (baseRaw.length < 2) return;
      if (baseRaw.some((w) => String(w.ident).toUpperCase() === ident)) {
        showToast(lbl(`النقطة ${ident} موجودة بالفعل في المسار`, `Fix ${ident} is already on the route`), "info");
        return;
      }
      const depRow = baseRaw[0];
      const arrRow = baseRaw[baseRaw.length - 1];
      const midRows = baseRaw.slice(1, -1);
      const newPt = {
        ident,
        airway: fixObj.defaultAirway || "DCT",
        phase: "CRZ",
        lat: Number(fixObj.lat),
        lon: Number(fixObj.lon),
        freq: fixObj.freq || "",
      };
      const rebuilt = rebuildWaypointsSequence([depRow, ...midRows, newPt, arrRow], ofp.dep, ofp.dest);
      updateRouteState({
        routeMode: "custom",
        waypoints: rebuilt,
        atcRoute: null,
      });
      showToast(lbl(`تمت إضافة ${ident} إلى المسار المخصص`, `Added ${ident} to custom route`), "success");
    },
    [ofp, validCustomWaypoints, updateRouteState, lbl]
  );

  const handleFindBestRouteFromMap = useCallback(
    async (extraLive) => {
      if (!ofp) return;
      const realRoutes = await fetchRealAutoRoutes({
        from: ofp.dep?.icao,
        to: ofp.dest?.icao,
        depLat: ofp.dep?.lat,
        depLon: ofp.dep?.lon,
        arrLat: ofp.dest?.lat,
        arrLon: ofp.dest?.lon,
      });
      const cands = generateCandidateRoutesForSector({
        depInfo: ofp.dep,
        arrInfo: ofp.dest,
        activeFl: cruiseFlOverride || ofp.cruiseFl,
        perf: ofp.perfProfile,
        routeWeather,
        companyRoutes,
        targetType: "dest",
        liveNavaids: Array.isArray(extraLive) ? extraLive : liveNavaids,
        liveAutoRoutes: realRoutes,
      });
      if (!Array.isArray(cands) || cands.length === 0) return;
      const best = cands.find((c) => c.isBestRoute) || cands[0];
      updateRouteState({
        routeMode: "auto",
        selectedAutoRouteId: best.id,
        cruiseFl: best.fl,
        atcRoute: best.atcRoute,
        waypoints: best.waypoints,
      });
      showToast(
        lbl(
          `تم تفعيل أفضل روت (${best.distNm} NM · ${best.fuelKg} ${ofp.weightUnit}): ${best.atcRoute}`,
          `Best Route activated (${best.distNm} NM · ${best.fuelKg} ${ofp.weightUnit}): ${best.atcRoute}`
        ),
        "success"
      );
    },
    [ofp, cruiseFlOverride, routeWeather, companyRoutes, liveNavaids, updateRouteState, lbl]
  );

  // Guide step statuses
  const crewMissing =
    !dispatchOverrides.crewSlotsState.pic?.name ||
    !dispatchOverrides.crewSlotsState.fo?.name;

  const guideItems = [
    { id: "flight_data", label: lbl("بيانات الرحلة", "Flight Data"), icon: Plane, status: ofp?.dep?.icao && ofp?.dest?.icao ? "ok" : "warn" },
    { id: "route", label: lbl("المسار", "Route"), icon: RouteIcon, status: ofp?.atcRoute ? "ok" : "warn" },
    { id: "crew", label: lbl("الطاقم", "Crew"), icon: Users, status: crewMissing ? "warn" : "ok" },
    { id: "fuel", label: lbl("الوقود", "Fuel"), icon: Fuel, status: ofp?.fuelPlan?.mreq?.kg > 0 ? "ok" : "neutral" },
    { id: "dispatch", label: lbl("الترحيل والوثائق", "Dispatch"), icon: Send, status: "ok" },
  ];

  const rightTabs = [
    { id: "map", label: lbl("الخريطة", "Map") },
    { id: "log", label: lbl("خطة الطيران", "Flight Log") },
    { id: "wx", label: lbl("الطقس WX", "WX") },
    { id: "notams", label: lbl("النوتام", "Notams") },
    { id: "atc_sheet", label: lbl("استمارة ATC", "ATC Sheet") },
    { id: "envelope", label: lbl("مخطط الاتزان", "Flight Envelope") },
    { id: "altitude", label: lbl("حساب الارتفاع", "Alt Opt") },
    { id: "actuals", label: lbl("الأزمنة الفعلية", "Actuals") },
    { id: "messages", label: lbl("الرسائل", "Messages") },
  ];

  const cycleRightTab = (dir) => {
    const idx = rightTabs.findIndex((t) => t.id === rightTab);
    const nextIdx = (idx + dir + rightTabs.length) % rightTabs.length;
    setRightTab(rightTabs[nextIdx].id);
  };

  const activeRightTabObj = rightTabs.find((t) => t.id === rightTab) || rightTabs[0];
  const regCompact = (selectedReg || "").replace(/[^A-Z0-9]/g, "");
  const activeFlightChipTitle = `${ofp?.dep?.icao || "HLLM"} - ${ofp?.dest?.icao || "HLFE"} - ${String(input.date || "").replace(/-/g, "")} ${ofp?.std || "06:00"} [${ofp?.flightNo || "FLT"}]`;

  return (
    <div className="flex flex-col gap-1 fade-in h-full min-h-0">
      {/* Global Airports Datalist for Airport Inputs */}
      <datalist id="fp-airports-datalist">
        {AIRPORTS.map((ap, idx) => (
          <option key={`${ap.icao}-${idx}`} value={ap.icao}>
            {ap.icao} {ap.iata && ap.iata !== "—" ? `(${ap.iata})` : ""} — {ap.name}
          </option>
        ))}
      </datalist>

      {/* SLIM TOP FILTER & SECTION SWITCHER BAR */}
      <div
        className="rounded-lg px-2 py-1 flex flex-wrap items-center justify-between gap-1 shrink-0"
        style={cardStyle}
      >
        <div className="flex flex-wrap items-center gap-1 min-w-0">
          <Select
            value={selectedSectorKey}
            onChange={(e) => setSelectedSectorKey(e.target.value)}
            className="h-6.5 text-[10.5px] font-mono font-bold py-0 max-w-[205px]"
          >
            {scheduledSectors.length === 0 && (
              <option value="">{lbl("لا توجد رحلات", "No scheduled flights")}</option>
            )}
            {scheduledSectors.map((s) => (
              <option key={s.key} value={s.key}>
                {s.flightNo} · {s.dep}→{s.arr} · {s.date} ({s.acft || "—"})
              </option>
            ))}
          </Select>

          <Select
            value={selectedReg}
            onChange={(e) => setSelectedReg(e.target.value)}
            className="h-6.5 text-[10.5px] font-mono font-bold py-0 max-w-[130px]"
          >
            {fleet.length === 0 && (
              <option value="">{lbl("لا طائرات", "No fleet")}</option>
            )}
            {fleet.map((a) => (
              <option key={a.id || a.reg} value={a.reg}>
                {a.reg} ({a.icaoCode || a.type || "JET"})
              </option>
            ))}
          </Select>

          <span
            className="hidden xl:inline-flex items-center gap-1 text-[10.5px] font-mono font-bold px-1.5 whitespace-nowrap"
            style={{ color: "var(--text-muted)" }}
          >
            <Plane className="w-3 h-3 text-sky-500" />
            <span>{activeFlightChipTitle}</span>
          </span>

          {ofp && (
            <button
              type="button"
              onClick={() => handleOpenCompleteFlightPackage(canStamp)}
              className="h-6.5 px-2 rounded text-[10.5px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              title={lbl("سحب ملف الرحلة بالكامل (OFP + Loadsheet + Envelope + ATC + WX + NOTAM)", "Pull Complete Flight Briefing Package")}
            >
              <Briefcase className="w-3 h-3" />
              <span>{lbl("ملف الرحلة", "Flight Package")}</span>
            </button>
          )}
        </div>

        {/* Page Mode Switcher: 3 Operational Sections */}
        <div
          className="flex flex-wrap items-center gap-0.5 p-0.5 rounded-md border"
          style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
        >
          <button
            type="button"
            onClick={() => setPageMode("flight_plan")}
            className={`px-2 py-0.5 rounded text-[10.5px] font-bold flex items-center gap-1 cursor-pointer transition whitespace-nowrap ${
              pageMode === "flight_plan" ? "bg-[#16325c] text-white" : ""
            }`}
            style={pageMode === "flight_plan" ? undefined : { color: "var(--text-muted)" }}
          >
            <Compass className="w-3 h-3" />
            <span>{lbl("1. خطة الطيران", "1. Flight Plan")}</span>
          </button>

          <button
            type="button"
            onClick={() => setPageMode("loadsheet")}
            className={`px-2 py-0.5 rounded text-[10.5px] font-bold flex items-center gap-1 cursor-pointer transition whitespace-nowrap ${
              pageMode === "loadsheet" ? "bg-[#16325c] text-white" : ""
            }`}
            style={pageMode === "loadsheet" ? undefined : { color: "var(--text-muted)" }}
          >
            <Scale className="w-3 h-3" />
            <span>{lbl("2. اللودشيت", "2. Loadsheet")}</span>
            <span className={`font-mono text-[9.5px] ${result.withinLimits ? "text-emerald-400" : "text-rose-400"}`}>
              {result.withinLimits ? "OK" : "!"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setPageMode("performance")}
            className={`px-2 py-0.5 rounded text-[10.5px] font-bold flex items-center gap-1 cursor-pointer transition whitespace-nowrap ${
              pageMode === "performance" ? "bg-[#16325c] text-white" : ""
            }`}
            style={pageMode === "performance" ? undefined : { color: "var(--text-muted)" }}
          >
            <Gauge className="w-3 h-3" />
            <span>{lbl("3. أداء الطائرة (RTOW)", "3. Perf (RTOW)")}</span>
          </button>
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════════
          SECTION 2: DEDICATED LOADSHEET + LIMIT ENVELOPE + ARCHIVE
         ═══════════════════════════════════════════════════════════ */}
      {pageMode === "loadsheet" && (
        <LoadsheetWorkspaceView
          selectedReg={selectedReg}
          selectedAircraft={selectedAircraft}
          activeConfig={activeConfig}
          input={input}
          setInput={setInput}
          result={result}
          ofp={ofp}
          records={records}
          canCreate={canCreate}
          canPrint={canPrint}
          canDelete={canDelete}
          canStamp={canStamp}
          handleEqualDistributePax={handleEqualDistributePax}
          handleSaveLoadsheet={handleSaveLoadsheet}
          handlePrintLoadsheet={handlePrintLoadsheet}
          handleDeleteRecord={handleDeleteRecord}
          onLoadRecord={(r) => {
            if (r.reg) setSelectedReg(r.reg);
            if (r.input) setInput(r.input);
          }}
          onOpenCompletePackage={() => handleOpenCompleteFlightPackage(canStamp)}
          CgEnvelopeChartComponent={CgEnvelopeChart}
          lbl={lbl}
        />
      )}

      {/* ═══════════════════════════════════════════════════════════
          SECTION 4: AIRCRAFT PERFORMANCE & RTOW CALCULATOR
         ═══════════════════════════════════════════════════════════ */}
      {pageMode === "performance" && (
        <AircraftPerformanceRtowView
          selectedReg={selectedReg}
          selectedAircraft={selectedAircraft}
          activeConfig={activeConfig}
          fpAircraftProfiles={fpAircraftProfiles}
          result={result}
          ofp={ofp}
          intelMap={intelMap}
          onRefreshLive={fetchLiveIntel}
          loadingIntel={loadingIntel}
          settings={settings}
          langMode={langMode}
          canStamp={canStamp}
          canPrint={canPrint}
          lbl={lbl}
        />
      )}

      {/* ═══════════════════════════════════════════════════════════
          SECTION 2: FLIGHT PLAN 3-PANE WORKBENCH
         ═══════════════════════════════════════════════════════════ */}
      {pageMode === "flight_plan" && (
        <>
          {fleet.length === 0 ? (
            <div className="rounded-xl p-10 text-center" style={cardStyle}>
              <Plane className="w-10 h-10 mx-auto mb-2 opacity-30" style={{ color: "var(--text-muted)" }} />
              <div className="text-xs font-bold" style={{ color: "var(--text-muted)" }}>
                {lbl("لا توجد طائرات مسجلة على النظام. يرجى إضافة طائرة من الإعدادات أولاً.", "No aircraft registered yet. Add aircraft in Settings first.")}
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-1 flex-1 min-h-0">
              {/* COMPACT DISPATCH RIBBON TOOLBAR */}
              <div
                className="rounded-lg px-2 py-0.5 flex flex-wrap items-center gap-1 overflow-x-auto shrink-0"
                style={cardStyle}
              >
                <div className="flex items-center gap-0.5 pe-1.5 border-e" style={{ borderColor: "var(--border-default)" }}>
                  <button
                    type="button"
                    onClick={() => {
                      setGuideStep("route");
                      setRouteMode("auto");
                      setRightTab("map");
                      setRightPaneOpen(true);
                    }}
                    className="px-1.5 py-0.5 rounded hover:bg-slate-500/10 flex items-center gap-1 text-[10.5px] font-semibold cursor-pointer whitespace-nowrap"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <Navigation className="w-3 h-3 text-[#16325c] dark:text-sky-400" />
                    <span>{lbl("جلب المسارات", "Fetch Routes")}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const nextMode = routeMode === "auto" ? "custom" : "auto";
                      setRouteMode(nextMode);
                      setGuideStep("route");
                      setRightTab("map");
                      setRightPaneOpen(true);
                    }}
                    className={`px-1.5 py-0.5 rounded flex items-center gap-1 text-[10.5px] font-semibold cursor-pointer whitespace-nowrap ${
                      routeMode === "custom" ? "bg-sky-500/15 text-sky-600 dark:text-sky-400" : "hover:bg-slate-500/10"
                    }`}
                    style={routeMode === "custom" ? undefined : { color: "var(--text-primary)" }}
                  >
                    <Sliders className="w-3 h-3 text-[#16325c] dark:text-sky-400" />
                    <span>{routeMode === "auto" ? lbl("تلقائي / مخصص", "Auto Route") : lbl("مسار مخصص", "Custom Route")}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleSaveCurrentRouteToCompany}
                    className="px-1.5 py-0.5 rounded hover:bg-slate-500/10 flex items-center gap-1 text-[10.5px] font-semibold cursor-pointer whitespace-nowrap"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <Save className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                    <span>{lbl("حفظ المسار", "Save Route")}</span>
                  </button>
                </div>

                <div className="flex items-center gap-0.5 pe-1.5 border-e" style={{ borderColor: "var(--border-default)" }}>
                  <button
                    type="button"
                    onClick={() => {
                      setRightTab("altitude");
                      setRightPaneOpen(true);
                    }}
                    className="px-1.5 py-0.5 rounded hover:bg-slate-500/10 flex items-center gap-1 text-[10.5px] font-semibold cursor-pointer whitespace-nowrap"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <Layers className="w-3 h-3 text-[#16325c] dark:text-sky-400" />
                    <span>{lbl("الارتفاع", "Alt Opt")}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      fetchLiveIntel();
                      showToast(lbl("جاري تحديث الطقس والرياح والنوتام...", "Refreshing WX, upper winds & NOTAMs..."), "info");
                    }}
                    className="px-1.5 py-0.5 rounded hover:bg-slate-500/10 flex items-center gap-1 text-[10.5px] font-semibold cursor-pointer whitespace-nowrap"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <RefreshCw className={`w-3 h-3 text-sky-600 dark:text-sky-400 ${loadingIntel ? "animate-spin" : ""}`} />
                    <span>{lbl("تحديث WX/NOTAM", "Refresh Live")}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setRightTab("actuals");
                      setRightPaneOpen(true);
                    }}
                    className="px-1.5 py-0.5 rounded hover:bg-slate-500/10 flex items-center gap-1 text-[10.5px] font-semibold cursor-pointer whitespace-nowrap"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <Clock className="w-3 h-3 text-[#16325c] dark:text-sky-400" />
                    <span>{lbl("OOOI", "Actuals")}</span>
                  </button>
                </div>

                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => setPageMode("loadsheet")}
                    className="px-1.5 py-0.5 rounded hover:bg-slate-500/10 flex items-center gap-1 text-[10.5px] font-semibold cursor-pointer whitespace-nowrap"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <Scale className="w-3 h-3 text-[#16325c] dark:text-sky-400" />
                    <span>{lbl("اللودشيت", "Loadsheet")}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPageMode("performance")}
                    className="px-1.5 py-0.5 rounded hover:bg-slate-500/10 flex items-center gap-1 text-[10.5px] font-semibold cursor-pointer whitespace-nowrap"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <Gauge className="w-3 h-3 text-[#16325c] dark:text-sky-400" />
                    <span>{lbl("أداء RTOW", "RTOW Perf")}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handlePrintOfp(canStamp)}
                    className="px-1.5 py-0.5 rounded hover:bg-slate-500/10 flex items-center gap-1 text-[10.5px] font-semibold cursor-pointer whitespace-nowrap"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <FileText className="w-3 h-3 text-[#16325c] dark:text-sky-400" />
                    <span>{lbl("OFP", "Print OFP")}</span>
                  </button>

                  {canPrint && (
                    <button
                      type="button"
                      onClick={() => handlePrintLoadsheet(null, canStamp)}
                      className="px-1.5 py-0.5 rounded hover:bg-slate-500/10 flex items-center gap-1 text-[10.5px] font-semibold cursor-pointer whitespace-nowrap"
                      style={{ color: "var(--text-primary)" }}
                    >
                      <Printer className="w-3 h-3 text-[#16325c] dark:text-sky-400" />
                      <span>{lbl("طباعة", "Print L/S")}</span>
                    </button>
                  )}
                </div>

                {/* Live Operational Telemetry Summary */}
                <div className="ms-auto hidden xl:flex items-center gap-2 text-[10.5px] font-mono tabular-nums" style={{ color: "var(--text-muted)" }}>
                  <span>FL<b style={{ color: "var(--text-primary)" }}>{ofp?.cruiseFl}</b></span>
                  <span>·</span>
                  <span><b style={{ color: "var(--text-primary)" }}>{ofp?.routeDistNm}</b> NM</span>
                  <span>·</span>
                  <span>EET <b style={{ color: "var(--text-primary)" }}>{ofp?.fuelPlan?.trip?.time}</b></span>
                  <span>·</span>
                  <span>FUEL <b className="text-sky-600 dark:text-sky-400">{ofp?.fuelPlan?.plan?.wt}</b> {ofp?.weightUnit}</span>
                  <span>·</span>
                  <span className={result.withinLimits ? "text-emerald-600 dark:text-emerald-400 font-bold" : "text-rose-500 font-bold"}>
                    {result.withinLimits ? "W&B OK" : "W&B LIMIT"}
                  </span>
                </div>
              </div>

              {/* FULL-SCREEN COMPACT 3-PANE WORKBENCH SHELL */}
              <div className="flex flex-col lg:flex-row gap-1.5 items-stretch flex-1 min-h-0 lg:h-[calc(100vh-7.4rem)]">
                {/* ─── PANE 1: SLIM GUIDE RAIL ─── */}
                <div
                  className="lg:w-[76px] shrink-0 rounded-lg overflow-hidden flex flex-col"
                  style={cardStyle}
                >
                  <div
                    className="px-1.5 py-1 text-[10.5px] font-bold text-white text-center"
                    style={{ backgroundColor: "#16325c" }}
                  >
                    {lbl("الدليل", "Guide")}
                  </div>

                  <div className="p-1 flex lg:flex-col gap-1 overflow-x-auto flex-1">
                    {guideItems.map((g) => {
                      const Icon = g.icon;
                      const isActive = guideStep === g.id;
                      return (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => {
                            setGuideStep(g.id);
                            if (g.id === "route") {
                              setRightTab("map");
                              setRightPaneOpen(true);
                            } else if (g.id === "dispatch") {
                              setRightTab("atc_sheet");
                              setRightPaneOpen(true);
                            }
                          }}
                          className={`relative min-w-[78px] lg:min-w-0 lg:w-full py-1.5 px-1 rounded border flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition cursor-pointer ${
                            isActive
                              ? "bg-[#16325c] text-white border-[#16325c] shadow-xs"
                              : "hover:bg-slate-500/8"
                          }`}
                          style={
                            isActive
                              ? undefined
                              : {
                                  backgroundColor: "var(--bg-card)",
                                  borderColor: "var(--border-default)",
                                  color: "var(--text-primary)",
                                }
                          }
                        >
                          <span className="absolute top-0.5 end-0.5">
                            {g.status === "ok" && <CheckCircle2 className="w-3 h-3 text-emerald-500" />}
                            {g.status === "warn" && <AlertTriangle className="w-3 h-3 text-amber-500" />}
                            {g.status === "error" && <AlertCircle className="w-3 h-3 text-rose-500" />}
                          </span>
                          <Icon className={`w-4 h-4 ${isActive ? "text-white" : "text-slate-600 dark:text-slate-300"}`} />
                          <span className="text-center leading-tight">{g.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* ─── PANE 2: CENTER FLIGHT DATA INPUT ─── */}
                <div
                  className="flex-1 min-w-0 rounded-lg overflow-hidden flex flex-col"
                  style={cardStyle}
                >
                  <div
                    className="px-2.5 py-1 text-[11px] font-bold text-white flex items-center justify-between gap-2"
                    style={{ backgroundColor: "#16325c" }}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="truncate">{lbl("مدخلات خطة الطيران", "Flight Data Input")}</span>
                      <span className="text-[10.5px] font-normal text-sky-200 hidden sm:inline">
                        · {guideItems.find((g) => g.id === guideStep)?.label}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {!rightPaneOpen && (
                        <button
                          type="button"
                          onClick={() => setRightPaneOpen(true)}
                          className="px-1.5 py-0.5 rounded bg-white/15 hover:bg-white/25 text-[10px] font-semibold cursor-pointer"
                        >
                          {lbl("إظهار اللوحة الجانبية", "Show Panel")}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setCenterExpanded((v) => !v);
                          setRightPaneOpen((v) => (centerExpanded ? true : false));
                        }}
                        className="p-0.5 rounded hover:bg-white/15 cursor-pointer"
                        title={lbl("تكبير / تقسيم", "Toggle Full Width")}
                      >
                        {centerExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>

                  {/* Center Pane Body */}
                  <div className="p-2 flex-1 overflow-y-auto space-y-2">
                    {/* ══ STEP 1: FLIGHT DATA ══ */}
                    {guideStep === "flight_data" && (
                      <div className="grid grid-cols-1 xl:grid-cols-2 gap-2">
                        {/* Left Column */}
                        <div className="space-y-1.5">
                          <div className="grid grid-cols-12 items-center gap-1.5">
                            <label className="col-span-4 text-[10.5px] font-semibold uppercase" style={{ color: "var(--text-muted)" }}>
                              ACFT
                            </label>
                            <div className="col-span-8">
                              <Select
                                value={selectedReg}
                                onChange={(e) => setSelectedReg(e.target.value)}
                                className="h-7 text-[11px] font-mono font-bold py-0"
                              >
                                {fleet.map((a) => (
                                  <option key={a.id || a.reg} value={a.reg}>
                                    {String(a.reg || "").replace(/[^A-Z0-9]/g, "")} ({a.reg}) — {a.type || a.icaoCode}
                                  </option>
                                ))}
                              </Select>
                            </div>
                          </div>

                          <div className="grid grid-cols-12 items-center gap-1.5">
                            <label className="col-span-4 text-[10.5px] font-semibold uppercase" style={{ color: "var(--text-muted)" }}>
                              FLT NO
                            </label>
                            <div className="col-span-8">
                              <Input
                                value={input.flightNo || ""}
                                onChange={(e) => setInput({ ...input, flightNo: e.target.value.toUpperCase() })}
                                placeholder="GAK770"
                                className="h-7 text-[11px] font-mono font-bold"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-12 items-center gap-1.5">
                            <label className="col-span-4 text-[10.5px] font-semibold uppercase" style={{ color: "var(--text-muted)" }}>
                              DOF
                            </label>
                            <div className="col-span-8">
                              <Input
                                type="date"
                                value={input.date || ""}
                                onChange={(e) => setInput({ ...input, date: e.target.value })}
                                className="h-7 text-[11px] font-mono"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-12 items-center gap-1.5">
                            <label className="col-span-4 text-[10.5px] font-semibold uppercase" style={{ color: "var(--text-muted)" }}>
                              STD
                            </label>
                            <div className="col-span-8">
                              <Input
                                type="time"
                                value={dispatchOverrides.std || ofp?.std || "06:00"}
                                onChange={(e) => setDispatchOverrides({ ...dispatchOverrides, std: e.target.value })}
                                className="h-7 text-[11px] font-mono"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-12 items-center gap-1.5">
                            <label className="col-span-4 text-[10.5px] font-semibold uppercase" style={{ color: "var(--text-muted)" }}>
                              DEP
                            </label>
                            <div className="col-span-8 space-y-0.5">
                              <Input
                                list="fp-airports-datalist"
                                value={input.dep || ""}
                                onChange={(e) => setInput({ ...input, dep: e.target.value.toUpperCase() })}
                                placeholder="HLLM"
                                className="h-7 text-[11px] font-mono font-bold"
                              />
                              <div className="text-[9.5px] truncate font-mono" style={{ color: "var(--text-muted)" }}>
                                {ofp?.dep?.iata} {ofp?.dep?.name}
                              </div>
                            </div>
                          </div>

                          <div className="grid grid-cols-12 items-center gap-1.5">
                            <label className="col-span-4 text-[10.5px] font-semibold uppercase" style={{ color: "var(--text-muted)" }}>
                              DEST
                            </label>
                            <div className="col-span-8 space-y-0.5">
                              <Input
                                list="fp-airports-datalist"
                                value={input.arr || ""}
                                onChange={(e) => setInput({ ...input, arr: e.target.value.toUpperCase() })}
                                placeholder="HLFE"
                                className="h-7 text-[11px] font-mono font-bold"
                              />
                              <div className="text-[9.5px] truncate font-mono" style={{ color: "var(--text-muted)" }}>
                                {ofp?.dest?.iata} {ofp?.dest?.name}
                              </div>
                            </div>
                          </div>

                          <div className="grid grid-cols-12 items-center gap-1.5">
                            <label className="col-span-4 text-[10.5px] font-semibold uppercase" style={{ color: "var(--text-muted)" }}>
                              ALTN1
                            </label>
                            <div className="col-span-8 space-y-0.5">
                              <Input
                                list="fp-airports-datalist"
                                value={dispatchOverrides.altn1 || ofp?.altn1?.icao || ""}
                                onChange={(e) => setDispatchOverrides({ ...dispatchOverrides, altn1: e.target.value.toUpperCase() })}
                                placeholder="HLLS"
                                className="h-7 text-[11px] font-mono font-bold"
                              />
                              <div className="text-[9.5px] truncate font-mono" style={{ color: "var(--text-muted)" }}>
                                {ofp?.altn1?.iata} {ofp?.altn1?.name}
                              </div>
                            </div>
                          </div>

                          {/* Load Box matching Screenshot 8 */}
                          <div className="rounded-lg overflow-hidden border mt-1.5" style={{ borderColor: "var(--border-default)" }}>
                            <div
                              className="px-2.5 py-1 text-[11px] font-bold border-b"
                              style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                            >
                              {lbl("الحمولة (Load)", "Load")}
                            </div>
                            <div className="p-2 space-y-1.5">
                              <div className="grid grid-cols-12 items-center gap-1.5">
                                <span className="col-span-4 text-[10.5px] font-semibold" style={{ color: "var(--text-muted)" }}>Config</span>
                                <div className="col-span-8">
                                  <Input
                                    readOnly
                                    value={`${ofp?.configMaxPax || 50} Pax`}
                                    className="h-7 text-[11px] font-mono bg-slate-500/5"
                                  />
                                </div>
                              </div>
                              <div className="grid grid-cols-12 items-center gap-1.5">
                                <span className="col-span-4 text-[10.5px] font-semibold" style={{ color: "var(--text-muted)" }}>PAX</span>
                                <div className="col-span-8">
                                  <Input
                                    type="number"
                                    min={0}
                                    value={result.totalPax}
                                    onChange={(e) => handleEqualDistributePax(e.target.value)}
                                    className="h-7 text-[11px] font-mono text-end tabular-nums"
                                  />
                                </div>
                              </div>
                              <div className="grid grid-cols-12 items-center gap-1.5">
                                <span className="col-span-4 text-[10.5px] font-semibold" style={{ color: "var(--text-muted)" }}>CARGO ({result.weightUnit})</span>
                                <div className="col-span-8">
                                  <Input
                                    type="number"
                                    min={0}
                                    value={result.totalCargoWeight}
                                    onChange={(e) => {
                                      const val = Math.max(0, Number(e.target.value) || 0);
                                      const firstHold = (activeConfig.holds || [])[0]?.id;
                                      if (!firstHold) return;
                                      const hMap = {};
                                      (activeConfig.holds || []).forEach((h, idx) => {
                                        hMap[h.id] = idx === 0 ? val : 0;
                                      });
                                      setInput((prev) => ({ ...prev, holdWeights: hMap }));
                                    }}
                                    className="h-7 text-[11px] font-mono text-end tabular-nums"
                                  />
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Right Column */}
                        <div className="space-y-1.5">
                          <div className="grid grid-cols-12 items-center gap-1.5">
                            <label className="col-span-4 text-[10.5px] font-semibold uppercase" style={{ color: "var(--text-muted)" }}>
                              WIND
                            </label>
                            <div className="col-span-8 grid grid-cols-3 gap-1">
                              <Select
                                value={dispatchOverrides.windMode}
                                onChange={(e) => setDispatchOverrides({ ...dispatchOverrides, windMode: e.target.value })}
                                className="col-span-2 h-7 text-[11px] py-0"
                              >
                                <option value="Forecast Winds">Forecast Winds</option>
                                <option value="Zero Wind">Zero Wind</option>
                              </Select>
                              <Input
                                readOnly
                                value={ofp?.avgWcSigned ?? 0}
                                className="h-7 text-[11px] font-mono text-end tabular-nums"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-12 items-center gap-1.5">
                            <label className="col-span-4 text-[10.5px] font-semibold uppercase" style={{ color: "var(--text-muted)" }}>
                              T/O ALTN
                            </label>
                            <div className="col-span-8">
                              <Input
                                list="fp-airports-datalist"
                                value={dispatchOverrides.toAltnCode}
                                onChange={(e) => setDispatchOverrides({ ...dispatchOverrides, toAltnCode: e.target.value.toUpperCase() })}
                                placeholder={lbl("اختياري...", "Optional ICAO...")}
                                className="h-7 text-[11px] font-mono"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-12 items-center gap-1.5">
                            <label className="col-span-4 text-[10.5px] font-semibold uppercase" style={{ color: "var(--text-muted)" }}>
                              ALTN2
                            </label>
                            <div className="col-span-8">
                              <Input
                                list="fp-airports-datalist"
                                value={dispatchOverrides.altn2}
                                onChange={(e) => setDispatchOverrides({ ...dispatchOverrides, altn2: e.target.value.toUpperCase() })}
                                placeholder={lbl("بديل ثاني...", "2nd Alternate...")}
                                className="h-7 text-[11px] font-mono"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-12 items-center gap-1.5">
                            <label className="col-span-4 text-[10.5px] font-semibold uppercase" style={{ color: "var(--text-muted)" }}>
                              RULES
                            </label>
                            <div className="col-span-8 flex items-center gap-2.5">
                              {["I", "V", "Y", "Z"].map((r) => (
                                <label key={r} className="inline-flex items-center gap-1 text-[11px] font-mono font-bold cursor-pointer">
                                  <input
                                    type="radio"
                                    name="fp-flight-rules"
                                    checked={dispatchOverrides.flightRules === r}
                                    onChange={() => setDispatchOverrides({ ...dispatchOverrides, flightRules: r })}
                                    className="w-3.5 h-3.5 accent-[#16325c] cursor-pointer"
                                  />
                                  <span>{r}</span>
                                </label>
                              ))}
                            </div>
                          </div>

                          {/* Flight Levels Card matching Screenshot 8 */}
                          <div className="rounded-lg overflow-hidden border mt-1.5" style={{ borderColor: "var(--border-default)" }}>
                            <div
                              className="px-2.5 py-1 text-[11px] font-bold border-b"
                              style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                            >
                              {lbl("مستويات الطيران (Flight Levels)", "Flight Levels")}
                            </div>
                            <div className="p-2 space-y-1.5">
                              <div className="grid grid-cols-12 items-center gap-1.5">
                                <span className="col-span-4 text-[10.5px] font-semibold" style={{ color: "var(--text-muted)" }}>FL/DEST</span>
                                <div className="col-span-8 space-y-1">
                                  <Select
                                    value={cruiseFlOverride || ofp?.cruiseFl || 310}
                                    onChange={(e) => {
                                      setDispatchOverrides({ ...dispatchOverrides, useOptimumFl: false });
                                      setCruiseFlOverride(Number(e.target.value));
                                    }}
                                    className="h-7 text-[11px] font-mono py-0"
                                  >
                                    {[180, 200, 220, 240, 260, 270, 280, 290, 300, 310, 320, 330, 340, 350, 360, 370, 380, 390, 410].map((fl) => (
                                      <option key={fl} value={fl}>{fl}</option>
                                    ))}
                                  </Select>
                                  <label className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer" style={{ color: "var(--text-primary)" }}>
                                    <input
                                      type="checkbox"
                                      checked={dispatchOverrides.useOptimumFl}
                                      onChange={(e) => {
                                        const chk = e.target.checked;
                                        setDispatchOverrides({ ...dispatchOverrides, useOptimumFl: chk });
                                        if (chk && ofp?.altitudeOptimizer?.optimumFl) {
                                          setCruiseFlOverride(ofp.altitudeOptimizer.optimumFl);
                                          showToast(lbl(`تم تفعيل الارتفاع الأوفر وقوداً FL${ofp.altitudeOptimizer.optimumFl}`, `Optimum FL${ofp.altitudeOptimizer.optimumFl} enabled`), "success");
                                        }
                                      }}
                                      className="w-3.5 h-3.5 rounded accent-[#16325c] cursor-pointer"
                                    />
                                    <span>Optimum {ofp?.altitudeOptimizer?.optimumFl ? `(FL${ofp.altitudeOptimizer.optimumFl})` : ""}</span>
                                  </label>
                                </div>
                              </div>

                              <div className="grid grid-cols-12 items-center gap-1.5">
                                <span className="col-span-4 text-[10.5px] font-semibold" style={{ color: "var(--text-muted)" }}>FL/ALTN1</span>
                                <div className="col-span-8">
                                  <Input
                                    type="number"
                                    value={dispatchOverrides.altn1Fl}
                                    onChange={(e) => setDispatchOverrides({ ...dispatchOverrides, altn1Fl: Number(e.target.value) })}
                                    className="h-7 text-[11px] font-mono text-end tabular-nums"
                                  />
                                </div>
                              </div>

                              <div className="grid grid-cols-12 items-center gap-1.5">
                                <span className="col-span-4 text-[10.5px] font-semibold" style={{ color: "var(--text-muted)" }}>FL/ALTN2</span>
                                <div className="col-span-8">
                                  <Input
                                    type="number"
                                    value={dispatchOverrides.altn2Fl}
                                    onChange={(e) => setDispatchOverrides({ ...dispatchOverrides, altn2Fl: Number(e.target.value) })}
                                    className="h-7 text-[11px] font-mono text-end tabular-nums"
                                  />
                                </div>
                              </div>

                              <div className="grid grid-cols-12 items-center gap-1.5">
                                <span className="col-span-4 text-[10.5px] font-semibold" style={{ color: "var(--text-muted)" }}>FL/T/O ALTN</span>
                                <div className="col-span-8">
                                  <Input
                                    type="number"
                                    value={dispatchOverrides.toAltnFl}
                                    onChange={(e) => setDispatchOverrides({ ...dispatchOverrides, toAltnFl: Number(e.target.value) })}
                                    className="h-7 text-[11px] font-mono text-end tabular-nums"
                                  />
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* ══ STEP 2: ROUTE SELECTOR (AUTO vs CUSTOM) (Matches Screenshot 7) ══ */}
                    {guideStep === "route" && (
                      <PpsRouteSelectorPanel
                        ofp={ofp}
                        routeMode={routeMode}
                        onChangeRouteMode={setRouteMode}
                        selectedAutoRouteId={selectedAutoRouteId}
                        onSelectAutoRoute={(candidate) => {
                          updateRouteState({
                            routeMode: "auto",
                            selectedAutoRouteId: candidate.id,
                            cruiseFl: candidate.fl,
                            atcRoute: candidate.atcRoute,
                            waypoints: candidate.waypoints,
                          });
                        }}
                        atcRouteOverride={effectiveAtcRouteOverride}
                        onChangeAtcRoute={setAtcRouteOverride}
                        customWaypoints={validCustomWaypoints}
                        onUpdateCustomWaypoints={setCustomWaypointsForFlight}
                        onChangeCruiseFl={setCruiseFlOverride}
                        routeWeather={routeWeather}
                        companyRoutes={companyRoutes}
                        onUpdateCompanyRoutes={setCompanyRoutes}
                        liveNavaids={liveNavaids}
                        lbl={lbl}
                      />
                    )}

                    {/* ══ STEP 3: CREW TABLE (Matches Screenshot 3) ══ */}
                    {guideStep === "crew" && (
                      <div className="rounded-lg border overflow-x-auto" style={{ borderColor: "var(--border-default)" }}>
                        <table className="w-full text-xs text-start">
                          <thead
                            className="text-[11px] font-semibold border-b"
                            style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)", color: "var(--text-muted)" }}
                          >
                            <tr>
                              <th className="py-2 px-2.5 text-start w-24">Type</th>
                              <th className="py-2 px-2.5 text-start w-24">Crew ID</th>
                              <th className="py-2 px-2.5 text-start">Full Name</th>
                              <th className="py-2 px-2.5 text-start w-28">Role</th>
                              <th className="py-2 px-2.5 text-start w-32">GSM Number</th>
                              <th className="py-2 px-2.5 text-center w-24">Custom Crew</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y" style={{ borderColor: "var(--border-default)" }}>
                            {[
                              {
                                groupKey: "pilots",
                                title: lbl("الطيارون (Pilots)", "Pilots"),
                                rows: [
                                  { slotKey: "pic", label: "PIC" },
                                  { slotKey: "fo", label: "FO" },
                                ],
                              },
                              {
                                groupKey: "cabin",
                                title: lbl("طاقم الضيافة (Cabin attendants)", "Cabin attendants"),
                                rows: [
                                  { slotKey: "fwdCa", label: "FWD CA" },
                                  { slotKey: "aftCa", label: "AFT CA" },
                                ],
                              },
                              {
                                groupKey: "acm",
                                title: lbl("أفراد طاقم إضافيون (Additional crew members)", "Additional crew members"),
                                rows: [{ slotKey: "acm", label: "ACM" }],
                              },
                            ].map((grp) => {
                              const collapsed = crewCollapsed[grp.groupKey];
                              return (
                                <React.Fragment key={grp.groupKey}>
                                  <tr
                                    style={{ backgroundColor: "var(--bg-app)" }}
                                    className="cursor-pointer select-none"
                                    onClick={() =>
                                      setCrewCollapsed((p) => ({ ...p, [grp.groupKey]: !p[grp.groupKey] }))
                                    }
                                  >
                                    <td colSpan={6} className="py-2 px-2.5 font-bold text-xs" style={{ color: "var(--text-primary)" }}>
                                      <div className="flex items-center gap-1.5">
                                        {collapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
                                        <span>{grp.title}</span>
                                      </div>
                                    </td>
                                  </tr>
                                  {!collapsed &&
                                    grp.rows.map((r) => {
                                      const st = dispatchOverrides.crewSlotsState[r.slotKey] || {};
                                      return (
                                        <tr key={r.slotKey} className="hover:bg-slate-500/5">
                                          <td className="py-2 px-2.5 font-mono font-bold text-[11px]" style={{ color: "var(--text-primary)" }}>
                                            {r.label}
                                          </td>
                                          <td className="py-1.5 px-2">
                                            <Input
                                              value={st.code || ""}
                                              readOnly={!st.custom}
                                              onChange={(e) => updateCrewSlot(r.slotKey, { code: e.target.value.toUpperCase() })}
                                              placeholder="ID"
                                              className="h-7 text-xs font-mono"
                                            />
                                          </td>
                                          <td className="py-1.5 px-2">
                                            {st.custom ? (
                                              <Input
                                                value={st.name || ""}
                                                onChange={(e) => updateCrewSlot(r.slotKey, { name: e.target.value })}
                                                placeholder={lbl("اكتب الاسم...", "Type full name...")}
                                                className="h-7 text-xs"
                                              />
                                            ) : (
                                              <Select
                                                value={st.memberId || ""}
                                                onChange={(e) => selectCompanyCrewMember(r.slotKey, e.target.value)}
                                                className="h-7 text-xs py-0"
                                              >
                                                <option value="">{st.name || lbl("— اختر من الطاقم —", "— Select Crew —")}</option>
                                                {crew.map((c) => (
                                                  <option key={c.id} value={c.id}>
                                                    {c.fullName || c.name} ({c.role || c.position || "Crew"})
                                                  </option>
                                                ))}
                                              </Select>
                                            )}
                                          </td>
                                          <td className="py-1.5 px-2">
                                            <Input
                                              value={st.role || r.label}
                                              onChange={(e) => updateCrewSlot(r.slotKey, { role: e.target.value })}
                                              className="h-7 text-xs"
                                            />
                                          </td>
                                          <td className="py-1.5 px-2">
                                            <Input
                                              value={st.gsm || ""}
                                              onChange={(e) => updateCrewSlot(r.slotKey, { gsm: e.target.value })}
                                              placeholder="+218..."
                                              className="h-7 text-xs font-mono"
                                            />
                                          </td>
                                          <td className="py-1.5 px-2 text-center">
                                            <input
                                              type="checkbox"
                                              checked={Boolean(st.custom)}
                                              onChange={(e) => updateCrewSlot(r.slotKey, { custom: e.target.checked })}
                                              className="w-4 h-4 accent-[#16325c] cursor-pointer"
                                            />
                                          </td>
                                        </tr>
                                      );
                                    })}
                                </React.Fragment>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {/* ══ STEP 4: FUEL (Matches Screenshots 2 & 6) ══ */}
                    {guideStep === "fuel" && ofp && (
                      <div className="space-y-3">
                        {/* Top Aircraft & Schedule Row */}
                        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 rounded-lg p-3 border" style={{ borderColor: "var(--border-default)" }}>
                          <div className="space-y-2">
                            <div className="grid grid-cols-12 items-center gap-2">
                              <span className="col-span-4 text-[11px] font-semibold" style={{ color: "var(--text-muted)" }}>CLIMB</span>
                              <Select value={climbMode} onChange={(e) => setClimbMode(e.target.value)} className="col-span-8 h-8 text-xs font-mono py-0">
                                <option value="240/270/M.56">240/270/M.56</option>
                                <option value="250/290/M.64">250/290/M.64</option>
                              </Select>
                            </div>
                            <div className="grid grid-cols-12 items-center gap-2">
                              <span className="col-span-4 text-[11px] font-semibold" style={{ color: "var(--text-muted)" }}>CRUISE</span>
                              <Select value={cruiseMode} onChange={(e) => setCruiseMode(e.target.value)} className="col-span-8 h-8 text-xs font-mono py-0">
                                <option value="MSC">MSC (Max Speed Cruise)</option>
                                <option value="LRC">LRC (Long Range Cruise)</option>
                                <option value="M0.78">M0.78</option>
                              </Select>
                            </div>
                            <div className="grid grid-cols-12 items-center gap-2">
                              <span className="col-span-4 text-[11px] font-semibold" style={{ color: "var(--text-muted)" }}>DESCEND</span>
                              <Select value={descentMode} onChange={(e) => setDescentMode(e.target.value)} className="col-span-8 h-8 text-xs font-mono py-0">
                                <option value="MMO/250/240">MMO/250/240</option>
                                <option value="M.74/280/250">M.74/280/250</option>
                              </Select>
                            </div>
                            <div className="grid grid-cols-12 items-center gap-2">
                              <span className="col-span-4 text-[11px] font-semibold" style={{ color: "var(--text-muted)" }}>FUEL</span>
                              <Select
                                value={fuelPolicyMode}
                                onChange={(e) => {
                                  const pm = e.target.value;
                                  setFuelPolicyMode(pm);
                                  if (pm === "min") {
                                    setInput((prev) => ({
                                      ...prev,
                                      blockFuelKg: ofp.fuelPlan.mreq.kg + ofp.fuelPlan.taxi.kg,
                                      taxiFuelKg: ofp.fuelPlan.taxi.kg,
                                      tripFuelKg: ofp.fuelPlan.trip.kg,
                                    }));
                                  }
                                }}
                                className="col-span-8 h-8 text-xs py-0"
                              >
                                <option value="min">Minimum required</option>
                                <option value="max">Maximum tank capacity</option>
                                <option value="custom">Custom block fuel</option>
                              </Select>
                            </div>
                          </div>

                          <div className="space-y-2 text-xs">
                            <div className="flex justify-between items-center py-1 border-b" style={{ borderColor: "var(--border-default)" }}>
                              <span className="text-[11px] font-semibold" style={{ color: "var(--text-muted)" }}>AIRCRAFT</span>
                              <span className="font-mono font-bold" style={{ color: "var(--text-primary)" }}>
                                {regCompact}/{ofp.reg} - {ofp.aircraftTypeFull}
                              </span>
                            </div>
                            <div className="flex justify-between items-center py-1 border-b" style={{ borderColor: "var(--border-default)" }}>
                              <span className="text-[11px] font-semibold" style={{ color: "var(--text-muted)" }}>FUEL BIAS</span>
                              <span className="font-mono" style={{ color: "var(--text-primary)" }}>
                                {ofp.fuelBiasPct >= 0 ? `+${ofp.fuelBiasPct}%` : `${ofp.fuelBiasPct}%`}
                              </span>
                            </div>
                            <div className="flex justify-between items-center py-1 border-b" style={{ borderColor: "var(--border-default)" }}>
                              <span className="text-[11px] font-semibold" style={{ color: "var(--text-muted)" }}>DEFAULT FUEL POLICY</span>
                              <span className="italic" style={{ color: "var(--text-muted)" }}>
                                ICAO {ofp.perfProfile?.contingencyPct || 5}% + {ofp.perfProfile?.reserveMin || 30}m
                              </span>
                            </div>
                            <div className="flex justify-between items-center py-1">
                              <span className="text-[11px] font-semibold" style={{ color: "var(--text-muted)" }}>MAX CEILING</span>
                              <span className="font-mono" style={{ color: "var(--text-primary)" }}>FL{ofp.maxCeilingFl}</span>
                            </div>
                          </div>
                        </div>

                        {/* Fuel Left Card + Mass Limitation Right Card */}
                        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
                          {/* Left Fuel Breakdown */}
                          <div className="rounded-lg border overflow-hidden" style={{ borderColor: "var(--border-default)" }}>
                            <div
                              className="px-3 py-1.5 text-xs font-bold border-b"
                              style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                            >
                              {lbl("تفصيل الوقود (Fuel)", "Fuel")} ({ofp.weightUnit})
                            </div>
                            <div className="p-3 space-y-2.5 text-xs">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold" style={{ color: "var(--text-muted)" }}>TAXI OUT</span>
                                <div className="flex items-center gap-1.5">
                                  <Input
                                    type="number"
                                    min={0}
                                    value={dispatchOverrides.taxiTimeMin}
                                    onChange={(e) => setDispatchOverrides({ ...dispatchOverrides, taxiTimeMin: Math.max(0, Number(e.target.value)) })}
                                    className="w-16 h-7 text-xs font-mono text-center"
                                    title="Minutes"
                                  />
                                  <span className="text-[10.5px] font-mono text-slate-400">min</span>
                                  <Input
                                    type="number"
                                    min={0}
                                    value={input.taxiFuelKg}
                                    onChange={(e) => setInput({ ...input, taxiFuelKg: Math.max(0, Number(e.target.value)) })}
                                    className="w-20 h-7 text-xs font-mono text-end tabular-nums"
                                  />
                                  <span className="w-7 text-[11px] font-mono">{ofp.weightUnit}</span>
                                </div>
                              </div>

                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold" style={{ color: "var(--text-muted)" }}>
                                  TRIP ({ofp.fuelPlan.trip.time})
                                </span>
                                <span className="font-mono font-bold tabular-nums">
                                  {ofp.fuelPlan.trip.wt} {ofp.weightUnit}
                                </span>
                              </div>

                              <div>
                                <button
                                  type="button"
                                  onClick={() => setContExpanded((v) => !v)}
                                  className="w-full flex items-center justify-between py-1 cursor-pointer"
                                  style={{ color: "var(--text-muted)" }}
                                >
                                  <span className="flex items-center gap-1 font-semibold">
                                    {contExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                                    <span>Contingency ({ofp.perfProfile?.contingencyPct || 5}%)</span>
                                  </span>
                                  <span className="font-mono tabular-nums" style={{ color: "var(--text-primary)" }}>
                                    {ofp.fuelPlan.cont.wt} {ofp.weightUnit}
                                  </span>
                                </button>
                                {contExpanded && (
                                  <div className="ps-5 text-[11px] font-mono text-slate-400">
                                    Time: {ofp.fuelPlan.cont.time} hrs
                                  </div>
                                )}
                              </div>

                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold" style={{ color: "var(--text-muted)" }}>
                                  ALTERNATE ({ofp.altn1.icao} · {ofp.fuelPlan.altn.time})
                                </span>
                                <span className="font-mono tabular-nums">
                                  {ofp.fuelPlan.altn.wt} {ofp.weightUnit}
                                </span>
                              </div>

                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold" style={{ color: "var(--text-muted)" }}>FINAL RESERVE</span>
                                <div className="flex items-center gap-1.5">
                                  <Input
                                    type="number"
                                    min={15}
                                    value={dispatchOverrides.reserveMinOverride ?? (ofp.perfProfile?.reserveMin || 30)}
                                    onChange={(e) => setDispatchOverrides({ ...dispatchOverrides, reserveMinOverride: Math.max(15, Number(e.target.value)) })}
                                    className="w-16 h-7 text-xs font-mono text-center"
                                    title="Reserve Minutes"
                                  />
                                  <span className="font-mono tabular-nums w-20 text-end">
                                    {ofp.fuelPlan.fres.wt} {ofp.weightUnit}
                                  </span>
                                </div>
                              </div>

                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold" style={{ color: "var(--text-muted)" }}>ADDITIONAL</span>
                                <div className="flex items-center gap-1.5">
                                  <Input
                                    type="number"
                                    min={0}
                                    value={dispatchOverrides.additionalFuelKg}
                                    onChange={(e) => setDispatchOverrides({ ...dispatchOverrides, additionalFuelKg: Math.max(0, Number(e.target.value)) })}
                                    className="w-20 h-7 text-xs font-mono text-end tabular-nums"
                                  />
                                  <span className="w-7 text-[11px] font-mono">{ofp.weightUnit}</span>
                                </div>
                              </div>

                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold" style={{ color: "var(--text-muted)" }}>Company</span>
                                <div className="flex items-center gap-1.5">
                                  <Input
                                    type="number"
                                    min={0}
                                    value={dispatchOverrides.companyFuelKg}
                                    onChange={(e) => setDispatchOverrides({ ...dispatchOverrides, companyFuelKg: Math.max(0, Number(e.target.value)) })}
                                    className="w-20 h-7 text-xs font-mono text-end tabular-nums"
                                  />
                                  <span className="w-7 text-[11px] font-mono">{ofp.weightUnit}</span>
                                </div>
                              </div>

                              <div className="flex items-center justify-between gap-2 pt-2 border-t font-bold" style={{ borderColor: "var(--border-default)" }}>
                                <span style={{ color: "var(--text-primary)" }}>MINIMUM REQUIRED FUEL</span>
                                <span className="font-mono tabular-nums text-sky-600 dark:text-sky-400">
                                  {ofp.fuelPlan.mreq.wt} {ofp.weightUnit}
                                </span>
                              </div>

                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold" style={{ color: "var(--text-muted)" }}>Extra</span>
                                <span className="font-mono tabular-nums">
                                  {ofp.fuelPlan.xtra.wt} {ofp.weightUnit}
                                </span>
                              </div>

                              <div className="flex items-center justify-between gap-2 pt-1 font-extrabold">
                                <span style={{ color: "var(--text-primary)" }}>ACTUAL FUEL (Block)</span>
                                <div className="flex items-center gap-1.5">
                                  <Input
                                    type="number"
                                    min={0}
                                    value={input.blockFuelKg}
                                    onChange={(e) => {
                                      setFuelPolicyMode("custom");
                                      setInput({ ...input, blockFuelKg: Math.max(0, Number(e.target.value)) });
                                    }}
                                    className="w-24 h-8 text-xs font-mono font-bold text-end tabular-nums"
                                  />
                                  <span className="w-7 text-[11px] font-mono">{ofp.weightUnit}</span>
                                </div>
                              </div>
                            </div>
                          </div>

                          {/* Right Mass Limitation & Stay Information */}
                          <div className="space-y-3">
                            <div className="rounded-lg border overflow-hidden" style={{ borderColor: "var(--border-default)" }}>
                              <div
                                className="px-3 py-1.5 text-xs font-bold border-b"
                                style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                              >
                                {lbl("قيود الأوزان عند هذا الوقود (Mass limitation fuel policies)", "Mass limitation fuel policies")}
                              </div>
                              <div className="p-3 space-y-2.5 text-xs">
                                <div className="flex justify-between items-center">
                                  <span className="font-semibold" style={{ color: "var(--text-muted)" }}>TAKE OFF MASS</span>
                                  <span className={`font-mono font-bold tabular-nums ${activeConfig.mtow && result.tow > activeConfig.mtow ? "text-rose-500" : ""}`}>
                                    {result.tow.toLocaleString()} {ofp.weightUnit}
                                  </span>
                                </div>
                                <div className="flex justify-between items-center">
                                  <span className="font-semibold" style={{ color: "var(--text-muted)" }}>LANDING MASS</span>
                                  <span className={`font-mono font-bold tabular-nums ${activeConfig.mlw && result.lw > activeConfig.mlw ? "text-rose-500" : ""}`}>
                                    {result.lw.toLocaleString()} {ofp.weightUnit}
                                  </span>
                                </div>
                                <div className="flex justify-between items-center">
                                  <span className="font-semibold" style={{ color: "var(--text-muted)" }}>LANDING FUEL</span>
                                  <span className="font-mono font-bold tabular-nums">
                                    {result.landingFuel.toLocaleString()} {ofp.weightUnit}
                                  </span>
                                </div>
                                <div className="flex justify-between items-center pt-1.5 border-t" style={{ borderColor: "var(--border-default)" }}>
                                  <span className="font-semibold" style={{ color: "var(--text-muted)" }}>UNDERLOAD</span>
                                  <span className="font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                                    {result.underload.toLocaleString()} {ofp.weightUnit} ({ofp.massTable.limitFactor})
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="rounded-lg border overflow-hidden" style={{ borderColor: "var(--border-default)" }}>
                              <div
                                className="px-3 py-1.5 text-xs font-bold border-b"
                                style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                              >
                                Stay Information
                              </div>
                              <div className="p-3 text-xs italic" style={{ color: "var(--text-muted)" }}>
                                {lbl("لم يتم تحديد فترات توقف أو احتجاز (STAY / DLE).", "No STAYs or DLEs have been specified.")}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}


                    {/* ══ STEP 6: DISPATCH (Matches Screenshot 4) ══ */}
                    {guideStep === "dispatch" && ofp && (
                      <div className="space-y-3">
                        {/* ATC Info Box */}
                        <div className="rounded-lg border overflow-hidden" style={{ borderColor: "var(--border-default)" }}>
                          <div
                            className="px-3 py-1.5 text-xs font-bold border-b"
                            style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                          >
                            ATC Info
                          </div>
                          <div className="p-3 space-y-2.5 text-xs">
                            <div className="grid grid-cols-12 items-center gap-2">
                              <span className="col-span-4 font-semibold" style={{ color: "var(--text-muted)" }}>Flight rules</span>
                              <div className="col-span-8">
                                <Input
                                  value={dispatchOverrides.flightRules}
                                  onChange={(e) => setDispatchOverrides({ ...dispatchOverrides, flightRules: e.target.value.toUpperCase() })}
                                  className="h-8 text-xs font-mono bg-slate-500/5"
                                />
                              </div>
                            </div>

                            <div className="grid grid-cols-12 items-center gap-2">
                              <span className="col-span-4 font-semibold" style={{ color: "var(--text-muted)" }}>Type of Flight</span>
                              <div className="col-span-8">
                                <Select
                                  value={dispatchOverrides.flightType}
                                  onChange={(e) => setDispatchOverrides({ ...dispatchOverrides, flightType: e.target.value })}
                                  className="h-8 text-xs py-0"
                                >
                                  <option value="S">S - Scheduled Air Service</option>
                                  <option value="N">N - Non-Scheduled Transport</option>
                                  <option value="G">G - General Aviation</option>
                                  <option value="M">M - Military</option>
                                  <option value="X">X - Other</option>
                                </Select>
                              </div>
                            </div>

                            <div className="grid grid-cols-12 items-center gap-2">
                              <span className="col-span-4 font-semibold" style={{ color: "var(--text-muted)" }}>Number of Aircrafts</span>
                              <div className="col-span-8">
                                <Input
                                  type="number"
                                  min={1}
                                  value={dispatchOverrides.numAircraft}
                                  onChange={(e) => setDispatchOverrides({ ...dispatchOverrides, numAircraft: Math.max(1, Number(e.target.value)) })}
                                  className="h-8 text-xs font-mono text-end tabular-nums"
                                />
                              </div>
                            </div>

                            <div className="grid grid-cols-12 items-start gap-2">
                              <span className="col-span-4 font-semibold pt-1.5" style={{ color: "var(--text-muted)" }}>Other Info (Item 18)</span>
                              <div className="col-span-8 space-y-1.5">
                                {editingItem18 ? (
                                  <textarea
                                    rows={3}
                                    value={dispatchOverrides.otherInfoItem18 || ofp.item18Text}
                                    onChange={(e) => setDispatchOverrides({ ...dispatchOverrides, otherInfoItem18: e.target.value.toUpperCase() })}
                                    className="w-full rounded-md border p-2 font-mono text-[11px]"
                                    style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                                  />
                                ) : (
                                  <div
                                    className="rounded-md border p-2 font-mono text-[11px] break-words"
                                    style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)", color: "var(--text-muted)" }}
                                  >
                                    {ofp.item18Text}
                                  </div>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setEditingItem18((v) => !v)}
                                  className="w-full h-8 rounded-md text-xs font-bold text-white cursor-pointer bg-[#16325c] hover:bg-[#1e437a]"
                                >
                                  {editingItem18 ? lbl("إغلاق التعديل", "Done") : lbl("تعديل Item 18 (Edit)", "Edit")}
                                </button>
                              </div>
                            </div>

                            <div className="grid grid-cols-12 items-center gap-2 pt-1">
                              <span className="col-span-4 font-semibold" style={{ color: "var(--text-muted)" }}>Enable EET in Item 18</span>
                              <div className="col-span-8">
                                <input
                                  type="checkbox"
                                  checked={dispatchOverrides.enableEetItem18}
                                  onChange={(e) => setDispatchOverrides({ ...dispatchOverrides, enableEetItem18: e.target.checked })}
                                  className="w-4 h-4 accent-[#16325c] cursor-pointer"
                                />
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Additional Uploads Box */}
                        <div className="rounded-lg border overflow-hidden" style={{ borderColor: "var(--border-default)" }}>
                          <div
                            className="px-3 py-1.5 text-xs font-bold border-b"
                            style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                          >
                            Additional Uploads
                          </div>
                          <div className="p-3 space-y-2.5 text-xs">
                            <div className="grid grid-cols-12 items-center gap-2">
                              <span className="col-span-4 font-semibold" style={{ color: "var(--text-muted)" }}>Dispatcher name</span>
                              <div className="col-span-8">
                                <Input
                                  value={dispatchOverrides.dispatcherName}
                                  onChange={(e) => setDispatchOverrides({ ...dispatchOverrides, dispatcherName: e.target.value })}
                                  className="h-8 text-xs font-mono"
                                />
                              </div>
                            </div>
                            <div className="grid grid-cols-12 items-center gap-2">
                              <span className="col-span-4 font-semibold" style={{ color: "var(--text-muted)" }}>Freetext1</span>
                              <div className="col-span-8">
                                <Input
                                  value={dispatchOverrides.freetext1}
                                  onChange={(e) => setDispatchOverrides({ ...dispatchOverrides, freetext1: e.target.value })}
                                  placeholder={lbl("ملاحظات الترحيل الإضافية...", "Additional dispatch notes...")}
                                  className="h-8 text-xs"
                                />
                              </div>
                            </div>
                          </div>
                        </div>

                        <UploadedDocsPanel
                          flightKey={currentSector?.key || ofp?.flightNo}
                          docsList={fpDocsMap[currentSector?.key || ofp?.flightNo] || []}
                          onUploadDoc={handleUploadDoc}
                          onDeleteDoc={handleDeleteDoc}
                          onPrintOfp={() => handlePrintOfp(canStamp)}
                          onDownloadOfp={handleDownloadOfp}
                          onPrintLoadsheet={() => handlePrintLoadsheet(null, canStamp)}
                          onOpenCompletePackage={() => handleOpenCompleteFlightPackage(canStamp)}
                          lbl={lbl}
                        />
                      </div>
                    )}
                  </div>
                </div>

                {/* ─── PANE 3: RIGHT LIVE OUTPUTS PANEL ─── */}
                {rightPaneOpen && (
                  <div
                    className="lg:w-[48%] xl:w-[50%] shrink-0 rounded-lg overflow-hidden flex flex-col"
                    style={cardStyle}
                  >
                    <div
                      className="px-2.5 py-1 text-[11px] font-bold text-white flex items-center justify-between"
                      style={{ backgroundColor: "#16325c" }}
                    >
                      <span>{activeRightTabObj.label}</span>
                      <div className="flex items-center gap-1.5">
                        {ofp && (
                          <button
                            type="button"
                            onClick={() => handleOpenCompleteFlightPackage(canStamp)}
                            className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Briefcase className="w-3 h-3" />
                            <span>{lbl("سحب الملف الكامل", "Full File")}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setRightPaneOpen(false);
                            setCenterExpanded(false);
                          }}
                          className="p-0.5 rounded hover:bg-white/15 cursor-pointer"
                          title={lbl("إخفاء اللوحة الجانبية", "Collapse Panel")}
                        >
                          <Minimize2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Right Content Viewport */}
                    <div className="p-1.5 flex-1 overflow-y-auto min-h-[460px]">
                      {rightTab === "map" && (
                        <FlightRouteLeafletMap
                          ofp={ofp}
                          radarFlight={radarFlight}
                          depIntel={intelMap[ofp?.dep?.icao]}
                          arrIntel={intelMap[ofp?.dest?.icao]}
                          routeWeather={routeWeather}
                          companyRoutes={companyRoutes}
                          onAddFixToRoute={handleAddFixToRouteFromMap}
                          onFindBestRoute={handleFindBestRouteFromMap}
                          onSelectRouteCandidate={(cand) => {
                            updateRouteState({
                              routeMode: "auto",
                              selectedAutoRouteId: cand.id,
                              cruiseFl: cand.fl,
                              atcRoute: cand.atcRoute,
                              waypoints: cand.waypoints,
                            });
                          }}
                          onLiveNavaidsLoaded={setLiveNavaids}
                          heightClass="h-[calc(100vh-11.6rem)] min-h-[420px]"
                          lbl={lbl}
                        />
                      )}

                      {rightTab === "log" && (
                        <OperationalFlightPlanLogView
                          ofp={ofp}
                          cruiseFlOverride={cruiseFlOverride}
                          onChangeCruiseFl={setCruiseFlOverride}
                          onPrintOfp={() => handlePrintOfp(canStamp)}
                          onDownloadOfp={handleDownloadOfp}
                          onOpenCompletePackage={() => handleOpenCompleteFlightPackage(canStamp)}
                          lbl={lbl}
                        />
                      )}

                      {rightTab === "wx" && (
                        <div className="space-y-2">
                          <WxBriefingPanel
                            ofp={ofp}
                            intelMap={intelMap}
                            loadingIntel={loadingIntel}
                            onRefreshLive={fetchLiveIntel}
                            lbl={lbl}
                          />
                          <WindTempChartsPanel ofp={ofp} routeWeather={routeWeather} onRefreshLive={fetchLiveIntel} lbl={lbl} />
                          <CrossSectionPanel ofp={ofp} routeWeather={routeWeather} lbl={lbl} />
                          <SwxChartsPanel ofp={ofp} routeWeather={routeWeather} lbl={lbl} />
                        </div>
                      )}

                      {rightTab === "notams" && (
                        <NotamsBriefingPanel
                          ofp={ofp}
                          intelMap={intelMap}
                          loadingIntel={loadingIntel}
                          onRefreshLive={fetchLiveIntel}
                          lbl={lbl}
                        />
                      )}

                      {rightTab === "atc_sheet" && (
                        <AtcSheetFormView
                          ofp={ofp}
                          onPrintOfp={() => handlePrintOfp(canStamp)}
                          lbl={lbl}
                        />
                      )}

                      {rightTab === "envelope" && (
                        <div className="space-y-3">
                          <CgEnvelopeChart config={activeConfig} result={result} lbl={lbl} />
                          <div className="rounded-lg border overflow-x-auto" style={{ borderColor: "var(--border-default)" }}>
                            <table className="w-full text-[11.5px]">
                              <thead style={{ backgroundColor: "var(--bg-app)", borderBottom: "1px solid var(--border-default)" }}>
                                <tr style={{ color: "var(--text-muted)" }}>
                                  <th className="px-2.5 py-1.5 text-start font-bold">{lbl("المرحلة", "Phase")}</th>
                                  <th className="px-2.5 py-1.5 text-end font-bold">{lbl("الفعلي", "Actual")}</th>
                                  <th className="px-2.5 py-1.5 text-end font-bold">{lbl("الأقصى", "Max")}</th>
                                  <th className="px-2.5 py-1.5 text-end font-bold">CG ({result.cgUnit})</th>
                                  <th className="px-2.5 py-1.5 text-end font-bold">{lbl("حدود CG", "FWD–AFT")}</th>
                                  <th className="px-2.5 py-1.5 text-center font-bold">{lbl("الحالة", "Status")}</th>
                                </tr>
                              </thead>
                              <tbody className="font-mono tabular-nums divide-y" style={{ borderColor: "var(--border-default)" }}>
                                {[
                                  { label: "DOW", wt: result.dow, max: null, cg: result.dowCg, bounds: null, ok: true },
                                  { label: "ZFW", wt: result.zfw, max: activeConfig.mzfw, cg: result.zfwCg, bounds: result.zfwBounds, ok: result.zfwCgOk && (!activeConfig.mzfw || result.zfw <= activeConfig.mzfw) },
                                  { label: "RW", wt: result.rw, max: activeConfig.mrw || activeConfig.mtow, cg: result.towCg, bounds: null, ok: !(activeConfig.mrw > 0 && result.rw > activeConfig.mrw) },
                                  { label: "TOW", wt: result.tow, max: activeConfig.mtow, cg: result.towCg, bounds: result.towBounds, ok: result.towCgOk && (!activeConfig.mtow || result.tow <= activeConfig.mtow) },
                                  { label: "LW", wt: result.lw, max: activeConfig.mlw, cg: result.lwCg, bounds: result.lwBounds, ok: result.lwCgOk && (!activeConfig.mlw || result.lw <= activeConfig.mlw) },
                                ].map((row) => (
                                  <tr key={row.label}>
                                    <td className="px-2.5 py-1.5 font-bold">{row.label}</td>
                                    <td className={`px-2.5 py-1.5 text-end font-bold ${row.ok ? "text-emerald-600 dark:text-emerald-400" : "text-rose-500"}`}>
                                      {row.wt?.toLocaleString()}
                                    </td>
                                    <td className="px-2.5 py-1.5 text-end" style={{ color: "var(--text-muted)" }}>
                                      {row.max ? Number(row.max).toLocaleString() : "—"}
                                    </td>
                                    <td className={`px-2.5 py-1.5 text-end font-bold ${row.ok ? "text-sky-600 dark:text-sky-400" : "text-rose-500"}`}>
                                      {row.cg}
                                    </td>
                                    <td className="px-2.5 py-1.5 text-end text-[10.5px]" style={{ color: "var(--text-muted)" }}>
                                      {row.bounds?.fwd != null ? `${row.bounds.fwd.toFixed(1)}–${row.bounds.aft.toFixed(1)}` : "—"}
                                    </td>
                                    <td className="px-2.5 py-1.5 text-center font-bold">
                                      <span className={row.ok ? "text-emerald-600 dark:text-emerald-400" : "text-rose-500"}>
                                        {row.ok ? "OK" : "LIMIT"}
                                      </span>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}

                      {rightTab === "altitude" && (
                        <PpsAltitudeOptimizerView
                          ofp={ofp}
                          cruiseFlOverride={cruiseFlOverride}
                          onChangeCruiseFl={setCruiseFlOverride}
                          lbl={lbl}
                        />
                      )}

                      {rightTab === "actuals" && (
                        <PpsActualTimesLoggerView
                          ofp={ofp}
                          sector={currentSector}
                          actualTimesInput={actualsMap[activeFlightKey] || null}
                          onUpdateActualTimes={(data) =>
                            setActualsMap((prev) => ({ ...prev, [activeFlightKey]: data }))
                          }
                          lbl={lbl}
                        />
                      )}

                      {rightTab === "messages" && (
                        <FlightMessagesPanel ofp={ofp} lbl={lbl} />
                      )}
                    </div>

                    {/* Bottom Switcher Bar */}
                    <div
                      className="px-2 py-1.5 border-t flex items-center justify-between gap-1 overflow-x-auto"
                      style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
                    >
                      <div className="flex items-center gap-1 overflow-x-auto">
                        {rightTabs.map((t) => {
                          const act = rightTab === t.id;
                          return (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => setRightTab(t.id)}
                              className={`px-2.5 py-1 rounded text-[11px] font-bold whitespace-nowrap cursor-pointer transition ${
                                act ? "bg-[#16325c] text-white" : "hover:bg-slate-500/10"
                              }`}
                              style={act ? undefined : { color: "var(--text-primary)" }}
                            >
                              {t.label}
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex items-center gap-0.5 shrink-0 ps-1">
                        <button
                          type="button"
                          onClick={() => cycleRightTab(-1)}
                          className="p-1 rounded border hover:bg-slate-500/10 cursor-pointer"
                          style={{ borderColor: "var(--border-default)", color: "var(--text-muted)" }}
                          title="Previous View"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => cycleRightTab(1)}
                          className="p-1 rounded border hover:bg-slate-500/10 cursor-pointer"
                          style={{ borderColor: "var(--border-default)", color: "var(--text-muted)" }}
                          title="Next View"
                        >
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Floating Quick-Pull Icon for Complete Flight Dossier */}
          {ofp && (
            <button
              type="button"
              onClick={() => handleOpenCompleteFlightPackage(canStamp)}
              className="fixed bottom-4 end-4 z-30 px-3 py-2 rounded-lg bg-[#16325c] hover:bg-[#1e437a] text-white shadow-lg border border-sky-400/40 flex items-center gap-2 text-xs font-bold cursor-pointer transition-transform hover:scale-[1.03]"
              title={lbl("سحب ملف الرحلة بالكامل (Flight Log + Loadsheet + Envelope + ATC + WX Charts + METAR + NOTAM)", "Pull Complete Flight Briefing Dossier")}
            >
              <Briefcase className="w-4 h-4 text-emerald-400" />
              <span className="hidden sm:inline">{lbl("ملف الرحلة الكامل", "Complete Flight File")}</span>
              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-white/15">{ofp.flightNo}</span>
            </button>
          )}
        </>
      )}
    </div>
  );
}

export default LoadsheetModule;
