/* ═══════════════════════════════════════════════════════════
 * FLIGHT FOLLOWING MODULE — Live-Only Interactive Radar & Fleet Watch
 * Displays ONLY live airborne / moving ADS-B flights on the map
 * with a clean, map-first interactive sidebar & Auto IATA MVT.
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import {
  Plane,
  Navigation,
  RefreshCw,
  Play,
  Pause,
  AlertCircle,
  Search,
  Radio,
  Send,
  Copy,
  Mail,
  MessageSquare,
  Check,
  X,
  BellRing,
  PanelLeftClose,
  PanelLeftOpen,
  Crosshair,
} from "lucide-react";
import { useT, useBiText } from "../contexts";
import { AIRPORTS } from "../airports";
import { haversineNm } from "../utils/flightPlanService";
import { sendEmail } from "../api";
import { sendWhatsAppMessage } from "../utils/whatsapp";
import { showToast } from "../utils/dialog";
import { FlightPathVisualizer } from "../components/FlightPathVisualizer";

/* ⭐ Airport Coordinate Lookup */
const AIRPORT_MAP = {};
if (Array.isArray(AIRPORTS)) {
  AIRPORTS.forEach((ap) => {
    if (ap.icao) AIRPORT_MAP[ap.icao.toUpperCase()] = ap;
    if (ap.iata) AIRPORT_MAP[ap.iata.toUpperCase()] = ap;
  });
}

function getApCoords(code) {
  if (!code) return null;
  const ap = AIRPORT_MAP[String(code).trim().toUpperCase()];
  return ap && typeof ap.lat === "number" && typeof ap.lon === "number" ? ap : null;
}

const PROVIDERS = [
  { id: "auto", label: "Auto Live Radar", ar: "رادار تلقائي حي" },
  { id: "opensky", label: "OpenSky Live", ar: "OpenSky مباشر" },
  { id: "airplanes", label: "airplanes.live", ar: "airplanes.live" },
  { id: "adsblol", label: "ADSB.lol", ar: "ADSB.lol" },
];

export const FLIGHT_WATCH_STATUSES = {
  TAXI: {
    key: "TAXI",
    labelEn: "Taxi",
    labelAr: "تحرك أرضي",
    hex: "#06b6d4",
    badgeClass: "bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/35",
    dotClass: "bg-cyan-500 animate-pulse",
  },
  AIRBORNE: {
    key: "AIRBORNE",
    labelEn: "Live Airborne",
    labelAr: "في الجو (حي)",
    hex: "#10b981",
    badgeClass: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35",
    dotClass: "bg-emerald-500 animate-pulse",
  },
  DIVERTED: {
    key: "DIVERTED",
    labelEn: "Diverted",
    labelAr: "تحويل مسار",
    hex: "#e11d48",
    badgeClass: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/35",
    dotClass: "bg-rose-500 animate-pulse",
  },
  RADAR: {
    key: "RADAR",
    labelEn: "Live ADS-B",
    labelAr: "رادار ADS-B",
    hex: "#0284c7",
    badgeClass: "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/35",
    dotClass: "bg-sky-500 animate-pulse",
  },
};

const mToFt = (m) => (m ? Math.round(Number(m) * 3.28084) : 0);
const msToKt = (ms) => (ms ? Math.round(Number(ms) * 1.94384) : 0);
const msToFpm = (ms) => (ms ? Math.round(Number(ms) * 196.85) : 0);

function classifyLiveStatus(flight, live) {
  if (!flight) return FLIGHT_WATCH_STATUSES.RADAR;
  const raw = String(flight.status || "").trim().toUpperCase();
  if (raw === "DIVERTED" || raw === "DIV") return FLIGHT_WATCH_STATUSES.DIVERTED;
  if (live && live.sourceType === "adsb") {
    const kts = msToKt(live.velocity);
    if (live.on_ground && kts >= 3 && kts < 45) return FLIGHT_WATCH_STATUSES.TAXI;
    return FLIGHT_WATCH_STATUSES.AIRBORNE;
  }
  return FLIGHT_WATCH_STATUSES.RADAR;
}

function buildIataMvtMessage(flight, opStatus, live) {
  const now = new Date();
  const dd = String(now.getUTCDate()).padStart(2, "0");
  const hhmm = `${String(now.getUTCHours()).padStart(2, "0")}${String(now.getUTCMinutes()).padStart(2, "0")}`;
  const flt = String(flight?.flightNo || live?.callsign || "FLT000").replace(/\s+/g, "").toUpperCase();
  const reg = String(flight?.acft || live?.reg || "ACFT").replace(/[-\s]/g, "").toUpperCase();
  const dep = String(flight?.dep || "ZZZZ").toUpperCase();
  const arr = String(flight?.arr || "ZZZZ").toUpperCase();
  const pax = flight?.pax !== undefined && flight?.pax !== null && flight?.pax !== "" ? String(flight.pax) : "0";
  const staHm = flight?.sta ? String(flight.sta).slice(11, 16).replace(":", "") : hhmm;
  const offHm = flight?.actual?.std ? String(flight.actual.std).slice(11, 16).replace(":", "") : hhmm;

  let etaHm = staHm;
  const arrAp = getApCoords(arr);
  if (live?.latitude && live?.longitude && arrAp) {
    const remNm = haversineNm(live.latitude, live.longitude, arrAp.lat, arrAp.lon);
    const kts = Math.max(220, msToKt(live.velocity) || 430);
    const etaDate = new Date(Date.now() + Math.round((remNm / kts) * 3600000));
    etaHm = `${String(etaDate.getUTCHours()).padStart(2, "0")}${String(etaDate.getUTCMinutes()).padStart(2, "0")}`;
  }

  const key = opStatus?.key || "AIRBORNE";
  const line2 =
    key === "TAXI"
      ? `AD${offHm} EA${etaHm} ${arr}`
      : key === "DIVERTED"
      ? `AD${offHm}/${hhmm} DIV ${arr}`
      : `AD${offHm}/${hhmm} EA${etaHm} ${arr}`;
  const remark =
    key === "TAXI"
      ? `SI OFF BLOCKS / TAXIING OUT AT ${dep}`
      : key === "DIVERTED"
      ? `SI FLIGHT DIVERSION ADVISORY`
      : `SI AIRBORNE ENROUTE ${dep} TO ${arr}`;

  return ["MVT", `${flt}/${dd}.${reg}.${dep}`, line2, `PX${pax}`, remark].join("\n");
}

function normalizeAdsbStates(states, liveMap) {
  (states || []).forEach((s) => {
    const icao24 = String(s[0] || "").trim().toLowerCase();
    const lat = Number(s[6]);
    const lon = Number(s[5]);
    if (!icao24 || !Number.isFinite(lat) || !Number.isFinite(lon)) return;
    liveMap[icao24] = {
      icao24,
      callsign: String(s[1] || "").trim(),
      origin_country: s[2] || "",
      longitude: lon,
      latitude: lat,
      baro_altitude: Number.isFinite(Number(s[7])) ? Number(s[7]) : 0,
      on_ground: Boolean(s[8]),
      velocity: Number.isFinite(Number(s[9])) ? Number(s[9]) : 0,
      true_track: Number.isFinite(Number(s[10])) ? Number(s[10]) : 0,
      vertical_rate: Number.isFinite(Number(s[11])) ? Number(s[11]) : 0,
      geo_altitude: Number.isFinite(Number(s[13])) ? Number(s[13]) : 0,
      squawk: s[14] || "",
      acftType: s[15] || "",
      reg: s[16] || "",
      sourceType: "adsb",
    };
  });
}

const AUTO_MVT_KEY = "aeroops.autoMvtEnabled.v1";
const MVT_TARGETS_KEY = "aeroops.mvtDispatchTargets.v1";
const MVT_LOG_KEY = "aeroops.mvtHistoryLog.v1";

export function FlightFollowingModule({ flights = [], fleet = [], onOpenFlightPlan }) {
  const t = useT();
  const lbl = useBiText();

  const [selectedFlightId, setSelectedFlightId] = useState(null);
  const [liveData, setLiveData] = useState({});
  const [loading, setLoading] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [refreshRate, setRefreshRate] = useState(20);
  const [lastUpdate, setLastUpdate] = useState(null);
  const [error, setError] = useState(null);
  const [feedSource, setFeedSource] = useState("");
  const [search, setSearch] = useState("");
  const [provider, setProvider] = useState("auto");
  const [showLivePanel, setShowLivePanel] = useState(true);
  const intervalRef = useRef(null);

  /* ⭐ Auto Movement (MVT) State */
  const [autoMvtEnabled, setAutoMvtEnabled] = useState(() => {
    try {
      const saved = localStorage.getItem(AUTO_MVT_KEY);
      return saved === null ? true : saved === "true";
    } catch {
      return true;
    }
  });
  const [mvtTargets, setMvtTargets] = useState(() => {
    try {
      const saved = localStorage.getItem(MVT_TARGETS_KEY);
      return saved ? JSON.parse(saved) : { email: "", whatsapp: "" };
    } catch {
      return { email: "", whatsapp: "" };
    }
  });
  const [mvtLog, setMvtLog] = useState(() => {
    try {
      const saved = localStorage.getItem(MVT_LOG_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [activeMvtModal, setActiveMvtModal] = useState(null);
  const [mvtSending, setMvtSending] = useState(false);
  const [mvtCopied, setMvtCopied] = useState(false);
  const [mvtLogOpen, setMvtLogOpen] = useState(false);

  const prevStatusesRef = useRef({});
  const statusBaselineInitializedRef = useRef(false);

  // Build quick fleet ICAO24 lookup if fleet records hold hex/transponder ids
  const fleetHexByReg = useMemo(() => {
    const map = {};
    (fleet || []).forEach((ac) => {
      const reg = String(ac?.reg || "").replace(/[-\s]/g, "").toUpperCase();
      const hex = String(ac?.icao24 || ac?.hex || ac?.modeS || "").trim().toLowerCase();
      if (reg && hex) map[reg] = hex;
    });
    return map;
  }, [fleet]);

  const normCode = (v) =>
    String(v || "")
      .replace(/[^a-zA-Z0-9]/g, "")
      .toUpperCase();

  const expandFlightKeys = (raw) => {
    const clean = normCode(raw);
    if (clean.length < 3) return [];
    const keys = [clean];
    const m = clean.match(/^([A-Z]{2,3})0+(\d+[A-Z]?)$/);
    if (m) keys.push(`${m[1]}${m[2]}`);
    return keys;
  };

  /* ⭐ Active company flights eligible for live tracking */
  const activeCompanyFlights = useMemo(() => {
    const excludedStatuses = new Set(["CANCELLED", "ARRIVED", "LANDED", "COMPLETED"]);
    return (flights || []).filter((f) => {
      if (!f) return false;
      const statusUpper = String(f.status || "").trim().toUpperCase();
      if (excludedStatuses.has(statusUpper) || f.actual?.cancelled === true) return false;
      const hasActualOn = Boolean(f.actual?.sta && String(f.actual.sta).trim());
      if (hasActualOn) return false;
      return true;
    });
  }, [flights]);

  /* ⭐ Extract strictly our own target registrations, flight numbers, and hexes */
  const companyTargets = useMemo(() => {
    const regsSet = new Set();
    const callsignsSet = new Set();
    const hexesSet = new Set();

    activeCompanyFlights.forEach((f) => {
      const candidates = [f, ...(Array.isArray(f.legs) ? f.legs : [])];
      candidates.forEach((c) => {
        if (!c) return;
        const rawReg = String(c.acft || f.acft || "").trim().toUpperCase().replace(/[^A-Z0-9-]/g, "");
        if (normCode(rawReg).length >= 4) regsSet.add(rawReg);

        [c.flightNo, c.callsign].forEach((fn) => {
          const cleanFn = normCode(fn);
          if (cleanFn.length >= 3) callsignsSet.add(cleanFn);
        });

        const explicitHex = String(c.icao24 || c.hex || f.icao24 || "").trim().toLowerCase();
        if (/^[a-f0-9]{6}$/.test(explicitHex)) hexesSet.add(explicitHex);

        const mappedHex = fleetHexByReg[normCode(rawReg)];
        if (mappedHex && /^[a-f0-9]{6}$/.test(mappedHex)) hexesSet.add(mappedHex);
      });
    });

    const regs = Array.from(regsSet).sort().slice(0, 60);
    const callsigns = Array.from(callsignsSet).sort().slice(0, 60);
    const hexes = Array.from(hexesSet).sort().slice(0, 60);
    return {
      regs,
      callsigns,
      hexes,
      queryKey: `r:${regs.join(",")}|c:${callsigns.join(",")}|h:${hexes.join(",")}`,
    };
  }, [activeCompanyFlights, fleetHexByReg]);

  /* ⭐ Strict matcher: returns { live, matchBy } ONLY for matching reg, flight no, or hex */
  const matchLiveForFlight = useCallback(
    (flight) => {
      if (!flight) return null;
      const candidates = [flight, ...(Array.isArray(flight.legs) ? flight.legs : [])];
      const regKeys = new Set();
      const fltKeys = new Set();
      const hexKeys = new Set();

      candidates.forEach((c) => {
        if (!c) return;
        const rk = normCode(c.acft || flight.acft || "");
        if (rk.length >= 4) regKeys.add(rk);
        expandFlightKeys(c.flightNo).forEach((k) => fltKeys.add(k));
        expandFlightKeys(c.callsign).forEach((k) => fltKeys.add(k));
        const h = String(c.icao24 || c.hex || "").trim().toLowerCase();
        if (/^[a-f0-9]{6}$/.test(h)) hexKeys.add(h);
        if (rk && fleetHexByReg[rk]) hexKeys.add(fleetHexByReg[rk]);
      });

      const matchState = (d) => {
        if (!d || d.sourceType !== "adsb") return null;
        if (!Number.isFinite(d.latitude) || !Number.isFinite(d.longitude)) return null;
        const dHex = String(d.icao24 || "").trim().toLowerCase();
        const cs = normCode(d.callsign || "");
        const dReg = normCode(d.reg || "");

        const byHex = Boolean(dHex && hexKeys.has(dHex));
        let byReg = Boolean(dReg && regKeys.has(dReg));
        if (!byReg && cs) {
          if (regKeys.has(cs)) byReg = true;
          else {
            for (const rk of regKeys) {
              if (rk.length >= 5 && cs.includes(rk)) {
                byReg = true;
                break;
              }
            }
          }
        }
        let byFlt = false;
        if (cs) {
          const csKeys = expandFlightKeys(cs);
          if (csKeys.some((k) => fltKeys.has(k))) byFlt = true;
          else {
            for (const fk of fltKeys) {
              if (fk.length >= 4 && cs.startsWith(fk)) {
                byFlt = true;
                break;
              }
            }
          }
        }

        if (!byHex && !byReg && !byFlt) return null;
        const labels = [];
        if (byReg) labels.push("REG");
        if (byFlt) labels.push("FLT");
        if (!byReg && !byFlt && byHex) labels.push("HEX");
        return { live: d, matchBy: labels.join(" · ") };
      };

      for (const h of hexKeys) {
        const hit = matchState(liveData[h]);
        if (hit) return hit;
      }
      for (const k in liveData) {
        const hit = matchState(liveData[k]);
        if (hit) return hit;
      }
      return null;
    },
    [liveData, fleetHexByReg]
  );

  /* ⭐ Live Company Flights ONLY (Zero other aircraft shown) */
  const liveFleetItems = useMemo(() => {
    const out = [];
    const matchedIcaos = new Set();

    activeCompanyFlights.forEach((f) => {
      const matched = matchLiveForFlight(f);
      if (!matched) return;
      const { live, matchBy } = matched;

      const kts = msToKt(live.velocity);
      const isLiveAirOrTaxi = !live.on_ground || kts >= 3;
      if (!isLiveAirOrTaxi) return;

      matchedIcaos.add(live.icao24);
      const statusMeta = classifyLiveStatus(f, live);
      const arrAp = getApCoords(f.arr);
      let remNm = null;
      let eteStr = null;
      if (arrAp) {
        remNm = Math.round(haversineNm(live.latitude, live.longitude, arrAp.lat, arrAp.lon));
        const effKts = Math.max(200, kts || 430);
        const mins = Math.round((remNm / effKts) * 60);
        eteStr = `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
      }

      out.push({
        id: f.id || `flt_${live.icao24}`,
        isFleet: true,
        matchBy,
        flight: { ...f, id: f.id || `flt_${live.icao24}`, icao24: live.icao24, _live: live },
        live,
        statusMeta,
        remNm,
        eteStr,
      });
    });

    return { items: out, matchedIcaos };
  }, [activeCompanyFlights, matchLiveForFlight]);

  /* ⭐ Search-Filtered Live Flights List (Company Flights Only) */
  const visibleLiveItems = useMemo(() => {
    const base = liveFleetItems.items;
    const q = search.trim().toLowerCase();
    if (!q) return base;
    return base.filter(({ flight, live }) =>
      `${flight.flightNo || ""} ${live.callsign || ""} ${flight.acft || ""} ${live.reg || ""} ${flight.dep || ""} ${flight.arr || ""} ${live.squawk || ""} ${live.icao24 || ""}`
        .toLowerCase()
        .includes(q)
    );
  }, [liveFleetItems.items, search]);

  const mapFlights = useMemo(
    () => visibleLiveItems.map((item) => item.flight),
    [visibleLiveItems]
  );

  // Clear stale selection if a flight is no longer live
  useEffect(() => {
    if (selectedFlightId && !visibleLiveItems.some((item) => item.id === selectedFlightId)) {
      setSelectedFlightId(null);
    }
  }, [selectedFlightId, visibleLiveItems]);

  /* ⭐ Auto MVT helpers */
  const toggleAutoMvt = () => {
    setAutoMvtEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(AUTO_MVT_KEY, String(next));
      } catch {}
      showToast(
        next
          ? lbl("تم تفعيل إشعارات MVT التلقائية لحركة الأسطول", "Auto MVT movement detection enabled")
          : lbl("تم إيقاف الظهور التلقائي لرسائل MVT", "Auto MVT popup paused"),
        "info"
      );
      return next;
    });
  };

  const updateMvtTargets = (patch) => {
    setMvtTargets((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(MVT_TARGETS_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const openMvtForFlight = useCallback((flight, statusMeta, live, isAuto = false) => {
    if (!flight) return;
    const text = buildIataMvtMessage(flight, statusMeta, live);
    const entry = {
      id: `mvt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      flightId: flight.id,
      flightNo: flight.flightNo,
      acft: flight.acft,
      dep: flight.dep,
      arr: flight.arr,
      statusKey: statusMeta?.key || "AIRBORNE",
      text,
      isAuto,
      timestamp: new Date().toISOString(),
      sentVia: [],
    };
    setMvtLog((prev) => {
      const next = [entry, ...prev].slice(0, 40);
      try {
        localStorage.setItem(MVT_LOG_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
    setActiveMvtModal({
      entryId: entry.id,
      flight,
      statusMeta,
      text,
      isAuto,
      timestamp: entry.timestamp,
    });
    setMvtCopied(false);
  }, []);

  useEffect(() => {
    const fleetFlights = liveFleetItems.items;
    if (!fleetFlights.length) return;
    const prevMap = prevStatusesRef.current;

    if (!statusBaselineInitializedRef.current) {
      fleetFlights.forEach(({ id, statusMeta }) => {
        prevMap[String(id)] = statusMeta.key;
      });
      statusBaselineInitializedRef.current = true;
      return;
    }

    let triggered = null;
    fleetFlights.forEach(({ id, flight, live, statusMeta }) => {
      const keyId = String(id);
      const prevKey = prevMap[keyId];
      if (prevKey && prevKey !== statusMeta.key) {
        triggered = { flight, live, statusMeta };
      }
      prevMap[keyId] = statusMeta.key;
    });

    if (triggered && autoMvtEnabled) {
      openMvtForFlight(triggered.flight, triggered.statusMeta, triggered.live, true);
    }
  }, [liveFleetItems.items, autoMvtEnabled, openMvtForFlight]);

  /* ⭐ Fetch Real Live ADS-B ONLY for our own flights (Reg / Flight No / Hex) */
  const fetchLiveData = useCallback(async () => {
    const { regs, callsigns, hexes } = companyTargets;
    if (regs.length === 0 && callsigns.length === 0 && hexes.length === 0) {
      setLiveData({});
      setFeedSource(lbl("لا توجد رحلات نشطة للمتابعة", "No active flights to track"));
      setLastUpdate(new Date().toISOString());
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);
    const live = {};
    let sourceLabel = "Live ADS-B (Targeted)";

    try {
      const qs = new URLSearchParams({ provider, strict: "1" });
      if (regs.length > 0) qs.set("regs", regs.join(","));
      if (callsigns.length > 0) qs.set("callsigns", callsigns.join(","));
      if (hexes.length > 0) qs.set("hexes", hexes.join(","));

      const directRes = await fetch(`/api/radar-flights?${qs.toString()}`, {
        method: "GET",
      });
      if (directRes.ok) {
        const directJson = await directRes.json();
        const states = directJson?.data?.states || [];
        if (directJson?.data?.source) sourceLabel = directJson.data.source;
        if (Array.isArray(states) && states.length > 0) {
          const rawMap = {};
          normalizeAdsbStates(states, rawMap);
          // Defense-in-depth client-side filter to guarantee zero unrelated aircraft
          const regNormSet = new Set(regs.map((r) => normCode(r)));
          const csNormSet = new Set(callsigns.flatMap((c) => expandFlightKeys(c)));
          const hexNormSet = new Set(hexes);
          Object.entries(rawMap).forEach(([icao, d]) => {
            const cs = normCode(d.callsign || "");
            const dReg = normCode(d.reg || "");
            const ok =
              hexNormSet.has(icao) ||
              (dReg && regNormSet.has(dReg)) ||
              (cs &&
                (regNormSet.has(cs) ||
                  Array.from(regNormSet).some((rk) => rk.length >= 5 && cs.includes(rk)) ||
                  expandFlightKeys(cs).some((ck) => csNormSet.has(ck)) ||
                  Array.from(csNormSet).some((ck) => ck.length >= 4 && cs.startsWith(ck))));
            if (ok) live[icao] = d;
          });
        }
      }

      setLiveData(live);
      setFeedSource(sourceLabel);
      setLastUpdate(new Date().toISOString());
    } catch (e) {
      setError(e?.message || "Radar sync warning");
    } finally {
      setLoading(false);
    }
  }, [provider, companyTargets.queryKey]);

  useEffect(() => {
    fetchLiveData();
  }, [fetchLiveData]);

  useEffect(() => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    if (autoRefresh) {
      intervalRef.current = setInterval(fetchLiveData, refreshRate * 1000);
    }
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [autoRefresh, refreshRate, fetchLiveData]);

  /* ⭐ MVT Dispatch Actions */
  const markMvtSent = (channel) => {
    if (!activeMvtModal?.entryId) return;
    setMvtLog((prev) => {
      const next = prev.map((item) =>
        item.id === activeMvtModal.entryId
          ? { ...item, sentVia: Array.from(new Set([...(item.sentVia || []), channel])) }
          : item
      );
      try {
        localStorage.setItem(MVT_LOG_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const handleCopyMvt = () => {
    if (!activeMvtModal?.text) return;
    navigator.clipboard?.writeText(activeMvtModal.text);
    setMvtCopied(true);
    markMvtSent("COPY");
    showToast(lbl("تم نسخ رسالة MVT بنجاح", "MVT telex copied to clipboard"), "success");
    setTimeout(() => setMvtCopied(false), 2000);
  };

  const handleSendMvtEmail = async () => {
    if (!activeMvtModal?.text) return;
    const to = String(mvtTargets.email || "").trim();
    if (!to) {
      showToast(lbl("يرجى إدخال البريد الإلكتروني لوجهة الإرسال", "Enter recipient email address"), "warning");
      return;
    }
    setMvtSending(true);
    try {
      await sendEmail({
        to,
        subject: `MVT ${activeMvtModal.flight?.flightNo || ""} · ${activeMvtModal.statusMeta?.labelEn || "Movement"}`,
        body: activeMvtModal.text,
      });
      markMvtSent("EMAIL");
      showToast(lbl(`تم إرسال رسالة MVT إلى ${to}`, `MVT emailed to ${to}`), "success");
    } catch (err) {
      showToast(err?.message || lbl("تعذر إرسال البريد", "Failed to send MVT email"), "error");
    } finally {
      setMvtSending(false);
    }
  };

  const handleSendMvtWhatsApp = async () => {
    if (!activeMvtModal?.text) return;
    const phone = String(mvtTargets.whatsapp || "").trim();
    if (!phone) {
      showToast(lbl("يرجى إدخال رقم واتساب العمليات", "Enter WhatsApp recipient number"), "warning");
      return;
    }
    setMvtSending(true);
    try {
      await sendWhatsAppMessage(phone, activeMvtModal.text);
      markMvtSent("WHATSAPP");
      showToast(lbl(`تم إرسال رسالة MVT عبر واتساب إلى ${phone}`, `MVT sent via WhatsApp to ${phone}`), "success");
    } catch (err) {
      showToast(err?.message || lbl("تعذر إرسال واتساب", "Failed to send WhatsApp MVT"), "error");
    } finally {
      setMvtSending(false);
    }
  };

  return (
    <div className="space-y-2.5 fade-in">
      {/* ═══ Single-Line Interactive Control Bar ═══ */}
      <div
        className="rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2"
        style={{
          backgroundColor: "var(--bg-card)",
          border: "1px solid var(--border-default)",
          boxShadow: "var(--shadow-sm)",
        }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center text-white shrink-0"
            style={{ background: "var(--brand-gradient)" }}
          >
            <Navigation className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1
                className="text-sm md:text-base font-bold leading-tight truncate"
                style={{ color: "var(--text-primary)" }}
              >
                {t.flightFollowingTitle || lbl("متابعة الرحلات الحية", "Live Flight Following")}
              </h1>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                {visibleLiveItems.length} {lbl("حية الآن", "LIVE")}
              </span>
              {feedSource && (
                <span
                  className="hidden md:inline-block text-[10.5px] font-mono truncate"
                  style={{ color: "var(--text-muted)" }}
                >
                  · {feedSource}
                  {lastUpdate ? ` · ${lastUpdate.slice(11, 19)}Z` : ""}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <div
            className="h-7 px-2.5 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 whitespace-nowrap"
            style={{
              backgroundColor: "rgba(16, 185, 129, 0.1)",
              borderColor: "rgba(16, 185, 129, 0.35)",
              color: "#059669",
            }}
          >
            <Plane className="w-3 h-3 shrink-0" />
            <span>
              {lbl(
                `رحلاتنا فقط · التسجيل/الرحلة (${activeCompanyFlights.length})`,
                `My Flights Only · Reg/Flt (${activeCompanyFlights.length})`
              )}
            </span>
          </div>

          <select
            value={provider}
            onChange={(e) => setProvider(e.target.value)}
            className="h-7 px-2 rounded-lg border text-[11px] font-medium outline-none"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-default)",
              color: "var(--text-primary)",
            }}
          >
            {PROVIDERS.map((p) => (
              <option key={p.id} value={p.id}>
                {lbl(p.ar, p.label)}
              </option>
            ))}
          </select>

          <select
            value={refreshRate}
            onChange={(e) => setRefreshRate(+e.target.value)}
            className="h-7 px-2 rounded-lg border text-[11px] font-mono outline-none"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-default)",
              color: "var(--text-primary)",
            }}
          >
            <option value={10}>10s</option>
            <option value={20}>20s</option>
            <option value={30}>30s</option>
            <option value={60}>60s</option>
          </select>

          <button
            type="button"
            onClick={() => setAutoRefresh((v) => !v)}
            className={`h-7 px-2.5 rounded-lg text-[11px] font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer ${
              autoRefresh
                ? "bg-emerald-600 text-white"
                : "border"
            }`}
            style={
              autoRefresh
                ? undefined
                : {
                    backgroundColor: "var(--bg-app)",
                    borderColor: "var(--border-default)",
                    color: "var(--text-primary)",
                  }
            }
          >
            {autoRefresh ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            <span>{autoRefresh ? lbl("مباشر", "LIVE") : lbl("متوقف", "PAUSED")}</span>
          </button>

          <button
            type="button"
            onClick={fetchLiveData}
            disabled={loading}
            className="h-7 px-2.5 rounded-lg border text-[11px] font-bold flex items-center gap-1 whitespace-nowrap disabled:opacity-50 cursor-pointer"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-default)",
              color: "var(--text-primary)",
            }}
          >
            <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin text-sky-500" : ""}`} />
            <span className="hidden sm:inline">{t.refresh || lbl("تحديث", "Refresh")}</span>
          </button>

          <button
            type="button"
            onClick={toggleAutoMvt}
            className={`h-7 px-2 rounded-lg border text-[11px] font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer ${
              autoMvtEnabled
                ? "bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300"
                : ""
            }`}
            style={
              autoMvtEnabled
                ? undefined
                : {
                    backgroundColor: "var(--bg-app)",
                    borderColor: "var(--border-default)",
                    color: "var(--text-muted)",
                  }
            }
            title={lbl("تنبيه تلقائي لرسائل MVT", "Auto MVT Detection")}
          >
            <BellRing className="w-3 h-3" />
            <span className="hidden lg:inline">MVT</span>
          </button>

          <button
            type="button"
            onClick={() => setMvtLogOpen((v) => !v)}
            className="h-7 px-2 rounded-lg border text-[11px] font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-default)",
              color: "var(--text-primary)",
            }}
          >
            <Send className="w-3 h-3 text-amber-500" />
            <span className="font-mono tabular-nums">{mvtLog.length}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowLivePanel((v) => !v)}
            className="h-7 px-2 rounded-lg border text-[11px] font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-default)",
              color: "var(--text-primary)",
            }}
            title={lbl("إظهار/إخفاء قائمة الرحلات الحية", "Toggle Live Flights Panel")}
          >
            {showLivePanel ? (
              <PanelLeftClose className="w-3.5 h-3.5 text-sky-500" />
            ) : (
              <PanelLeftOpen className="w-3.5 h-3.5 text-sky-500" />
            )}
            <span className="hidden sm:inline">{lbl("القائمة", "Feed")}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="px-3 py-2 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-300 text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* ═══ Movement Log Drawer (When Opened) ═══ */}
      {mvtLogOpen && (
        <div
          className="rounded-xl p-3 space-y-2.5"
          style={{
            backgroundColor: "var(--bg-card)",
            border: "1px solid var(--border-default)",
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold" style={{ color: "var(--text-primary)" }}>
              <Send className="w-4 h-4 text-amber-500" />
              <span>{lbl("سجل رسائل التحرك التلقائي (IATA MVT Log)", "IATA MVT Movement Log")}</span>
            </div>
            <button
              type="button"
              onClick={() => setMvtLogOpen(false)}
              className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/5"
              style={{ color: "var(--text-muted)" }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {mvtLog.length === 0 ? (
            <div className="text-xs py-2" style={{ color: "var(--text-muted)" }}>
              {lbl(
                "لم يتم تسجيل رسائل MVT بعد.",
                "No MVT messages logged yet."
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2 max-h-52 overflow-y-auto">
              {mvtLog.slice(0, 12).map((item) => {
                const stMeta = FLIGHT_WATCH_STATUSES[item.statusKey] || FLIGHT_WATCH_STATUSES.AIRBORNE;
                return (
                  <div
                    key={item.id}
                    onClick={() =>
                      setActiveMvtModal({
                        entryId: item.id,
                        flight: { flightNo: item.flightNo, acft: item.acft, dep: item.dep, arr: item.arr },
                        statusMeta: stMeta,
                        text: item.text,
                        isAuto: item.isAuto,
                        timestamp: item.timestamp,
                      })
                    }
                    className="p-2 rounded-lg border cursor-pointer transition text-[11px]"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      borderColor: "var(--border-default)",
                    }}
                  >
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <span className="font-mono font-bold text-sky-600 dark:text-sky-400">
                        {item.flightNo} {item.dep && item.arr ? `(${item.dep}→${item.arr})` : ""}
                      </span>
                      <span className={`px-1.5 py-0.2 rounded text-[9px] font-bold border ${stMeta.badgeClass}`}>
                        {lbl(stMeta.labelAr, stMeta.labelEn)}
                      </span>
                    </div>
                    <pre className="font-mono text-[10px] whitespace-pre-wrap leading-snug" style={{ color: "var(--text-primary)" }}>
                      {item.text}
                    </pre>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ═══ Interactive Live Flights Sidebar + Dominant Map Workspace ═══ */}
      <div className="flex flex-col lg:flex-row gap-2.5 items-stretch">
        {showLivePanel && (
          <aside
            className="w-full lg:w-80 xl:w-84 shrink-0 rounded-xl flex flex-col overflow-hidden"
            style={{
              backgroundColor: "var(--bg-card)",
              border: "1px solid var(--border-default)",
              boxShadow: "var(--shadow-sm)",
              maxHeight: "610px",
            }}
          >
            <div
              className="p-2.5 border-b space-y-2 shrink-0"
              style={{ borderColor: "var(--border-default)" }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold" style={{ color: "var(--text-primary)" }}>
                  <Radio className="w-3.5 h-3.5 text-emerald-500 animate-pulse" />
                  <span>{lbl("الرحلات الحية على الخريطة", "Live Flights Feed")}</span>
                </div>
                <span
                  className="text-[11px] font-mono tabular-nums font-bold"
                  style={{ color: "var(--text-muted)" }}
                >
                  {visibleLiveItems.length}
                </span>
              </div>

              <div className="relative">
                <Search
                  className="w-3.5 h-3.5 absolute top-1/2 -translate-y-1/2 start-2.5"
                  style={{ color: "var(--text-muted)" }}
                />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={lbl(
                    "ابحث بالرحلة / النداء / التسجيل...",
                    "Search callsign, flight, reg..."
                  )}
                  className="w-full h-8 ps-8 pe-7 rounded-lg border text-xs outline-none"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    borderColor: "var(--border-default)",
                    color: "var(--text-primary)",
                  }}
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    className="absolute top-1/2 -translate-y-1/2 end-2"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
              {loading && visibleLiveItems.length === 0 ? (
                <div className="py-10 text-center text-xs" style={{ color: "var(--text-muted)" }}>
                  <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-sky-500" />
                  {lbl("جاري الاتصال بالرادار الحي...", "Connecting to live ADS-B feed...")}
                </div>
              ) : visibleLiveItems.length === 0 ? (
                <div className="py-8 px-3 text-center space-y-2.5">
                  <Plane className="w-8 h-8 mx-auto opacity-30" style={{ color: "var(--text-muted)" }} />
                  <div className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
                    {activeCompanyFlights.length === 0
                      ? lbl("لا توجد رحلات نشطة مجدولة حالياً", "No active scheduled flights to monitor")
                      : lbl(
                          "لا توجد أي من رحلاتنا الحية في الجو حالياً",
                          "None of your active flights are live right now"
                        )}
                  </div>
                  <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                    {lbl(
                      "يتم عرض رحلاتنا فقط حسب رقم تسجيل الطائرة أو رقم الرحلة مع إخفاء جميع الطائرات الأخرى.",
                      "Showing only your flights matched by registration or flight number. All other aircraft are hidden."
                    )}
                  </div>
                  {(companyTargets.regs.length > 0 || companyTargets.callsigns.length > 0) && (
                    <div className="pt-2 flex flex-wrap justify-center gap-1">
                      {companyTargets.callsigns.slice(0, 6).map((cs) => (
                        <span
                          key={`cs_${cs}`}
                          className="px-1.5 py-0.5 rounded border text-[10px] font-mono"
                          style={{
                            backgroundColor: "var(--bg-app)",
                            borderColor: "var(--border-default)",
                            color: "var(--text-muted)",
                          }}
                        >
                          {cs}
                        </span>
                      ))}
                      {companyTargets.regs.slice(0, 6).map((rg) => (
                        <span
                          key={`rg_${rg}`}
                          className="px-1.5 py-0.5 rounded border text-[10px] font-mono"
                          style={{
                            backgroundColor: "var(--bg-app)",
                            borderColor: "var(--border-default)",
                            color: "var(--text-muted)",
                          }}
                        >
                          {rg}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                visibleLiveItems.map(({ id, matchBy, flight, live, statusMeta, remNm, eteStr }) => {
                  const isSelected = selectedFlightId === id;
                  const altFt = mToFt(live.baro_altitude);
                  const speedKt = msToKt(live.velocity);
                  const hdg = Math.round(live.true_track || 0);
                  const fl = altFt > 1000 ? `FL${Math.round(altFt / 100)}` : `${altFt}ft`;
                  return (
                    <div
                      key={id}
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedFlightId(id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedFlightId(id);
                        }
                      }}
                      className={`p-2.5 rounded-lg border transition cursor-pointer space-y-1.5 ${
                        isSelected ? "ring-1 ring-sky-500 border-sky-500" : "hover:border-sky-400/70"
                      }`}
                      style={{
                        backgroundColor: isSelected ? "rgba(14, 165, 233, 0.08)" : "var(--bg-app)",
                        borderColor: isSelected ? "#0ea5e9" : "var(--border-default)",
                        borderInlineStartWidth: "3px",
                        borderInlineStartColor: statusMeta.hex,
                      }}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusMeta.dotClass}`} />
                          <span
                            className="font-mono font-bold text-xs truncate"
                            style={{ color: "var(--text-primary)" }}
                          >
                            {flight.flightNo || live.callsign}
                          </span>
                          <span
                            className="text-[10px] font-mono truncate"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {flight.acft || live.reg || "—"}
                          </span>
                        </div>
                        <span className="text-[9.5px] font-mono font-bold shrink-0 text-emerald-600 dark:text-emerald-400">
                          {matchBy || lbl("رحلتنا", "MINE")}
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-[11px] font-mono">
                        <span style={{ color: "var(--text-primary)" }}>
                          {flight.dep && flight.arr
                            ? `${flight.dep} → ${flight.arr}`
                            : live.origin_country || live.icao24?.toUpperCase()}
                        </span>
                        <span className="tabular-nums" style={{ color: "var(--text-muted)" }}>
                          {remNm !== null
                            ? `${remNm} NM${eteStr ? ` · ${eteStr}` : ""}`
                            : live.squawk
                            ? `SQK ${live.squawk}`
                            : ""}
                        </span>
                      </div>

                      <div
                        className="flex items-center justify-between gap-1 pt-1 border-t text-[10px] font-mono tabular-nums"
                        style={{ borderColor: "var(--border-default)", color: "var(--text-muted)" }}
                      >
                        <span>
                          {fl} · {speedKt}kt · {hdg}°
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openMvtForFlight(flight, statusMeta, live, false);
                            }}
                            className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 font-bold"
                          >
                            MVT
                          </button>
                          <Crosshair className="w-3 h-3 text-sky-500" />
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </aside>
        )}

        <div className="flex-1 min-w-0">
          <FlightPathVisualizer
            flights={mapFlights}
            fleet={fleet}
            liveData={liveData}
            selectedFlightId={selectedFlightId}
            onSelectFlight={(f) => setSelectedFlightId(f?.id ?? null)}
            onOpenFlightPlan={onOpenFlightPlan}
            liveOnly={true}
          />
        </div>
      </div>

      {/* ═══ Auto / Manual IATA Movement (MVT) Dispatch Modal ═══ */}
      {activeMvtModal && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs"
          onClick={() => setActiveMvtModal(null)}
        >
          <div
            className="rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border"
            style={{
              backgroundColor: "var(--bg-card)",
              borderColor: "var(--border-default)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BellRing className="w-5 h-5 text-amber-400" />
                <div>
                  <div className="text-sm font-bold">
                    {activeMvtModal.isAuto
                      ? lbl("رسالة حركة تلقائية (AUTO MVT)", "Automatic Movement Message (MVT)")
                      : lbl("إصدار وإرسال رسالة الحركة (MVT)", "Issue & Dispatch Movement (MVT)")}
                  </div>
                  <div className="text-[11px] text-slate-300 font-mono">
                    {activeMvtModal.flight?.flightNo} · {activeMvtModal.flight?.dep}→{activeMvtModal.flight?.arr}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveMvtModal(null)}
                className="p-1.5 rounded-lg hover:bg-white/10 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              <div>
                <label className="block text-[11px] font-bold mb-1" style={{ color: "var(--text-muted)" }}>
                  {lbl("نص رسالة الحركة القياسي (IATA MVT Telex)", "IATA MVT Standard Message")}
                </label>
                <textarea
                  rows={5}
                  value={activeMvtModal.text}
                  onChange={(e) => setActiveMvtModal((prev) => ({ ...prev, text: e.target.value }))}
                  className="w-full p-2.5 rounded-xl bg-slate-950 text-emerald-300 border border-slate-700 font-mono text-xs leading-relaxed outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-bold mb-1" style={{ color: "var(--text-muted)" }}>
                    {lbl("واتساب العمليات / المحطة", "WhatsApp Number")}
                  </label>
                  <input
                    type="text"
                    value={mvtTargets.whatsapp}
                    onChange={(e) => updateMvtTargets({ whatsapp: e.target.value })}
                    placeholder="+21891..."
                    className="w-full px-2.5 py-1.5 rounded-lg border text-xs font-mono outline-none"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      borderColor: "var(--border-default)",
                      color: "var(--text-primary)",
                    }}
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold mb-1" style={{ color: "var(--text-muted)" }}>
                    {lbl("بريد العمليات / المحطة", "Dispatch Email")}
                  </label>
                  <input
                    type="email"
                    value={mvtTargets.email}
                    onChange={(e) => updateMvtTargets({ email: e.target.value })}
                    placeholder="ops@airline.com"
                    className="w-full px-2.5 py-1.5 rounded-lg border text-xs font-mono outline-none"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      borderColor: "var(--border-default)",
                      color: "var(--text-primary)",
                    }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleCopyMvt}
                  className="h-9 rounded-lg border text-xs font-bold flex items-center justify-center gap-1.5"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    borderColor: "var(--border-default)",
                    color: "var(--text-primary)",
                  }}
                >
                  {mvtCopied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{mvtCopied ? lbl("تم النسخ", "Copied") : lbl("نسخ", "Copy")}</span>
                </button>

                <button
                  type="button"
                  disabled={mvtSending}
                  onClick={handleSendMvtWhatsApp}
                  className="h-9 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>{lbl("واتساب", "WhatsApp")}</span>
                </button>

                <button
                  type="button"
                  disabled={mvtSending}
                  onClick={handleSendMvtEmail}
                  className="h-9 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>{lbl("إيميل", "Email")}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default FlightFollowingModule;
