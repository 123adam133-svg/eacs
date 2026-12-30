/* ═══════════════════════════════════════════════════════════
 * FLIGHT PLAN BRIEFING VIEWS & 11 FLIGHT DOCUMENTS PANELS
 * CrewBriefing Layout + 3-Page OFP + Jeppesen Enroute Chart + Live WX/NOTAM
 * ═══════════════════════════════════════════════════════════ */
import React, { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import {
  Plane,
  RefreshCw,
  Printer,
  Download,
  Copy,
  Cloud,
  AlertTriangle,
  CheckCircle2,
  FileText,
  Wind,
  Upload,
  Trash2,
  Eye,
  MapPin,
  Radio,
  Scale,
  Compass,
  Clock,
  Briefcase,
  Search,
  Sparkles,
  Plus,
  Minus,
  Layers,
  LocateFixed,
  WifiOff,
  RotateCcw,
} from "lucide-react";
import {
  KNOWN_AIRWAYS_FIXES,
  JEPPESEN_AIRWAYS,
  FIR_REGIONS_DB,
  formatCoordDms,
  formatDisplayDateTime,
  buildOperationalFlightPlanHtml,
  generateCandidateRoutesForSector,
} from "../utils/flightPlanService";
import {
  fetchLiveJeppesenNavData,
  searchLiveJeppesenNavData,
  mergeJeppesenNavaids,
  fetchRealAutoRoutes,
} from "../utils/jeppesenNavService";
import {
  formatCoordDmsPrecise,
  haversineDistance,
  buildReturnArcLatLngs,
  REGIONAL_LAND_POLYGONS,
  REGIONAL_REFERENCE_AIRPORTS,
  buildMapRoutesFromOfp,
  parseGeoJsonToRouteDataset,
  parseKmlToRouteDataset,
  exportRoutesToGeoJson,
} from "../utils/flightRouteMapData";
import { AIRPORTS } from "../airports";
import {
  WindTempPrognosticChart,
  VerticalCrossSectionChart,
  SwxPrognosticChart,
} from "./AeronauticalWeatherCharts";
import { showToast, openPreviewModal } from "../utils/dialog";
import { Select } from "./ui/Select";
import { Input } from "./ui/Input";

const cardStyle = {
  backgroundColor: "var(--bg-card)",
  border: "1px solid var(--border-default)",
};

const innerStyle = {
  backgroundColor: "var(--bg-app)",
  border: "1px solid var(--border-default)",
};

/* ═══ CrewBriefing Header Card (Screenshot Layout) ═══ */
export function FlightBriefingHeader({
  ofp,
  sector,
  wbResult,
  liveSyncTime,
  loadingIntel,
  onRefreshLive,
  radarFlight,
  lbl,
  onOpenCalculator,
  onOpenOptimizer,
  onOpenActuals,
}) {
  if (!ofp) return null;
  const stdCompact = `${String(ofp.dofStr || "").slice(8, 10) || "01"}${String(ofp.std || "00:00").replace(":", "")}`;
  const staDisplay = sector?.sta ? String(sector.sta).slice(-5) : lbl("بدون STA", "No STA");

  return (
    <div className="rounded-xl overflow-hidden" style={cardStyle}>
      {/* Top Slate Navigation/Title Strip matching CrewBriefing */}
      <div
        className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-white"
        style={{ backgroundColor: "#3f5368" }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Plane className="w-4 h-4 shrink-0 text-sky-200" />
          <span className="font-mono font-bold text-sm sm:text-base tracking-wide truncate">
            {ofp.flightNo}-{ofp.dep.icao}-{ofp.dest.icao}
          </span>
          <span className="text-xs text-slate-200 font-mono tabular-nums">
            · {ofp.dofBanner}
          </span>
          {radarFlight && (
            <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-500/25 text-emerald-100 inline-flex items-center gap-1 whitespace-nowrap">
              <Radio className="w-3 h-3" />
              {lbl("على الرادار", "LIVE ADS-B")}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {onOpenOptimizer && (
            <button
              type="button"
              onClick={onOpenOptimizer}
              className="px-2.5 py-1 rounded-md text-xs font-semibold bg-white/15 hover:bg-white/25 text-white transition inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Compass className="w-3.5 h-3.5 text-sky-200" />
              <span>{lbl("حاسبة الارتفاع والمسار", "Altitude Optimizer")}</span>
            </button>
          )}

          {onOpenActuals && (
            <button
              type="button"
              onClick={onOpenActuals}
              className="px-2.5 py-1 rounded-md text-xs font-semibold bg-white/15 hover:bg-white/25 text-white transition inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Clock className="w-3.5 h-3.5 text-emerald-200" />
              <span>{lbl("الأزمنة الفعلية", "Actuals")}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenCalculator}
            className="px-2.5 py-1 rounded-md text-xs font-semibold bg-white/15 hover:bg-white/25 text-white transition inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Scale className="w-3.5 h-3.5" />
            <span>
              {lbl("اللودشيت", "Loadsheet")}:{" "}
              <b className="font-mono tabular-nums">
                {wbResult?.withinLimits ? lbl("سليم", "OK") : lbl("تنبيه", "LIMIT")}
              </b>
            </span>
          </button>

          <button
            type="button"
            onClick={onRefreshLive}
            disabled={loadingIntel}
            className="px-2.5 py-1 rounded-md text-xs font-semibold bg-white/15 hover:bg-white/25 text-white transition inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingIntel ? "animate-spin" : ""}`} />
            <span>{lbl("تحديث البيانات الحية", "Refresh Live Data")}</span>
          </button>
        </div>
      </div>

      {/* Main Route & Metadata Body */}
      <div className="p-4 space-y-4">
        <div className="grid grid-cols-12 items-center gap-2">
          {/* DEP */}
          <div className="col-span-4 sm:col-span-3">
            <div className="text-lg sm:text-xl font-extrabold font-mono tabular-nums" style={{ color: "var(--text-primary)" }}>
              {ofp.dep.icao}
            </div>
            <div className="text-xs font-mono tabular-nums" style={{ color: "var(--text-muted)" }}>
              {stdCompact} ({ofp.std}Z)
            </div>
            <div className="text-xs font-semibold truncate mt-1" style={{ color: "var(--text-primary)" }}>
              {ofp.dep.name}
            </div>
            <div className="text-[11px] font-mono tabular-nums" style={{ color: "var(--text-muted)" }}>
              {lbl("ارتفاع", "Elev")}: {ofp.dep.elevationFt ?? "—"} ft
            </div>
          </div>

          {/* Flight Line Progress */}
          <div className="col-span-4 sm:col-span-6 flex flex-col items-center justify-center px-2">
            <div className="text-xs font-mono font-bold tabular-nums mb-1.5" style={{ color: "var(--text-primary)" }}>
              {ofp.fuelPlan.trip.time} · {ofp.routeDistNm} NM · FL{ofp.cruiseFl}
            </div>
            <div className="w-full flex items-center gap-1">
              <div className="flex-1 h-0.5 rounded-full" style={{ backgroundColor: "var(--border-default)" }} />
              <Plane className="w-5 h-5 shrink-0" style={{ color: "#3f5368" }} />
              <div className="flex-1 h-0.5 rounded-full" style={{ backgroundColor: "var(--border-default)" }} />
            </div>
            <div className="text-[11px] font-mono tabular-nums mt-1.5" style={{ color: "var(--text-muted)" }}>
              ALTN: {ofp.altn1.icao} · {ofp.avgWcLabel}
            </div>
          </div>

          {/* DEST */}
          <div className="col-span-4 sm:col-span-3 text-end">
            <div className="text-lg sm:text-xl font-extrabold font-mono tabular-nums" style={{ color: "var(--text-primary)" }}>
              {ofp.dest.icao}
            </div>
            <div className="text-xs font-mono tabular-nums" style={{ color: "var(--text-muted)" }}>
              {staDisplay}
            </div>
            <div className="text-xs font-semibold truncate mt-1" style={{ color: "var(--text-primary)" }}>
              {ofp.dest.name}
            </div>
            <div className="text-[11px] font-mono tabular-nums" style={{ color: "var(--text-muted)" }}>
              {lbl("ارتفاع", "Elev")}: {ofp.dest.elevationFt ?? "—"} ft
            </div>
          </div>
        </div>

        {/* Crew / Tail / Updated Row matching screenshot */}
        <div
          className="pt-3 border-t grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs"
          style={{ borderColor: "var(--border-default)" }}
        >
          <div>
            <span style={{ color: "var(--text-muted)" }}>PIC </span>
            <span className="font-mono font-bold ms-2" style={{ color: "var(--text-primary)" }}>
              {ofp.crew.pic.code}
            </span>
            <div className="text-[11px] truncate" style={{ color: "var(--text-muted)" }}>
              {ofp.crew.pic.name}
            </div>
          </div>
          <div>
            <span style={{ color: "var(--text-muted)" }}>FO </span>
            <span className="font-mono font-bold ms-2" style={{ color: "var(--text-primary)" }}>
              {ofp.crew.fo.code}
            </span>
            <div className="text-[11px] truncate" style={{ color: "var(--text-muted)" }}>
              {ofp.crew.fo.name}
            </div>
          </div>
          <div>
            <span style={{ color: "var(--text-muted)" }}>Tail </span>
            <span className="font-mono font-bold ms-2" style={{ color: "var(--text-primary)" }}>
              {ofp.regNoDash}
            </span>
            <div className="text-[11px] truncate" style={{ color: "var(--text-muted)" }}>
              {ofp.aircraftTypeFull}
            </div>
          </div>
          <div>
            <span style={{ color: "var(--text-muted)" }}>{lbl("تحديث", "Updated")} </span>
            <span className="font-mono font-bold tabular-nums ms-1" style={{ color: "var(--text-primary)" }}>
              {formatDisplayDateTime(liveSyncTime || ofp.generatedAt)}Z
            </span>
            <div className="text-[11px] font-mono tabular-nums truncate" style={{ color: "var(--text-muted)" }}>
              PLAN FUEL: {ofp.fuelPlan.plan.wt.toLocaleString()} {ofp.weightUnit} · TOW: {ofp.massTable.tow.toLocaleString()}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ═══ 1. Route Map (Live Jeppesen High/Low Enroute Chart + Real Navaids + ICAO FIRs + Auto-Best Route) ═══ */
function haversineMapNm(lat1, lon1, lat2, lon2) {
  const R = 3440.065;
  const toR = Math.PI / 180;
  const dLat = (lat2 - lat1) * toR;
  const dLon = (lon2 - lon1) * toR;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * toR) * Math.cos(lat2 * toR) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function FlightRouteLeafletMap({
  ofp,
  routesData = null,
  waypointsData = null,
  returnSector = null,
  radarFlight,
  depIntel,
  arrIntel,
  routeWeather,
  companyRoutes = [],
  onAddFixToRoute,
  onFindBestRoute,
  onSelectRouteCandidate,
  onLiveNavaidsLoaded,
  heightClass = "h-[430px]",
  lbl = (ar, en) => en || ar,
}) {
  const mapElRef = useRef(null);
  const mapInstRef = useRef(null);
  const tileLayerRef = useRef(null);
  const openAipLayerRef = useRef(null);
  const offlineBaseLayerRef = useRef(null);
  const overlayLayerRef = useRef(null);
  const labelLayerRef = useRef(null);
  const pendingLabelsRef = useRef([]);
  const reservedBoxesRef = useRef([]);
  const lastFittedSigRef = useRef("");
  const tileErrorCountRef = useRef(0);
  const tileLoadedOnceRef = useRef(false);
  const geoFileInputRef = useRef(null);

  const addFixCbRef = useRef(onAddFixToRoute);
  addFixCbRef.current = onAddFixToRoute;

  // Map styles: aviation (clean aeronautical chart matching reference) | jeppesen_hi | jeppesen_lo | street | dark | satellite
  const [tileMode, setTileMode] = useState("aviation");
  const [layersPopoverOpen, setLayersPopoverOpen] = useState(false);
  const [showFirs, setShowFirs] = useState(() => {
    try {
      const saved = localStorage.getItem("aeroops_fp_show_fir_borders");
      return saved === null ? true : saved === "true";
    } catch {
      return true;
    }
  });
  const [showAirways, setShowAirways] = useState(false);
  const [showJeppPoints, setShowJeppPoints] = useState(false);
  const [showWaypoints, setShowWaypoints] = useState(true);
  const [showReturnRoute, setShowReturnRoute] = useState(true);
  const [showAlternateRoute, setShowAlternateRoute] = useState(true);
  const [showRegionalAirports, setShowRegionalAirports] = useState(true);
  const [showOpenAipOverlay, setShowOpenAipOverlay] = useState(true);

  useEffect(() => {
    try {
      localStorage.setItem("aeroops_fp_show_fir_borders", String(showFirs));
    } catch {}
  }, [showFirs]);

  // Live telemetry HUD (Top-left DMS cursor readout + Top-right scale bar + Tile error fallback)
  const [cursorCoords, setCursorCoords] = useState({
    lat: Number(ofp?.dep?.lat) || 32.8941,
    lon: Number(ofp?.dep?.lon) || 13.276,
    source: "center",
  });
  const [scaleUnit, setScaleUnit] = useState("mi"); // mi | NM | km
  const [scaleBar, setScaleBar] = useState({ label: "100 mi", widthPx: 92 });
  const [tileStatus, setTileStatus] = useState("ok"); // ok | offline
  const [tileRetryTick, setTileRetryTick] = useState(0);

  // GeoJSON / KML custom imported dataset override
  const [importedDataset, setImportedDataset] = useState(null);

  // Search & Auto-Best-Route state
  const [fixQuery, setFixQuery] = useState("");
  const [focusedFix, setFocusedFix] = useState(null);
  const [searchStripOpen, setSearchStripOpen] = useState(false);
  const [autoRoutesPanelOpen, setAutoRoutesPanelOpen] = useState(false);
  const [autoRouteResults, setAutoRouteResults] = useState([]);

  // Live Aeronautical Data (OurAirports VOR/DME/NDB + VATSIM ICAO FIR GeoJSON + optional OpenAIP)
  const [liveNavData, setLiveNavData] = useState({
    navaids: [],
    firs: [],
    updatedAt: null,
    totalGlobalNavaids: 0,
    openAipConfigured: false,
    loading: false,
  });
  const [remoteFixHits, setRemoteFixHits] = useState([]);
  const [viewBoundsBox, setViewBoundsBox] = useState(null);

  const isJeppMode = tileMode === "jeppesen_hi" || tileMode === "jeppesen_lo";
  const isAviationMode = tileMode === "aviation";

  // Unified structured route dataset (GeoJSON/KML import -> explicit prop -> live OFP -> structured mock sample)
  const activeDataset = useMemo(() => {
    if (importedDataset) return importedDataset;
    return buildMapRoutesFromOfp({
      ofp,
      returnSector,
      routesData,
      waypointsData,
    });
  }, [importedDataset, ofp, returnSector, routesData, waypointsData]);

  const primaryRoute = useMemo(
    () =>
      activeDataset.routes.find((r) => r.type === "primary") ||
      activeDataset.routes[0] ||
      null,
    [activeDataset]
  );

  // Merged Real Jeppesen Fixes (Static ATS Compulsory + Live OurAirports Navaids)
  const mergedFixes = useMemo(
    () => mergeJeppesenNavaids(KNOWN_AIRWAYS_FIXES, liveNavData.navaids),
    [liveNavData.navaids]
  );

  const fixLookup = useMemo(() => {
    const map = {};
    mergedFixes.forEach((f) => {
      if (f?.ident && !map[f.ident]) map[f.ident] = f;
    });
    return map;
  }, [mergedFixes]);

  const loadLiveNavForBox = async (box, forceRefresh = false) => {
    if (!box) return;
    setLiveNavData((prev) => ({ ...prev, loading: true }));
    try {
      const level =
        tileMode === "jeppesen_hi" ? "HI" : tileMode === "jeppesen_lo" ? "LO" : "ALL";
      const data = await fetchLiveJeppesenNavData({
        ...box,
        level,
        limit: 300,
        refresh: forceRefresh,
      });
      setLiveNavData({
        navaids: Array.isArray(data.navaids) ? data.navaids : [],
        firs: Array.isArray(data.firs) ? data.firs : [],
        updatedAt: data.updatedAt || new Date().toISOString(),
        totalGlobalNavaids: data.totalGlobalNavaids || 0,
        openAipConfigured: Boolean(data.openAipConfigured),
        loading: false,
      });
      onLiveNavaidsLoaded?.(Array.isArray(data.navaids) ? data.navaids : []);
    } catch {
      setLiveNavData((prev) => ({ ...prev, loading: false }));
    }
  };

  useEffect(() => {
    const firstWp = primaryRoute?.waypoints?.[0];
    const lastWp = primaryRoute?.waypoints?.[primaryRoute.waypoints.length - 1];
    const depLat = Number(ofp?.dep?.lat ?? firstWp?.lat) || 32.89;
    const depLon = Number(ofp?.dep?.lon ?? firstWp?.lon) || 13.27;
    const arrLat = Number(ofp?.dest?.lat ?? lastWp?.lat) || 28.21;
    const arrLon = Number(ofp?.dest?.lon ?? lastWp?.lon) || 10.65;

    const targetBox = viewBoundsBox || {
      minLat: Math.min(depLat, arrLat) - 8,
      maxLat: Math.max(depLat, arrLat) + 8,
      minLon: Math.min(depLon, arrLon) - 10,
      maxLon: Math.max(depLon, arrLon) + 10,
    };
    loadLiveNavForBox(targetBox, false);
  }, [ofp?.dep?.icao, ofp?.dest?.icao, tileMode, viewBoundsBox]);

  useEffect(() => {
    const q = fixQuery.trim().toUpperCase();
    if (q.length < 2) {
      setRemoteFixHits([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const res = await searchLiveJeppesenNavData(q);
        if (!cancelled) setRemoteFixHits(res.navaids || []);
      } catch {}
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [fixQuery]);

  const fixSearchResults = useMemo(() => {
    const q = fixQuery.trim().toUpperCase();
    if (!q) return [];

    const combinedPool = mergeJeppesenNavaids(mergedFixes, remoteFixHits);
    const fixHits = combinedPool
      .filter(
        (f) =>
          f.ident.includes(q) ||
          (f.name || "").toUpperCase().includes(q) ||
          (f.defaultAirway || "").includes(q) ||
          (f.associatedAirport || "").includes(q)
      )
      .slice(0, 8)
      .map((f) => ({
        ...f,
        kind: "FIX",
        sub: `${f.type}${f.freq ? ` · ${f.freq}` : ""}${f.country ? ` · ${f.country}` : ""} · ${
          f.defaultAirway || "RNAV"
        }`,
      }));

    const apHits = (Array.isArray(AIRPORTS) ? AIRPORTS : [])
      .filter(
        (a) =>
          Number.isFinite(Number(a.lat)) &&
          Number.isFinite(Number(a.lon)) &&
          ((a.icao || "").toUpperCase().includes(q) ||
            (a.iata || "").toUpperCase().includes(q) ||
            (a.name || "").toUpperCase().includes(q))
      )
      .slice(0, 5)
      .map((a) => ({
        ident: a.icao,
        type: "AIRPORT",
        freq: a.iata && a.iata !== "—" ? a.iata : "",
        lat: Number(a.lat),
        lon: Number(a.lon),
        name: a.name || a.icao,
        defaultAirway: "DCT",
        kind: "AIRPORT",
        sub: a.name || a.icao,
      }));

    return [...fixHits, ...apHits].slice(0, 12);
  }, [fixQuery, mergedFixes, remoteFixHits]);

  const fixAirwaysMap = useMemo(() => {
    const map = {};
    JEPPESEN_AIRWAYS.forEach((aw) => {
      aw.points.forEach((pt) => {
        if (!map[pt]) map[pt] = [];
        if (!map[pt].includes(aw.id)) map[pt].push(aw.id);
      });
    });
    return map;
  }, []);

  const isLeafletMapReady = (map) =>
    Boolean(
      map &&
        map === mapInstRef.current &&
        map._loaded &&
        map._size &&
        map._container &&
        map._container.isConnected &&
        map._container.offsetWidth > 0 &&
        map._container.offsetHeight > 0 &&
        map._mapPane &&
        map._panes &&
        map._panes.mapPane === map._mapPane &&
        map._mapPane._leaflet_pos
    );

  // Recomputes non-overlapping screen-space labels on zoom/pan/data update
  const recomputeNonOverlappingLabels = useRef(() => {});
  recomputeNonOverlappingLabels.current = () => {
    const map = mapInstRef.current;
    const labelGroup = labelLayerRef.current;
    if (!labelGroup || !isLeafletMapReady(map)) {
      return;
    }
    try {
      labelGroup.clearLayers();
      const size = map.getSize();
      if (!size || size.x < 40 || size.y < 40) return;

      // Seed occupied rectangles with marker icon hitboxes so labels never cover diamond/airport symbols
      const occupied = reservedBoxesRef.current
        .map((pt) => {
          const p = map.latLngToContainerPoint([pt.lat, pt.lon]);
          const r = pt.radius || 9;
          return { x1: p.x - r, y1: p.y - r, x2: p.x + r, y2: p.y + r };
        });

      const overlaps = (rect, pad = 4) => {
        for (let i = 0; i < occupied.length; i++) {
          const b = occupied[i];
          if (
            rect.x1 - pad < b.x2 &&
            rect.x2 + pad > b.x1 &&
            rect.y1 - pad < b.y2 &&
            rect.y2 + pad > b.y1
          ) {
            return true;
          }
        }
        return false;
      };

      const overlapArea = (rect) => {
        let area = 0;
        for (let i = 0; i < occupied.length; i++) {
          const b = occupied[i];
          const ix = Math.max(0, Math.min(rect.x2, b.x2) - Math.max(rect.x1, b.x1));
          const iy = Math.max(0, Math.min(rect.y2, b.y2) - Math.max(rect.y1, b.y1));
          area += ix * iy;
        }
        return area;
      };

      const sorted = [...pendingLabelsRef.current].sort((a, b) => (b.priority || 0) - (a.priority || 0));

      sorted.forEach((item) => {
        const pt = map.latLngToContainerPoint([item.lat, item.lon]);
        if (pt.x < -30 || pt.y < -30 || pt.x > size.x + 30 || pt.y > size.y + 30) return;

        const w = item.width || 68;
        const h = item.height || 18;

        // Candidate placements relative to point center (dx, dy = top-left corner of label relative to pt)
        const candidates = item.preferredPlacements || [
          { dx: 12, dy: -h / 2 }, // right
          { dx: -w / 2, dy: 13 }, // bottom
          { dx: -w / 2, dy: -h - 13 }, // top
          { dx: -w - 12, dy: -h / 2 }, // left
          { dx: 10, dy: 10 }, // bottom-right
          { dx: 10, dy: -h - 10 }, // top-right
          { dx: -w - 10, dy: 10 }, // bottom-left
          { dx: -w - 10, dy: -h - 10 }, // top-left
        ];

        let chosen = null;
        let bestScore = Infinity;

        for (let i = 0; i < candidates.length; i++) {
          const c = candidates[i];
          const rect = {
            x1: pt.x + c.dx,
            y1: pt.y + c.dy,
            x2: pt.x + c.dx + w,
            y2: pt.y + c.dy + h,
          };
          const outOfBounds =
            rect.x1 < 6 || rect.y1 < 34 || rect.x2 > size.x - 46 || rect.y2 > size.y - 8;

          if (!outOfBounds && !overlaps(rect, 4)) {
            chosen = { ...c, rect };
            break;
          }
          // Fallback metric for high-priority route nodes only
          const area = overlapArea(rect) + (outOfBounds ? 4000 : 0) + i * 25;
          if (area < bestScore) {
            bestScore = area;
            chosen = { ...c, rect };
          }
        }

        // Skip low-priority regional/background labels if they collide, keeping map crisp
        if (!chosen) return;
        if ((item.priority || 0) < 70 && overlaps(chosen.rect, 3)) return;
        if (
          (item.priority || 0) < 70 &&
          (chosen.rect.x1 < 4 || chosen.rect.y1 < 32 || chosen.rect.x2 > size.x - 44 || chosen.rect.y2 > size.y - 6)
        ) {
          return;
        }

        occupied.push(chosen.rect);

        const divIcon = L.divIcon({
          className: "fp-smart-label",
          html: item.html,
          iconSize: [w, h],
          iconAnchor: [-chosen.dx, -chosen.dy],
        });

        const m = L.marker([item.lat, item.lon], {
          icon: divIcon,
          interactive: Boolean(item.popupNode || item.tooltipHtml),
          zIndexOffset: (item.priority || 0) * 5,
        }).addTo(labelGroup);

        if (item.tooltipHtml) {
          m.bindTooltip(item.tooltipHtml, {
            direction: "top",
            offset: [0, -6],
            opacity: 0.96,
          });
        }
        if (item.popupNode) {
          m.bindPopup(item.popupNode);
        }
      });
    } catch {}
  };

  // Dynamic Scale Bar calculator matching current zoom, latitude, and chosen unit
  const updateScaleBar = useRef(() => {});
  updateScaleBar.current = () => {
    const map = mapInstRef.current;
    if (!isLeafletMapReady(map)) {
      return;
    }
    try {
      const center = map.getCenter();
      const zoom = map.getZoom();
      const metersPerPx =
        (40075016.686 * Math.cos((center.lat * Math.PI) / 180)) / Math.pow(2, zoom + 8);
      if (!Number.isFinite(metersPerPx) || metersPerPx <= 0) return;

      const unitMeters =
        scaleUnit === "NM" ? 1852 : scaleUnit === "km" ? 1000 : 1609.344;
      const maxPx = 115;
      const maxUnitDist = (metersPerPx * maxPx) / unitMeters;
      const niceSteps = [1, 2, 5, 10, 20, 25, 50, 100, 150, 200, 250, 500, 1000, 2000];
      let step = niceSteps[0];
      for (const s of niceSteps) {
        if (s <= maxUnitDist) step = s;
      }
      const widthPx = Math.max(38, Math.min(120, Math.round((step * unitMeters) / metersPerPx)));
      setScaleBar({ label: `${step} ${scaleUnit}`, widthPx });
    } catch {}
  };

  useEffect(() => {
    updateScaleBar.current();
  }, [scaleUnit]);

  const handleRunAutoBestRoute = async () => {
    if (!ofp) return;
    const realRoutes = await fetchRealAutoRoutes({
      from: ofp.dep?.icao,
      to: ofp.dest?.icao,
      depLat: ofp.dep?.lat,
      depLon: ofp.dep?.lon,
      arrLat: ofp.dest?.lat,
      arrLon: ofp.dest?.lon,
    });
    const candidates = generateCandidateRoutesForSector({
      depInfo: ofp.dep,
      arrInfo: ofp.dest,
      activeFl: ofp.cruiseFl,
      perf: ofp.perfProfile,
      routeWeather,
      companyRoutes,
      targetType: "dest",
      liveNavaids: liveNavData.navaids,
      liveAutoRoutes: realRoutes,
    });
    setAutoRouteResults(candidates);
    setAutoRoutesPanelOpen(true);
    const best = candidates.find((c) => c.isBestRoute) || candidates[0];
    if (best && onSelectRouteCandidate) {
      onSelectRouteCandidate(best);
      showToast(
        lbl(
          `تم تفعيل أفضل مسار تلقائي (${best.distNm} NM · ${best.fuelKg} ${ofp.weightUnit}): ${best.atcRoute}`,
          `Auto Best Route activated (${best.distNm} NM · ${best.fuelKg} ${ofp.weightUnit}): ${best.atcRoute}`
        ),
        "success"
      );
    } else if (onFindBestRoute) {
      onFindBestRoute(liveNavData.navaids);
    }
  };

  // 1) Initialize persistent Leaflet Map instance once (zoomControl: false for clean floating controls)
  useEffect(() => {
    if (!mapElRef.current || mapInstRef.current) return;

    const firstWp = primaryRoute?.waypoints?.[0];
    const lastWp = primaryRoute?.waypoints?.[primaryRoute.waypoints.length - 1];
    const depLat = Number(ofp?.dep?.lat ?? firstWp?.lat) || 32.8941;
    const depLon = Number(ofp?.dep?.lon ?? firstWp?.lon) || 13.276;
    const arrLat = Number(ofp?.dest?.lat ?? lastWp?.lat) || 28.214;
    const arrLon = Number(ofp?.dest?.lon ?? lastWp?.lon) || 10.655;

    const map = L.map(mapElRef.current, {
      center: [(depLat + arrLat) / 2, (depLon + arrLon) / 2],
      zoom: 6,
      minZoom: 2,
      maxZoom: 16,
      attributionControl: false,
      zoomControl: false,
    });

    // Dedicated lower pane for offline vector coastlines when tiles fail or aviation underlay is used
    if (!map.getPane("offlineVectorPane")) {
      const p = map.createPane("offlineVectorPane");
      p.style.zIndex = "150";
      p.style.pointerEvents = "none";
    }

    const offlineBaseGroup = L.layerGroup().addTo(map);
    const overlayGroup = L.layerGroup().addTo(map);
    const labelGroup = L.layerGroup().addTo(map);

    mapInstRef.current = map;
    offlineBaseLayerRef.current = offlineBaseGroup;
    overlayLayerRef.current = overlayGroup;
    labelLayerRef.current = labelGroup;

    map.on("mousemove", (e) => {
      if (e?.latlng) {
        setCursorCoords({
          lat: e.latlng.lat,
          lon: e.latlng.lng,
          source: "cursor",
        });
      }
    });

    map.on("zoomend", () => {
      if (!isLeafletMapReady(map)) return;
      try {
        recomputeNonOverlappingLabels.current();
        updateScaleBar.current();
      } catch {}
    });

    let panTimer = null;
    map.on("moveend", () => {
      if (!isLeafletMapReady(map)) return;
      try {
        recomputeNonOverlappingLabels.current();
        updateScaleBar.current();
        const c = map.getCenter();
        setCursorCoords((prev) =>
          prev.source === "cursor" ? prev : { lat: c.lat, lon: c.lng, source: "center" }
        );
        if (panTimer) clearTimeout(panTimer);
        panTimer = setTimeout(() => {
          if (!isLeafletMapReady(map)) return;
          try {
            const b = map.getBounds();
            setViewBoundsBox({
              minLat: b.getSouth() - 2,
              maxLat: b.getNorth() + 2,
              minLon: b.getWest() - 3,
              maxLon: b.getEast() + 3,
            });
          } catch {}
        }, 420);
      } catch {}
    });

    let observer = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(() => {
        if (
          !map ||
          map !== mapInstRef.current ||
          !map._container ||
          !map._container.isConnected ||
          map._container.offsetWidth === 0 ||
          map._container.offsetHeight === 0 ||
          !map._mapPane
        ) {
          return;
        }
        try {
          map.invalidateSize();
          if (isLeafletMapReady(map)) {
            recomputeNonOverlappingLabels.current();
            updateScaleBar.current();
          }
        } catch {}
      });
      observer.observe(mapElRef.current);
    }

    updateScaleBar.current();

    return () => {
      if (panTimer) clearTimeout(panTimer);
      if (observer) observer.disconnect();
      mapInstRef.current = null;
      tileLayerRef.current = null;
      openAipLayerRef.current = null;
      offlineBaseLayerRef.current = null;
      overlayLayerRef.current = null;
      labelLayerRef.current = null;
      try {
        map.off();
        map.remove();
      } catch {}
    };
  }, []);

  // 2) Switch Base Tile Layer via Same-Origin Keyless Proxy (Zero API key required + Multi-provider fallback)
  useEffect(() => {
    const map = mapInstRef.current;
    if (!map || map !== mapInstRef.current || !map._mapPane) return;

    try {
      if (tileLayerRef.current) {
        map.removeLayer(tileLayerRef.current);
        tileLayerRef.current = null;
      }

      tileErrorCountRef.current = 0;
      tileLoadedOnceRef.current = false;
      setTileStatus("ok");

      const safeMode = ["aviation", "jeppesen_hi", "jeppesen_lo", "dark", "street", "satellite"].includes(tileMode)
        ? tileMode
        : "aviation";

      const layer = L.tileLayer(`/api/map-tiles/${safeMode}/{z}/{x}/{y}.png?v=2`, {
        maxZoom: 18,
        opacity: isJeppMode ? 0.88 : isAviationMode ? 0.96 : 1,
      });

      layer.on("tileload", () => {
        tileLoadedOnceRef.current = true;
        tileErrorCountRef.current = 0;
        setTileStatus("ok");
      });

      layer.on("tileerror", () => {
        tileErrorCountRef.current += 1;
        if (!tileLoadedOnceRef.current && tileErrorCountRef.current >= 4) {
          setTileStatus("offline");
        } else if (tileErrorCountRef.current >= 8) {
          setTileStatus("offline");
        }
      });

      layer.addTo(map);
      layer.bringToBack();
      tileLayerRef.current = layer;
    } catch {}
  }, [tileMode, isJeppMode, isAviationMode, tileRetryTick]);

  // 2a) Optional OpenAIP Aeronautical Chart Tile Overlay when OPENAIP_API_KEY is configured on server
  useEffect(() => {
    const map = mapInstRef.current;
    if (!map || map !== mapInstRef.current || !map._mapPane) return;
    try {
      if (openAipLayerRef.current) {
        map.removeLayer(openAipLayerRef.current);
        openAipLayerRef.current = null;
      }
      if (liveNavData.openAipConfigured && showOpenAipOverlay) {
        const oaipLayer = L.tileLayer("/api/openaip-tiles/{z}/{x}/{y}.png", {
          maxZoom: 16,
          opacity: 0.72,
          zIndex: 250,
        });
        oaipLayer.addTo(map);
        openAipLayerRef.current = oaipLayer;
      }
    } catch {}
  }, [liveNavData.openAipConfigured, showOpenAipOverlay]);

  // 2b) Render Offline Vector Coastlines & Graticule when tile servers fail (or clean background under aviation chart)
  useEffect(() => {
    const baseGroup = offlineBaseLayerRef.current;
    if (!baseGroup) return;
    baseGroup.clearLayers();

    if (tileStatus === "offline") {
      // Regional coastline polygons over pale ocean backdrop
      REGIONAL_LAND_POLYGONS.forEach((ring) => {
        const latLngs = ring.map(([lon, lat]) => [lat, lon]);
        L.polygon(latLngs, {
          pane: "offlineVectorPane",
          color: "#94a3b8",
          weight: 1,
          fillColor: tileMode === "dark" ? "#1e293b" : "#eef2f8",
          fillOpacity: 0.96,
          interactive: false,
        }).addTo(baseGroup);
      });
    }

    // Subtle 5° aviation graticule in Offline, Aviation, or Jeppesen modes
    if (tileStatus === "offline" || isJeppMode) {
      for (let lat = -30; lat <= 70; lat += 5) {
        L.polyline(
          [
            [lat, -30],
            [lat, 75],
          ],
          {
            pane: "offlineVectorPane",
            color: "#94a3b8",
            weight: 0.55,
            dashArray: "2 4",
            opacity: tileStatus === "offline" ? 0.45 : 0.35,
            interactive: false,
          }
        ).addTo(baseGroup);
      }
      for (let lon = -30; lon <= 75; lon += 5) {
        L.polyline(
          [
            [-30, lon],
            [70, lon],
          ],
          {
            pane: "offlineVectorPane",
            color: "#94a3b8",
            weight: 0.55,
            dashArray: "2 4",
            opacity: tileStatus === "offline" ? 0.45 : 0.35,
            interactive: false,
          }
        ).addTo(baseGroup);
      }
    }
  }, [tileStatus, tileMode, isJeppMode]);

  // 3) Render Routes, Waypoints, Airports, FIRs, Airways, Hover Tooltips, Popups & Smart Labels
  useEffect(() => {
    const map = mapInstRef.current;
    const group = overlayLayerRef.current;
    if (!map || !group) return;

    group.clearLayers();
    pendingLabelsRef.current = [];
    reservedBoxesRef.current = [];

    const firstWp = primaryRoute?.waypoints?.[0];
    const lastWp = primaryRoute?.waypoints?.[primaryRoute.waypoints.length - 1];
    const depLat = Number(ofp?.dep?.lat ?? firstWp?.lat) || 32.8941;
    const depLon = Number(ofp?.dep?.lon ?? firstWp?.lon) || 13.276;
    const arrLat = Number(ofp?.dest?.lat ?? lastWp?.lat) || 28.214;
    const arrLon = Number(ofp?.dest?.lon ?? lastWp?.lon) || 10.655;

    const minLat = viewBoundsBox?.minLat ?? Math.min(depLat, arrLat) - 10;
    const maxLat = viewBoundsBox?.maxLat ?? Math.max(depLat, arrLat) + 10;
    const minLon = viewBoundsBox?.minLon ?? Math.min(depLon, arrLon) - 12;
    const maxLon = viewBoundsBox?.maxLon ?? Math.max(depLon, arrLon) + 12;

    // Helper: Build rich point popup node (with optional + Add to Route)
    const buildPointPopupNode = (pt, extra = {}) => {
      const div = document.createElement("div");
      div.style.cssText = "font:11px/1.45 ui-monospace,SFMono-Regular,Menlo,monospace;min-width:210px;";
      const dmsStr = `${formatCoordDmsPrecise(pt.lat, true)} ${formatCoordDmsPrecise(pt.lon, false)}`;
      const decStr = `${Number(pt.lat).toFixed(4)}°, ${Number(pt.lon).toFixed(4)}°`;
      const awList =
        extra.airway ||
        (fixAirwaysMap[pt.ident] || [pt.defaultAirway].filter(Boolean)).join(", ");

      div.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;">
          <b style="font-size:12.5px;color:#0f172a;">${pt.ident || pt.name}</b>
          <span style="font-size:9px;background:#e0f2fe;color:#0369a1;padding:1px 6px;border-radius:3px;font-weight:700;">
            ${String(extra.badge || pt.role || pt.kind || "WPT").toUpperCase()}
          </span>
        </div>
        ${pt.name && pt.name !== pt.ident ? `<div style="font-size:10.5px;font-weight:700;color:#1e293b;margin-bottom:3px;">${pt.name}</div>` : ""}
        <div style="font-size:9.5px;color:#334155;"><b>DMS:</b> ${dmsStr}</div>
        <div style="font-size:9px;color:#64748b;margin-bottom:3px;"><b>DEC:</b> ${decStr}</div>
        ${pt.altFt != null || pt.elevFt != null || (pt.fl && pt.fl !== "—") ? `<div style="font-size:9.5px;color:#0f172a;"><b>ALT/FL:</b> ${pt.fl && pt.fl !== "GND" && pt.fl !== "ARR" && pt.fl !== "DEP" ? `FL${pt.fl}` : ""}${pt.altFt != null || pt.elevFt != null ? ` (${Number(pt.altFt ?? pt.elevFt).toLocaleString()} ft)` : ""}</div>` : ""}
        ${extra.distText ? `<div style="font-size:9.5px;color:#1d4ed8;font-weight:700;"><b>DIST:</b> ${extra.distText}</div>` : ""}
        ${awList ? `<div style="font-size:9.5px;color:#0f766e;"><b>AWY:</b> ${awList}</div>` : ""}
        ${extra.metarText ? `<div style="font-size:9px;color:#475569;margin-top:3px;border-top:1px solid #e2e8f0;padding-top:3px;">${extra.metarText}</div>` : ""}
      `;

      if (addFixCbRef.current && extra.allowAddToRoute) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.textContent = lbl("+ أضف النقطة للمسار", "+ Add Fix to Route");
        btn.style.cssText =
          "margin-top:6px;width:100%;padding:4px 8px;background:#16325c;color:#fff;border:none;border-radius:4px;font:700 10px sans-serif;cursor:pointer;";
        btn.onclick = () => {
          addFixCbRef.current({
            ident: pt.ident,
            name: pt.name,
            lat: Number(pt.lat),
            lon: Number(pt.lon),
            type: pt.type || pt.kind || "FIX",
            defaultAirway: pt.defaultAirway || pt.airway || "DCT",
          });
        };
        div.appendChild(btn);
      }
      return div;
    };

    const buildPointTooltip = (pt, extra = {}) => {
      const dmsStr = `${formatCoordDmsPrecise(pt.lat, true)} ${formatCoordDmsPrecise(pt.lon, false)}`;
      return `<div style="font:10px/1.35 monospace;">
        <b>${pt.ident}</b>${pt.name && pt.name !== pt.ident ? ` · ${pt.name}` : ""}<br/>
        <span>${dmsStr}</span>
        ${extra.distText ? `<br/><b style="color:#1d4ed8;">${extra.distText}</b>` : ""}
      </div>`;
    };

    // 1. ICAO FIR Borders
    if (showFirs) {
      const crossedLookup = {};
      (ofp?.relevantFirs || []).forEach((rf) => {
        crossedLookup[rf.code] = rf;
      });

      const firSource =
        Array.isArray(liveNavData.firs) && liveNavData.firs.length > 0
          ? liveNavData.firs.map((lf) => {
              const ofpMatch = crossedLookup[lf.code];
              return {
                code: lf.code,
                name: ofpMatch?.name || lf.name,
                acc: ofpMatch?.acc || lf.name,
                freq: ofpMatch?.freq || (lf.oceanic ? "HF/CPDLC" : "ACC VHF"),
                limits: ofpMatch?.limits || "GND - UNL",
                center: lf.center,
                polygons: lf.polygons,
                isCrossed: Boolean(ofpMatch?.isCrossed),
                crossing: ofpMatch?.crossing || null,
                color: ofpMatch?.color || "#475569",
              };
            })
          : Array.isArray(ofp?.relevantFirs) && ofp.relevantFirs.length > 0
          ? ofp.relevantFirs.map((rf) => ({
              ...rf,
              polygons: Array.isArray(rf.polygon) ? [rf.polygon] : [],
            }))
          : (FIR_REGIONS_DB || []).map((rf) => ({
              ...rf,
              isCrossed: false,
              crossing: null,
              polygons: Array.isArray(rf.polygon) ? [rf.polygon] : [],
            }));

      const isDarkMap = tileMode === "dark" || tileMode === "satellite";

      firSource.forEach((fir) => {
        if (!Array.isArray(fir.polygons) || fir.polygons.length === 0) return;
        const active = Boolean(fir.isCrossed);
        const strokeColor = isDarkMap
          ? active
            ? "#38bdf8"
            : "#94a3b8"
          : active
          ? "#0f766e"
          : "#475569";

        const poly = L.polygon(fir.polygons, {
          color: strokeColor,
          weight: active ? 2.0 : 1.25,
          dashArray: active ? "7 4" : "6 5",
          opacity: active ? 0.9 : 0.62,
          fillColor: strokeColor,
          fillOpacity: active ? 0.04 : 0.012,
        }).addTo(group);

        const cInfo = fir.crossing;
        poly.bindPopup(
          `<div style="font:11px/1.4 monospace;">
            <b>${fir.code} — ${fir.name}</b><br/>
            <span>${fir.acc} · ${fir.freq}</span><br/>
            <span>Limits: ${fir.limits}</span>
            ${
              cInfo
                ? `<hr style="margin:4px 0;border-color:#cbd5e1;"/><b>IN ROUTE:</b> ${cInfo.entryEetStr} → ${cInfo.exitEetStr} (${cInfo.durationStr})`
                : ""
            }
          </div>`
        );

        // Subtle FIR ICAO label at region center
        const cLat = Number(fir.center?.[0]);
        const cLon = Number(fir.center?.[1]);
        if (Number.isFinite(cLat) && Number.isFinite(cLon)) {
          const shortName = String(fir.name || "")
            .replace(/\s*FIR\s*$/i, "")
            .trim()
            .slice(0, 14);
          const lblText = shortName && shortName !== fir.code ? `${fir.code} · ${shortName}` : fir.code;
          const lblColor = isDarkMap
            ? active
              ? "#7dd3fc"
              : "rgba(203,213,225,0.78)"
            : active
            ? "#0f766e"
            : "rgba(51,65,85,0.78)";
          const lblBg = isDarkMap
            ? "rgba(15,23,42,0.52)"
            : "rgba(255,255,255,0.68)";
          const lblBorder = isDarkMap
            ? active
              ? "rgba(56,189,248,0.45)"
              : "rgba(148,163,184,0.32)"
            : active
            ? "rgba(15,118,110,0.45)"
            : "rgba(71,85,105,0.30)";

          L.marker([cLat, cLon], {
            interactive: false,
            icon: L.divIcon({
              className: "fp-fir-label",
              html: `<div style="display:inline-block;padding:1px 4px;border-radius:3px;border:1px solid ${lblBorder};background:${lblBg};color:${lblColor};font:700 ${active ? 9.5 : 8.5}px/1.2 monospace;letter-spacing:0.04em;white-space:nowrap;transform:translate(-50%,-50%);">${lblText}</div>`,
              iconSize: [0, 0],
              iconAnchor: [0, 0],
            }),
          }).addTo(group);
        }
      });
    }

    // 2. ATS Airways Overlay (optional via Layers menu)
    if (showAirways) {
      JEPPESEN_AIRWAYS.forEach((aw) => {
        if (tileMode === "jeppesen_hi" && aw.level === "LO") return;
        if (tileMode === "jeppesen_lo" && aw.level === "HI") return;
        const awCoords = aw.points.map((id) => fixLookup[id]).filter(Boolean);
        if (awCoords.length < 2) return;

        const touchesRegion = awCoords.some(
          (pt) =>
            pt.lat >= minLat - 6 &&
            pt.lat <= maxLat + 6 &&
            pt.lon >= minLon - 8 &&
            pt.lon <= maxLon + 8
        );
        if (!touchesRegion) return;

        const awColor =
          aw.level === "LO"
            ? "#15803d"
            : tileMode === "dark" || tileMode === "satellite"
            ? "#38bdf8"
            : "#2563eb";

        const line = L.polyline(
          awCoords.map((p) => [p.lat, p.lon]),
          { color: awColor, weight: 1.2, opacity: 0.45 }
        ).addTo(group);

        line.bindPopup(
          `<div style="font:11px/1.4 monospace;">
            <b>AIRWAY ${aw.id}</b> (${aw.level})<br/>
            <span>MEA: FL${aw.meaFl}</span><br/>
            <span>Fixes: ${aw.points.join(" - ")}</span>
          </div>`
        );
      });
    }

    // 3. Optional Jeppesen VOR/NDB Points Overlay
    if (showJeppPoints) {
      const routeIdents = new Set(
        activeDataset.routes.flatMap((r) => (r.waypoints || []).map((w) => w.ident))
      );

      mergedFixes.forEach((f) => {
        if (f.lat < minLat || f.lat > maxLat || f.lon < minLon || f.lon > maxLon) return;
        if (routeIdents.has(f.ident)) return;
        const typeU = String(f.type || "").toUpperCase();
        const isVor = typeU.includes("VOR");
        const isNdb = typeU === "NDB";
        const symColor = isVor ? "#0369a1" : isNdb ? "#9d174d" : "#475569";

        const symHtml = isVor
          ? `<svg width="12" height="12" viewBox="0 0 16 16"><polygon points="8,1 14,4.5 14,11.5 8,15 2,11.5 2,4.5" fill="#fff" stroke="${symColor}" stroke-width="1.6"/><circle cx="8" cy="8" r="2" fill="${symColor}"/></svg>`
          : `<svg width="9" height="9" viewBox="0 0 12 12"><polygon points="6,1 11,10 1,10" fill="#fff" stroke="${symColor}" stroke-width="1.4"/></svg>`;

        const icon = L.divIcon({
          className: "fp-nav-dot",
          html: symHtml,
          iconSize: [12, 12],
          iconAnchor: [6, 6],
        });

        const popupNode = buildPointPopupNode(f, {
          badge: f.type,
          allowAddToRoute: true,
        });
        const tooltipHtml = buildPointTooltip(f);

        const m = L.marker([f.lat, f.lon], { icon }).addTo(group);
        m.bindTooltip(tooltipHtml, { direction: "top", offset: [0, -6] });
        m.bindPopup(popupNode);

        reservedBoxesRef.current.push({ lat: f.lat, lon: f.lon, radius: 6 });
        pendingLabelsRef.current.push({
          id: `nav-${f.ident}`,
          lat: f.lat,
          lon: f.lon,
          priority: isVor ? 28 : 16,
          width: 48,
          height: 14,
          html: `<div style="pointer-events:none;font:700 8.5px ui-monospace,monospace;color:${
            tileMode === "dark" || tileMode === "satellite" ? "#e2e8f0" : "#334155"
          };text-shadow:0 0 2px #fff,0 0 2px #fff;white-space:nowrap;">${f.ident}</div>`,
        });
      });
    }

    // 4. Route Polylines (Primary, Return, Alternate) with Hover Tooltips & Click Popups
    const labelPointRegistry = new Map();
    const registerPoint = (pt, priority, routeMeta = {}) => {
      if (!Number.isFinite(Number(pt.lat)) || !Number.isFinite(Number(pt.lon))) return;
      const key = `${String(pt.ident || pt.name).toUpperCase()}-${Number(pt.lat).toFixed(2)}-${Number(pt.lon).toFixed(2)}`;
      const existing = labelPointRegistry.get(key);
      if (!existing || priority > existing.priority) {
        labelPointRegistry.set(key, {
          ...pt,
          priority,
          routeMeta,
        });
      }
    };

    activeDataset.routes.forEach((route) => {
      if (route.type === "return" && !showReturnRoute) return;
      if (route.type === "alternate" && !showAlternateRoute) return;

      const wps = (route.waypoints || []).filter(
        (w) => Number.isFinite(Number(w.lat)) && Number.isFinite(Number(w.lon))
      );
      if (wps.length < 2) return;

      const latLngs =
        route.type === "return" && route.curved !== false
          ? buildReturnArcLatLngs(wps, -0.14)
          : wps.map((w) => [Number(w.lat), Number(w.lon)]);

      const totalDist = wps.reduce(
        (acc, w, idx) =>
          idx === 0 ? 0 : acc + haversineDistance(wps[idx - 1].lat, wps[idx - 1].lon, w.lat, w.lon).nm,
        0
      );
      const totalNm = Math.round(totalDist);
      const totalMi = Math.round(totalNm * 1.15078);
      const totalKm = Math.round(totalNm * 1.852);

      // Soft halo for primary route
      if (route.type === "primary") {
        L.polyline(latLngs, {
          color: "#60a5fa",
          weight: 6.5,
          opacity: 0.28,
          interactive: false,
        }).addTo(group);
      }

      const mainLine = L.polyline(latLngs, {
        color:
          route.color ||
          (route.type === "return"
            ? "#6366f1"
            : route.type === "alternate"
            ? "#475569"
            : "#1e3a8a"),
        weight: route.weight || (route.type === "primary" ? 3.2 : route.type === "return" ? 2.4 : 1.7),
        dashArray: route.dashArray || (route.type === "alternate" ? "4 5" : null),
        opacity: route.type === "alternate" ? 0.8 : 0.95,
      }).addTo(group);

      // Crisp inner highlight dash on Primary route matching reference chart
      if (route.type === "primary") {
        L.polyline(latLngs, {
          color: "#60a5fa",
          weight: 1.4,
          dashArray: "8 8",
          opacity: 0.85,
          interactive: false,
        }).addTo(group);
      }

      const routeTypeLabel =
        route.type === "return"
          ? lbl("مسار العودة", "Return Route")
          : route.type === "alternate"
          ? lbl("المسار البديل", "Alternate Track")
          : lbl("المسار الرئيسي", "Primary Route");

      mainLine.bindTooltip(
        `<div style="font:10.5px/1.35 monospace;">
          <b>${route.name || routeTypeLabel}</b><br/>
          <span>${totalNm} NM · ${totalMi} mi · ${totalKm} km (${wps.length} pts)</span>
        </div>`,
        { sticky: true, opacity: 0.96 }
      );

      mainLine.bindPopup(
        `<div style="font:11px/1.45 monospace;min-width:215px;">
          <div style="font-weight:800;color:#1e3a8a;margin-bottom:3px;">${route.name || routeTypeLabel}</div>
          <div><b>Type:</b> ${routeTypeLabel}</div>
          <div><b>Waypoints:</b> ${wps.map((w) => w.ident).join(" → ")}</div>
          <div><b>Total Distance:</b> ${totalNm} NM / ${totalMi} mi / ${totalKm} km</div>
        </div>`
      );

      // Register route waypoints & endpoints
      wps.forEach((w, idx) => {
        const isEndpoint = idx === 0 || idx === wps.length - 1 || w.kind === "airport";
        if (!isEndpoint && !showWaypoints) return;
        const pri =
          route.type === "primary"
            ? isEndpoint
              ? 100
              : 85
            : route.type === "return"
            ? isEndpoint
              ? 75
              : 65
            : 55;
        registerPoint(w, pri, {
          routeName: route.name,
          routeType: route.type,
          isEndpoint,
          totalRouteNm: totalNm,
        });
      });
    });

    // Register primary dataset airports
    (activeDataset.airports || []).forEach((ap) => {
      registerPoint(ap, 98, { isAirport: true, routeType: "primary" });
    });

    // Register subtle regional background airports (without clobbering active route points)
    if (showRegionalAirports) {
      const activePts = Array.from(labelPointRegistry.values());
      REGIONAL_REFERENCE_AIRPORTS.forEach((rap) => {
        const nearActive = activePts.some(
          (ap) =>
            ap.ident === rap.ident ||
            haversineDistance(ap.lat, ap.lon, rap.lat, rap.lon).km < 22
        );
        if (nearActive) return;
        if (rap.lat < minLat - 4 || rap.lat > maxLat + 4 || rap.lon < minLon - 4 || rap.lon > maxLon + 4) {
          return;
        }
        registerPoint(rap, 35, { isRegional: true });
      });
    }

    // 5. Render Waypoint & Airport Symbols + Enqueue Smart Non-Overlapping Labels
    const isDarkTiles = tileMode === "dark" || tileMode === "satellite";
    const textMain = isDarkTiles ? "#f8fafc" : "#1e293b";
    const textShadow = isDarkTiles
      ? "0 1px 2px rgba(0,0,0,0.9), 0 0 3px rgba(0,0,0,0.8)"
      : "0 0 3px rgba(255,255,255,0.95), 0 0 5px rgba(255,255,255,0.9)";

    Array.from(labelPointRegistry.values()).forEach((pt) => {
      const lat = Number(pt.lat);
      const lon = Number(pt.lon);
      const isAirport =
        pt.kind === "airport" ||
        pt.role === "DEP" ||
        pt.role === "DEST" ||
        pt.role === "ALTN" ||
        pt.routeMeta?.isAirport;
      const isRegional = Boolean(pt.routeMeta?.isRegional);

      const distText =
        pt.legDistNm > 0 || pt.cumulativeNm > 0
          ? `Leg ${pt.legDistNm || 0} NM · Total ${pt.cumulativeNm || 0} NM (${pt.cumulativeMi || Math.round((pt.cumulativeNm || 0) * 1.15078)} mi)`
          : pt.routeMeta?.totalRouteNm
          ? `Route Total: ${pt.routeMeta.totalRouteNm} NM`
          : "";

      const popupNode = buildPointPopupNode(pt, {
        badge: pt.role || (isAirport ? "AIRPORT" : "WAYPOINT"),
        distText,
        airway: pt.airway,
        metarText:
          pt.role === "DEP"
            ? depIntel?.metar?.rawOb
            : pt.role === "DEST"
            ? arrIntel?.metar?.rawOb
            : pt.eto
            ? `ETO: ${pt.eto}Z · Wind: ${pt.windStr || "—"} · GS: ${pt.gs || "—"} kt`
            : "",
        allowAddToRoute: !isAirport && !isRegional,
      });
      const tooltipHtml = buildPointTooltip(pt, { distText });

      if (isRegional) {
        // Clean understated marker + smart label for regional reference airports (DTTF, DTTZ, HLMS, HLGS, DAUZ)
        const regIcon = L.divIcon({
          className: "fp-reg-apt",
          html: `<div style="width:7px;height:7px;border-radius:50%;border:1.5px solid #475569;background:rgba(255,255,255,0.85);"></div>`,
          iconSize: [8, 8],
          iconAnchor: [4, 4],
        });
        const m = L.marker([lat, lon], { icon: regIcon }).addTo(group);
        m.bindTooltip(tooltipHtml, { direction: "top", offset: [0, -4] });
        m.bindPopup(popupNode);

        reservedBoxesRef.current.push({ lat, lon, radius: 5 });
        pendingLabelsRef.current.push({
          id: `reg-${pt.ident}`,
          lat,
          lon,
          priority: 35,
          width: 44,
          height: 14,
          html: `<div style="pointer-events:none;font:700 10px ui-sans-serif,system-ui,sans-serif;color:${
            isDarkTiles ? "#cbd5e1" : "#334155"
          };text-shadow:${textShadow};white-space:nowrap;">${pt.ident}</div>`,
        });
        return;
      }

      if (isAirport) {
        // Aviation Airport Diamond Marker (Amber/Gold outer + Navy core matching Capture.JPG)
        const aptSvg = `<svg width="16" height="16" viewBox="0 0 18 18" style="display:block;filter:drop-shadow(0 1px 2px rgba(0,0,0,0.35));">
          <polygon points="9,1 17,9 9,17 1,9" fill="#d97706" stroke="#ffffff" stroke-width="1.4"/>
          <polygon points="9,4.5 13.5,9 9,13.5 4.5,9" fill="#1e293b"/>
        </svg>`;
        const aptIcon = L.divIcon({
          className: "fp-apt-diamond",
          html: aptSvg,
          iconSize: [16, 16],
          iconAnchor: [8, 8],
        });
        const m = L.marker([lat, lon], { icon: aptIcon, zIndexOffset: 500 }).addTo(group);
        m.bindTooltip(tooltipHtml, { direction: "top", offset: [0, -8] });
        m.bindPopup(popupNode);

        reservedBoxesRef.current.push({ lat, lon, radius: 11 });

        const displaySub = pt.name && pt.name !== pt.ident ? pt.name : "";
        const labelW = Math.min(165, Math.max(54, Math.max(pt.ident.length * 8, displaySub.length * 6.5) + 12));
        const labelH = displaySub ? 28 : 16;

        pendingLabelsRef.current.push({
          id: `apt-${pt.ident}`,
          lat,
          lon,
          priority: pt.priority || 100,
          width: labelW,
          height: labelH,
          popupNode,
          tooltipHtml,
          preferredPlacements: [
            { dx: 12, dy: -labelH / 2 },
            { dx: -labelW / 2, dy: 12 },
            { dx: -labelW / 2, dy: -labelH - 12 },
            { dx: -labelW - 12, dy: -labelH / 2 },
            { dx: 11, dy: 10 },
            { dx: -labelW - 11, dy: 10 },
          ],
          html: `<div style="cursor:pointer;display:inline-flex;flex-direction:column;line-height:1.15;padding:1.5px 4px;border-radius:3px;background:${
            isDarkTiles ? "rgba(15,23,42,0.78)" : "rgba(255,255,255,0.82)"
          };border:1px solid ${isDarkTiles ? "rgba(148,163,184,0.35)" : "rgba(148,163,184,0.45)"};box-shadow:0 1px 2px rgba(0,0,0,0.08);">
            <span style="font:800 10.5px ui-sans-serif,system-ui,sans-serif;color:${textMain};white-space:nowrap;">${pt.ident}</span>
            ${
              displaySub
                ? `<span style="font:700 8.5px ui-sans-serif,system-ui,sans-serif;color:${
                    isDarkTiles ? "#93c5fd" : "#334155"
                  };white-space:nowrap;">${displaySub}</span>`
                : ""
            }
          </div>`,
        });
      } else {
        // Aviation Waypoint Nav Fix Marker (Blue rotated-square compass symbol matching WAFA/DERJE/FUNGI/IZD)
        const wpSvg = `<svg width="15" height="15" viewBox="0 0 16 16" style="display:block;filter:drop-shadow(0 1px 2px rgba(0,0,0,0.3));">
          <polygon points="8,1.2 14.8,8 8,14.8 1.2,8" fill="#ffffff" stroke="#1d4ed8" stroke-width="2"/>
          <polygon points="8,4.2 11.8,8 8,11.8 4.2,8" fill="#1d4ed8"/>
        </svg>`;
        const wpIcon = L.divIcon({
          className: "fp-wpt-diamond",
          html: wpSvg,
          iconSize: [15, 15],
          iconAnchor: [7.5, 7.5],
        });
        const m = L.marker([lat, lon], { icon: wpIcon, zIndexOffset: 420 }).addTo(group);
        m.bindTooltip(tooltipHtml, { direction: "top", offset: [0, -8] });
        m.bindPopup(popupNode);

        reservedBoxesRef.current.push({ lat, lon, radius: 10 });

        const w = Math.max(46, pt.ident.length * 7.5 + 14);
        pendingLabelsRef.current.push({
          id: `wpt-${pt.ident}`,
          lat,
          lon,
          priority: pt.priority || 85,
          width: w,
          height: 17,
          popupNode,
          tooltipHtml,
          preferredPlacements: [
            { dx: 12, dy: -8 },
            { dx: 10, dy: 8 },
            { dx: -w / 2, dy: 12 },
            { dx: -w - 12, dy: -8 },
            { dx: -w / 2, dy: -28 },
          ],
          html: `<div style="cursor:pointer;display:inline-flex;align-items:center;gap:3px;padding:1px 4px;border-radius:3px;background:${
            isDarkTiles ? "rgba(15,23,42,0.8)" : "rgba(255,255,255,0.86)"
          };border:1px solid ${isDarkTiles ? "rgba(96,165,250,0.4)" : "rgba(37,99,235,0.28)"};font:800 10px ui-sans-serif,system-ui,sans-serif;color:${textMain};white-space:nowrap;box-shadow:0 1px 2px rgba(0,0,0,0.06);">
            <span>${pt.ident}</span>
          </div>`,
        });
      }
    });

    // 6. FIR Boundary Crossings along Route
    if (showFirs && Array.isArray(ofp?.firBoundaries)) {
      ofp.firBoundaries.forEach((b) => {
        if (!Number.isFinite(Number(b.lat)) || !Number.isFinite(Number(b.lon))) return;
        const bIcon = L.divIcon({
          className: "fp-fir-cross",
          html: `<div style="display:flex;align-items:center;gap:3px;background:#b45309;color:#fff;border:1px solid #fde68a;padding:1px 4px;border-radius:3px;font:700 8px monospace;white-space:nowrap;"><span>${b.fromFir}⇄${b.toFir}</span></div>`,
          iconSize: [76, 16],
          iconAnchor: [38, 8],
        });
        L.marker([Number(b.lat), Number(b.lon)], { icon: bIcon })
          .addTo(group)
          .bindPopup(
            `<div style="font:11px/1.4 monospace;">
              <b>FIR BOUNDARY: ${b.fromFir} → ${b.toFir}</b><br/>
              <span>${b.toFirName}</span><br/>
              <span>DIST: ${b.distNm} NM · EET: ${b.eetStr} · ETO: ${b.etoStr}Z</span><br/>
              <span>ACC Freq: ${b.freq}</span>
            </div>`
          );
      });
    }

    // 7. Focused Searched Fix Highlight
    if (focusedFix && Number.isFinite(Number(focusedFix.lat)) && Number.isFinite(Number(focusedFix.lon))) {
      L.circleMarker([Number(focusedFix.lat), Number(focusedFix.lon)], {
        radius: 12,
        color: "#be185d",
        weight: 2.5,
        fillColor: "#fbcfe8",
        fillOpacity: 0.35,
      }).addTo(group);
    }

    // 8. Live ADS-B Radar Aircraft Position
    if (radarFlight && Number.isFinite(Number(radarFlight[6])) && Number.isFinite(Number(radarFlight[5]))) {
      const rLat = Number(radarFlight[6]);
      const rLon = Number(radarFlight[5]);
      const hdg = Number(radarFlight[10]) || 0;
      const planeIcon = L.divIcon({
        className: "fp-live-acft",
        html: `<div style="transform:rotate(${hdg}deg);font-size:19px;filter:drop-shadow(0 2px 4px rgba(0,0,0,0.55));">✈️</div>`,
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      });
      L.marker([rLat, rLon], { icon: planeIcon })
        .addTo(group)
        .bindPopup(
          `<b>LIVE ADS-B: ${radarFlight[1] || ofp?.flightNo || "FLT"}</b><br/>Alt: ${Math.round(
            (Number(radarFlight[7]) || 0) * 3.28084
          )} ft · Spd: ${Math.round((Number(radarFlight[9]) || 0) * 1.94384)} kt`
        );
    }

    // Compute collision-free labels immediately
    recomputeNonOverlappingLabels.current();

    // Auto-fit ONLY when dataset signature changes
    const allPts = activeDataset.routes.flatMap((r) =>
      (r.waypoints || [])
        .filter((w) => Number.isFinite(Number(w.lat)) && Number.isFinite(Number(w.lon)))
        .map((w) => [Number(w.lat), Number(w.lon)])
    );
    const sig = `${activeDataset.id}-${allPts.length}`;
    let fitTimer = null;
    if (lastFittedSigRef.current !== sig && allPts.length >= 2) {
      lastFittedSigRef.current = sig;
      fitTimer = setTimeout(() => {
        if (!isLeafletMapReady(map)) return;
        try {
          map.invalidateSize();
          if (isLeafletMapReady(map)) {
            map.fitBounds(L.latLngBounds(allPts), { padding: [46, 46] });
            recomputeNonOverlappingLabels.current();
            updateScaleBar.current();
          }
        } catch {}
      }, 100);
    }

    return () => {
      if (fitTimer) clearTimeout(fitTimer);
    };
  }, [
    activeDataset,
    ofp,
    tileMode,
    showFirs,
    showAirways,
    showJeppPoints,
    showWaypoints,
    showReturnRoute,
    showAlternateRoute,
    showRegionalAirports,
    radarFlight,
    depIntel,
    arrIntel,
    focusedFix,
    fixAirwaysMap,
    mergedFixes,
    fixLookup,
    liveNavData.firs,
    viewBoundsBox,
    lbl,
  ]);

  const handleFitRoute = () => {
    const map = mapInstRef.current;
    if (!isLeafletMapReady(map)) return;
    const pts = activeDataset.routes.flatMap((r) =>
      (r.waypoints || [])
        .filter((w) => Number.isFinite(Number(w.lat)) && Number.isFinite(Number(w.lon)))
        .map((w) => [Number(w.lat), Number(w.lon)])
    );
    if (pts.length >= 2) {
      try {
        map.fitBounds(L.latLngBounds(pts), { padding: [46, 46], animate: true });
      } catch {}
    }
  };

  const handleLocateFix = (fx) => {
    setFocusedFix(fx);
    setFixQuery("");
    const map = mapInstRef.current;
    if (isLeafletMapReady(map) && Number.isFinite(Number(fx.lat)) && Number.isFinite(Number(fx.lon))) {
      try {
        map.setView([Number(fx.lat), Number(fx.lon)], 7, { animate: true });
      } catch {}
      setCursorCoords({ lat: Number(fx.lat), lon: Number(fx.lon), source: "cursor" });
    }
  };

  const handleGeoFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const nameLower = file.name.toLowerCase();
      const parsed = nameLower.endsWith(".kml")
        ? parseKmlToRouteDataset(text)
        : parseGeoJsonToRouteDataset(text);
      setImportedDataset(parsed);
      setLayersPopoverOpen(false);
      showToast(
        lbl(
          `تم تحميل المسار من ${file.name} (${parsed.routes.length} مسار)`,
          `Loaded ${parsed.routes.length} route(s) from ${file.name}`
        ),
        "success"
      );
    } catch (err) {
      showToast(
        lbl(`تعذر قراءة الملف: ${err?.message || "تنسيق غير صالح"}`, `Failed to parse file: ${err?.message || "Invalid format"}`),
        "error"
      );
    } finally {
      e.target.value = "";
    }
  };

  const handleExportGeoJson = () => {
    try {
      const gj = exportRoutesToGeoJson(activeDataset);
      const blob = new Blob([JSON.stringify(gj, null, 2)], { type: "application/geo+json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(activeDataset.id || "flight-route").replace(/[^a-zA-Z0-9_-]/g, "_")}.geojson`;
      a.click();
      URL.revokeObjectURL(url);
      showToast(lbl("تم تصدير المسار بصيغة GeoJSON", "Exported route as GeoJSON"), "success");
    } catch {
      showToast(lbl("تعذر تصدير GeoJSON", "Could not export GeoJSON"), "error");
    }
  };

  const handleCopyDms = () => {
    const text = `${formatCoordDmsPrecise(cursorCoords.lat, true)} ${formatCoordDmsPrecise(
      cursorCoords.lon,
      false
    )}`;
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(() => {
        showToast(lbl(`تم نسخ الإحداثيات: ${text}`, `Copied coordinates: ${text}`), "success");
      }).catch(() => {});
    }
  };

  const dmsBannerText = `${formatCoordDmsPrecise(cursorCoords.lat, true)} ${formatCoordDmsPrecise(
    cursorCoords.lon,
    false
  )}`;

  const primaryWps = primaryRoute?.waypoints || [];
  const hasReturnRoute = activeDataset.routes.some((r) => r.type === "return");
  const hasAltnRoute = activeDataset.routes.some((r) => r.type === "alternate");

  return (
    <div className="rounded-lg overflow-hidden relative flex flex-col" style={cardStyle}>
      {/* Hidden file input for GeoJSON / KML import */}
      <input
        ref={geoFileInputRef}
        type="file"
        accept=".geojson,.json,.kml,application/geo+json,application/vnd.google-earth.kml+xml"
        onChange={handleGeoFileUpload}
        className="hidden"
      />

      {/* Optional Collapsible Quick Search / Auto Best-Route Bar */}
      {searchStripOpen && (
        <div
          className="px-2 py-1.5 flex flex-wrap items-center justify-between gap-1.5 border-b relative z-20"
          style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
        >
          <div className="relative flex-1 min-w-[175px]">
            <Search className="w-3 h-3 absolute start-2 top-2 text-slate-400 pointer-events-none" />
            <Input
              value={fixQuery}
              onChange={(e) => setFixQuery(e.target.value)}
              placeholder={lbl(
                "ابحث عن نقطة (IZD, FUNGI, DERJE, WAFA, HLLM...)",
                "Search VOR / NDB / Waypoint / Airport..."
              )}
              className="h-6.5 ps-7 text-[10.5px] font-mono"
            />
            {fixSearchResults.length > 0 && (
              <div
                className="absolute start-0 end-0 top-7 z-50 rounded-md shadow-xl border max-h-48 overflow-y-auto"
                style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)" }}
              >
                {fixSearchResults.map((fx, idx) => (
                  <div
                    key={`${fx.kind}-${fx.ident}-${idx}`}
                    className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px] hover:bg-sky-500/10 border-b last:border-b-0"
                    style={{ borderColor: "var(--border-default)" }}
                  >
                    <button
                      type="button"
                      onClick={() => handleLocateFix(fx)}
                      className="flex-1 text-start flex items-center gap-2 cursor-pointer min-w-0"
                    >
                      <span className="font-mono font-bold text-sky-600 dark:text-sky-400 shrink-0">
                        {fx.ident}
                      </span>
                      <span className="truncate text-[10px]" style={{ color: "var(--text-muted)" }}>
                        {fx.sub}
                      </span>
                    </button>
                    {onAddFixToRoute && (
                      <button
                        type="button"
                        onClick={() => {
                          onAddFixToRoute(fx);
                          setFixQuery("");
                        }}
                        className="px-2 py-0.5 rounded bg-[#16325c] text-white text-[9.5px] font-bold inline-flex items-center gap-0.5 cursor-pointer shrink-0"
                      >
                        <Plus className="w-2.5 h-2.5" />
                        <span>{lbl("إضافة", "Add")}</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-1">
            {ofp && (
              <button
                type="button"
                onClick={handleRunAutoBestRoute}
                className="px-2 py-1 rounded text-[10px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-3 h-3" />
                <span>{lbl("أفضل مسار", "Auto Best")}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setSearchStripOpen(false)}
              className="px-1.5 py-0.5 rounded border text-[10px] cursor-pointer"
              style={{ borderColor: "var(--border-default)", color: "var(--text-muted)" }}
            >
              ×
            </button>
          </div>
        </div>
      )}

      {/* Collapsible Auto-Best Route Candidates Bar */}
      {autoRoutesPanelOpen && autoRouteResults.length > 0 && (
        <div
          className="px-2 py-1.5 border-b space-y-1 max-h-36 overflow-y-auto z-20"
          style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)" }}
        >
          <div className="flex items-center justify-between text-[10px] font-bold">
            <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
              <Sparkles className="w-3 h-3" />
              {lbl("أفضل المسارات المقترحة:", "Optimal Routes (Live Wind & Fuel):")}
            </span>
            <button
              type="button"
              onClick={() => setAutoRoutesPanelOpen(false)}
              className="px-1.5 py-0.5 rounded border text-[9.5px] cursor-pointer"
              style={{ borderColor: "var(--border-default)", color: "var(--text-muted)" }}
            >
              ×
            </button>
          </div>
          <div className="grid grid-cols-1 gap-1">
            {autoRouteResults.slice(0, 4).map((cand) => {
              const isAct = ofp?.atcRoute === cand.atcRoute;
              return (
                <button
                  key={cand.id}
                  type="button"
                  onClick={() => onSelectRouteCandidate?.(cand)}
                  className={`w-full text-start px-2 py-1 rounded border text-[10px] font-mono flex flex-wrap items-center justify-between gap-2 cursor-pointer transition ${
                    isAct ? "bg-emerald-500/12 border-emerald-500/60" : "hover:bg-slate-500/8"
                  }`}
                  style={isAct ? undefined : { borderColor: "var(--border-default)" }}
                >
                  <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    {cand.isBestRoute && (
                      <span className="px-1 py-0.5 rounded bg-emerald-600 text-white text-[8.5px] font-bold shrink-0">
                        BEST
                      </span>
                    )}
                    <span className="font-bold truncate" style={{ color: "var(--text-primary)" }}>
                      {cand.atcRoute}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[9.5px] tabular-nums shrink-0" style={{ color: "var(--text-muted)" }}>
                    <span>FL{cand.fl}</span>
                    <span>{cand.distNm}NM</span>
                    <span>{cand.eetStr}</span>
                    <b className="text-sky-600 dark:text-sky-400">
                      {cand.fuelKg}
                      {ofp?.weightUnit || "kg"}
                    </b>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* MAIN MAP VIEWPORT WITH FLOATING AVIATION HUD */}
      <div className="relative w-full">
        <div
          ref={mapElRef}
          className={`w-full ${heightClass} z-0`}
          style={{
            backgroundColor:
              tileMode === "dark"
                ? "#0f172a"
                : tileMode === "jeppesen_hi"
                ? "#f5f6ef"
                : tileMode === "jeppesen_lo"
                ? "#edf3eb"
                : "#93b4dd",
          }}
        />

        {/* TOP-LEFT FLOATING DMS COORDINATES BAR (matching Capture.JPG) */}
        <div className="absolute top-2.5 start-2.5 z-[400] flex items-center gap-1.5 max-w-[calc(100%-9.5rem)]">
          <button
            type="button"
            onClick={handleCopyDms}
            title={lbl("انقر لنسخ الإحداثيات", "Click to copy DMS coordinates")}
            className="px-2 sm:px-2.5 py-1 rounded bg-white/95 dark:bg-slate-900/95 text-slate-800 dark:text-slate-100 border border-slate-200/90 dark:border-slate-700 shadow-sm text-[10px] sm:text-[11px] font-mono font-medium tabular-nums tracking-tight cursor-pointer hover:bg-white transition whitespace-nowrap truncate max-w-full"
            dir="ltr"
          >
            {dmsBannerText}
          </button>

          {importedDataset && (
            <button
              type="button"
              onClick={() => setImportedDataset(null)}
              className="px-2 py-1 rounded bg-indigo-600 text-white text-[10px] font-bold shadow-sm cursor-pointer hover:bg-indigo-700 whitespace-nowrap"
              title={lbl("العودة لمسار خطة الطيران", "Reset to active OFP route")}
            >
              × {importedDataset.title}
            </button>
          )}
        </div>

        {/* TOP-RIGHT DISTANCE SCALE BAR + VERTICAL MAP CONTROLS (matching Capture.JPG) */}
        <div className="absolute top-2.5 end-2.5 z-[400] flex items-start gap-2" dir="ltr">
          {/* Scale Bar & Distance Unit Pill */}
          <div className="flex items-center gap-1.5 mt-0.5">
            <div
              className="h-2 rounded-xs bg-white/95 dark:bg-slate-100 border border-slate-400/50 shadow-sm transition-all duration-150"
              style={{ width: `${scaleBar.widthPx}px` }}
            />
            <button
              type="button"
              onClick={() =>
                setScaleUnit((u) => (u === "mi" ? "NM" : u === "NM" ? "km" : "mi"))
              }
              title={lbl("تبديل وحدة المقياس (mi / NM / km)", "Toggle distance scale unit (mi / NM / km)")}
              className="px-2 py-0.5 rounded bg-white/95 dark:bg-slate-900/95 text-slate-800 dark:text-slate-100 border border-slate-200/90 dark:border-slate-700 shadow-sm text-[11px] font-sans font-medium tabular-nums cursor-pointer hover:bg-white whitespace-nowrap"
            >
              {scaleBar.label}
            </button>
          </div>

          {/* Stacked Floating Controls (+ / - / Layers / Search / Fit) */}
          <div className="flex flex-col gap-1.5 relative">
            <div className="flex flex-col rounded-md overflow-hidden bg-white/95 dark:bg-slate-900/95 border border-slate-200/90 dark:border-slate-700 shadow-md">
              <button
                type="button"
                onClick={() => {
                  try {
                    if (isLeafletMapReady(mapInstRef.current)) mapInstRef.current.zoomIn();
                  } catch {}
                }}
                className="w-8 h-8 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 border-b border-slate-200/80 dark:border-slate-700 cursor-pointer"
                title={lbl("تكبير", "Zoom In")}
              >
                <Plus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    if (isLeafletMapReady(mapInstRef.current)) mapInstRef.current.zoomOut();
                  } catch {}
                }}
                className="w-8 h-8 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                title={lbl("تصغير", "Zoom Out")}
              >
                <Minus className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setLayersPopoverOpen((v) => !v)}
              className={`w-8 h-8 rounded-md flex items-center justify-center border shadow-md cursor-pointer transition ${
                layersPopoverOpen
                  ? "bg-[#16325c] text-white border-[#16325c]"
                  : "bg-white/95 dark:bg-slate-900/95 text-slate-700 dark:text-slate-200 border-slate-200/90 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
              title={lbl("إعدادات الخريطة والطبقات", "Map Settings & Layers")}
            >
              <Layers className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleFitRoute}
              className="w-8 h-8 rounded-md flex items-center justify-center bg-white/95 dark:bg-slate-900/95 text-slate-700 dark:text-slate-200 border border-slate-200/90 dark:border-slate-700 shadow-md hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              title={lbl("توسيط المسار", "Fit Active Route")}
            >
              <LocateFixed className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setSearchStripOpen((v) => !v)}
              className={`w-8 h-8 rounded-md flex items-center justify-center border shadow-md cursor-pointer transition ${
                searchStripOpen
                  ? "bg-[#16325c] text-white border-[#16325c]"
                  : "bg-white/95 dark:bg-slate-900/95 text-slate-700 dark:text-slate-200 border-slate-200/90 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
              title={lbl("بحث عن نقطة أو أفضل مسار", "Search Waypoints / Auto Route")}
            >
              <Search className="w-3.5 h-3.5" />
            </button>

            {/* Floating Map Layers & Tools Popover */}
            {layersPopoverOpen && (
              <div
                className="absolute top-16 end-10 w-60 rounded-lg border shadow-xl p-2.5 space-y-2.5 text-[11px] z-[450]"
                style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
              >
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider mb-1.5" style={{ color: "var(--text-muted)" }}>
                    {lbl("نوع الخريطة", "Map Style")}
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {[
                      { id: "aviation", label: lbl("طيران", "Aviation") },
                      { id: "jeppesen_hi", label: "Jepp Hi" },
                      { id: "jeppesen_lo", label: "Jepp Lo" },
                      { id: "street", label: lbl("شوارع", "Street") },
                      { id: "dark", label: lbl("داكن", "Dark") },
                      { id: "satellite", label: lbl("قمر", "Sat") },
                    ].map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setTileMode(m.id)}
                        className={`px-1.5 py-1 rounded text-[10px] font-semibold cursor-pointer border transition ${
                          tileMode === m.id
                            ? "bg-[#16325c] text-white border-[#16325c]"
                            : "hover:bg-slate-500/10"
                        }`}
                        style={tileMode === m.id ? undefined : { borderColor: "var(--border-default)" }}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="border-t pt-2" style={{ borderColor: "var(--border-default)" }}>
                  <div className="text-[10px] font-bold uppercase tracking-wider mb-1.5" style={{ color: "var(--text-muted)" }}>
                    {lbl("الطبقات والمسارات", "Layers & Routes")}
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    {[
                      { key: "wpt", active: showWaypoints, toggle: () => setShowWaypoints((v) => !v), label: lbl("النقاط", "Waypoints") },
                      { key: "ret", active: showReturnRoute, toggle: () => setShowReturnRoute((v) => !v), label: lbl("العودة", "Return") },
                      { key: "alt", active: showAlternateRoute, toggle: () => setShowAlternateRoute((v) => !v), label: lbl("البديل", "Alternate") },
                      { key: "reg", active: showRegionalAirports, toggle: () => setShowRegionalAirports((v) => !v), label: lbl("المطارات", "Airports") },
                      { key: "fir", active: showFirs, toggle: () => setShowFirs((v) => !v), label: lbl("حدود FIR", "FIR Borders") },
                      { key: "awy", active: showAirways, toggle: () => setShowAirways((v) => !v), label: lbl("الممرات", "Airways") },
                      { key: "nav", active: showJeppPoints, toggle: () => setShowJeppPoints((v) => !v), label: "VOR / NDB" },
                      ...(liveNavData.openAipConfigured
                        ? [{ key: "oaip", active: showOpenAipOverlay, toggle: () => setShowOpenAipOverlay((v) => !v), label: "OpenAIP" }]
                        : []),
                    ].map((b) => (
                      <button
                        key={b.key}
                        type="button"
                        onClick={b.toggle}
                        className={`px-2 py-1 rounded text-[10px] font-semibold text-start border cursor-pointer transition ${
                          b.active
                            ? "bg-sky-600/15 text-sky-700 dark:text-sky-300 border-sky-500/50"
                            : "opacity-65 hover:opacity-100"
                        }`}
                        style={b.active ? undefined : { borderColor: "var(--border-default)" }}
                      >
                        {b.active ? "✓ " : ""}{b.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="border-t pt-2 flex flex-col gap-1" style={{ borderColor: "var(--border-default)" }}>
                  <button
                    type="button"
                    onClick={() => geoFileInputRef.current?.click()}
                    className="w-full px-2 py-1 rounded border text-[10px] font-bold flex items-center justify-center gap-1.5 hover:bg-slate-500/10 cursor-pointer"
                    style={{ borderColor: "var(--border-default)" }}
                  >
                    <Upload className="w-3 h-3 text-sky-500" />
                    <span>{lbl("استيراد GeoJSON / KML", "Import GeoJSON / KML")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportGeoJson}
                    className="w-full px-2 py-1 rounded border text-[10px] font-bold flex items-center justify-center gap-1.5 hover:bg-slate-500/10 cursor-pointer"
                    style={{ borderColor: "var(--border-default)" }}
                  >
                    <Download className="w-3 h-3 text-emerald-500" />
                    <span>{lbl("تصدير GeoJSON", "Export GeoJSON")}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* BOTTOM-LEFT COMPACT ROUTE DIFFERENTIATION LEGEND */}
        <div
          className="absolute bottom-2.5 start-2.5 z-[400] px-2 py-1 rounded bg-white/92 dark:bg-slate-900/92 border border-slate-200/80 dark:border-slate-700 shadow-sm flex flex-wrap items-center gap-2.5 text-[10px] font-medium text-slate-700 dark:text-slate-200"
        >
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="w-4 h-0.5 bg-[#1e3a8a] inline-block rounded-full" />
            <span>{lbl("الرئيسي", "Primary")}</span>
          </span>
          {hasReturnRoute && showReturnRoute && (
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span className="w-4 h-0.5 bg-[#6366f1] inline-block rounded-full" />
              <span>{lbl("العودة", "Return")}</span>
            </span>
          )}
          {hasAltnRoute && showAlternateRoute && (
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span className="w-4 border-t-2 border-dashed border-[#475569] inline-block" />
              <span>{lbl("البديل", "Alternate")}</span>
            </span>
          )}
          {showFirs && (
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span className="w-4 border-t-2 border-dashed border-[#0f766e] dark:border-[#38bdf8] inline-block" />
              <span>{lbl("حدود FIR", "FIR Borders")}</span>
            </span>
          )}
        </div>

        {/* CLEAN TILE FALLBACK / OFFLINE ERROR RECOVERY PILL */}
        {tileStatus === "offline" && (
          <div className="absolute bottom-2.5 end-2.5 z-[400] px-2.5 py-1 rounded bg-amber-50/95 dark:bg-amber-950/95 border border-amber-300 dark:border-amber-700 shadow-sm flex items-center gap-2 text-[10.5px] font-semibold text-amber-800 dark:text-amber-200">
            <WifiOff className="w-3.5 h-3.5 shrink-0" />
            <span>{lbl("وضع الخريطة الاحتياطية (تعذر تحميل البلاطات)", "Offline Vector Fallback (Tiles unavailable)")}</span>
            <button
              type="button"
              onClick={() => setTileRetryTick((t) => t + 1)}
              className="px-1.5 py-0.5 rounded bg-amber-600 hover:bg-amber-700 text-white text-[9.5px] font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-2.5 h-2.5" />
              <span>{lbl("إعادة", "Retry")}</span>
            </button>
          </div>
        )}
      </div>

      {/* Compact Waypoint Chips & Route Summary Strip below Map */}
      {primaryWps.length > 0 && (
        <div
          className="px-2 py-1 border-t flex items-center gap-1 overflow-x-auto"
          style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
        >
          <span className="text-[9.5px] font-bold shrink-0" style={{ color: "var(--text-muted)" }}>
            {lbl("المسار:", "ROUTE:")}
          </span>
          {primaryWps.map((w, i) => (
            <button
              key={`${w.ident}-${i}`}
              type="button"
              onClick={() => handleLocateFix({ ident: w.ident, lat: w.lat, lon: w.lon, type: w.kind })}
              className="px-1.5 py-0.5 rounded border text-[9.5px] font-mono tabular-nums whitespace-nowrap hover:bg-sky-500/15 cursor-pointer shrink-0"
              style={{
                backgroundColor: "var(--bg-card)",
                borderColor: "var(--border-default)",
                color: "var(--text-primary)",
              }}
              title={`${formatCoordDmsPrecise(w.lat, true)} ${formatCoordDmsPrecise(w.lon, false)}`}
            >
              <b>{w.ident}</b>
              {i > 0 && w.legDistNm > 0 ? ` (${w.legDistNm}NM)` : ""}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ═══ 2. Flight Summary (Combined OFP + Loadsheet W&B) ═══ */
export function FlightSummaryPanel({ ofp, wbResult, wbConfig, onOpenCalculator, onPrintOfp, onPrintLoadsheet, lbl }) {
  if (!ofp) return null;
  const rows = [
    { k: "DOW / DOM", val: `${ofp.massTable.dom.toLocaleString()} ${ofp.weightUnit}`, lim: "—", cg: `${wbResult.dowCg} ${wbResult.cgUnit}`, ok: true },
    { k: `ZFW (${ofp.massTable.paxCount} PAX + ${ofp.massTable.cargoWt} Cargo)`, val: `${ofp.massTable.zfw.toLocaleString()} ${ofp.weightUnit}`, lim: `${(wbConfig.mzfw || 0).toLocaleString()}`, cg: `${wbResult.zfwCg} ${wbResult.cgUnit}`, ok: wbResult.zfwCgOk && (!wbConfig.mzfw || wbResult.zfw <= wbConfig.mzfw) },
    { k: `TOW (T/O Fuel ${ofp.massTable.toFuel.toLocaleString()})`, val: `${ofp.massTable.tow.toLocaleString()} ${ofp.weightUnit}`, lim: `${(wbConfig.mtow || 0).toLocaleString()}`, cg: `${wbResult.towCg} ${wbResult.cgUnit}`, ok: wbResult.towCgOk && (!wbConfig.mtow || wbResult.tow <= wbConfig.mtow) },
    { k: `LDM (Trip Burn ${ofp.massTable.tripBurn.toLocaleString()})`, val: `${ofp.massTable.ldm.toLocaleString()} ${ofp.weightUnit}`, lim: `${(wbConfig.mlw || 0).toLocaleString()}`, cg: `${wbResult.lwCg} ${wbResult.cgUnit}`, ok: wbResult.lwCgOk && (!wbConfig.mlw || wbResult.lw <= wbConfig.mlw) },
  ];

  return (
    <div className="space-y-3">
      <div className="rounded-xl p-4 space-y-3" style={cardStyle}>
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b" style={{ borderColor: "var(--border-default)" }}>
          <div>
            <h3 className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
              {lbl("ملخص خطة الطيران والوزن والتوازن", "Flight Summary & Integrated Loadsheet Mass")}
            </h3>
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              {ofp.operatorName} · Log #{ofp.logNr} · {ofp.aircraftTypeFull} ({ofp.reg})
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenCalculator}
              className="px-3 py-1.5 rounded-lg text-xs font-bold border inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
            >
              <Sliders className="w-3.5 h-3.5 text-sky-500" />
              <span>{lbl("تعديل الأوزان والوقود", "Edit Loadsheet W&B")}</span>
            </button>
            <button
              type="button"
              onClick={onPrintLoadsheet}
              className="px-3 py-1.5 rounded-lg text-xs font-bold border inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{lbl("طباعة Loadsheet", "Print Loadsheet")}</span>
            </button>
            <button
              type="button"
              onClick={onPrintOfp}
              className="px-3 py-1.5 rounded-lg text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              style={{ background: "var(--brand-gradient)" }}
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{lbl("طباعة OFP (3 صفحات)", "Print 3-Page OFP")}</span>
            </button>
          </div>
        </div>

        {/* Key Operational Figures */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
          {[
            { label: lbl("الوقود المخطط (PLAN)", "Block Plan Fuel"), val: `${ofp.fuelPlan.plan.wt.toLocaleString()} ${ofp.weightUnit}`, sub: `${ofp.fuelPlan.plan.time} hrs` },
            { label: lbl("الحد الأدنى (MREQ)", "Min Required"), val: `${ofp.fuelPlan.mreq.wt.toLocaleString()} ${ofp.weightUnit}`, sub: `${ofp.fuelPlan.mreq.time} hrs` },
            { label: lbl("وقود الرحلة (TRIP)", "Trip Burn"), val: `${ofp.fuelPlan.trip.wt.toLocaleString()} ${ofp.weightUnit}`, sub: `${ofp.fuelPlan.trip.time} · FL${ofp.cruiseFl}` },
            { label: lbl("الحمولة المتاحة (U/LOAD)", "Underload"), val: `${ofp.massTable.underload.toLocaleString()} ${ofp.weightUnit}`, sub: `${lbl("المحدد", "Limiting")}: ${ofp.massTable.limitFactor}` },
          ].map((k, idx) => (
            <div key={idx} className="p-2.5 rounded-lg" style={innerStyle}>
              <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>{k.label}</div>
              <div className="text-sm font-extrabold font-mono tabular-nums mt-0.5" style={{ color: "var(--text-primary)" }}>{k.val}</div>
              <div className="text-[11px] font-mono tabular-nums" style={{ color: "var(--text-muted)" }}>{k.sub}</div>
            </div>
          ))}
        </div>

        {/* Mass & CG Limits Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr style={{ borderBottom: "1px solid var(--border-default)", color: "var(--text-muted)" }}>
                <th className="py-2 px-2 text-start font-semibold">{lbl("مرحلة الوزن", "Mass Condition")}</th>
                <th className="py-2 px-2 text-end font-semibold">{lbl("الفعلي", "Actual")}</th>
                <th className="py-2 px-2 text-end font-semibold">{lbl("الحد الأقصى", "Limit")}</th>
                <th className="py-2 px-2 text-end font-semibold">CG</th>
                <th className="py-2 px-2 text-end font-semibold">{lbl("الحالة", "Status")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.k} style={{ borderBottom: "1px solid var(--border-default)" }}>
                  <td className="py-2 px-2 font-semibold" style={{ color: "var(--text-primary)" }}>{r.k}</td>
                  <td className="py-2 px-2 text-end font-mono tabular-nums font-bold" style={{ color: "var(--text-primary)" }}>{r.val}</td>
                  <td className="py-2 px-2 text-end font-mono tabular-nums" style={{ color: "var(--text-muted)" }}>{r.lim}</td>
                  <td className="py-2 px-2 text-end font-mono tabular-nums font-bold text-sky-500">{r.cg}</td>
                  <td className="py-2 px-2 text-end font-bold">
                    {r.ok ? (
                      <span className="text-emerald-600 dark:text-emerald-400">OK</span>
                    ) : (
                      <span className="text-rose-500">LIMIT</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* ═══ 3. Flight Messages (ICAO FPL + Dispatch Brief) ═══ */
export function FlightMessagesPanel({ ofp, lbl }) {
  if (!ofp) return null;
  const releaseMsg = [
    `DISPATCH RELEASE // ${ofp.operatorName}`,
    `FLT: ${ofp.flightNo}  DOF: ${ofp.dofBanner}  ACFT: ${ofp.reg} (${ofp.icaoType})`,
    `ROUTE: ${ofp.dep.icao} (${ofp.std}Z) -> ${ofp.dest.icao} (${ofp.sta}Z)  ALTN: ${ofp.altn1.icao}`,
    `PIC: ${ofp.crew.pic.code} ${ofp.crew.pic.name} | FO: ${ofp.crew.fo.code} ${ofp.crew.fo.name}`,
    `PAX: ${ofp.massTable.paxCount} | CARGO: ${ofp.massTable.cargoWt} ${ofp.weightUnit}`,
    `ZFW: ${ofp.massTable.zfw} / ${ofp.massTable.mzfw} | TOW: ${ofp.massTable.tow} / ${ofp.massTable.mtow} | LW: ${ofp.massTable.ldm} / ${ofp.massTable.mlw}`,
    `BLOCK FUEL: ${ofp.fuelPlan.plan.wt} ${ofp.weightUnit} (${ofp.fuelPlan.plan.time}) | MREQ: ${ofp.fuelPlan.mreq.wt}`,
    `ATC ROUTE: ${ofp.atcRoute}`,
  ].join("\n");

  const copyText = (txt, msg) => {
    navigator.clipboard?.writeText(txt).then(() => {
      showToast(msg, "success");
    });
  };

  return (
    <div className="space-y-3">
      <div className="rounded-xl p-4 space-y-2" style={cardStyle}>
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
            {lbl("رسالة الترحيل الجوي المختصرة (Dispatch Release Message)", "Dispatch Release & Load Summary Message")}
          </h3>
          <button
            type="button"
            onClick={() => copyText(releaseMsg, lbl("تم نسخ رسالة الترحيل", "Dispatch message copied"))}
            className="px-2.5 py-1 rounded-md text-xs font-semibold border inline-flex items-center gap-1 cursor-pointer"
            style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
          >
            <Copy className="w-3.5 h-3.5" />
            <span>{lbl("نسخ", "Copy")}</span>
          </button>
        </div>
        <pre className="p-3 rounded-lg text-xs font-mono overflow-x-auto leading-relaxed" style={innerStyle}>
          {releaseMsg}
        </pre>
      </div>

      <div className="rounded-xl p-4 space-y-2" style={cardStyle}>
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
            {lbl("رسالة خطة الطيران القياسية (ICAO FPL)", "ICAO ATS Flight Plan Message (FPL)")}
          </h3>
          <button
            type="button"
            onClick={() => copyText(ofp.fplMessage, lbl("تم نسخ رسالة FPL", "ICAO FPL copied"))}
            className="px-2.5 py-1 rounded-md text-xs font-semibold border inline-flex items-center gap-1 cursor-pointer"
            style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
          >
            <Copy className="w-3.5 h-3.5" />
            <span>{lbl("نسخ FPL", "Copy FPL")}</span>
          </button>
        </div>
        <pre className="p-3 rounded-lg text-xs font-mono overflow-x-auto leading-relaxed" style={innerStyle}>
          {ofp.fplMessage}
        </pre>
      </div>
    </div>
  );
}

/* ═══ 4. Operational Flight Plan 3-Page Log (Standard OFP Format) ═══ */
export function OperationalFlightPlanLogView({
  ofp,
  cruiseFlOverride,
  onChangeCruiseFl,
  onPrintOfp,
  onDownloadOfp,
  onOpenCompletePackage,
  lbl,
}) {
  const [page, setPage] = useState(1);
  if (!ofp) return null;

  return (
    <div className="rounded-lg p-2.5 space-y-2" style={cardStyle}>
      <div className="flex flex-wrap items-center justify-between gap-1.5 pb-2 border-b" style={{ borderColor: "var(--border-default)" }}>
        <div className="flex items-center gap-1">
          {[1, 2, 3].map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPage(p)}
              className={`px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer whitespace-nowrap ${
                page === p ? "text-white" : "border"
              }`}
              style={
                page === p
                  ? { background: "var(--brand-gradient)" }
                  : { borderColor: "var(--border-default)", color: "var(--text-muted)" }
              }
            >
              {lbl(`صفحة ${p}`, `Page ${p}`)}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex items-center gap-1">
            <span className="text-[11px] font-semibold" style={{ color: "var(--text-muted)" }}>
              {lbl("FL:", "FL:")}
            </span>
            <Select
              value={cruiseFlOverride || ofp.cruiseFl}
              onChange={(e) => onChangeCruiseFl(Number(e.target.value))}
              className="h-7 text-[11px] font-mono py-0"
            >
              {[200, 220, 240, 260, 270, 280, 290, 300, 310, 320, 330, 340, 350, 360, 370, 380, 390, 400, 410].map((fl) => (
                <option key={fl} value={fl}>
                  FL{fl}
                </option>
              ))}
            </Select>
          </div>
          {onOpenCompletePackage && (
            <button
              type="button"
              onClick={onOpenCompletePackage}
              className="px-2.5 py-1 rounded text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Briefcase className="w-3 h-3" />
              <span>{lbl("ملف الرحلة الكامل", "Complete Dossier")}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onDownloadOfp}
            className="px-2 py-1 rounded text-[11px] font-bold border inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
          >
            <Download className="w-3 h-3" />
            <span>{lbl("تحميل", "Save")}</span>
          </button>
          <button
            type="button"
            onClick={onPrintOfp}
            className="px-2.5 py-1 rounded text-[11px] font-bold text-white inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            style={{ background: "var(--brand-gradient)" }}
          >
            <Printer className="w-3 h-3" />
            <span>{lbl("طباعة OFP", "Print OFP")}</span>
          </button>
        </div>
      </div>

      {/* Operational Paper Sheet Preview */}
      <div className="rounded-lg border p-4 bg-white text-slate-900 font-mono text-[11px] leading-snug overflow-x-auto shadow-xs" dir="ltr">
        <div className="flex justify-between border-b border-slate-800 pb-1 mb-2 text-[10px]">
          <span>Log Nr.: <b>{ofp.logNr}</b> &nbsp; Page {page}</span>
          <span><b>{ofp.dep.icao}-{ofp.dest.icao}</b> &nbsp; <b>{ofp.flightNo}</b></span>
        </div>

        {page === 1 && (
          <div className="space-y-3 min-w-[680px]">
            <div className="text-center font-extrabold text-sm tracking-wider border-b-2 border-slate-900 pb-1">
              {ofp.operatorName} FLIGHT PLAN
            </div>

            <div className="grid grid-cols-2 gap-4">
              <pre className="p-2 bg-slate-50 border border-slate-300 text-[10.5px] leading-relaxed m-0">{`FLIGHT  : ${ofp.flightNo.padEnd(10)} DOF: ${ofp.dofBanner}
AIRCRAFT: ${ofp.aircraftTypeFull}
REG     : ${ofp.reg.padEnd(10)} WEIGHT UNIT: ${ofp.weightUnit}
PIC     : ${ofp.crew.pic.code.padEnd(4)} ${ofp.crew.pic.name}
F/O     : ${ofp.crew.fo.code.padEnd(4)} ${ofp.crew.fo.name}
CPT/CAB : ${ofp.crew.cabin[0] ? `${ofp.crew.cabin[0].code} ${ofp.crew.cabin[0].name}` : "—"}
DEP     : ${ofp.dep.icao} ${ofp.dep.iata} ${ofp.dep.name}
DEST    : ${ofp.dest.icao} ${ofp.dest.iata} ${ofp.dest.name}
ALT1    : ${ofp.altn1.icao} ${ofp.altn1.iata} ${ofp.altn1.name}
ALT2    : ${ofp.altn2Code || "—"}`}</pre>
              <pre className="p-2 bg-slate-50 border border-slate-300 text-[10.5px] leading-relaxed m-0">{`         ACTUAL TIMES/FUEL
STD   : ${ofp.std}   STA: ${ofp.sta}   FUEL

ON    : ${ofp.actuals.on}   LDG: ${ofp.actuals.ldg}   REMAIN: ${ofp.actuals.remain}

OFF   : ${ofp.actuals.off}   A/B: ${ofp.actuals.ab}   RAMP  : ${ofp.actuals.ramp}

TOTAL : ${ofp.actualPerformance?.blockTimeStr && ofp.actualPerformance.blockTimeStr !== "—" ? ofp.actualPerformance.blockTimeStr : "__:__"}   FLT: ${ofp.actualPerformance?.airborneTimeStr && ofp.actualPerformance.airborneTimeStr !== "—" ? ofp.actualPerformance.airborneTimeStr : "__:__"}   USED  : ${ofp.actualPerformance?.actualAirborneBurn != null ? String(ofp.actualPerformance.actualAirborneBurn) : ofp.actuals.used}

PF: ________    PM: ________`}</pre>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <pre className="p-2 bg-slate-50 border border-slate-300 text-[10.5px] leading-relaxed m-0">{`T/O ALT        : ${ofp.altn1.icao}
ERA            : —
AIRCRAFT CONFIG: ${ofp.configMaxPax} Pax
CRUISE SPEED   : ${ofp.cruiseSpeedLabel} (FL${ofp.cruiseFl})
ROUTE DIST     : ${ofp.routeDistNm} NM
AVG WIND COMPON: ${ofp.avgWcLabel}
ELEVATION ${ofp.dep.icao} : ${ofp.dep.elevationFt ?? "—"} FT
ELEVATION ${ofp.dest.icao} : ${ofp.dest.elevationFt ?? "—"} FT
ELEVATION ${ofp.altn1.icao} : ${ofp.altn1.elevationFt ?? "—"} FT`}</pre>
              <pre className="p-2 bg-slate-50 border border-slate-300 text-[10.5px] leading-relaxed m-0">{`------TRIP FUEL CORRECTION TABLE-------
 FL   WC    TRIP    TRIP   +10KT  +1TON
            TIME    FUEL
${ofp.tripCorrectionRows
  .map((r) => {
    const line = ` ${String(r.fl).padEnd(3)} ${String(r.wc).padStart(3)}   ${String(r.tripTimeMin).padStart(5)}  ${String(r.tripFuelDisplay).padStart(6)}    ${String(r.plus10Kt).padStart(3)}    ${String(r.plus1Ton).padStart(3)}`;
    return r.isActive ? `|${line.slice(1)}|` : line;
  })
  .join("\n")}`}</pre>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <pre className="p-2 bg-slate-50 border border-slate-300 text-[10.5px] leading-relaxed m-0">{`-------------- FUEL PLAN --------------
FUEL          TIME    ${ofp.weightUnit.padEnd(4)}  TIME     ${ofp.weightUnit}
TAXI        : ${ofp.fuelPlan.taxi.time.padStart(4)}  ${String(ofp.fuelPlan.taxi.wt).padStart(5)}  _____   _______
TRIP        : ${ofp.fuelPlan.trip.time.padStart(4)}  ${String(ofp.fuelPlan.trip.wt).padStart(5)}  __:__   _______
5%          : ${ofp.fuelPlan.cont.time.padStart(4)}  ${String(ofp.fuelPlan.cont.wt).padStart(5)}  __:__   _______
ALTN ${ofp.fuelPlan.altn.icao.padEnd(4)}   : ${ofp.fuelPlan.altn.time.padStart(4)}  ${String(ofp.fuelPlan.altn.wt).padStart(5)}  __:__   _______
FRES        : ${ofp.fuelPlan.fres.time.padStart(4)}  ${String(ofp.fuelPlan.fres.wt).padStart(5)}  __:__   _______
MREQ        : ${ofp.fuelPlan.mreq.time.padStart(4)}  ${String(ofp.fuelPlan.mreq.wt).padStart(5)}  __:__   _______
XTRA        : ${ofp.fuelPlan.xtra.time.padStart(4)}  ${String(ofp.fuelPlan.xtra.wt).padStart(5)}  __:__   _______
PLAN        : ${ofp.fuelPlan.plan.time.padStart(4)}  ${String(ofp.fuelPlan.plan.wt).padStart(5)}  __:__   _______
RAMP        : __:__ _____  __:__   _______`}</pre>
              <pre className="p-2 bg-slate-50 border border-slate-300 text-[10.5px] leading-relaxed m-0">{`--------------- MASS (${ofp.weightUnit}) --------------
ASS          VALUE   LIMIT      LMC
DOM        : ${String(ofp.massTable.dom).padStart(6)}             _______
${String(ofp.massTable.paxCount).padStart(2)} PAX     : ${String(ofp.massTable.paxWt).padStart(6)}             _______
CARGO      : ${String(ofp.massTable.cargoWt).padStart(6)}             _______
ZFM        : ${String(ofp.massTable.zfw).padStart(6)}  ${String(ofp.massTable.mzfw).padStart(6)}    _______
TO FUEL    : ${String(ofp.massTable.toFuel).padStart(6)}
TOM        : ${String(ofp.massTable.tow).padStart(6)}  ${String(ofp.massTable.mtow).padStart(6)}    _______
TRIP       : ${String(ofp.massTable.tripBurn).padStart(6)}
LDM        : ${String(ofp.massTable.ldm).padStart(6)}  ${String(ofp.massTable.mlw).padStart(6)}    _______
U/LOAD     : ${String(ofp.massTable.underload).padStart(6)}  ${ofp.massTable.limitFactor}`}</pre>
            </div>

            <div className="border-y border-slate-800 py-1.5 text-[10.5px]">
              <b>ATC ROUTE:</b> {ofp.atcRoute}
            </div>
            <div className="flex justify-between pt-2 text-[10.5px]">
              <span>DISPATCHER: <b>{ofp.dispatcher}</b></span>
              <span>PIC: <b>{ofp.crew.pic.name}</b> · CAPT SIGNATURE: ....................</span>
            </div>
          </div>
        )}

        {page === 2 && (
          <div className="space-y-2 min-w-[740px]">
            <table className="w-full border-collapse text-[10px]">
              <thead>
                <tr className="bg-slate-200">
                  {["IDENT / AIRW", "FL / ISA", "GMORA / CAT", "W/C / WC", "TAS / GS", "MT / MH", "DIST / ACC", "TIME / ACC", "ETO / ATO", "USED / MREQ"].map((h) => (
                    <th key={h} className="border border-slate-400 px-1.5 py-1 text-left font-bold">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ofp.navRows.map((r, i) => (
                  <tr key={i} className={r.ident === "-TOC-" || r.ident === "-TOD-" ? "bg-sky-50" : ""}>
                    <td className="border border-slate-300 px-1.5 py-1">
                      <b>{r.ident}</b> {r.freq} {r.airway}
                      <div className="text-[9px] text-slate-500">
                        {formatCoordDms(r.lat, true)} {formatCoordDms(r.lon, false)}
                      </div>
                    </td>
                    <td className="border border-slate-300 px-1.5 py-1">{r.isHeader ? "DEP" : `${r.fl} / ${r.isaDev}`}</td>
                    <td className="border border-slate-300 px-1.5 py-1">{r.gmora} / {r.cat}</td>
                    <td className="border border-slate-300 px-1.5 py-1">{r.windStr || "—"}<br />{r.wcStr}</td>
                    <td className="border border-slate-300 px-1.5 py-1">{r.tas || "—"}<br />{r.gs || "—"}</td>
                    <td className="border border-slate-300 px-1.5 py-1">{r.mt || "—"}<br />{r.mh || "—"}</td>
                    <td className="border border-slate-300 px-1.5 py-1">{r.legDist}<br />{r.accDist}</td>
                    <td className="border border-slate-300 px-1.5 py-1">{r.legTimeMin}<br />{r.accTimeStr}</td>
                    <td className="border border-slate-300 px-1.5 py-1">{r.eto}<br />____</td>
                    <td className="border border-slate-300 px-1.5 py-1">{r.fuelUsedDisplay}<br />{r.minReqDisplay}</td>
                  </tr>
                ))}
                <tr className="bg-slate-100 font-bold">
                  <td colSpan={10} className="border border-slate-300 px-1.5 py-1">
                    RVSM: ALT DIFF LH ______ FT / SB ______ FT / RH ______ FT &nbsp; | &nbsp; Alternate: {ofp.altn1.icao} DCT
                  </td>
                </tr>
                {ofp.altnRows.map((r, i) => (
                  <tr key={`alt-${i}`} className="bg-amber-50/40">
                    <td className="border border-slate-300 px-1.5 py-1">
                      <b>{r.ident}</b> {r.airway}
                      <div className="text-[9px] text-slate-500">
                        {formatCoordDms(r.lat, true)} {formatCoordDms(r.lon, false)}
                      </div>
                    </td>
                    <td className="border border-slate-300 px-1.5 py-1">{r.fl}</td>
                    <td className="border border-slate-300 px-1.5 py-1">34 / 6</td>
                    <td className="border border-slate-300 px-1.5 py-1">{r.windStr}</td>
                    <td className="border border-slate-300 px-1.5 py-1">{r.tas}<br />{r.gs}</td>
                    <td className="border border-slate-300 px-1.5 py-1">{r.mt}</td>
                    <td className="border border-slate-300 px-1.5 py-1">{r.legDist}<br />{r.accDist}</td>
                    <td className="border border-slate-300 px-1.5 py-1">{r.legTimeMin}<br />{r.accTimeStr}</td>
                    <td className="border border-slate-300 px-1.5 py-1">____</td>
                    <td className="border border-slate-300 px-1.5 py-1">{r.fuelUsedDisplay}<br />{r.minReqDisplay}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="text-[10px] border-t border-slate-800 pt-1">
              <b>Climb:</b> {ofp.climbSummary.nm} NM in {ofp.climbSummary.time} hrs · {ofp.climbSummary.fuelDisplay} {ofp.weightUnit}
              &nbsp;&nbsp;|&nbsp;&nbsp;
              <b>Descent:</b> {ofp.descentSummary.nm} NM in {ofp.descentSummary.time} hrs · {ofp.descentSummary.fuelDisplay} {ofp.weightUnit}
            </div>
          </div>
        )}

        {page === 3 && (
          <div className="space-y-3 min-w-[680px]">
            <div className="border border-slate-400 p-2">
              <div className="font-bold text-center mb-1">DESCENT WINDS ({ofp.dest.icao})</div>
              <div className="flex justify-around text-[10.5px]">
                {ofp.descentWinds.map((d) => (
                  <span key={d.fl}><b>{d.fl}</b> {d.wind}</span>
                ))}
              </div>
            </div>

            <div className="border border-slate-400 p-2">
              <div className="font-bold text-center mb-1">ENROUTE WINDS ({ofp.weatherSource})</div>
              <table className="w-full border-collapse text-[10px]">
                <thead>
                  <tr className="bg-slate-200">
                    <th className="border border-slate-300 px-1.5 py-1 text-left">IDENT</th>
                    {["FL 260", "FL 280", "FL 300", "FL 320", "FL 340"].map((fl) => (
                      <th key={fl} className="border border-slate-300 px-1.5 py-1 text-left">{fl} W/V · TMP</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {ofp.enrouteWinds.map((row, idx) => (
                    <tr key={`${row.ident}-${idx}`}>
                      <td className="border border-slate-300 px-1.5 py-1 font-bold">{row.ident}</td>
                      {row.cols.map((c) => (
                        <td key={c.fl} className="border border-slate-300 px-1.5 py-1">
                          {c.wv} &nbsp; {c.temp}°C
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <pre className="p-2.5 bg-slate-50 border border-slate-400 text-[10.5px] leading-relaxed m-0">
              {ofp.fplMessage}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
}

/* ═══ 5. WX (Live METAR & TAF) ═══ */
export function WxBriefingPanel({ ofp, intelMap, loadingIntel, onRefreshLive, lbl }) {
  const codes = Array.from(
    new Set([ofp?.dep?.icao, ofp?.dest?.icao, ofp?.altn1?.icao, ofp?.altn2Code].filter(Boolean))
  );

  return (
    <div className="space-y-3">
      <div className="rounded-xl p-3 flex items-center justify-between gap-2" style={cardStyle}>
        <div className="text-xs font-bold flex items-center gap-2" style={{ color: "var(--text-primary)" }}>
          <Cloud className="w-4 h-4 text-sky-500" />
          <span>{lbl("تقارير الطقس الحية (METAR / TAF)", "Live Aviation Weather (METAR & TAF)")}</span>
        </div>
        <button
          type="button"
          onClick={onRefreshLive}
          disabled={loadingIntel}
          className="px-2.5 py-1 rounded-md text-xs font-semibold border inline-flex items-center gap-1 cursor-pointer"
          style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingIntel ? "animate-spin" : ""}`} />
          <span>{lbl("تحديث الطقس", "Refresh WX")}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {codes.map((icao) => {
          const intel = intelMap[icao];
          const metar = intel?.metar;
          const taf = intel?.taf;
          const cat = metar?.fltCat || "VFR";
          const catColor =
            cat === "LIFR" || cat === "IFR"
              ? "text-rose-500"
              : cat === "MVFR"
              ? "text-amber-500"
              : "text-emerald-600 dark:text-emerald-400";

          return (
            <div key={icao} className="rounded-xl p-3.5 space-y-2.5" style={cardStyle}>
              <div className="flex items-center justify-between gap-2 pb-1.5 border-b" style={{ borderColor: "var(--border-default)" }}>
                <div>
                  <span className="font-mono font-extrabold text-sm" style={{ color: "var(--text-primary)" }}>
                    {icao}
                  </span>
                  <span className="text-xs ms-2" style={{ color: "var(--text-muted)" }}>
                    {intel?.airportMeta?.name || ""}
                  </span>
                </div>
                <span className={`font-mono text-xs font-extrabold ${catColor}`}>
                  {metar ? cat : loadingIntel ? "…" : "NO DATA"}
                </span>
              </div>

              {metar ? (
                <div className="space-y-1.5">
                  <div className="grid grid-cols-4 gap-1.5 text-[11px] font-mono tabular-nums">
                    <div className="p-1.5 rounded" style={innerStyle}>
                      <div style={{ color: "var(--text-muted)" }}>WIND</div>
                      <div className="font-bold" style={{ color: "var(--text-primary)" }}>{metar.windStr || "CALM"}</div>
                    </div>
                    <div className="p-1.5 rounded" style={innerStyle}>
                      <div style={{ color: "var(--text-muted)" }}>VIS</div>
                      <div className="font-bold" style={{ color: "var(--text-primary)" }}>{metar.visib || "9999"}</div>
                    </div>
                    <div className="p-1.5 rounded" style={innerStyle}>
                      <div style={{ color: "var(--text-muted)" }}>T / DP</div>
                      <div className="font-bold" style={{ color: "var(--text-primary)" }}>
                        {metar.temp != null ? `${metar.temp}/${metar.dewp ?? "—"}°` : "—"}
                      </div>
                    </div>
                    <div className="p-1.5 rounded" style={innerStyle}>
                      <div style={{ color: "var(--text-muted)" }}>QNH</div>
                      <div className="font-bold" style={{ color: "var(--text-primary)" }}>{metar.altim || "—"}</div>
                    </div>
                  </div>
                  <div className="p-2 rounded text-[11px] font-mono break-words" style={innerStyle}>
                    <b className="text-sky-500">METAR:</b> {metar.rawOb}
                  </div>
                </div>
              ) : (
                <div className="text-xs py-2" style={{ color: "var(--text-muted)" }}>
                  {loadingIntel ? lbl("جاري جلب METAR…", "Fetching METAR…") : lbl("لا يتوفر تقرير METAR حالياً لهذا المطار", "No current METAR published for this station")}
                </div>
              )}

              {taf?.rawTAF && (
                <div className="p-2 rounded text-[11px] font-mono break-words" style={innerStyle}>
                  <b className="text-indigo-500">TAF:</b> {taf.rawTAF}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ═══ 6. NOTAMs (Live Airport NOTAMs + SIGMETs) ═══ */
export function NotamsBriefingPanel({ ofp, intelMap, loadingIntel, onRefreshLive, lbl }) {
  const codes = Array.from(
    new Set([ofp?.dep?.icao, ofp?.dest?.icao, ofp?.altn1?.icao, ofp?.altn2Code].filter(Boolean))
  );

  return (
    <div className="space-y-3">
      <div className="rounded-xl p-3 flex items-center justify-between gap-2" style={cardStyle}>
        <div className="text-xs font-bold flex items-center gap-2" style={{ color: "var(--text-primary)" }}>
          <AlertTriangle className="w-4 h-4 text-amber-500" />
          <span>{lbl("إعلانات الطيران الحية (NOTAMs & Advisories)", "Live Route & Aerodrome NOTAMs")}</span>
        </div>
        <button
          type="button"
          onClick={onRefreshLive}
          disabled={loadingIntel}
          className="px-2.5 py-1 rounded-md text-xs font-semibold border inline-flex items-center gap-1 cursor-pointer"
          style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingIntel ? "animate-spin" : ""}`} />
          <span>{lbl("تحديث NOTAMs", "Refresh")}</span>
        </button>
      </div>

      {codes.map((icao) => {
        const intel = intelMap[icao];
        const list = intel?.notams || [];
        return (
          <div key={icao} className="rounded-xl p-3.5 space-y-2" style={cardStyle}>
            <div className="flex items-center justify-between gap-2 pb-1.5 border-b" style={{ borderColor: "var(--border-default)" }}>
              <div className="font-mono font-bold text-xs" style={{ color: "var(--text-primary)" }}>
                {icao} — {list.length} {lbl("نوتام / إعلان نشط", "Active Notices")}
              </div>
              {intel?.notamSource && (
                <span className="text-[11px] font-mono" style={{ color: "var(--text-muted)" }}>
                  {intel.notamSource}
                </span>
              )}
            </div>
            {list.length === 0 ? (
              <div className="text-xs py-2 flex items-center gap-1.5" style={{ color: "var(--text-muted)" }}>
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>{lbl("لا توجد إعلانات إغلاق أو قيود مسجلة حالياً على هذا المطار", "No active closure or hazard NOTAMs returned")}</span>
              </div>
            ) : (
              <div className="space-y-2">
                {list.map((n, idx) => (
                  <div key={n.id || idx} className="p-2.5 rounded-lg text-xs space-y-1" style={innerStyle}>
                    <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                      <span className={`font-bold ${n.isClosed ? "text-rose-500" : n.isRestricted ? "text-amber-500" : "text-sky-500"}`}>
                        {n.number} · {n.classification}
                      </span>
                      <span style={{ color: "var(--text-muted)" }}>
                        {n.effectiveStart || "—"} → {n.effectiveEnd || "PERM"}
                      </span>
                    </div>
                    <div className="font-mono text-[11px] whitespace-pre-wrap" style={{ color: "var(--text-primary)" }}>
                      {n.text}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/* ═══ 7. ATC Flight Plan Interactive Editor ═══ */
export function AtcFlightPlanPanel({ ofp, cruiseFlOverride, atcRouteOverride, onChangeCruiseFl, onChangeAtcRoute, onPrintOfp, lbl }) {
  if (!ofp) return null;
  return (
    <div className="rounded-xl p-4 space-y-3" style={cardStyle}>
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b" style={{ borderColor: "var(--border-default)" }}>
        <h3 className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
          {lbl("خطة الطيران الرسمية (ATC Flight Plan)", "ICAO ATC Flight Plan (FPL)")}
        </h3>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(ofp.fplMessage).then(() =>
                showToast(lbl("تم نسخ FPL", "FPL copied"), "success")
              );
            }}
            className="px-2.5 py-1 rounded-md text-xs font-semibold border inline-flex items-center gap-1 cursor-pointer"
            style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
          >
            <Copy className="w-3.5 h-3.5" />
            <span>{lbl("نسخ", "Copy")}</span>
          </button>
          <button
            type="button"
            onClick={onPrintOfp}
            className="px-3 py-1 rounded-md text-xs font-bold text-white inline-flex items-center gap-1 cursor-pointer"
            style={{ background: "var(--brand-gradient)" }}
          >
            <Printer className="w-3.5 h-3.5" />
            <span>{lbl("طباعة", "Print")}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs">
        <div>
          <label className="block text-[11px] mb-1 font-semibold" style={{ color: "var(--text-muted)" }}>
            {lbl("مستوى العبور (Cruise FL)", "Cruise Level")}
          </label>
          <Select
            value={cruiseFlOverride || ofp.cruiseFl}
            onChange={(e) => onChangeCruiseFl(Number(e.target.value))}
            className="h-8 text-xs font-mono py-0"
          >
            {[200, 220, 240, 260, 270, 280, 290, 300, 310, 320, 330, 340, 350, 360, 370, 380, 390, 400, 410].map((fl) => (
              <option key={fl} value={fl}>
                FL{fl}
              </option>
            ))}
          </Select>
        </div>
        <div className="sm:col-span-3">
          <label className="block text-[11px] mb-1 font-semibold" style={{ color: "var(--text-muted)" }}>
            {lbl("مسار الـ ATS (Route)", "ATS Route")}
          </label>
          <Input
            value={atcRouteOverride ?? ofp.atcRoute}
            onChange={(e) => onChangeAtcRoute(e.target.value.toUpperCase())}
            className="h-8 text-xs font-mono"
          />
        </div>
      </div>

      <pre className="p-3.5 rounded-lg text-xs font-mono overflow-x-auto leading-relaxed" style={innerStyle}>
        {ofp.fplMessage}
      </pre>
    </div>
  );
}

/* Helper to open crisp chart preview modal */
function openChartPrintModal(title, svgMarkup, ofp) {
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${title} - ${ofp?.flightNo || ""}</title>
    <style>@page{size:A4;margin:8mm;}body{margin:0;background:#fff;font-family:Arial,sans-serif;}</style>
    </head><body>${svgMarkup}</body></html>`;
  const blob = new Blob([html], { type: "text/html" });
  const blobUrl = URL.createObjectURL(blob);
  openPreviewModal({ title: `${title} (${ofp?.flightNo || ""})`, blobUrl, fileName: `${title}_${ofp?.flightNo || "FLT"}.html` });
}

/* ═══ 8. Wind / T Charts (WAFC Mercator Prognostic Charts + Tables) ═══ */
export function WindTempChartsPanel({ ofp, routeWeather, onRefreshLive, lbl }) {
  if (!ofp) return null;
  const pts = ofp.weatherPoints || [];
  const levelsOrder = ["FL360", "FL340", "FL320", "FL300", "FL280", "FL260", "FL240", "FL180", "FL100", "FL050"];

  return (
    <div className="space-y-2.5">
      <WindTempPrognosticChart
        ofp={ofp}
        routeWeather={routeWeather || ofp.routeWeather}
        onRefreshLive={onRefreshLive}
        onPrintSingle={(title, svg) => openChartPrintModal(title, svg, ofp)}
        lbl={lbl}
      />

      <div className="rounded-lg p-3 space-y-2" style={cardStyle}>
        <div className="flex items-center justify-between gap-2 pb-1.5 border-b" style={{ borderColor: "var(--border-default)" }}>
          <div className="text-xs font-bold flex items-center gap-1.5" style={{ color: "var(--text-primary)" }}>
            <Wind className="w-3.5 h-3.5 text-sky-500" />
            <span>{lbl("جداول الرياح ودرجات الحرارة العليا على المسار", "Upper-Air Wind & Temperature Profile Table")}</span>
          </div>
          <span className="text-[10.5px] font-mono" style={{ color: "var(--text-muted)" }}>
            {ofp.weatherSource}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-[11px] font-mono tabular-nums">
            <thead>
              <tr style={{ borderBottom: "1px solid var(--border-default)", color: "var(--text-muted)" }}>
                <th className="py-1 px-2 text-start">FL</th>
                <th className="py-1 px-2 text-start">{ofp.dep.icao} (DEP)</th>
                <th className="py-1 px-2 text-start">MIDPOINT</th>
                <th className="py-1 px-2 text-start">{ofp.dest.icao} (DEST)</th>
              </tr>
            </thead>
            <tbody>
              {levelsOrder.map((flk) => {
                const isActive = `FL${String(ofp.cruiseFl).padStart(3, "0")}` === flk;
                return (
                  <tr
                    key={flk}
                    style={{
                      borderBottom: "1px solid var(--border-default)",
                      backgroundColor: isActive ? "rgba(14,165,233,0.10)" : undefined,
                    }}
                  >
                    <td className="py-1 px-2 font-bold" style={{ color: isActive ? "#0284c7" : "var(--text-primary)" }}>
                      {flk} {isActive ? "★" : ""}
                    </td>
                    {[0, 1, 2].map((idx) => {
                      const d = pts[idx]?.levels?.[flk];
                      return (
                        <td key={idx} className="py-1 px-2" style={{ color: "var(--text-primary)" }}>
                          {d ? `${String(d.dir).padStart(3, "0")}°/${String(d.spd).padStart(2, "0")}kt · ${d.temp}°C` : "—"}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Enroute Waypoint Wind Matrix */}
      <div className="rounded-lg p-3 space-y-1.5" style={cardStyle}>
        <div className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
          {lbl("مصفوفة الرياح على طول نقاط المسار (Enroute Winds)", "Waypoint Enroute Winds Matrix")}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[11px] font-mono tabular-nums">
            <thead>
              <tr style={{ borderBottom: "1px solid var(--border-default)", color: "var(--text-muted)" }}>
                <th className="py-1 px-2 text-start">IDENT</th>
                {["FL260", "FL280", "FL300", "FL320", "FL340"].map((fl) => (
                  <th key={fl} className="py-1 px-2 text-start">{fl}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ofp.enrouteWinds.map((row, idx) => (
                <tr key={`${row.ident}-${idx}`} style={{ borderBottom: "1px solid var(--border-default)" }}>
                  <td className="py-1 px-2 font-bold" style={{ color: "var(--text-primary)" }}>{row.ident}</td>
                  {row.cols.map((c) => (
                    <td key={c.fl} className="py-1 px-2" style={{ color: "var(--text-primary)" }}>
                      {c.wv} ({c.temp}°)
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* ═══ 9. SWX Charts (Prognostic Chart FL100-450 + ICAO SIGMETs) ═══ */
export function SwxChartsPanel({ ofp, routeWeather, lbl }) {
  if (!ofp) return null;
  const pts = ofp.weatherPoints || [];
  const sigmets = ofp.sigmets || [];

  return (
    <div className="space-y-2.5">
      <SwxPrognosticChart
        ofp={ofp}
        routeWeather={routeWeather || ofp.routeWeather}
        onPrintSingle={(title, svg) => openChartPrintModal(title, svg, ofp)}
        lbl={lbl}
      />

      <div className="rounded-lg p-3 space-y-2" style={cardStyle}>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
          {[
            { title: `${ofp.dep.icao} (DEP)`, pt: pts[0] },
            { title: `ENROUTE (MID)`, pt: pts[1] || pts[0] },
            { title: `${ofp.dest.icao} (DEST)`, pt: pts[2] || pts[0] },
          ].map((b, i) => (
            <div key={i} className="p-2 rounded-md space-y-1" style={innerStyle}>
              <div className="font-mono font-bold" style={{ color: "var(--text-primary)" }}>{b.title}</div>
              <div className="text-[10.5px] font-mono tabular-nums" style={{ color: "var(--text-muted)" }}>
                {lbl("التجمد", "Freezing")}: <b style={{ color: "var(--text-primary)" }}>{b.pt?.freezingLevelFt?.toLocaleString() || "9,800"} ft</b>
              </div>
              <div className="text-[10.5px] font-mono tabular-nums" style={{ color: "var(--text-muted)" }}>
                {lbl("السحب L/M/H", "Clouds L/M/H")}:{" "}
                <b style={{ color: "var(--text-primary)" }}>
                  {b.pt?.clouds?.low ?? 0}%/{b.pt?.clouds?.mid ?? 0}%/{b.pt?.clouds?.high ?? 0}%
                </b>
              </div>
            </div>
          ))}
        </div>

        <div className="space-y-1.5 pt-1">
          <div className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
            {lbl("تحذيرات الـ ICAO SIGMET النشطة", "Active ICAO SIGMET Advisories")} ({sigmets.length})
          </div>
          {sigmets.length === 0 ? (
            <div className="p-2 rounded text-[11px] flex items-center gap-1.5" style={innerStyle}>
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              <span style={{ color: "var(--text-muted)" }}>
                {lbl("لا توجد تحذيرات SIGMET نشطة ضمن نطاق المسار الجوي حالياً.", "No active ICAO SIGMET hazards reported along the flight corridor.")}
              </span>
            </div>
          ) : (
            sigmets.map((s) => (
              <div key={s.id} className="p-2 rounded text-[11px] font-mono space-y-0.5" style={innerStyle}>
                <div className="font-bold text-amber-500">
                  {s.fir} · {s.hazard} {s.qualifier} {s.baseFt != null ? `(${s.baseFt}–${s.topFt || "MAX"} ft)` : ""}
                </div>
                <div style={{ color: "var(--text-primary)" }}>{s.raw}</div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

/* ═══ 10. Cross Section (WAFC Vertical Profile + Wind Components) ═══ */
export function CrossSectionPanel({ ofp, routeWeather, lbl }) {
  if (!ofp) return null;
  return (
    <VerticalCrossSectionChart
      ofp={ofp}
      routeWeather={routeWeather || ofp.routeWeather}
      onPrintSingle={(title, svg) => openChartPrintModal(title, svg, ofp)}
      lbl={lbl}
    />
  );
}

/* ═══ 11. Uploaded Documents Panel ═══ */
export function UploadedDocsPanel({
  flightKey,
  docsList = [],
  onUploadDoc,
  onDeleteDoc,
  onPrintOfp,
  onDownloadOfp,
  onPrintLoadsheet,
  onOpenCompletePackage,
  lbl,
}) {
  const fileRef = useRef(null);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      showToast(lbl("حجم الملف يتجاوز 4MB", "File size exceeds 4MB limit"), "warning");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      onUploadDoc(flightKey, {
        id: `doc_${Date.now()}`,
        name: file.name,
        mime: file.type || "application/octet-stream",
        size: file.size,
        dataUrl: String(reader.result || ""),
        uploadedAt: new Date().toISOString(),
      });
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  return (
    <div className="rounded-lg p-3 space-y-2.5" style={cardStyle}>
      <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b" style={{ borderColor: "var(--border-default)" }}>
        <div className="text-xs font-bold flex items-center gap-1.5" style={{ color: "var(--text-primary)" }}>
          <FileText className="w-3.5 h-3.5 text-sky-500" />
          <span>{lbl("مستندات ملف الرحلة والمرفقات", "Flight Briefing Package & Uploaded Documents")}</span>
        </div>
        <div className="flex items-center gap-1.5">
          {onOpenCompletePackage && (
            <button
              type="button"
              onClick={onOpenCompletePackage}
              className="px-2.5 py-1 rounded text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Briefcase className="w-3 h-3" />
              <span>{lbl("ملف الرحلة الكامل", "Complete Flight Package")}</span>
            </button>
          )}
          <input ref={fileRef} type="file" accept=".pdf,image/*,.txt,.html" className="hidden" onChange={handleFileChange} />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="px-2.5 py-1 rounded text-[11px] font-bold text-white inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            style={{ background: "var(--brand-gradient)" }}
          >
            <Upload className="w-3 h-3" />
            <span>{lbl("رفع مستند", "Upload Doc")}</span>
          </button>
        </div>
      </div>

      {/* Built-in Generated Documents */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
        <div className="p-2 rounded-md flex items-center justify-between gap-2" style={innerStyle}>
          <div className="min-w-0">
            <div className="font-bold text-[11px] truncate" style={{ color: "var(--text-primary)" }}>
              {lbl("خطة الطيران التشغيلية (OFP 3 صفحات)", "Operational Flight Plan (3-Page OFP)")}
            </div>
            <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>
              {lbl("مولّد ببيانات الرحلة والطقس الحية", "Live flight & upper-air wind log")}
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button type="button" onClick={onPrintOfp} className="p-1 rounded border cursor-pointer" style={{ borderColor: "var(--border-default)" }} title="Print">
              <Printer className="w-3 h-3" />
            </button>
            <button type="button" onClick={onDownloadOfp} className="p-1 rounded border cursor-pointer" style={{ borderColor: "var(--border-default)" }} title="Download">
              <Download className="w-3 h-3" />
            </button>
          </div>
        </div>

        <div className="p-2 rounded-md flex items-center justify-between gap-2" style={innerStyle}>
          <div className="min-w-0">
            <div className="font-bold text-[11px] truncate" style={{ color: "var(--text-primary)" }}>
              {lbl("كشف الوزن والتوازن (Loadsheet PDF)", "Weight & Balance Loadsheet")}
            </div>
            <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>
              {lbl("متزامن مباشرة مع اللودشيت", "Synced live with Loadsheet W&B")}
            </div>
          </div>
          <button type="button" onClick={onPrintLoadsheet} className="p-1 rounded border cursor-pointer shrink-0" style={{ borderColor: "var(--border-default)" }} title="Print">
            <Printer className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Uploaded Files List */}
      {docsList.length === 0 ? (
        <div className="py-6 text-center text-xs" style={{ color: "var(--text-muted)" }}>
          {lbl("لا توجد ملفات مرفقة يدوياً لهذه الرحلة بعد.", "No manually uploaded documents for this flight yet.")}
        </div>
      ) : (
        <div className="space-y-1.5">
          {docsList.map((d) => (
            <div key={d.id} className="p-2.5 rounded-lg flex items-center justify-between gap-2 text-xs" style={innerStyle}>
              <div className="min-w-0">
                <div className="font-semibold truncate" style={{ color: "var(--text-primary)" }}>{d.name}</div>
                <div className="text-[11px] font-mono tabular-nums" style={{ color: "var(--text-muted)" }}>
                  {Math.round((d.size || 0) / 1024)} KB · {formatDisplayDateTime(d.uploadedAt)}Z
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => openPreviewModal({ title: d.name, blobUrl: d.dataUrl, fileName: d.name })}
                  className="p-1.5 rounded border cursor-pointer"
                  style={{ borderColor: "var(--border-default)" }}
                >
                  <Eye className="w-3.5 h-3.5" />
                </button>
                <a
                  href={d.dataUrl}
                  download={d.name}
                  className="p-1.5 rounded border inline-flex items-center"
                  style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                >
                  <Download className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => onDeleteDoc(flightKey, d.id)}
                  className="p-1.5 rounded border text-rose-500 cursor-pointer"
                  style={{ borderColor: "var(--border-default)" }}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
