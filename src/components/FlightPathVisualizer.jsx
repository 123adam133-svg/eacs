/* ═══════════════════════════════════════════════════════════
 * FLIGHT PATH VISUALIZER — Live Jeppesen Enroute + Real-Time ADS-B Map
 * Connects to /api/jeppesen-navdata (OurAirports VOR/DME/NDB + ICAO FIRs)
 * & /api/flight-plan-weather (Live Upper-Air Winds) for Auto Best Route
 * ═══════════════════════════════════════════════════════════ */
import React, { useEffect, useRef, useState, useMemo, useCallback } from "react";
import L from "leaflet";
import {
  Globe,
  Layers,
  Maximize2,
  Minimize2,
  Navigation,
  Compass,
  Gauge,
  ArrowUp,
  MapPin,
  Plane,
  Crosshair,
  CloudRain,
  Radio,
  Zap,
  Info,
  History,
  Trash2,
  Sparkles,
  Search,
  RefreshCw,
  Send,
  X,
  CheckCircle2,
  Wind,
  AlertOctagon,
  Shield,
  Clock,
} from "lucide-react";
import { AIRPORTS } from "../airports";
import { useBiText } from "../contexts";
import { showToast } from "../utils/dialog";
import { getAllAirportsList } from "../utils/airportDatabase";
import {
  KNOWN_AIRWAYS_FIXES,
  JEPPESEN_AIRWAYS,
  generateCandidateRoutesForSector,
  formatCoordDms,
  haversineNm,
  readFlightPlanRoutes,
  saveFlightPlanRoutes,
} from "../utils/flightPlanService";
import {
  fetchLiveJeppesenNavData,
  searchLiveJeppesenNavData,
  mergeJeppesenNavaids,
  fetchRealAutoRoutes,
} from "../utils/jeppesenNavService";

/* ⭐ Airport Lookup helper */
const AIRPORT_MAP = {};
if (Array.isArray(AIRPORTS)) {
  AIRPORTS.forEach((ap) => {
    if (ap.icao) AIRPORT_MAP[ap.icao.toUpperCase()] = ap;
    if (ap.iata) AIRPORT_MAP[ap.iata.toUpperCase()] = ap;
  });
}

function getAirportCoords(code) {
  if (!code) return null;
  const upper = String(code).trim().toUpperCase();
  if (AIRPORT_MAP[upper]) {
    return {
      icao: AIRPORT_MAP[upper].icao || upper,
      lat: Number(AIRPORT_MAP[upper].lat),
      lon: Number(AIRPORT_MAP[upper].lon),
      name: AIRPORT_MAP[upper].name || upper,
      city: AIRPORT_MAP[upper].city || "",
      elev: AIRPORT_MAP[upper].elev || 0,
    };
  }
  return null;
}

/* ⭐ Tile Layers including Live Jeppesen Enroute High & Low */
const TILE_LAYERS = {
  jeppesen_hi: {
    name: "Jepp Hi",
    url: "/api/map-tiles/jeppesen_hi/{z}/{x}/{y}.png?v=2",
    attribution: "&copy; Esri &copy; OpenStreetMap · Live Jeppesen NavData",
    maxZoom: 18,
    opacity: 0.88,
    bg: "#f5f6ef",
  },
  jeppesen_lo: {
    name: "Jepp Lo",
    url: "/api/map-tiles/jeppesen_lo/{z}/{x}/{y}.png?v=2",
    attribution: "&copy; Esri &copy; OpenStreetMap · Live Jeppesen NavData",
    maxZoom: 18,
    opacity: 0.88,
    bg: "#edf3eb",
  },
  dark: {
    name: "Dark",
    url: "/api/map-tiles/dark/{z}/{x}/{y}.png?v=2",
    attribution: "&copy; Esri &copy; OpenStreetMap",
    maxZoom: 19,
    opacity: 1,
    bg: "#0f172a",
  },
  satellite: {
    name: "Satellite",
    url: "/api/map-tiles/satellite/{z}/{x}/{y}.png?v=2",
    attribution: "Tiles &copy; Esri",
    maxZoom: 18,
    opacity: 1,
    bg: "#0b1120",
  },
  street: {
    name: "Standard",
    url: "/api/map-tiles/street/{z}/{x}/{y}.png?v=2",
    attribution: "&copy; OpenStreetMap",
    maxZoom: 19,
    opacity: 1,
    bg: "#e2e8f0",
  },
  topo: {
    name: "Topo",
    url: "/api/map-tiles/topo/{z}/{x}/{y}.png?v=2",
    attribution: "&copy; OpenTopoMap",
    maxZoom: 17,
    opacity: 1,
    bg: "#e2e8f0",
  },
};

/* ⭐ Helper Unit Conversions */
const mToFt = (m) => (m ? Math.round(m * 3.28084) : 0);
const msToKt = (ms) => (ms ? Math.round(ms * 1.94384) : 0);
const msToFpm = (ms) => (ms ? Math.round(ms * 196.85) : 0);

function distanceNM(lat1, lon1, lat2, lon2) {
  return haversineNm(lat1, lon1, lat2, lon2);
}

/* ⭐ Create Leaflet SVG Icon for Aircraft */
function createAircraftIcon(heading = 0, isSelected = false, callsign = "") {
  const color = isSelected ? "#f59e0b" : "#10b981";
  const glow = isSelected ? "rgba(245, 158, 11, 0.4)" : "rgba(16, 185, 129, 0.3)";

  const svgHtml = `
    <div style="position: relative; width: 44px; height: 44px; display: flex; align-items: center; justify-content: center;">
      <div style="position: absolute; width: 36px; height: 36px; border-radius: 50%; background: ${glow};"></div>
      <div style="transform: rotate(${heading}deg); transition: transform 0.5s ease-out; width: 32px; height: 32px; display: flex; align-items: center; justify-content: center; filter: drop-shadow(0 2px 4px rgba(0,0,0,0.45));">
        <svg viewBox="0 0 24 24" width="26" height="26" fill="${color}" stroke="#ffffff" stroke-width="1.2" stroke-linejoin="round">
          <path d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"/>
        </svg>
      </div>
      ${
        callsign
          ? `<div style="position: absolute; bottom: -13px; white-space: nowrap; background: rgba(15, 23, 42, 0.88); color: #ffffff; font-size: 9.5px; font-weight: 700; font-family: monospace; padding: 1px 4px; border-radius: 3px; border: 1px solid ${color};">${callsign}</div>`
          : ""
      }
    </div>
  `;

  return L.divIcon({
    html: svgHtml,
    className: "aircraft-leaflet-marker",
    iconSize: [44, 44],
    iconAnchor: [22, 22],
    popupAnchor: [0, -22],
  });
}

/* ⭐ Create Leaflet Airport Icon */
function createAirportIcon(code, type = "dep") {
  const bg = type === "dep" ? "#059669" : "#e11d48";
  const label = type === "dep" ? "DEP" : "ARR";
  const svgHtml = `
    <div style="display:flex;align-items:center;gap:3px;background:rgba(15,23,42,0.92);color:#fff;border:1.5px solid ${bg};padding:1.5px 6px;border-radius:10px;font-size:10px;font-weight:800;font-family:monospace;box-shadow:0 2px 5px rgba(0,0,0,0.35);white-space:nowrap;">
      <span style="width:7px;height:7px;border-radius:50%;background:${bg};display:inline-block;"></span>
      <span>${code}</span>
      <span style="font-size:8px;opacity:0.75;">(${label})</span>
    </div>
  `;
  return L.divIcon({
    html: svgHtml,
    className: "airport-leaflet-marker",
    iconSize: [64, 22],
    iconAnchor: [32, 11],
  });
}

export function FlightPathVisualizer({
  flights = [],
  fleet = [],
  liveData = {},
  selectedFlightId = null,
  onSelectFlight,
  onOpenFlightPlan,
  liveOnly = false,
}) {
  const lbl = useBiText();
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const baseTileLayerRef = useRef(null);
  const jeppLayerGroupRef = useRef(null);
  const flightsLayerGroupRef = useRef(null);
  const routeLayerGroupRef = useRef(null);
  const overlaysLayerGroupRef = useRef(null);
  const radarTileLayerRef = useRef(null);
  const initialBoundsFittedRef = useRef(false);

  // Chart & Overlay State (defaults to Live Jeppesen Enroute High)
  const [tileStyle, setTileStyle] = useState("jeppesen_hi");
  const [showFirs, setShowFirs] = useState(true);
  const [showAirways, setShowAirways] = useState(true);
  const [showJeppPoints, setShowJeppPoints] = useState(true);
  const [showRadar, setShowRadar] = useState(false);
  const [showJetStreams, setShowJetStreams] = useState(false);
  const [showNotams, setShowNotams] = useState(true);
  const [showAlternates, setShowAlternates] = useState(false);
  const [showHistory, setShowHistory] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const [drawerTab, setDrawerTab] = useState("telemetry");
  const [jetStreamCells, setJetStreamCells] = useState([]);
  const [loadingJetStream, setLoadingJetStream] = useState(false);

  // Live Jeppesen NavData (OurAirports VOR/DME/NDB + VATSPY Global FIR Boundaries)
  const [viewBoundsBox, setViewBoundsBox] = useState(null);
  const [liveNavData, setLiveNavData] = useState({
    navaids: [],
    firs: [],
    totalGlobalNavaids: 0,
    totalGlobalFirs: 0,
  });
  const [loadingNav, setLoadingNav] = useState(false);

  // Global Navaid / Airport Quick Search
  const [navSearchQuery, setNavSearchQuery] = useState("");
  const [remoteFixHits, setRemoteFixHits] = useState([]);

  // Auto Best Route Finder State
  const [bestRoutePanelOpen, setBestRoutePanelOpen] = useState(false);
  const [routeDepIcao, setRouteDepIcao] = useState("HLLM");
  const [routeArrIcao, setRouteArrIcao] = useState("HLLB");
  const [routeFl, setRouteFl] = useState(320);
  const [searchingRoute, setSearchingRoute] = useState(false);
  const [routeCandidates, setRouteCandidates] = useState([]);
  const [activeRouteCandidate, setActiveRouteCandidate] = useState(null);
  const [routeWeatherMeta, setRouteWeatherMeta] = useState(null);

  const [activeFlightTrails, setActiveFlightTrails] = useState(() => {
    try {
      const saved = localStorage.getItem("aeroops_flight_history_v1");
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const isJeppMode = tileStyle === "jeppesen_hi" || tileStyle === "jeppesen_lo";

  /* ⭐ Prepare flight objects with coordinates + Planned OFP vs Actual Track metrics */
  const storedFlightPlanRoutes = useMemo(() => readFlightPlanRoutes(), [flights, selectedFlightId]);

  const flightsWithCoords = useMemo(() => {
    return (flights || [])
      .map((f) => {
        if (!f) return null;
        const depCoords = getAirportCoords(f.dep);
        const arrCoords = getAirportCoords(f.arr);

        let live = f._live || null;
        if (!live && f.icao24 && liveData[String(f.icao24).toLowerCase()]) {
          live = liveData[String(f.icao24).toLowerCase()];
        }
        if (!live) {
          const flightNoStr = String(f.flightNo || "").replace(/\s+/g, "").toUpperCase();
          const regStr = String(f.acft || "").replace(/[-\s]/g, "").toUpperCase();
          for (const icao in liveData) {
            const d = liveData[icao];
            if (!d || d.sourceType !== "adsb") continue;
            const cs = String(d.callsign || "").replace(/[-\s]/g, "").toUpperCase();
            const dReg = String(d.reg || "").replace(/[-\s]/g, "").toUpperCase();
            if (
              (flightNoStr && cs && cs.includes(flightNoStr)) ||
              (regStr && ((cs && cs.includes(regStr)) || (dReg && dReg === regStr)))
            ) {
              live = d;
              break;
            }
          }
        }

        const livePos =
          live &&
          live.sourceType === "adsb" &&
          Number.isFinite(Number(live.latitude)) &&
          Number.isFinite(Number(live.longitude))
            ? { lat: Number(live.latitude), lon: Number(live.longitude) }
            : null;

        // In liveOnly mode, show ONLY flights with an active live position
        if (liveOnly && !livePos) return null;

        // Resolve OFP planned route (stored route OR automatic Jeppesen sector waypoints)
        const sectorKey = `${f.id}::main`;
        const savedOfp =
          !f.isRadarOnly
            ? storedFlightPlanRoutes?.[sectorKey] ||
              (f.flightNo ? storedFlightPlanRoutes?.[f.flightNo] : null) ||
              null
            : null;
        let plannedWaypoints = Array.isArray(savedOfp?.waypoints)
          ? savedOfp.waypoints.filter(
              (w) => Number.isFinite(Number(w.lat)) && Number.isFinite(Number(w.lon))
            )
          : [];
        if (plannedWaypoints.length < 2 && depCoords && arrCoords) {
          const midLat = (depCoords.lat + arrCoords.lat) / 2;
          const midLon = (depCoords.lon + arrCoords.lon) / 2;
          const sectorNearbyFixes = KNOWN_AIRWAYS_FIXES.filter((fx) => {
            const dTot = distanceNM(depCoords.lat, depCoords.lon, arrCoords.lat, arrCoords.lon);
            if (dTot < 80) return false;
            const dVia =
              distanceNM(depCoords.lat, depCoords.lon, fx.lat, fx.lon) +
              distanceNM(fx.lat, fx.lon, arrCoords.lat, arrCoords.lon);
            return dVia <= dTot * 1.12;
          })
            .sort(
              (a, b) =>
                distanceNM(depCoords.lat, depCoords.lon, a.lat, a.lon) -
                distanceNM(depCoords.lat, depCoords.lon, b.lat, b.lon)
            )
            .slice(0, 3);
          plannedWaypoints = [
            { ident: depCoords.icao, lat: depCoords.lat, lon: depCoords.lon, phase: "DEP" },
            ...sectorNearbyFixes.map((fx) => ({
              ident: fx.ident,
              lat: fx.lat,
              lon: fx.lon,
              phase: "CRZ",
              airway: fx.defaultAirway || "AWY",
            })),
            ...(sectorNearbyFixes.length === 0
              ? [{ ident: "TOC/CRZ", lat: midLat, lon: midLon, phase: "CRZ", airway: "DCT" }]
              : []),
            { ident: arrCoords.icao, lat: arrCoords.lat, lon: arrCoords.lon, phase: "ARR" },
          ];
        }

        // Compute Planned Distance, Flown NM, Remaining NM, ETE & ETA
        let totalPlannedNm = 0;
        for (let i = 1; i < plannedWaypoints.length; i++) {
          totalPlannedNm += distanceNM(
            plannedWaypoints[i - 1].lat,
            plannedWaypoints[i - 1].lon,
            plannedWaypoints[i].lat,
            plannedWaypoints[i].lon
          );
        }
        if (totalPlannedNm === 0 && depCoords && arrCoords) {
          totalPlannedNm = distanceNM(depCoords.lat, depCoords.lon, arrCoords.lat, arrCoords.lon);
        }
        const totalRounded = Math.round(totalPlannedNm);
        let flownNm = 0;
        let remainingNm = totalRounded;
        if (livePos && arrCoords) {
          remainingNm = Math.round(distanceNM(livePos.lat, livePos.lon, arrCoords.lat, arrCoords.lon));
          flownNm = depCoords
            ? Math.round(distanceNM(depCoords.lat, depCoords.lon, livePos.lat, livePos.lon))
            : Math.max(0, totalRounded - remainingNm);
        }
        const speedKtRaw = live?.velocity ? msToKt(live.velocity) : 0;
        const estCruiseKt = speedKtRaw >= 120 ? speedKtRaw : 430;
        const remMinutes = remainingNm > 0 ? Math.round((remainingNm / estCruiseKt) * 60) : 0;
        const eteHours = Math.floor(remMinutes / 60);
        const eteMins = remMinutes % 60;
        const eteStr =
          remMinutes > 0
            ? `${String(eteHours).padStart(2, "0")}:${String(eteMins).padStart(2, "0")}`
            : "00:00";
        const etaUtc =
          remMinutes > 0
            ? new Date(Date.now() + remMinutes * 60000).toISOString().slice(11, 16) + "Z"
            : f.sta
            ? String(f.sta).slice(11, 16) + "Z"
            : "—";

        return {
          flight: f,
          dep: depCoords,
          arr: arrCoords,
          live,
          livePos,
          plannedWaypoints,
          atcRoute: savedOfp?.atcRoute || plannedWaypoints.map((w) => w.ident).join(" → "),
          totalPlannedNm: totalRounded,
          flownNm,
          remainingNm,
          eteStr,
          etaUtc,
          hasCoords: liveOnly ? !!livePos : !!(depCoords || arrCoords || livePos),
        };
      })
      .filter(Boolean)
      .filter((x) => x.hasCoords);
  }, [flights, liveData, storedFlightPlanRoutes, liveOnly]);

  const selectedFlightObj = useMemo(() => {
    if (!selectedFlightId) return null;
    return flightsWithCoords.find((x) => x.flight?.id === selectedFlightId) || null;
  }, [flightsWithCoords, selectedFlightId]);

  // Auto-sync Best Route DEP/ARR when selecting a flight
  useEffect(() => {
    if (selectedFlightObj?.flight) {
      if (selectedFlightObj.flight.dep) setRouteDepIcao(String(selectedFlightObj.flight.dep).toUpperCase());
      if (selectedFlightObj.flight.arr) setRouteArrIcao(String(selectedFlightObj.flight.arr).toUpperCase());
    } else if (flightsWithCoords[0]?.flight) {
      const f0 = flightsWithCoords[0].flight;
      if (f0.dep && routeDepIcao === "HLLM") setRouteDepIcao(String(f0.dep).toUpperCase());
      if (f0.arr && routeArrIcao === "HLLB") setRouteArrIcao(String(f0.arr).toUpperCase());
    }
  }, [selectedFlightObj]);

  // Merged real Jeppesen fixes + live OurAirports VOR/DME/NDB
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

  /* ⭐ Load Live Jeppesen NavData for visible bounds */
  const loadLiveNavForBox = useCallback(
    async (box, refresh = false) => {
      setLoadingNav(true);
      try {
        const res = await fetchLiveJeppesenNavData({
          minLat: box.minLat,
          maxLat: box.maxLat,
          minLon: box.minLon,
          maxLon: box.maxLon,
          level: tileStyle === "jeppesen_lo" ? "LO" : tileStyle === "jeppesen_hi" ? "HI" : "ALL",
          limit: 340,
          refresh,
        });
        setLiveNavData({
          navaids: res.navaids || [],
          firs: res.firs || [],
          totalGlobalNavaids: res.totalGlobalNavaids || 0,
          totalGlobalFirs: res.totalGlobalFirs || 0,
        });
      } catch {
        // Fallback gracefully to static fixes if offline
      } finally {
        setLoadingNav(false);
      }
    },
    [tileStyle]
  );

  useEffect(() => {
    const box = viewBoundsBox || {
      minLat: 18,
      maxLat: 44,
      minLon: -4,
      maxLon: 38,
    };
    loadLiveNavForBox(box, false);
  }, [viewBoundsBox, tileStyle, loadLiveNavForBox]);

  /* ⭐ Async Global Search for VOR / NDB / Airport */
  useEffect(() => {
    const q = navSearchQuery.trim().toUpperCase();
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
  }, [navSearchQuery]);

  const navSearchResults = useMemo(() => {
    const q = navSearchQuery.trim().toUpperCase();
    if (!q) return [];
    const pool = mergeJeppesenNavaids(mergedFixes, remoteFixHits);
    const fixHits = pool
      .filter(
        (f) =>
          f.ident.includes(q) ||
          (f.name || "").toUpperCase().includes(q) ||
          (f.country || "").toUpperCase().includes(q)
      )
      .slice(0, 7)
      .map((f) => ({
        ...f,
        kind: "FIX",
        sub: `${f.type}${f.freq ? ` · ${f.freq}` : ""}${f.country ? ` · ${f.country}` : ""}`,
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
        kind: "AIRPORT",
        sub: a.name || a.icao,
      }));

    return [...fixHits, ...apHits].slice(0, 12);
  }, [navSearchQuery, mergedFixes, remoteFixHits]);

  const isMapReady = (map) =>
    Boolean(
      map &&
        map === mapInstanceRef.current &&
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

  /* ⭐ 1) Initialize Leaflet Map once */
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [30.2, 16.5],
      zoom: 5,
      zoomControl: false,
    });
    L.control.zoom({ position: "topleft" }).addTo(map);

    const jeppGroup = L.layerGroup().addTo(map);
    const overlaysGroup = L.layerGroup().addTo(map);
    const routeGroup = L.layerGroup().addTo(map);
    const flightsGroup = L.layerGroup().addTo(map);

    mapInstanceRef.current = map;
    jeppLayerGroupRef.current = jeppGroup;
    overlaysLayerGroupRef.current = overlaysGroup;
    routeLayerGroupRef.current = routeGroup;
    flightsLayerGroupRef.current = flightsGroup;

    let panTimer = null;
    map.on("moveend", () => {
      if (!isMapReady(map)) return;
      if (panTimer) clearTimeout(panTimer);
      panTimer = setTimeout(() => {
        if (!isMapReady(map)) return;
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
    });

    let observer = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(() => {
        if (
          !map ||
          map !== mapInstanceRef.current ||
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
        } catch {}
      });
      observer.observe(mapContainerRef.current);
    }

    return () => {
      if (panTimer) clearTimeout(panTimer);
      if (observer) observer.disconnect();
      mapInstanceRef.current = null;
      baseTileLayerRef.current = null;
      jeppLayerGroupRef.current = null;
      overlaysLayerGroupRef.current = null;
      routeLayerGroupRef.current = null;
      flightsLayerGroupRef.current = null;
      try {
        map.off();
        map.remove();
      } catch {}
    };
  }, []);

  /* ⭐ 2) Switch Base Tile Style without removing overlays */
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !map._mapPane) return;

    try {
      if (baseTileLayerRef.current) {
        map.removeLayer(baseTileLayerRef.current);
        baseTileLayerRef.current = null;
      }

      const cfg = TILE_LAYERS[tileStyle] || TILE_LAYERS.jeppesen_hi;
      const tileLayer = L.tileLayer(cfg.url, {
        maxZoom: cfg.maxZoom,
        attribution: cfg.attribution,
        opacity: cfg.opacity ?? 1,
      }).addTo(map);
      tileLayer.bringToBack();
      baseTileLayerRef.current = tileLayer;
    } catch {}
  }, [tileStyle]);

  /* ⭐ 3) Weather / Rain Radar Layer */
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !map._mapPane) return;

    try {
      if (showRadar) {
        if (!radarTileLayerRef.current) {
          const radarLayer = L.tileLayer(
            "https://tilecache.rainviewer.com/v2/radar/nowcast_5min/256/{z}/{x}/{y}/2/1_1.png",
            {
              opacity: 0.55,
              attribution: '&copy; <a href="https://www.rainviewer.com">RainViewer</a>',
              maxZoom: 18,
            }
          );
          radarLayer.isRadar = true;
          radarLayer.addTo(map);
          radarTileLayerRef.current = radarLayer;
        }
      } else if (radarTileLayerRef.current) {
        map.removeLayer(radarTileLayerRef.current);
        radarTileLayerRef.current = null;
      }
    } catch {}
  }, [showRadar]);

  /* ⭐ 4) Render Live Jeppesen Chart Layer (Graticule, ICAO FIRs, ATS Airways, Real VOR/NDB/Fixes) */
  useEffect(() => {
    const map = mapInstanceRef.current;
    const group = jeppLayerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    let b = null;
    if (isMapReady(map)) {
      try {
        b = map.getBounds();
      } catch {}
    }
    const minLat = viewBoundsBox?.minLat ?? (b ? b.getSouth() - 2 : 16);
    const maxLat = viewBoundsBox?.maxLat ?? (b ? b.getNorth() + 2 : 46);
    const minLon = viewBoundsBox?.minLon ?? (b ? b.getWest() - 3 : -6);
    const maxLon = viewBoundsBox?.maxLon ?? (b ? b.getEast() + 3 : 40);

    // 4a. Jeppesen 5° Lat/Lon Graticule
    if (isJeppMode) {
      for (let lat = -30; lat <= 70; lat += 5) {
        L.polyline(
          [
            [lat, -30],
            [lat, 75],
          ],
          { color: "#94a3b8", weight: 0.6, dashArray: "2 4", opacity: 0.45, interactive: false }
        ).addTo(group);
      }
      for (let lon = -30; lon <= 75; lon += 5) {
        L.polyline(
          [
            [-30, lon],
            [70, lon],
          ],
          { color: "#94a3b8", weight: 0.6, dashArray: "2 4", opacity: 0.45, interactive: false }
        ).addTo(group);
      }
    }

    // 4b. Real Live ICAO FIR Boundaries (VATSPY GeoJSON)
    if (showFirs && Array.isArray(liveNavData.firs)) {
      const crossedSet = new Set(
        (activeRouteCandidate?.firsCrossed || []).map((fc) => fc.firCode)
      );
      liveNavData.firs.forEach((fir) => {
        if (!Array.isArray(fir.polygons) || fir.polygons.length === 0) return;
        const active = crossedSet.has(fir.code);
        const strokeColor = isJeppMode
          ? active
            ? "#0f766e"
            : "#64748b"
          : active
          ? "#38bdf8"
          : "#94a3b8";

        const poly = L.polygon(fir.polygons, {
          color: strokeColor,
          weight: active ? 1.8 : 1.0,
          dashArray: isJeppMode ? "8 4 2 4" : "4 5",
          opacity: active ? 0.85 : 0.42,
          fillColor: isJeppMode ? "#0d9488" : strokeColor,
          fillOpacity: active ? 0.05 : 0.008,
        }).addTo(group);

        poly.bindPopup(
          `<div style="font:11px/1.4 monospace;color:#0f172a;">
            <b>${fir.code} — ${fir.name}</b><br/>
            <span>${fir.oceanic ? "Oceanic Control" : "Area Control Center"}</span>
          </div>`
        );

        if (Array.isArray(fir.center) && fir.center.length === 2) {
          const firHtml = isJeppMode
            ? `<div style="pointer-events:none;text-align:center;line-height:1.15;padding:1.5px 5px;border-radius:3px;background:rgba(246,247,240,0.88);border:1px solid ${
                active ? "#0f766e" : "#94a3b8"
              };color:${active ? "#0f766e" : "#475569"};font:700 8.5px monospace;white-space:nowrap;">${fir.code} ${String(fir.name || "").replace(" FIR", "")}</div>`
            : `<div style="pointer-events:none;text-align:center;line-height:1.15;padding:1.5px 5px;border-radius:4px;background:rgba(15,23,42,0.68);border:1px solid ${
                active ? "#38bdf8" : "rgba(148,163,184,0.45)"
              };color:${active ? "#e0f2fe" : "#cbd5e1"};font:700 8.5px monospace;white-space:nowrap;">${fir.code}</div>`;
          L.marker(fir.center, {
            icon: L.divIcon({
              className: "fp-fir-label",
              html: firHtml,
              iconSize: [96, 18],
              iconAnchor: [48, 9],
            }),
            interactive: false,
          }).addTo(group);
        }
      });
    }

    // 4c. Connected Jeppesen ATS Airways
    if (showAirways) {
      JEPPESEN_AIRWAYS.forEach((aw) => {
        if (tileStyle === "jeppesen_hi" && aw.level === "LO") return;
        if (tileStyle === "jeppesen_lo" && aw.level === "HI") return;

        const awCoords = aw.points.map((id) => fixLookup[id]).filter(Boolean);
        if (awCoords.length < 2) return;

        const touches = awCoords.some(
          (pt) => pt.lat >= minLat - 6 && pt.lat <= maxLat + 6 && pt.lon >= minLon - 8 && pt.lon <= maxLon + 8
        );
        if (!touches) return;

        const awColor =
          aw.level === "LO"
            ? "#15803d"
            : tileStyle === "dark" || tileStyle === "satellite"
            ? "#38bdf8"
            : "#1d4ed8";

        const line = L.polyline(
          awCoords.map((p) => [p.lat, p.lon]),
          {
            color: awColor,
            weight: isJeppMode ? 1.45 : 1.1,
            opacity: isJeppMode ? 0.65 : 0.42,
          }
        ).addTo(group);

        line.bindPopup(
          `<div style="font:11px/1.4 monospace;color:#0f172a;">
            <b>JEPPESEN AIRWAY ${aw.id}</b> (${aw.level})<br/>
            <span>MEA: FL${aw.meaFl}</span><br/>
            <span>Fixes: ${aw.points.join(" - ")}</span>
          </div>`
        );

        const midIdx = Math.floor((awCoords.length - 1) / 2);
        const aPt = awCoords[midIdx];
        const bPt = awCoords[midIdx + 1];
        if (aPt && bPt) {
          const midLat = (aPt.lat + bPt.lat) / 2;
          const midLon = (aPt.lon + bPt.lon) / 2;
          const segNm = Math.round(distanceNM(aPt.lat, aPt.lon, bPt.lat, bPt.lon));
          if (midLat >= minLat && midLat <= maxLat && midLon >= minLon && midLon <= maxLon) {
            L.marker([midLat, midLon], {
              icon: L.divIcon({
                className: "fp-aw-tag",
                html: `<div style="pointer-events:none;background:${
                  tileStyle === "dark" ? "rgba(15,23,42,0.88)" : "rgba(255,255,255,0.92)"
                };border:1px solid ${awColor};color:${awColor};font:800 8px monospace;padding:0.5px 3.5px;border-radius:2px;white-space:nowrap;">${aw.id} <span style="opacity:0.7;">${segNm}</span></div>`,
                iconSize: [52, 14],
                iconAnchor: [26, 7],
              }),
              interactive: false,
            }).addTo(group);
          }
        }
      });
    }

    // 4d. Real Jeppesen Waypoints, Live VOR/DME Hexagons & NDBs
    if (showJeppPoints) {
      const routeIdents = new Set(
        (activeRouteCandidate?.waypoints || []).map((w) => String(w.ident || "").toUpperCase())
      );
      const labelColor = tileStyle === "dark" || tileStyle === "satellite" ? "#f1f5f9" : "#0f172a";
      const badgeBg =
        tileStyle === "dark" || tileStyle === "satellite"
          ? "rgba(15,23,42,0.75)"
          : isJeppMode
          ? "rgba(246,247,240,0.88)"
          : "rgba(255,255,255,0.85)";

      mergedFixes.forEach((f) => {
        if (f.lat < minLat || f.lat > maxLat || f.lon < minLon || f.lon > maxLon) return;
        const typeU = String(f.type || "").toUpperCase();
        const isVor = typeU.includes("VOR");
        const isNdb = typeU === "NDB";
        const isComp = typeU === "COMPULSORY";
        const onRoute = routeIdents.has(f.ident);

        if (tileStyle === "jeppesen_hi" && isNdb && !onRoute) return;

        const symColor = isVor ? "#0369a1" : isNdb ? "#9d174d" : isComp ? "#0f172a" : "#475569";
        const vorSvg = `<svg width="14" height="14" viewBox="0 0 16 16"><polygon points="8,1 14,4.5 14,11.5 8,15 2,11.5 2,4.5" fill="${onRoute ? "#bae6fd" : "#ffffff"}" stroke="${symColor}" stroke-width="1.7"/><circle cx="8" cy="8" r="2" fill="${symColor}"/></svg>`;
        const ndbSvg = `<svg width="11" height="11" viewBox="0 0 14 14"><circle cx="7" cy="7" r="4.8" fill="none" stroke="${symColor}" stroke-width="1.3" stroke-dasharray="1.5 1.5"/><circle cx="7" cy="7" r="1.6" fill="${symColor}"/></svg>`;
        const compSvg = `<svg width="10" height="10" viewBox="0 0 12 12"><polygon points="6,1 11,10 1,10" fill="${symColor}" stroke="#fff" stroke-width="0.8"/></svg>`;
        const fixSvg = `<svg width="10" height="10" viewBox="0 0 12 12"><polygon points="6,1 11,10 1,10" fill="${onRoute ? "#bae6fd" : "#fff"}" stroke="${symColor}" stroke-width="1.5"/></svg>`;
        const iconSvg = isVor ? vorSvg : isNdb ? ndbSvg : isComp ? compSvg : fixSvg;

        const marker = L.marker([f.lat, f.lon], {
          icon: L.divIcon({
            className: "fp-jepp-navaid",
            html: `<div style="display:inline-flex;flex-direction:column;align-items:center;">
              ${iconSvg}
              <div style="margin-top:1px;padding:0 2.5px;border-radius:2px;background:${badgeBg};color:${labelColor};font:700 8px monospace;line-height:1.15;white-space:nowrap;border:${
                isVor ? `1px solid ${symColor}` : "none"
              };">${f.ident}${(isVor || isNdb) && f.freq ? ` <span style="color:${symColor};font-size:7px;">${f.freq}</span>` : ""}</div>
            </div>`,
            iconSize: [72, 24],
            iconAnchor: [36, 7],
          }),
        }).addTo(group);

        const awList = (fixAirwaysMap[f.ident] || [f.defaultAirway].filter(Boolean)).join(", ");
        marker.bindPopup(
          `<div style="font:11px/1.45 monospace;min-width:180px;color:#0f172a;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:3px;">
              <b style="font-size:12px;">${f.ident}</b>
              <span style="font-size:9px;background:${f.isLive ? "#dcfce7" : "#e0f2fe"};color:${
                f.isLive ? "#15803d" : "#0369a1"
              };padding:1px 5px;border-radius:3px;font-weight:700;">${f.type}${f.isLive ? " · LIVE" : ""}</span>
            </div>
            <div style="font-size:10px;color:#334155;">${f.name || f.ident}</div>
            ${f.freq ? `<div style="color:#0369a1;font-weight:700;">FREQ: ${f.freq}${String(f.freq).includes("kHz") ? "" : " MHz"}</div>` : ""}
            <div style="font-size:9.5px;color:#475569;">${formatCoordDms(f.lat, true)} ${formatCoordDms(f.lon, false)}</div>
            ${f.elevFt != null ? `<div style="font-size:9px;color:#64748b;">ELEV: ${f.elevFt} ft</div>` : ""}
            ${awList ? `<div style="font-size:9.5px;color:#0f766e;">AWY: ${awList}</div>` : ""}
          </div>`
        );
      });

      // Regional Aerodromes in Jeppesen chart
      if (isJeppMode && Array.isArray(AIRPORTS)) {
        AIRPORTS.filter(
          (a) =>
            Number.isFinite(Number(a.lat)) &&
            Number.isFinite(Number(a.lon)) &&
            a.lat >= minLat &&
            a.lat <= maxLat &&
            a.lon >= minLon &&
            a.lon <= maxLon
        )
          .slice(0, 40)
          .forEach((ap) => {
            L.marker([Number(ap.lat), Number(ap.lon)], {
              icon: L.divIcon({
                className: "fp-jepp-apt",
                html: `<div style="display:inline-flex;align-items:center;gap:2px;font:700 7.5px monospace;color:#9d174d;white-space:nowrap;">
                  <span style="width:6.5px;height:6.5px;border-radius:50%;border:1.5px solid #be185d;background:rgba(255,255,255,0.85);display:inline-block;"></span>
                  <span style="background:rgba(255,255,255,0.85);padding:0 2px;border-radius:2px;">${ap.icao}</span>
                </div>`,
                iconSize: [44, 12],
                iconAnchor: [4, 6],
              }),
            })
              .bindPopup(
                `<div style="font:11px/1.4 monospace;color:#0f172a;">
                  <b>${ap.icao}${ap.iata && ap.iata !== "—" ? ` / ${ap.iata}` : ""}</b><br/>
                  <span>${ap.name}</span><br/>
                  <span>${formatCoordDms(ap.lat, true)} ${formatCoordDms(ap.lon, false)}</span>
                </div>`
              )
              .addTo(group);
          });
      }
    }
  }, [
    liveNavData,
    mergedFixes,
    fixLookup,
    fixAirwaysMap,
    tileStyle,
    isJeppMode,
    showFirs,
    showAirways,
    showJeppPoints,
    viewBoundsBox,
    activeRouteCandidate,
  ]);

  /* ⭐ 5) Render Active Auto-Best-Route Overlay & Every Real Point on Route */
  useEffect(() => {
    const group = routeLayerGroupRef.current;
    if (!group) return;
    group.clearLayers();

    if (!activeRouteCandidate || !Array.isArray(activeRouteCandidate.waypoints) || activeRouteCandidate.waypoints.length < 2) {
      return;
    }

    const wps = activeRouteCandidate.waypoints.filter(
      (w) => Number.isFinite(Number(w.lat)) && Number.isFinite(Number(w.lon))
    );
    if (wps.length < 2) return;

    const coords = wps.map((w) => [Number(w.lat), Number(w.lon)]);

    // Outer casing + primary Jeppesen optimal magenta/emerald corridor
    L.polyline(coords, {
      color: "#ffffff",
      weight: 6.5,
      opacity: 0.78,
      interactive: false,
    }).addTo(group);

    L.polyline(coords, {
      color: activeRouteCandidate.isBestRoute ? "#059669" : "#0284c7",
      weight: 3.8,
      opacity: 0.95,
    })
      .bindPopup(
        `<div style="font:11px/1.4 monospace;color:#0f172a;">
          <b>${activeRouteCandidate.isBestRoute ? "★ OPTIMAL JEPPESEN ROUTE" : activeRouteCandidate.source}</b><br/>
          <span style="color:#0369a1;font-weight:700;">${activeRouteCandidate.atcRoute}</span><br/>
          <span>FL${activeRouteCandidate.fl} · ${activeRouteCandidate.distNm} NM · EET ${activeRouteCandidate.eetStr} · ${activeRouteCandidate.fuelKg} kg</span>
        </div>`
      )
      .addTo(group);

    // Every Real Point along the Computed Route
    wps.forEach((wp, idx) => {
      const isStart = idx === 0;
      const isEnd = idx === wps.length - 1;
      const isTocTod = wp.ident === "-TOC-" || wp.ident === "-TOD-";

      if (isStart || isEnd) {
        L.marker([wp.lat, wp.lon], {
          icon: createAirportIcon(wp.ident, isStart ? "dep" : "arr"),
          zIndexOffset: 900,
        })
          .bindPopup(
            `<div style="font:11px/1.4 monospace;color:#0f172a;">
              <b>${wp.ident}</b> (${isStart ? "DEP" : "ARR"})<br/>
              <span>${formatCoordDms(wp.lat, true)} ${formatCoordDms(wp.lon, false)}</span>
            </div>`
          )
          .addTo(group);
        return;
      }

      const bg = isTocTod ? "#f59e0b" : "#059669";
      const ptMarker = L.circleMarker([wp.lat, wp.lon], {
        radius: isTocTod ? 5 : 6.5,
        color: "#ffffff",
        weight: 2,
        fillColor: bg,
        fillOpacity: 1,
      }).addTo(group);

      ptMarker.bindTooltip(
        `<div style="font:700 10px monospace;">${wp.ident}${wp.legDist ? ` · ${wp.legDist}NM` : ""}</div>`,
        { permanent: !isTocTod, direction: "top", offset: [0, -6], className: "jepp-route-wp-tip" }
      );

      ptMarker.bindPopup(
        `<div style="font:11px/1.45 monospace;color:#0f172a;">
          <b>${wp.ident}</b> (${wp.airway || "DCT"})<br/>
          <span>Phase: ${wp.phase || "CRZ"} · FL${activeRouteCandidate.fl}</span><br/>
          <span>${formatCoordDms(wp.lat, true)} ${formatCoordDms(wp.lon, false)}</span><br/>
          <span>Leg: ${wp.legDist || 0} NM${wp.freq ? ` · FREQ: ${wp.freq}` : ""}</span>
        </div>`
      );
    });
  }, [activeRouteCandidate]);

  /* ⭐ 6) Record Rich Timestamped Trail History */
  useEffect(() => {
    if (!flightsWithCoords.length) return;
    setActiveFlightTrails((prev) => {
      let changed = false;
      const next = { ...prev };

      flightsWithCoords.forEach(({ flight, dep, live, livePos }) => {
        if (!livePos) return;
        const id = flight.id || flight.flightNo;
        const existing = Array.isArray(next[id]) ? next[id] : [];

        let baseTrail = existing;
        if (baseTrail.length === 0 && dep) {
          const steps = 4;
          const seeded = [];
          const nowTs = Date.now();
          for (let s = 0; s < steps; s++) {
            const ratio = s / steps;
            seeded.push({
              lat: dep.lat + (livePos.lat - dep.lat) * ratio,
              lon: dep.lon + (livePos.lon - dep.lon) * ratio,
              altFt:
                s === 0
                  ? 0
                  : Math.round(
                      (live?.baro_altitude ? mToFt(live.baro_altitude) : 34000) * (0.35 + ratio * 0.65)
                    ),
              speedKt: s === 0 ? 140 : live?.velocity ? msToKt(live.velocity) : 440,
              heading: Math.round(live?.true_track || 0),
              time: new Date(nowTs - (steps - s) * 15 * 60000).toISOString(),
              source: live?.sourceType || "route",
            });
          }
          baseTrail = seeded;
          changed = true;
        }

        const lastPt = baseTrail[baseTrail.length - 1];
        const latDiff = lastPt ? Math.abs((lastPt.lat ?? lastPt[0]) - livePos.lat) : 1;
        const lonDiff = lastPt ? Math.abs((lastPt.lon ?? lastPt[1]) - livePos.lon) : 1;

        if (!lastPt || latDiff > 0.002 || lonDiff > 0.002) {
          const pointObj = {
            lat: livePos.lat,
            lon: livePos.lon,
            altFt: live?.baro_altitude ? mToFt(live.baro_altitude) : 0,
            speedKt: live?.velocity ? msToKt(live.velocity) : 0,
            heading: Math.round(live?.true_track || 0),
            time: new Date().toISOString(),
            source: live?.sourceType || "adsb",
          };
          next[id] = [...baseTrail.slice(-49), pointObj];
          changed = true;
        } else if (baseTrail !== existing) {
          next[id] = baseTrail;
        }
      });

      if (changed) {
        try {
          localStorage.setItem("aeroops_flight_history_v1", JSON.stringify(next));
        } catch {}
        return next;
      }
      return prev;
    });
  }, [flightsWithCoords]);

  /* ⭐ 6b) Weather & Operational Overlays (Jet Streams, NOTAMs & Alternates) */
  useEffect(() => {
    if (!showJetStreams) return;
    let cancelled = false;
    const refDep = selectedFlightObj?.dep || flightsWithCoords[0]?.dep || { lat: 29, lon: 11 };
    const refArr = selectedFlightObj?.arr || flightsWithCoords[0]?.arr || { lat: 39, lon: 22 };
    setLoadingJetStream(true);
    fetch(
      `/api/flight-plan-weather?depLat=${refDep.lat}&depLon=${refDep.lon}&arrLat=${refArr.lat}&arrLon=${refArr.lon}`
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!cancelled && json?.ok && Array.isArray(json?.grid?.cells)) {
          setJetStreamCells(json.grid.cells);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingJetStream(false);
      });
    return () => {
      cancelled = true;
    };
  }, [showJetStreams, selectedFlightObj?.flight?.id]);

  useEffect(() => {
    const group = overlaysLayerGroupRef.current;
    if (!group) return;
    group.clearLayers();

    const allAps = getAllAirportsList();

    // A) Jet Streams / Upper Winds FL340 Layer
    if (showJetStreams && Array.isArray(jetStreamCells) && jetStreamCells.length > 0) {
      jetStreamCells.forEach((cell) => {
        const w = cell?.levels?.FL340 || cell?.levels?.FL360 || cell?.levels?.FL300;
        if (!w || !Number.isFinite(Number(cell.lat)) || !Number.isFinite(Number(cell.lon))) return;
        const spd = Math.round(Number(w.spd || 0));
        const dir = Number(w.dir || 270);
        // Wind blows FROM dir, so flow direction is (dir + 180)
        const flowDeg = (dir + 180) % 360;
        const isJetCore = spd >= 65;
        const color = isJetCore ? "#8b5cf6" : spd >= 40 ? "#06b6d4" : "#38bdf8";

        // Draw short streamline arrow vector
        const rad = (flowDeg * Math.PI) / 180;
        const lenDeg = Math.min(2.2, Math.max(0.7, spd / 42));
        const lat2 = cell.lat + Math.cos(rad) * lenDeg;
        const lon2 = cell.lon + (Math.sin(rad) * lenDeg) / Math.max(0.4, Math.cos((cell.lat * Math.PI) / 180));

        L.polyline(
          [
            [cell.lat, cell.lon],
            [lat2, lon2],
          ],
          {
            color,
            weight: isJetCore ? 3.2 : 2,
            opacity: isJetCore ? 0.88 : 0.68,
          }
        ).addTo(group);

        L.marker([cell.lat, cell.lon], {
          icon: L.divIcon({
            className: "fp-jetstream-marker",
            html: `<div style="display:flex;align-items:center;gap:2px;background:rgba(15,23,42,0.86);border:1px solid ${color};color:#fff;padding:1px 4px;border-radius:4px;font:700 8.5px monospace;white-space:nowrap;">
              <span style="display:inline-block;transform:rotate(${flowDeg}deg);color:${color};">↑</span>
              <span>${spd}kt</span>
            </div>`,
            iconSize: [44, 16],
            iconAnchor: [22, 8],
          }),
        })
          .bindPopup(
            `<div style="font:11px/1.4 monospace;color:#0f172a;">
              <b>JET STREAM / FL340</b><br/>
              <span>Wind: ${String(Math.round(dir)).padStart(3, "0")}° / ${spd} kt</span><br/>
              <span>Temp: ${w.temp != null ? `${w.temp}°C` : "—"}</span>
            </div>`
          )
          .addTo(group);
      });
    }

    // B) NOTAM Closed / Restricted Airspace Alerts
    if (showNotams && Array.isArray(allAps)) {
      allAps
        .filter((ap) => ap.notamClosed && Number.isFinite(Number(ap.lat)) && Number.isFinite(Number(ap.lon)))
        .forEach((ap) => {
          L.circle([Number(ap.lat), Number(ap.lon)], {
            radius: 45000,
            color: "#e11d48",
            weight: 1.5,
            dashArray: "4 4",
            fillColor: "#e11d48",
            fillOpacity: 0.14,
          }).addTo(group);

          L.marker([Number(ap.lat), Number(ap.lon)], {
            icon: L.divIcon({
              className: "fp-notam-marker",
              html: `<div style="background:#be123c;color:#fff;border:1.5px solid #fecdd3;padding:1.5px 5px;border-radius:4px;font:800 9px monospace;box-shadow:0 2px 5px rgba(0,0,0,0.4);white-space:nowrap;">
                ⚠ NOTAM ${ap.icao}
              </div>`,
              iconSize: [80, 18],
              iconAnchor: [40, 9],
            }),
            zIndexOffset: 750,
          })
            .bindPopup(
              `<div style="font:11px/1.45 monospace;color:#0f172a;min-width:180px;">
                <b style="color:#be123c;">⚠ NOTAM CLOSED — ${ap.icao}</b><br/>
                <span>${ap.name || ap.icao}</span><br/>
                ${ap.notamUntil ? `<span>Until: <b>${ap.notamUntil}</b></span><br/>` : ""}
                ${ap.notamNote ? `<span style="color:#9f1239;">${ap.notamNote}</span>` : ""}
              </div>`
            )
            .addTo(group);
        });
    }

    // C) Operational Alternates Overlay (nearest open airports near active flights)
    if (showAlternates && Array.isArray(allAps) && flightsWithCoords.length > 0) {
      const targetFlights = selectedFlightObj ? [selectedFlightObj] : flightsWithCoords.slice(0, 4);
      const shownAltnIcaos = new Set();

      targetFlights.forEach((item) => {
        const refPos = item.livePos || item.arr || item.dep;
        if (!refPos) return;
        const exclude = new Set([
          String(item.flight.dep || "").toUpperCase(),
          String(item.flight.arr || "").toUpperCase(),
        ]);

        const candidates = allAps
          .filter(
            (ap) =>
              !ap.notamClosed &&
              Number.isFinite(Number(ap.lat)) &&
              Number.isFinite(Number(ap.lon)) &&
              !exclude.has(String(ap.icao || "").toUpperCase())
          )
          .map((ap) => ({
            ...ap,
            distNm: Math.round(distanceNM(refPos.lat, refPos.lon, Number(ap.lat), Number(ap.lon))),
          }))
          .filter((ap) => ap.distNm >= 20 && ap.distNm <= 380)
          .sort((a, b) => a.distNm - b.distNm)
          .slice(0, 3);

        candidates.forEach((altn) => {
          L.polyline(
            [
              [refPos.lat, refPos.lon],
              [Number(altn.lat), Number(altn.lon)],
            ],
            {
              color: "#14b8a6",
              weight: 1.5,
              dashArray: "5 5",
              opacity: 0.78,
            }
          ).addTo(group);

          if (!shownAltnIcaos.has(altn.icao)) {
            shownAltnIcaos.add(altn.icao);
            L.marker([Number(altn.lat), Number(altn.lon)], {
              icon: L.divIcon({
                className: "fp-altn-marker",
                html: `<div style="background:rgba(15,23,42,0.9);color:#5eead4;border:1.5px solid #14b8a6;padding:1.5px 5px;border-radius:6px;font:800 9px monospace;white-space:nowrap;">
                  ALTN ${altn.icao} · ${altn.distNm}NM
                </div>`,
                iconSize: [96, 18],
                iconAnchor: [48, 9],
              }),
            })
              .bindPopup(
                `<div style="font:11px/1.4 monospace;color:#0f172a;">
                  <b style="color:#0f766e;">DIVERSION ALTERNATE: ${altn.icao}</b><br/>
                  <span>${altn.name || altn.icao}</span><br/>
                  <span>Dist from track: <b>${altn.distNm} NM</b></span><br/>
                  ${altn.runways?.[0] ? `<span>RWY: ${altn.runways[0]}</span>` : ""}
                </div>`
              )
              .addTo(group);
          }
        });
      });
    }
  }, [showJetStreams, showNotams, showAlternates, jetStreamCells, flightsWithCoords, selectedFlightObj]);

  /* ⭐ 7) Render Live ADS-B Flights, Planned OFP vs Actual Tracks, Waypoints & Airports */
  useEffect(() => {
    const map = mapInstanceRef.current;
    const layerGroup = flightsLayerGroupRef.current;
    if (!map || !layerGroup) return;

    layerGroup.clearLayers();
    const boundsPoints = [];

    flightsWithCoords.forEach(({ flight, dep, arr, live, livePos, plannedWaypoints }) => {
      const isSelected = selectedFlightId === flight.id;
      const id = flight.id || flight.flightNo;

      if (dep) {
        boundsPoints.push([dep.lat, dep.lon]);
        const depMarker = L.marker([dep.lat, dep.lon], {
          icon: createAirportIcon(flight.dep || "DEP", "dep"),
        });
        depMarker.bindTooltip(`<b>Departure:</b> ${dep.name || flight.dep}`, { direction: "top" });
        layerGroup.addLayer(depMarker);
      }

      if (arr) {
        boundsPoints.push([arr.lat, arr.lon]);
        const arrMarker = L.marker([arr.lat, arr.lon], {
          icon: createAirportIcon(flight.arr || "ARR", "arr"),
        });
        arrMarker.bindTooltip(`<b>Arrival:</b> ${arr.name || flight.arr}`, { direction: "top" });
        layerGroup.addLayer(arrMarker);
      }

      // Draw OFP Planned Route (Sky Blue dashed line + Waypoint markers)
      if (Array.isArray(plannedWaypoints) && plannedWaypoints.length >= 2) {
        const plannedCoords = plannedWaypoints.map((w) => [Number(w.lat), Number(w.lon)]);
        const plannedLine = L.polyline(plannedCoords, {
          color: "#38bdf8",
          weight: isSelected ? 2.6 : 1.7,
          opacity: isSelected ? 0.9 : 0.55,
          dashArray: "7 5",
        });
        plannedLine.on("click", () => onSelectFlight?.(flight));
        layerGroup.addLayer(plannedLine);

        if (isSelected) {
          plannedWaypoints.slice(1, -1).forEach((wp) => {
            const wpDot = L.circleMarker([Number(wp.lat), Number(wp.lon)], {
              radius: 4.5,
              color: "#ffffff",
              weight: 1.5,
              fillColor: "#0284c7",
              fillOpacity: 1,
            });
            wpDot.bindTooltip(
              `<div style="font:700 9.5px monospace;">OFP ${wp.ident}</div>`,
              { permanent: true, direction: "top", offset: [0, -5] }
            );
            layerGroup.addLayer(wpDot);
          });
        }
      } else if (dep && arr) {
        const fallbackLine = L.polyline(
          [
            [dep.lat, dep.lon],
            [arr.lat, arr.lon],
          ],
          {
            color: "#38bdf8",
            weight: isSelected ? 2.4 : 1.6,
            opacity: 0.55,
            dashArray: "6 5",
          }
        );
        fallbackLine.on("click", () => onSelectFlight?.(flight));
        layerGroup.addLayer(fallbackLine);
      }

      // Remaining vector from livePos -> ARR
      if (livePos && arr) {
        const remLine = L.polyline(
          [
            [livePos.lat, livePos.lon],
            [arr.lat, arr.lon],
          ],
          {
            color: isSelected ? "#f59e0b" : "#94a3b8",
            weight: isSelected ? 2.0 : 1.2,
            opacity: isSelected ? 0.78 : 0.4,
            dashArray: "3 6",
          }
        );
        layerGroup.addLayer(remLine);
      }

      // Draw Actual ADS-B / ACARS Flown Track (Solid Emerald / Amber)
      const rawTrail = activeFlightTrails[id] || [];
      if (showHistory && rawTrail.length > 0) {
        const trailCoords = rawTrail.map((pt) => (Array.isArray(pt) ? pt : [pt.lat, pt.lon]));
        if (trailCoords.length > 1) {
          L.polyline(trailCoords, {
            color: isSelected ? "#f59e0b" : "#10b981",
            weight: isSelected ? 3.4 : 2.3,
            opacity: 0.92,
          }).addTo(layerGroup);
        }
        rawTrail.slice(0, -1).forEach((pt, pIdx) => {
          const lat = Array.isArray(pt) ? pt[0] : pt.lat;
          const lon = Array.isArray(pt) ? pt[1] : pt.lon;
          const timeLabel = pt.time ? `${pt.time.slice(11, 16)}Z` : `#${pIdx + 1}`;
          const dot = L.circleMarker([lat, lon], {
            radius: isSelected ? 4 : 3,
            color: "#ffffff",
            weight: 1,
            fillColor: isSelected ? "#f59e0b" : "#10b981",
            fillOpacity: 0.9,
          });
          dot.bindTooltip(
            `<div style="font-family:monospace;font-size:10.5px;"><b>${flight.flightNo || "Track"} · ${timeLabel}</b><br/>ALT: ${
              pt.altFt ? `${pt.altFt.toLocaleString()} ft` : "—"
            } · SPD: ${pt.speedKt || "—"} kt</div>`,
            { direction: "top" }
          );
          dot.on("click", () => {
            onSelectFlight?.(flight);
            setDrawerTab("history");
          });
          layerGroup.addLayer(dot);
        });
      }

      if (livePos) {
        boundsPoints.push([livePos.lat, livePos.lon]);
        const heading = live?.true_track || 0;
        const callsign = live?.callsign || flight.flightNo || "";
        const acMarker = L.marker([livePos.lat, livePos.lon], {
          icon: createAircraftIcon(heading, isSelected, callsign),
          zIndexOffset: isSelected ? 1000 : 500,
        });

        const altFt = live?.baro_altitude ? mToFt(live.baro_altitude) : null;
        const speedKt = live?.velocity ? msToKt(live.velocity) : null;
        const vrate = live?.vertical_rate ? msToFpm(live.vertical_rate) : 0;
        const fl = altFt ? `FL${Math.round(altFt / 100)}` : "—";

        acMarker.bindPopup(`
          <div style="font-family:system-ui,sans-serif;padding:4px;color:#0f172a;min-width:180px;">
            <div style="font-weight:800;font-size:14px;color:#0284c7;margin-bottom:2px;">✈️ ${
              flight.flightNo || callsign
            }</div>
            <div style="font-size:11px;color:#64748b;margin-bottom:8px;">${flight.dep || "—"} ➔ ${
              flight.arr || "—"
            } (${flight.acft || "Aircraft"})</div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;font-size:11px;background:#f8fafc;padding:6px;border-radius:6px;">
              <div><b>Altitude:</b><br/><span style="font-family:monospace;color:#0284c7;">${
                altFt ? `${altFt.toLocaleString()} ft (${fl})` : "—"
              }</span></div>
              <div><b>Speed:</b><br/><span style="font-family:monospace;color:#059669;">${
                speedKt ? `${speedKt} kt` : "—"
              }</span></div>
              <div><b>Heading:</b><br/><span style="font-family:monospace;">${
                heading ? `${Math.round(heading)}°` : "—"
              }</span></div>
              <div><b>V/S:</b><br/><span style="font-family:monospace;color:${
                vrate > 0 ? "#059669" : vrate < 0 ? "#dc2626" : "#64748b"
              }">${vrate > 0 ? "+" : ""}${vrate} fpm</span></div>
            </div>
            <div style="font-size:10px;color:#94a3b8;margin-top:6px;">${formatCoordDms(
              livePos.lat,
              true
            )} ${formatCoordDms(livePos.lon, false)}</div>
          </div>
        `);
        acMarker.on("click", () => onSelectFlight?.(flight));
        layerGroup.addLayer(acMarker);
      }
    });

    if (boundsPoints.length > 0 && !selectedFlightId && !initialBoundsFittedRef.current && !activeRouteCandidate && isMapReady(map)) {
      initialBoundsFittedRef.current = true;
      try {
        map.fitBounds(L.latLngBounds(boundsPoints), { padding: [50, 50], maxZoom: 7 });
      } catch {}
    }
  }, [flightsWithCoords, selectedFlightId, activeFlightTrails, showHistory, activeRouteCandidate]);

  /* ⭐ 7b) Smoothly fly to selected live aircraft */
  const lastCenteredSelectionRef = useRef(null);
  useEffect(() => {
    if (!selectedFlightId || lastCenteredSelectionRef.current === selectedFlightId) return;
    const item = flightsWithCoords.find((x) => x.flight?.id === selectedFlightId);
    const map = mapInstanceRef.current;
    if (item?.livePos && isMapReady(map)) {
      lastCenteredSelectionRef.current = selectedFlightId;
      try {
        map.flyTo([item.livePos.lat, item.livePos.lon], Math.max(map.getZoom(), 7), {
          duration: 0.75,
        });
      } catch {}
    }
  }, [selectedFlightId, flightsWithCoords]);

  /* ⭐ Automatic Best Route Search (Live Winds + Live OurAirports VOR/DME/NDB) */
  const handleRunAutoBestRoute = async (overrideDep, overrideArr, overrideFl) => {
    const depCode = String(overrideDep || routeDepIcao || "").trim().toUpperCase();
    const arrCode = String(overrideArr || routeArrIcao || "").trim().toUpperCase();
    const flNum = Math.max(100, Math.min(450, Number(overrideFl ?? routeFl) || 320));

    const depInfo = getAirportCoords(depCode);
    const arrInfo = getAirportCoords(arrCode);

    if (!depInfo || !arrInfo) {
      showToast(
        lbl("يرجى إدخال رموز مطارات ICAO صحيحة (مثل HLLM و HLLB)", "Please enter valid ICAO airport codes"),
        "warning"
      );
      return;
    }

    setBestRoutePanelOpen(true);
    setSearchingRoute(true);

    try {
      const minLat = Math.min(depInfo.lat, arrInfo.lat) - 6;
      const maxLat = Math.max(depInfo.lat, arrInfo.lat) + 6;
      const minLon = Math.min(depInfo.lon, arrInfo.lon) - 7;
      const maxLon = Math.max(depInfo.lon, arrInfo.lon) + 7;

      const [wxRes, navRes, realRoutesRes] = await Promise.allSettled([
        fetch(
          `/api/flight-plan-weather?depLat=${depInfo.lat}&depLon=${depInfo.lon}&arrLat=${arrInfo.lat}&arrLon=${arrInfo.lon}&refresh=1`
        ).then((r) => (r.ok ? r.json() : null)),
        fetchLiveJeppesenNavData({ minLat, maxLat, minLon, maxLon, level: "ALL", limit: 360 }),
        fetchRealAutoRoutes({
          from: depCode,
          to: arrCode,
          depLat: depInfo.lat,
          depLon: depInfo.lon,
          arrLat: arrInfo.lat,
          arrLon: arrInfo.lon,
        }),
      ]);

      const wxJson = wxRes.status === "fulfilled" && wxRes.value?.ok ? wxRes.value : null;
      const realRoutes =
        realRoutesRes.status === "fulfilled" && Array.isArray(realRoutesRes.value)
          ? realRoutesRes.value
          : [];
      const corridorNavaids =
        navRes.status === "fulfilled" && Array.isArray(navRes.value?.navaids)
          ? navRes.value.navaids
          : [];

      if (navRes.status === "fulfilled" && navRes.value) {
        setLiveNavData((prev) => ({
          navaids: mergeJeppesenNavaids(prev.navaids, corridorNavaids),
          firs: navRes.value.firs?.length ? navRes.value.firs : prev.firs,
          totalGlobalNavaids: navRes.value.totalGlobalNavaids || prev.totalGlobalNavaids,
          totalGlobalFirs: navRes.value.totalGlobalFirs || prev.totalGlobalFirs,
        }));
      }

      const combinedLive = mergeJeppesenNavaids(liveNavData.navaids, corridorNavaids);
      setRouteWeatherMeta(wxJson);

      const candidates = generateCandidateRoutesForSector({
        depInfo,
        arrInfo,
        activeFl: flNum,
        perf: {},
        routeWeather: wxJson,
        companyRoutes: [],
        targetType: "dest",
        liveNavaids: combinedLive,
        liveAutoRoutes: realRoutes,
      });

      setRouteCandidates(candidates);
      const best = candidates.find((c) => c.isBestRoute) || candidates[0] || null;
      setActiveRouteCandidate(best);

      if (best && isMapReady(mapInstanceRef.current)) {
        const wps = (best.waypoints || []).filter(
          (w) => Number.isFinite(Number(w.lat)) && Number.isFinite(Number(w.lon))
        );
        if (wps.length >= 2) {
          try {
            mapInstanceRef.current.flyToBounds(
              L.latLngBounds(wps.map((w) => [Number(w.lat), Number(w.lon)])),
              { padding: [55, 55], maxZoom: 8, duration: 0.9 }
            );
          } catch {}
        }
        showToast(
          lbl(
            `تم حساب أفضل مسار (${best.distNm} NM · ${best.fuelKg} kg): ${best.atcRoute}`,
            `Best Route computed (${best.distNm} NM · ${best.fuelKg} kg): ${best.atcRoute}`
          ),
          "success"
        );
      }
    } catch {
      showToast(lbl("تعذر تحديث بيانات المسار", "Failed to compute live route"), "error");
    } finally {
      setSearchingRoute(false);
    }
  };

  /* ⭐ Send Optimal Route directly to Flight Plan Module */
  const handleSendToFlightPlan = (cand = activeRouteCandidate) => {
    if (!cand) return;
    const depCode = String(routeDepIcao || "").trim().toUpperCase();
    const arrCode = String(routeArrIcao || "").trim().toUpperCase();
    const sectorKey = selectedFlightObj?.flight
      ? `${selectedFlightObj.flight.id}::main`
      : null;

    const existing = readFlightPlanRoutes();
    const routeEntry = {
      routeMode: "auto",
      selectedAutoRouteId: cand.id,
      cruiseFl: cand.fl,
      atcRoute: cand.atcRoute,
      waypoints: cand.waypoints,
    };

    const nextMap = { ...existing };
    if (sectorKey) nextMap[sectorKey] = routeEntry;
    if (selectedFlightObj?.flight?.flightNo) {
      nextMap[selectedFlightObj.flight.flightNo] = routeEntry;
    }
    saveFlightPlanRoutes(nextMap);

    try {
      window.localStorage.setItem(
        "aeroops.pendingFlightPlanTarget",
        JSON.stringify({
          sectorKey,
          flightNo: selectedFlightObj?.flight?.flightNo || "",
          dep: depCode,
          arr: arrCode,
        })
      );
      window.dispatchEvent(new CustomEvent("aeroops:open-flight-plan"));
    } catch {}

    showToast(
      lbl("تم حفظ المسار الأفضل وفتحه في خطة الطيران", "Best route sent to Flight Plan"),
      "success"
    );
    onOpenFlightPlan?.(sectorKey, routeEntry, { dep: depCode, arr: arrCode });
  };

  /* ⭐ Center on selected flight or fit fleet */
  const handleCenterSelected = () => {
    const map = mapInstanceRef.current;
    if (!isMapReady(map) || !selectedFlightId) return;
    const item = flightsWithCoords.find((x) => x.flight.id === selectedFlightId);
    if (!item) return;
    try {
      if (item.livePos) {
        map.flyTo([item.livePos.lat, item.livePos.lon], 8, { duration: 1.0 });
      } else if (item.dep) {
        map.flyTo([item.dep.lat, item.dep.lon], 7, { duration: 1.0 });
      }
    } catch {}
  };

  const handleFitFleet = () => {
    const map = mapInstanceRef.current;
    if (!isMapReady(map)) return;
    const points = [];
    flightsWithCoords.forEach(({ dep, arr, livePos }) => {
      if (dep) points.push([dep.lat, dep.lon]);
      if (arr) points.push([arr.lat, arr.lon]);
      if (livePos) points.push([livePos.lat, livePos.lon]);
    });
    if (points.length > 0) {
      try {
        map.flyToBounds(L.latLngBounds(points), { padding: [45, 45], maxZoom: 7 });
      } catch {}
    }
  };

  const handleFlyToSearchHit = (item) => {
    setNavSearchQuery("");
    const map = mapInstanceRef.current;
    if (!isMapReady(map) || !Number.isFinite(Number(item.lat)) || !Number.isFinite(Number(item.lon))) return;
    try {
      map.flyTo([Number(item.lat), Number(item.lon)], 8, { duration: 0.75 });
      L.popup()
        .setLatLng([Number(item.lat), Number(item.lon)])
        .setContent(
          `<div style="font:11px/1.4 monospace;color:#0f172a;">
            <b>${item.ident}</b> (${item.type})<br/>
            <span>${item.name || item.ident}</span><br/>
            ${item.freq ? `<span>FREQ: ${item.freq}</span><br/>` : ""}
            <span>${formatCoordDms(item.lat, true)} ${formatCoordDms(item.lon, false)}</span>
          </div>`
        )
        .openOn(map);
    } catch {}
  };

  const visibleWaypoints = useMemo(
    () =>
      (activeRouteCandidate?.waypoints || []).filter(
        (w) => Number.isFinite(Number(w.lat)) && Number.isFinite(Number(w.lon))
      ),
    [activeRouteCandidate]
  );

  return (
    <div
      className={`bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden shadow-lg transition-all ${
        fullscreen ? "fixed inset-0 z-50 rounded-none h-screen flex flex-col" : "relative"
      }`}
    >
      {/* Datalist of ICAO Airports for quick DEP/ARR input */}
      <datalist id="radar-jepp-airports">
        {(Array.isArray(AIRPORTS) ? AIRPORTS : []).map((ap, idx) => (
          <option key={`${ap.icao}-${idx}`} value={ap.icao}>
            {ap.icao} {ap.iata && ap.iata !== "—" ? `(${ap.iata})` : ""} — {ap.name}
          </option>
        ))}
      </datalist>

      {/* ═══ Map Bar / Header ═══ */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-slate-700 bg-slate-900 text-white">
        <div className="flex items-center gap-2">
          <Globe className="w-4 h-4 text-sky-400 shrink-0" />
          <span className="text-xs font-bold tracking-wide whitespace-nowrap">
            {lbl("خريطة جيبسن والرادار الحي", "Live Jeppesen Enroute & Radar")} ({flightsWithCoords.length})
          </span>
          {liveNavData.totalGlobalNavaids > 0 && (
            <span className="hidden xl:inline-block text-[10px] font-mono text-emerald-300 bg-emerald-950/70 border border-emerald-700/60 px-1.5 py-0.5 rounded whitespace-nowrap">
              {liveNavData.navaids.length} NAV · {liveNavData.firs.length} FIRs LIVE
            </span>
          )}
        </div>

        {/* Global Navaid / Airport Quick Search */}
        <div className="relative w-52 sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute start-2.5 top-2 pointer-events-none" />
          <input
            value={navSearchQuery}
            onChange={(e) => setNavSearchQuery(e.target.value)}
            placeholder={lbl("بحث نقطة جيبسن / VOR / مطار...", "Search VOR / NDB / Airport...")}
            className="w-full h-7 ps-7 pe-6 rounded bg-slate-800 border border-slate-700 text-[11px] font-mono text-white placeholder:text-slate-400 outline-none focus:border-sky-500"
          />
          {navSearchQuery && (
            <button
              type="button"
              onClick={() => setNavSearchQuery("")}
              className="absolute end-1.5 top-1.5 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          {navSearchResults.length > 0 && (
            <div className="absolute start-0 end-0 top-8 z-[600] rounded-lg bg-slate-900 border border-slate-700 shadow-2xl max-h-60 overflow-y-auto divide-y divide-slate-800">
              {navSearchResults.map((hit, idx) => (
                <button
                  key={`${hit.ident}-${idx}`}
                  type="button"
                  onClick={() => handleFlyToSearchHit(hit)}
                  className="w-full px-2.5 py-1.5 text-start hover:bg-slate-800 flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="font-mono text-[11px] font-bold text-sky-300">
                      {hit.ident} <span className="text-[9px] text-slate-400">({hit.type})</span>
                    </div>
                    <div className="text-[10px] text-slate-400 truncate">{hit.sub}</div>
                  </div>
                  <span className="text-[9.5px] font-mono text-emerald-400 shrink-0">
                    {formatCoordDms(hit.lat, true)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap text-xs">
          {/* Tile Selector including Live Jeppesen Hi / Lo */}
          <div className="flex items-center gap-0.5 bg-slate-800 border border-slate-700 rounded-lg p-0.5">
            <Layers className="w-3.5 h-3.5 text-slate-400 mx-1 hidden sm:block" />
            {[
              { id: "jeppesen_hi", label: lbl("جيبسن علوي", "Jepp Hi") },
              { id: "jeppesen_lo", label: lbl("جيبسن سفلي", "Jepp Lo") },
              { id: "dark", label: "Dark" },
              { id: "satellite", label: "Sat" },
              { id: "street", label: "Map" },
              { id: "topo", label: "Topo" },
            ].map((tItem) => (
              <button
                key={tItem.id}
                type="button"
                onClick={() => setTileStyle(tItem.id)}
                className={`px-2 py-0.5 rounded text-[10.5px] font-bold transition cursor-pointer whitespace-nowrap ${
                  tileStyle === tItem.id
                    ? "bg-sky-600 text-white"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                {tItem.label}
              </button>
            ))}
          </div>

          {/* Jeppesen Overlays Toggles */}
          <div className="flex items-center gap-1">
            {[
              { key: "firs", label: "FIRs", active: showFirs, toggle: () => setShowFirs((v) => !v) },
              { key: "awy", label: "AWY", active: showAirways, toggle: () => setShowAirways((v) => !v) },
              { key: "pts", label: lbl("النقاط", "VOR/FIX"), active: showJeppPoints, toggle: () => setShowJeppPoints((v) => !v) },
            ].map((b) => (
              <button
                key={b.key}
                type="button"
                onClick={b.toggle}
                className={`px-2 py-1 rounded text-[10.5px] font-bold border transition cursor-pointer whitespace-nowrap ${
                  b.active
                    ? "bg-teal-600 border-teal-500 text-white"
                    : "bg-slate-800 border-slate-700 text-slate-400 hover:text-white"
                }`}
              >
                {b.label}
              </button>
            ))}
          </div>

          {/* Refresh Live Navdata */}
          <button
            type="button"
            onClick={() =>
              loadLiveNavForBox(
                viewBoundsBox || { minLat: 18, maxLat: 44, minLon: -4, maxLon: 38 },
                true
              )
            }
            className="p-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg text-sky-300 transition cursor-pointer"
            title={lbl("تحديث نقاط جيبسن الحية", "Refresh Live Jeppesen Navaids")}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingNav ? "animate-spin" : ""}`} />
          </button>

          {/* Auto Best Route Finder Toggle */}
          <button
            type="button"
            onClick={() => setBestRoutePanelOpen((v) => !v)}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition cursor-pointer whitespace-nowrap ${
              bestRoutePanelOpen || activeRouteCandidate
                ? "bg-emerald-600 border-emerald-500 text-white shadow"
                : "bg-slate-800 border-slate-700 text-emerald-300 hover:bg-slate-700"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{lbl("أفضل مسار أوتوماتيكي", "Best Route")}</span>
          </button>

          {/* History Toggle */}
          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            className={`flex items-center gap-1 px-2 py-1 rounded-lg border text-[10.5px] font-bold transition cursor-pointer whitespace-nowrap ${
              showHistory
                ? "bg-amber-600 border-amber-500 text-white"
                : "bg-slate-800 border-slate-700 text-slate-300"
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span className="hidden md:inline">{lbl("السجل", "History")}</span>
          </button>

          {/* Weather Radar Toggle */}
          <button
            type="button"
            onClick={() => setShowRadar(!showRadar)}
            className={`flex items-center gap-1 px-2 py-1 rounded-lg border text-[10.5px] font-bold transition cursor-pointer whitespace-nowrap ${
              showRadar
                ? "bg-sky-600 border-sky-500 text-white"
                : "bg-slate-800 border-slate-700 text-slate-300"
            }`}
          >
            <CloudRain className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">WX Radar</span>
          </button>

          {/* Jet Streams Toggle */}
          <button
            type="button"
            onClick={() => setShowJetStreams((v) => !v)}
            className={`flex items-center gap-1 px-2 py-1 rounded-lg border text-[10.5px] font-bold transition cursor-pointer whitespace-nowrap ${
              showJetStreams
                ? "bg-violet-600 border-violet-500 text-white"
                : "bg-slate-800 border-slate-700 text-slate-300"
            }`}
            title={lbl("التيارات النفاثة والرياح العلوية", "Jet Streams & Upper Winds")}
          >
            <Wind className={`w-3.5 h-3.5 ${loadingJetStream ? "animate-spin" : ""}`} />
            <span className="hidden lg:inline">{lbl("التيارات", "Jet Stream")}</span>
          </button>

          {/* NOTAM Layer Toggle */}
          <button
            type="button"
            onClick={() => setShowNotams((v) => !v)}
            className={`flex items-center gap-1 px-2 py-1 rounded-lg border text-[10.5px] font-bold transition cursor-pointer whitespace-nowrap ${
              showNotams
                ? "bg-rose-600 border-rose-500 text-white"
                : "bg-slate-800 border-slate-700 text-slate-300"
            }`}
            title={lbl("طبقة إغلاقات النوتام والمجال الجوي", "NOTAM & Airspace Alerts")}
          >
            <AlertOctagon className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">NOTAM</span>
          </button>

          {/* Alternates Overlay Toggle */}
          <button
            type="button"
            onClick={() => setShowAlternates((v) => !v)}
            className={`flex items-center gap-1 px-2 py-1 rounded-lg border text-[10.5px] font-bold transition cursor-pointer whitespace-nowrap ${
              showAlternates
                ? "bg-teal-600 border-teal-500 text-white"
                : "bg-slate-800 border-slate-700 text-slate-300"
            }`}
            title={lbl("المطارات البديلة القريبة", "Diversion Alternates")}
          >
            <Shield className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">{lbl("البدائل", "Alternates")}</span>
          </button>

          {/* Center Fleet */}
          <button
            type="button"
            onClick={handleFitFleet}
            className="flex items-center gap-1 px-2 py-1 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg text-slate-200 text-[10.5px] font-bold transition cursor-pointer"
            title="Fit bounds to active fleet"
          >
            <Crosshair className="w-3.5 h-3.5 text-sky-400" />
          </button>

          {/* Fullscreen */}
          <button
            type="button"
            onClick={() => setFullscreen(!fullscreen)}
            className="p-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg text-slate-200 transition cursor-pointer"
          >
            {fullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* ═══ Auto Best Route Interactive Search Toolbar & Results ═══ */}
      {bestRoutePanelOpen && (
        <div className="bg-slate-900/95 text-white border-b border-slate-700 px-3 py-2 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-400">
              <Navigation className="w-4 h-4" />
              <span>{lbl("بحث أوتوماتيكي لأفضل مسار جوي (رياح + نقاط جيبسن):", "Auto Best Route Search:")}</span>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <input
                list="radar-jepp-airports"
                value={routeDepIcao}
                onChange={(e) => setRouteDepIcao(e.target.value.toUpperCase())}
                placeholder="DEP"
                className="w-20 h-7 px-2 rounded bg-slate-800 border border-slate-600 font-mono text-xs font-bold uppercase text-emerald-300 outline-none focus:border-emerald-500"
              />
              <span className="text-slate-400 text-xs">➔</span>
              <input
                list="radar-jepp-airports"
                value={routeArrIcao}
                onChange={(e) => setRouteArrIcao(e.target.value.toUpperCase())}
                placeholder="ARR"
                className="w-20 h-7 px-2 rounded bg-slate-800 border border-slate-600 font-mono text-xs font-bold uppercase text-rose-300 outline-none focus:border-emerald-500"
              />
              <div className="flex items-center gap-1 bg-slate-800 border border-slate-600 rounded px-2 h-7">
                <span className="text-[10px] text-slate-400 font-mono">FL</span>
                <input
                  type="number"
                  step={10}
                  min={100}
                  max={450}
                  value={routeFl}
                  onChange={(e) => setRouteFl(Number(e.target.value))}
                  className="w-12 bg-transparent font-mono text-xs font-bold text-sky-300 outline-none tabular-nums"
                />
              </div>

              <button
                type="button"
                disabled={searchingRoute}
                onClick={() => handleRunAutoBestRoute()}
                className="h-7 px-3 rounded bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Sparkles className={`w-3.5 h-3.5 ${searchingRoute ? "animate-spin" : ""}`} />
                <span>{searchingRoute ? lbl("جاري الحساب...", "Searching...") : lbl("ابحث عن أفضل مسار", "Find Best Route")}</span>
              </button>

              {activeRouteCandidate && (
                <>
                  <button
                    type="button"
                    onClick={() => handleSendToFlightPlan(activeRouteCandidate)}
                    className="h-7 px-3 rounded bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{lbl("فتح في خطة الطيران", "Send to Flight Plan")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveRouteCandidate(null);
                      setRouteCandidates([]);
                    }}
                    className="h-7 px-2 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs cursor-pointer"
                    title={lbl("مسح المسار", "Clear")}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Candidate Routes Ranking Strip */}
          {routeCandidates.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {routeCandidates.slice(0, 5).map((cand) => {
                const isActive = activeRouteCandidate?.id === cand.id;
                return (
                  <button
                    key={cand.id}
                    type="button"
                    onClick={() => {
                      setActiveRouteCandidate(cand);
                      const wps = (cand.waypoints || []).filter(
                        (w) => Number.isFinite(Number(w.lat)) && Number.isFinite(Number(w.lon))
                      );
                      if (wps.length >= 2 && isMapReady(mapInstanceRef.current)) {
                        try {
                          mapInstanceRef.current.flyToBounds(
                            L.latLngBounds(wps.map((w) => [Number(w.lat), Number(w.lon)])),
                            { padding: [55, 55], maxZoom: 8, duration: 0.7 }
                          );
                        } catch {}
                      }
                    }}
                    className={`px-2.5 py-1 rounded-lg border text-start transition cursor-pointer ${
                      isActive
                        ? "bg-emerald-950/90 border-emerald-400 text-white"
                        : "bg-slate-800/80 border-slate-700 text-slate-300 hover:border-slate-500"
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-[10.5px] font-bold">
                      {cand.isBestRoute && (
                        <span className="px-1 py-0.2 rounded bg-emerald-600 text-white text-[9px]">BEST</span>
                      )}
                      <span className="font-mono text-sky-300">{cand.atcRoute}</span>
                    </div>
                    <div className="flex items-center gap-2 text-[9.5px] font-mono tabular-nums text-slate-400 mt-0.5">
                      <span>FL{cand.fl}</span>
                      <span>{cand.distNm} NM</span>
                      <span>{cand.eetStr}</span>
                      <span className="text-emerald-400">{cand.fuelKg} kg</span>
                      {cand.wcLabel && (
                        <span className="inline-flex items-center gap-0.5 text-amber-300">
                          <Wind className="w-2.5 h-2.5" />
                          {cand.wcLabel}
                        </span>
                      )}
                      {cand.firSummaryStr && <span className="text-teal-300">{cand.firSummaryStr}</span>}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Clickable Real Waypoints Strip with Exact Coordinates */}
          {visibleWaypoints.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pt-1 pb-0.5">
              <span className="text-[10px] font-bold text-emerald-400 shrink-0 inline-flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" />
                {lbl("نقاط المسار الفعلية:", "Route Points:")}
              </span>
              {visibleWaypoints.map((wp, idx) => (
                <button
                  key={`${wp.ident}-${idx}`}
                  type="button"
                  onClick={() => {
                    try {
                      if (isMapReady(mapInstanceRef.current)) {
                        mapInstanceRef.current.flyTo([Number(wp.lat), Number(wp.lon)], 8, { duration: 0.65 });
                      }
                    } catch {}
                  }}
                  className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[10px] font-mono whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <b className="text-sky-300">{wp.ident}</b>{" "}
                  <span className="text-slate-400">
                    {formatCoordDms(wp.lat, true)} {formatCoordDms(wp.lon, false)}
                  </span>
                  {wp.freq ? <span className="text-emerald-300"> · {wp.freq}</span> : null}
                </button>
              ))}
              {routeWeatherMeta?.grid?.cells?.length > 0 && (
                <span className="text-[9.5px] font-mono text-sky-300 shrink-0 ms-auto">
                  {lbl("رياح حية محدثة", "Live Upper Winds")} ✓
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {/* ═══ Map Body ═══ */}
      <div className="relative flex-1">
        <div
          ref={mapContainerRef}
          className="w-full z-10"
          style={{
            height: fullscreen
              ? bestRoutePanelOpen
                ? "calc(100vh - 155px)"
                : "calc(100vh - 52px)"
              : "540px",
            backgroundColor: (TILE_LAYERS[tileStyle] || TILE_LAYERS.jeppesen_hi).bg,
          }}
        />

        {/* Floating Map Legend */}
        <div className="absolute bottom-3 start-3 z-20 pointer-events-none">
          <div className="bg-slate-900/90 backdrop-blur border border-slate-700 text-white rounded-lg p-2 text-[10.5px] space-y-1 shadow-xl pointer-events-auto">
            <div className="font-bold text-sky-400 flex items-center gap-1.5">
              <Radio className="w-3.5 h-3.5 animate-pulse text-emerald-400" />
              <span>{lbl("خريطة جيبسن + رادار ADS-B", "Jeppesen Nav + Live ADS-B")}</span>
            </div>
            <div className="flex items-center gap-3 flex-wrap text-[10px]">
              <span className="inline-flex items-center gap-1">
                <span className="w-3 h-0.5 bg-sky-400 border-t border-dashed inline-block" />
                {lbl("مسار OFP المخطط", "Planned OFP")}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-3 h-0.5 bg-emerald-500 inline-block" />
                {lbl("المسار الفعلي ADS-B", "Actual Track")}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-violet-500 inline-block" />
                {lbl("تيار نفاث", "Jet Stream")}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-rose-600 inline-block" />
                NOTAM
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm border border-teal-400 inline-block" />
                {lbl("بديل", "ALTN")}
              </span>
            </div>
          </div>
        </div>

        {/* ═══ Selected Flight Detail Card Drawer ═══ */}
        {selectedFlightObj && (
          <div className="absolute top-3 end-3 z-20 max-w-sm w-full bg-slate-900/95 backdrop-blur border border-slate-700 text-white rounded-xl shadow-2xl p-3.5 text-xs space-y-2.5 animate-fadeIn">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-sky-600/30 border border-sky-500 flex items-center justify-center text-sky-400">
                  <Plane className="w-4 h-4" />
                </div>
                <div>
                  <div className="font-bold text-sm text-sky-400 leading-tight">
                    {selectedFlightObj.flight.flightNo}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {selectedFlightObj.flight.acft || "Aircraft"}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                {selectedFlightObj.flight.dep && selectedFlightObj.flight.arr && (
                  <button
                    type="button"
                    onClick={() =>
                      handleRunAutoBestRoute(
                        selectedFlightObj.flight.dep,
                        selectedFlightObj.flight.arr,
                        routeFl
                      )
                    }
                    className="px-2 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[10px] font-bold transition flex items-center gap-1 cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>{lbl("أفضل روت", "Best Route")}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleCenterSelected}
                  className="p-1.5 bg-sky-600/20 hover:bg-sky-600/40 text-sky-400 border border-sky-500/40 rounded-lg text-[10px] font-bold transition cursor-pointer"
                  title="Focus"
                >
                  <Crosshair className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onSelectFlight?.(null)}
                  className="text-slate-400 hover:text-white text-base font-bold px-1 cursor-pointer"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Route Header + Planned vs Actual Progress (or Radar Metadata for non-schedule live targets) */}
            {selectedFlightObj.flight.dep && selectedFlightObj.flight.arr ? (
              <div className="bg-slate-800/80 rounded-lg p-2.5 border border-slate-700/60 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="text-center">
                    <div className="text-sm font-black text-emerald-400">{selectedFlightObj.flight.dep}</div>
                    <div className="text-[10px] text-slate-400 truncate max-w-[85px]">
                      {selectedFlightObj.dep?.city || selectedFlightObj.flight.dep}
                    </div>
                  </div>

                <div className="flex-1 flex flex-col items-center px-2">
                  <span className="text-[10px] text-sky-300 font-mono tabular-nums">
                    {selectedFlightObj.totalPlannedNm} NM · ETE {selectedFlightObj.eteStr}
                  </span>
                  <div className="w-full flex items-center my-0.5">
                    <div className="w-2 h-2 rounded-full bg-emerald-500" />
                    <div className="flex-1 h-0.5 bg-gradient-to-r from-emerald-500 to-sky-400" />
                    <Plane className="w-3.5 h-3.5 text-sky-400 mx-1" />
                    <div className="flex-1 h-0.5 bg-slate-600 border-t border-dashed" />
                    <div className="w-2 h-2 rounded-full bg-rose-500" />
                  </div>
                  <div className="flex items-center gap-2 text-[9px] font-mono tabular-nums text-slate-400">
                    <span className="text-emerald-300">{lbl("مقطوع", "Flown")} {selectedFlightObj.flownNm} NM</span>
                    <span>·</span>
                    <span className="text-amber-300">{lbl("متبقي", "Rem")} {selectedFlightObj.remainingNm} NM</span>
                    <span>·</span>
                    <span>ETA {selectedFlightObj.etaUtc}</span>
                  </div>
                </div>

                <div className="text-center">
                  <div className="text-sm font-black text-rose-400">{selectedFlightObj.flight.arr}</div>
                  <div className="text-[10px] text-slate-400 truncate max-w-[85px]">
                    {selectedFlightObj.arr?.city || selectedFlightObj.flight.arr}
                  </div>
                </div>
              </div>

                {selectedFlightObj.plannedWaypoints?.length > 0 && (
                  <div className="pt-1.5 border-t border-slate-700/70 flex items-center gap-1 overflow-x-auto text-[9.5px] font-mono">
                    <span className="text-sky-400 font-bold shrink-0">OFP:</span>
                    {selectedFlightObj.plannedWaypoints.map((w, idx) => (
                      <React.Fragment key={`${w.ident}-${idx}`}>
                        <span className="px-1.5 py-0.2 rounded bg-slate-900 border border-slate-700 text-slate-200 shrink-0">
                          {w.ident}
                        </span>
                        {idx < selectedFlightObj.plannedWaypoints.length - 1 && (
                          <span className="text-slate-500 shrink-0">→</span>
                        )}
                      </React.Fragment>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="bg-slate-800/80 rounded-lg p-2.5 border border-slate-700/60 flex items-center justify-between text-[11px] font-mono">
                <span className="text-emerald-300 font-bold">
                  LIVE ADS-B · {selectedFlightObj.live?.icao24?.toUpperCase() || "RADAR"}
                </span>
                <span className="text-slate-300">
                  {selectedFlightObj.live?.origin_country || "Airborne"}
                  {selectedFlightObj.live?.squawk ? ` · SQK ${selectedFlightObj.live.squawk}` : ""}
                </span>
              </div>
            )}

            {/* Telemetry vs History Drawer Tabs */}
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-800/80 border border-slate-700">
              <button
                type="button"
                onClick={() => setDrawerTab("telemetry")}
                className={`flex-1 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
                  drawerTab === "telemetry" ? "bg-sky-600 text-white" : "text-slate-400 hover:text-white"
                }`}
              >
                {lbl("البيانات الحية", "Live Telemetry")}
              </button>
              <button
                type="button"
                onClick={() => setDrawerTab("history")}
                className={`flex-1 py-1 rounded-md text-[11px] font-bold transition flex items-center justify-center gap-1 cursor-pointer ${
                  drawerTab === "history" ? "bg-amber-600 text-white" : "text-slate-400 hover:text-white"
                }`}
              >
                <History className="w-3 h-3" />
                <span>
                  {lbl("السجل", "History")} (
                  {(activeFlightTrails[selectedFlightObj.flight.id || selectedFlightObj.flight.flightNo] || []).length})
                </span>
              </button>
            </div>

            {drawerTab === "history" ? (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span>{lbl("نقاط المسار التاريخية:", "Trail points:")}</span>
                  <button
                    type="button"
                    onClick={() => {
                      const id = selectedFlightObj.flight.id || selectedFlightObj.flight.flightNo;
                      setActiveFlightTrails((prev) => {
                        const next = { ...prev };
                        delete next[id];
                        try {
                          localStorage.setItem("aeroops_flight_history_v1", JSON.stringify(next));
                        } catch {}
                        return next;
                      });
                    }}
                    className="text-rose-400 hover:text-rose-300 flex items-center gap-1 text-[10px] font-bold cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" /> {lbl("مسح", "Clear")}
                  </button>
                </div>
                <div className="max-h-40 overflow-y-auto space-y-1 pe-1">
                  {(activeFlightTrails[selectedFlightObj.flight.id || selectedFlightObj.flight.flightNo] || [])
                    .slice()
                    .reverse()
                    .map((pt, idx) => {
                      const lat = Array.isArray(pt) ? pt[0] : pt.lat;
                      const lon = Array.isArray(pt) ? pt[1] : pt.lon;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            try {
                              if (isMapReady(mapInstanceRef.current)) {
                                mapInstanceRef.current.flyTo([lat, lon], 8, { duration: 0.7 });
                              }
                            } catch {}
                          }}
                          className="w-full text-start bg-slate-800/70 hover:bg-slate-800 border border-slate-700/60 rounded-lg p-1.5 flex items-center justify-between text-[10px] transition cursor-pointer"
                        >
                          <div className="font-mono text-amber-300 font-bold">
                            {pt.time ? `${pt.time.slice(11, 16)}Z` : `#${idx + 1}`}
                          </div>
                          <div className="font-mono text-slate-300">
                            {lat.toFixed(3)}, {lon.toFixed(3)}
                          </div>
                          <div className="font-mono text-sky-300">
                            {pt.altFt ? `${Math.round(pt.altFt / 1000)}k ft` : "GND"} · {pt.speedKt || 0}kt
                          </div>
                        </button>
                      );
                    })}
                </div>
              </div>
            ) : selectedFlightObj.live ? (
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="bg-slate-800/60 p-2 rounded-lg border border-slate-700/50">
                  <div className="text-slate-400 text-[10px] flex items-center gap-1 mb-0.5">
                    <ArrowUp className="w-3 h-3 text-sky-400" /> Altitude
                  </div>
                  <div className="font-mono font-bold text-sky-300 text-sm">
                    {mToFt(selectedFlightObj.live.baro_altitude).toLocaleString()} ft
                  </div>
                  <div className="text-[9px] text-slate-400">
                    FL{Math.round(mToFt(selectedFlightObj.live.baro_altitude) / 100)}
                  </div>
                </div>
                <div className="bg-slate-800/60 p-2 rounded-lg border border-slate-700/50">
                  <div className="text-slate-400 text-[10px] flex items-center gap-1 mb-0.5">
                    <Gauge className="w-3 h-3 text-emerald-400" /> Speed
                  </div>
                  <div className="font-mono font-bold text-emerald-300 text-sm">
                    {msToKt(selectedFlightObj.live.velocity)} kt
                  </div>
                </div>
                <div className="bg-slate-800/60 p-2 rounded-lg border border-slate-700/50">
                  <div className="text-slate-400 text-[10px] flex items-center gap-1 mb-0.5">
                    <Compass className="w-3 h-3 text-indigo-400" /> Heading
                  </div>
                  <div className="font-mono font-bold text-indigo-300 text-sm">
                    {Math.round(selectedFlightObj.live.true_track || 0)}°
                  </div>
                </div>
                <div className="bg-slate-800/60 p-2 rounded-lg border border-slate-700/50">
                  <div className="text-slate-400 text-[10px] flex items-center gap-1 mb-0.5">
                    <Zap className="w-3 h-3 text-amber-400" /> V/S
                  </div>
                  <div className="font-mono font-bold text-sm text-amber-300">
                    {msToFpm(selectedFlightObj.live.vertical_rate) > 0 ? "+" : ""}
                    {msToFpm(selectedFlightObj.live.vertical_rate)} fpm
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-amber-950/40 border border-amber-800/60 text-amber-200 rounded-lg p-2 text-center text-[11px] flex items-center justify-center gap-2">
                <Info className="w-4 h-4 text-amber-400 shrink-0" />
                <span>{lbl("بانتظار إشارة ADS-B الحية", "ADS-B live telemetry pending")}</span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default FlightPathVisualizer;
