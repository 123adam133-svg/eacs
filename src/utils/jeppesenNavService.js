/* ═══════════════════════════════════════════════════════════
 * LIVE JEPPESEN AERONAUTICAL NAVDATA CLIENT SERVICE
 * Connects to /api/jeppesen-navdata (OurAirports Global Navaids +
 * Official ICAO FIR GeoJSON Boundaries) and merges with ATS airways.
 * ═══════════════════════════════════════════════════════════ */

const navCache = new Map();
const searchCache = new Map();
const autoRouteCache = new Map();

function haversineApproxNm(lat1, lon1, lat2, lon2) {
  const R = 3440.065;
  const toR = Math.PI / 180;
  const dLat = (lat2 - lat1) * toR;
  const dLon = (lon2 - lon1) * toR;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * toR) * Math.cos(lat2 * toR) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export async function fetchLiveJeppesenNavData({
  minLat = 16,
  maxLat = 48,
  minLon = -8,
  maxLon = 45,
  level = "ALL",
  limit = 320,
  refresh = false,
} = {}) {
  const bMinLat = Math.floor(minLat);
  const bMaxLat = Math.ceil(maxLat);
  const bMinLon = Math.floor(minLon);
  const bMaxLon = Math.ceil(maxLon);
  const key = `${bMinLat},${bMaxLat},${bMinLon},${bMaxLon},${level},${limit}`;

  const existing = navCache.get(key);
  if (!refresh && existing && existing.expiresAt > Date.now()) {
    return existing.data;
  }

  const params = new URLSearchParams({
    minLat: String(bMinLat),
    maxLat: String(bMaxLat),
    minLon: String(bMinLon),
    maxLon: String(bMaxLon),
    level,
    limit: String(limit),
  });
  if (refresh) params.set("refresh", "1");

  const res = await fetch(`/api/jeppesen-navdata?${params.toString()}`);
  if (!res.ok) {
    throw new Error(`Navdata HTTP ${res.status}`);
  }
  const json = await res.json();
  if (!json?.ok) {
    throw new Error(json?.error || "Failed to load navdata");
  }

  navCache.set(key, {
    expiresAt: Date.now() + 10 * 60 * 1000,
    data: json,
  });
  return json;
}

export async function searchLiveJeppesenNavData(query) {
  const q = String(query || "").trim().toUpperCase();
  if (q.length < 2) return { navaids: [], firs: [] };

  const cached = searchCache.get(q);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const res = await fetch(`/api/jeppesen-navdata?q=${encodeURIComponent(q)}`);
  if (!res.ok) return { navaids: [], firs: [] };
  const json = await res.json();
  const data = {
    navaids: Array.isArray(json?.navaids) ? json.navaids : [],
    firs: Array.isArray(json?.firs) ? json.firs : [],
  };
  searchCache.set(q, {
    expiresAt: Date.now() + 10 * 60 * 1000,
    data,
  });
  return data;
}

/**
 * Merge static ATS compulsory fixes with live OurAirports navaids.
 * Keeps all airway compulsory points while updating/enriching coordinates & adding real VOR/NDBs.
 */
export function mergeJeppesenNavaids(staticFixes = [], liveNavaids = []) {
  const merged = [];
  const seenKeys = new Set();

  // Live OurAirports navaids first indexed by ident so matching VOR/DME gets exact live data
  const liveByIdent = new Map();
  (Array.isArray(liveNavaids) ? liveNavaids : []).forEach((n) => {
    if (!n?.ident) return;
    if (!liveByIdent.has(n.ident)) liveByIdent.set(n.ident, []);
    liveByIdent.get(n.ident).push(n);
  });

  (Array.isArray(staticFixes) ? staticFixes : []).forEach((sf) => {
    const candidates = liveByIdent.get(sf.ident) || [];
    const exactMatch = candidates.find(
      (ln) =>
        haversineApproxNm(sf.lat, sf.lon, ln.lat, ln.lon) < 25 &&
        (ln.type.includes("VOR") || sf.type === "FIX" || sf.type === "COMPULSORY")
    );
    const enriched = exactMatch && sf.type.includes("VOR")
      ? {
          ...sf,
          lat: exactMatch.lat,
          lon: exactMatch.lon,
          freq: exactMatch.freq || sf.freq,
          elevFt: exactMatch.elevFt ?? null,
          magVar: exactMatch.magVar ?? null,
          country: exactMatch.country || "",
          isLive: true,
        }
      : { ...sf, isLive: false };

    merged.push(enriched);
    seenKeys.add(`${enriched.ident}:${enriched.lat.toFixed(1)}:${enriched.lon.toFixed(1)}`);
  });

  (Array.isArray(liveNavaids) ? liveNavaids : []).forEach((ln) => {
    if (!ln?.ident || !Number.isFinite(ln.lat) || !Number.isFinite(ln.lon)) return;
    const dupStatic = merged.some(
      (m) => m.ident === ln.ident && haversineApproxNm(m.lat, m.lon, ln.lat, ln.lon) < 20
    );
    if (dupStatic) return;
    const k = `${ln.ident}:${ln.lat.toFixed(1)}:${ln.lon.toFixed(1)}`;
    if (seenKeys.has(k)) return;
    seenKeys.add(k);
    merged.push({
      ...ln,
      defaultAirway: ln.defaultAirway || "DCT",
      isLive: true,
    });
  });

  return merged;
}

/**
 * Fetches validated real-world published AIRAC routes from /api/auto-route
 * (cached for 2 hours per DEP-ARR pair). Returns [] gracefully on error/offline.
 */
export async function fetchRealAutoRoutes({
  from,
  to,
  depLat,
  depLon,
  arrLat,
  arrLon,
  refresh = false,
} = {}) {
  const dep = String(from || "").trim().toUpperCase();
  const arr = String(to || "").trim().toUpperCase();
  if (dep.length < 3 || arr.length < 3 || dep === arr) return [];

  const key = `${dep}-${arr}`;
  const cached = autoRouteCache.get(key);
  if (!refresh && cached && cached.expiresAt > Date.now()) {
    return cached.routes;
  }

  try {
    const params = new URLSearchParams({ from: dep, to: arr });
    if (Number.isFinite(Number(depLat)) && Number.isFinite(Number(depLon))) {
      params.set("depLat", String(depLat));
      params.set("depLon", String(depLon));
    }
    if (Number.isFinite(Number(arrLat)) && Number.isFinite(Number(arrLon))) {
      params.set("arrLat", String(arrLat));
      params.set("arrLon", String(arrLon));
    }
    if (refresh) params.set("refresh", "1");

    const res = await fetch(`/api/auto-route?${params.toString()}`);
    if (!res.ok) return [];
    const json = await res.json();
    const routes = Array.isArray(json?.routes) ? json.routes : [];
    autoRouteCache.set(key, {
      expiresAt: Date.now() + (routes.length > 0 ? 2 * 60 * 60 * 1000 : 10 * 60 * 1000),
      routes,
    });
    return routes;
  } catch {
    return [];
  }
}
