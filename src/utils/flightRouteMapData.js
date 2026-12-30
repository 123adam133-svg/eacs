/* ═══════════════════════════════════════════════════════════
 * FLIGHT ROUTE MAP DATA, GEOJSON/KML ADAPTER & GEOMETRY ENGINE
 * Structured route & waypoint model for Flight Planning Map
 * Supports: Live OFP sync, Mock/Prop data fallback, GeoJSON & KML
 * ═══════════════════════════════════════════════════════════ */

const DEG2RAD = Math.PI / 180;

/**
 * Formats decimal degrees into aviation DMS readout:
 * e.g. 35° 00' 43.21" N  09° 53' 15.70" E
 */
export function formatCoordDmsPrecise(val, isLat = true) {
  const num = Number(val);
  if (!Number.isFinite(num)) {
    return isLat ? `00° 00' 00.00" N` : `00° 00' 00.00" E`;
  }
  const hemi = isLat ? (num >= 0 ? "N" : "S") : num >= 0 ? "E" : "W";
  const abs = Math.abs(num);
  const deg = Math.floor(abs);
  const minFloat = (abs - deg) * 60;
  const min = Math.floor(minFloat);
  let sec = (minFloat - min) * 60;

  let adjDeg = deg;
  let adjMin = min;
  if (sec >= 59.995) {
    sec = 0;
    adjMin += 1;
    if (adjMin >= 60) {
      adjMin = 0;
      adjDeg += 1;
    }
  }

  const degPad = adjDeg >= 100 ? 3 : 2;
  const degStr = String(adjDeg).padStart(degPad, "0");
  const minStr = String(adjMin).padStart(2, "0");
  const secStr = sec.toFixed(2).padStart(5, "0");
  return `${degStr}° ${minStr}' ${secStr}" ${hemi}`;
}

export function haversineDistance(lat1, lon1, lat2, lon2) {
  const a1 = Number(lat1);
  const o1 = Number(lon1);
  const a2 = Number(lat2);
  const o2 = Number(lon2);
  if (![a1, o1, a2, o2].every(Number.isFinite)) {
    return { nm: 0, km: 0, mi: 0 };
  }
  const dLat = (a2 - a1) * DEG2RAD;
  const dLon = (o2 - o1) * DEG2RAD;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a1 * DEG2RAD) * Math.cos(a2 * DEG2RAD) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  const nm = 3440.065 * c;
  const km = 6371.0088 * c;
  const mi = 3958.7613 * c;
  return { nm, km, mi };
}

/**
 * Generates a curved return track laterally offset from a waypoint array
 * so overlapping outbound & return corridors remain visually distinct.
 */
export function buildReturnArcLatLngs(points, offsetFactor = -0.14) {
  const valid = (points || []).filter(
    (p) => Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lon))
  );
  if (valid.length < 2) return valid.map((p) => [Number(p.lat), Number(p.lon)]);

  const result = [];
  for (let i = 0; i < valid.length - 1; i++) {
    const p1 = valid[i];
    const p2 = valid[i + 1];
    const lat1 = Number(p1.lat);
    const lon1 = Number(p1.lon);
    const lat2 = Number(p2.lat);
    const lon2 = Number(p2.lon);
    const dLat = lat2 - lat1;
    const dLon = lon2 - lon1;
    const midLat = (lat1 + lat2) / 2;
    const midLon = (lon1 + lon2) / 2;
    const ctrlLat = midLat - dLon * offsetFactor;
    const ctrlLon = midLon + dLat * offsetFactor;

    const steps = 10;
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const omt = 1 - t;
      const lat = omt * omt * lat1 + 2 * omt * t * ctrlLat + t * t * lat2;
      const lon = omt * omt * lon1 + 2 * omt * t * ctrlLon + t * t * lon2;
      result.push([lat, lon]);
    }
  }
  const last = valid[valid.length - 1];
  result.push([Number(last.lat), Number(last.lon)]);
  return result;
}

/**
 * Regional land & island polygons used by the offline cartographic fallback renderer
 * whenever map tile servers fail or cannot be reached.
 */
export const REGIONAL_LAND_POLYGONS = [
  // North Africa & Sahara
  [
    [-17, 14.5], [-16, 21], [-13, 27.8], [-9.6, 30.4], [-7.5, 33.6], [-5.5, 35.9],
    [-2.2, 35.1], [1.5, 36.5], [5.1, 36.8], [8.6, 36.9], [10.4, 37.2], [11.1, 36.8],
    [10.5, 34.8], [11.2, 33.1], [13.2, 32.9], [15.1, 32.4], [16.5, 31.2], [19.8, 30.8],
    [20.2, 32.1], [22.1, 32.9], [24.0, 32.1], [25.2, 31.6], [27.3, 31.4], [29.9, 31.2],
    [32.3, 31.3], [34.2, 31.2], [35.0, 29.5], [34.6, 27.9], [32.8, 29.8], [33.5, 27.6],
    [35.5, 24.5], [37.0, 21.0], [38.5, 16.0], [42.0, 12.5], [42.0, 8.0], [-17, 8.0], [-17, 14.5],
  ],
  // Southern & Western Europe
  [
    [-9.5, 37.0], [-9.2, 42.9], [-1.8, 43.4], [-4.5, 48.2], [-1.5, 49.6], [2.0, 51.0],
    [10.0, 53.5], [22.0, 53.5], [28.0, 49.0], [29.0, 41.2], [26.1, 40.9], [24.0, 40.2],
    [23.5, 38.0], [22.4, 36.6], [21.2, 38.0], [20.1, 39.8], [19.3, 41.8], [16.0, 43.9],
    [13.8, 45.6], [12.3, 44.5], [14.0, 42.5], [16.5, 41.1], [18.4, 40.1], [16.6, 39.2],
    [15.6, 38.1], [15.1, 39.5], [13.5, 41.2], [10.4, 43.8], [7.5, 43.8], [4.8, 43.4],
    [3.1, 42.4], [1.9, 41.2], [-0.4, 39.4], [-2.0, 36.8], [-5.6, 36.0], [-9.5, 37.0],
  ],
  // Sicily
  [[12.4, 37.9], [14.2, 38.2], [15.6, 38.2], [15.1, 36.7], [13.6, 37.2], [12.4, 37.9]],
  // Sardinia
  [[8.2, 41.2], [9.6, 41.1], [9.7, 39.2], [8.4, 39.1], [8.2, 41.2]],
  // Corsica
  [[8.6, 42.9], [9.5, 42.9], [9.4, 41.4], [8.8, 41.5], [8.6, 42.9]],
  // Malta
  [[14.3, 35.98], [14.58, 35.9], [14.53, 35.81], [14.3, 35.88], [14.3, 35.98]],
  // Crete
  [[23.5, 35.5], [26.3, 35.3], [26.2, 35.0], [23.6, 35.2], [23.5, 35.5]],
  // Levant & Anatolia
  [
    [26.1, 40.1], [29.0, 41.2], [41.5, 41.5], [42.0, 34.0], [35.5, 31.2], [35.8, 34.5],
    [36.0, 36.8], [32.5, 36.2], [29.0, 36.6], [27.0, 38.4], [26.1, 40.1],
  ],
];

/**
 * Regional reference airports shown cleanly around Tripoli / Tunisia / Sahara corridor
 */
export const REGIONAL_REFERENCE_AIRPORTS = [
  { ident: "HLLM", name: "TRIPOLI MITIGA INTL", lat: 32.8941, lon: 13.276, elevFt: 36, kind: "airport", priority: 10 },
  { ident: "HLMS", name: "MISRATA", lat: 32.325, lon: 15.061, elevFt: 60, kind: "airport", priority: 4 },
  { ident: "HLGS", name: "GHADAMES / SIRTE REF", lat: 31.0635, lon: 16.595, elevFt: 266, kind: "airport", priority: 3 },
  { ident: "DTTF", name: "GAFSA KASSAR", lat: 34.422, lon: 8.8225, elevFt: 1060, kind: "airport", priority: 2 },
  { ident: "DTTZ", name: "TOZEUR NEFTA", lat: 33.9397, lon: 8.1106, elevFt: 287, kind: "airport", priority: 2 },
  { ident: "DTTG", name: "GABES MATMATA", lat: 33.7333, lon: 9.9167, elevFt: 26, kind: "airport", priority: 2 },
  { ident: "DTTJ", name: "DJERBA ZARZIS", lat: 33.875, lon: 10.7755, elevFt: 19, kind: "airport", priority: 3 },
  { ident: "DTTR", name: "EL BORMA", lat: 31.7043, lon: 9.2546, elevFt: 827, kind: "airport", priority: 2 },
  { ident: "DAUZ", name: "IN AMENAS ZARZAITINE", lat: 28.0515, lon: 9.6429, elevFt: 1847, kind: "airport", priority: 2 },
];

/**
 * Structured default Mock/Prop dataset (used directly when no live OFP is provided
 * or when rendering standalone route preview; easily replaceable via props or GeoJSON/KML).
 */
export const DEFAULT_ROUTE_DATASET = {
  id: "HLLM-WAFA-SAMPLE",
  title: "HLLM → WAFA Operational Track",
  airports: [
    { ident: "HLLM", name: "TRIPOLI MITIGA INTL", lat: 32.8941, lon: 13.276, elevFt: 36, kind: "airport", role: "DEP", priority: 10 },
    { ident: "WAFA", name: "WAFA OILFIELD / HLWF", lat: 28.214, lon: 10.655, elevFt: 1150, kind: "airport", role: "DEST", priority: 10 },
  ],
  routes: [
    {
      id: "primary-outbound",
      type: "primary",
      name: "Primary Route (HLLM → WAFA)",
      color: "#1e40af",
      dashArray: null,
      weight: 3.2,
      waypoints: [
        { id: "hllm", ident: "HLLM", name: "TRIPOLI MITIGA INTL", kind: "airport", lat: 32.8941, lon: 13.276, altFt: 36, fl: "GND", airway: "DEP" },
        { id: "izd", ident: "IZD", name: "IZD VOR/COMPULSORY", kind: "waypoint", lat: 31.453, lon: 13.01, altFt: 28000, fl: "280", airway: "M727" },
        { id: "fungi", ident: "FUNGI", name: "FUNGI FIX", kind: "waypoint", lat: 30.61, lon: 12.14, altFt: 28000, fl: "280", airway: "M872" },
        { id: "derje", ident: "DERJE", name: "DERJE FIX", kind: "waypoint", lat: 29.795, lon: 11.317, altFt: 28000, fl: "280", airway: "UA411" },
        { id: "wafa", ident: "WAFA", name: "WAFA FIX / HLWF", kind: "waypoint", lat: 28.214, lon: 10.655, altFt: 1150, fl: "ARR", airway: "G655" },
      ],
    },
    {
      id: "return-inbound",
      type: "return",
      name: "Return Route (IZD → HLLM)",
      color: "#6366f1",
      dashArray: null,
      weight: 2.5,
      curved: true,
      waypoints: [
        { id: "ret-izd", ident: "IZD", name: "IZD VOR/COMPULSORY", kind: "waypoint", lat: 31.453, lon: 13.01, altFt: 29000, fl: "290", airway: "M727" },
        { id: "ret-hllm", ident: "HLLM", name: "TRIPOLI MITIGA INTL", kind: "airport", lat: 32.8941, lon: 13.276, altFt: 36, fl: "ARR", airway: "STAR" },
      ],
    },
    {
      id: "alternate-direct",
      type: "alternate",
      name: "Alternate / Direct Track (HLLM ↔ WAFA)",
      color: "#475569",
      dashArray: "4 5",
      weight: 1.6,
      waypoints: [
        { id: "alt-hllm", ident: "HLLM", name: "TRIPOLI MITIGA INTL", kind: "airport", lat: 32.8941, lon: 13.276, altFt: 36, fl: "GND", airway: "ALTN" },
        { id: "alt-wafa", ident: "WAFA", name: "WAFA FIX / HLWF", kind: "waypoint", lat: 28.214, lon: 10.655, altFt: 1150, fl: "ALTN", airway: "DCT" },
      ],
    },
  ],
};

/**
 * Computes leg & cumulative NM/km/mi across a route's waypoint list.
 */
export function enrichWaypointsWithDistances(waypoints = []) {
  let accNm = 0;
  return waypoints.map((pt, idx) => {
    const lat = Number(pt.lat);
    const lon = Number(pt.lon);
    let legNm = Number(pt.legDistNm ?? pt.legDist);
    if (!Number.isFinite(legNm) || idx === 0) {
      if (idx === 0) {
        legNm = 0;
      } else {
        const prev = waypoints[idx - 1];
        legNm = haversineDistance(prev.lat, prev.lon, lat, lon).nm;
      }
    }
    accNm += legNm;
    const cumNm = Number.isFinite(Number(pt.cumulativeNm ?? pt.accDist))
      ? Number(pt.cumulativeNm ?? pt.accDist)
      : accNm;

    return {
      ...pt,
      lat,
      lon,
      legDistNm: Math.round(legNm),
      cumulativeNm: Math.round(cumNm),
      cumulativeKm: Math.round(cumNm * 1.852),
      cumulativeMi: Math.round(cumNm * 1.15078),
    };
  });
}

/**
 * Converts active OFP, optional returnSector, and optional custom mock/prop routes
 * into the unified route dataset consumed by FlightRouteLeafletMap.
 */
export function buildMapRoutesFromOfp({
  ofp = null,
  returnSector = null,
  routesData = null,
  waypointsData = null,
} = {}) {
  // 1) Explicit custom routesData prop takes priority if provided
  if (routesData && Array.isArray(routesData.routes) && routesData.routes.length > 0) {
    return {
      id: routesData.id || "CUSTOM-ROUTES",
      title: routesData.title || "Custom Flight Routes",
      airports: Array.isArray(routesData.airports) ? routesData.airports : [],
      routes: routesData.routes.map((r) => ({
        ...r,
        waypoints: enrichWaypointsWithDistances(r.waypoints || []),
      })),
    };
  }

  // 2) Explicit flat waypointsData prop
  if (Array.isArray(waypointsData) && waypointsData.length >= 2) {
    const enriched = enrichWaypointsWithDistances(waypointsData);
    return {
      id: "PROP-WAYPOINTS",
      title: `${enriched[0]?.ident || "DEP"} → ${enriched[enriched.length - 1]?.ident || "DEST"}`,
      airports: [enriched[0], enriched[enriched.length - 1]].map((p, idx) => ({
        ...p,
        kind: "airport",
        role: idx === 0 ? "DEP" : "DEST",
        priority: 10,
      })),
      routes: [
        {
          id: "primary-prop",
          type: "primary",
          name: "Primary Route",
          color: "#1e40af",
          dashArray: null,
          weight: 3.2,
          waypoints: enriched,
        },
      ],
    };
  }

  // 3) Live OFP from Flight Planning Engine
  if (ofp && Array.isArray(ofp.navRows) && ofp.navRows.length >= 2) {
    const depLat = Number(ofp.dep?.lat);
    const depLon = Number(ofp.dep?.lon);
    const arrLat = Number(ofp.dest?.lat);
    const arrLon = Number(ofp.dest?.lon);

    const primaryWaypoints = enrichWaypointsWithDistances(
      ofp.navRows
        .filter((r) => Number.isFinite(Number(r.lat)) && Number.isFinite(Number(r.lon)))
        .map((r, idx, arr) => ({
          id: `ofp-wp-${idx}-${r.ident}`,
          ident: r.ident,
          name:
            idx === 0
              ? ofp.dep?.name || r.ident
              : idx === arr.length - 1
              ? ofp.dest?.name || r.ident
              : r.name || r.ident,
          kind: idx === 0 || idx === arr.length - 1 ? "airport" : r.type || "waypoint",
          role: idx === 0 ? "DEP" : idx === arr.length - 1 ? "DEST" : undefined,
          lat: Number(r.lat),
          lon: Number(r.lon),
          altFt:
            idx === 0
              ? ofp.dep?.elevationFt ?? 0
              : idx === arr.length - 1
              ? ofp.dest?.elevationFt ?? 0
              : Number(r.fl)
              ? Number(r.fl) * 100
              : (Number(ofp.cruiseFl) || 300) * 100,
          fl: r.fl || (idx === 0 ? "GND" : idx === arr.length - 1 ? "ARR" : String(ofp.cruiseFl || 300)),
          airway: r.airway || (idx === 0 ? "DEP" : "DCT"),
          legDistNm: r.legDist,
          cumulativeNm: r.accDist,
          eto: r.eto,
          accTimeStr: r.accTimeStr,
          windStr: r.windStr,
          tempC: r.tempC,
          gs: r.gs,
        }))
    );

    const routes = [
      {
        id: `primary-${ofp.dep?.icao}-${ofp.dest?.icao}`,
        type: "primary",
        name: `Primary (${ofp.dep?.icao || "DEP"} → ${ofp.dest?.icao || "DEST"})`,
        color: "#1e40af",
        dashArray: null,
        weight: 3.2,
        waypoints: primaryWaypoints,
      },
    ];

    // Alternate route (from DEST -> ALTN, or direct ALTN track)
    const altnPoints = [
      ...(Number.isFinite(arrLat) && Number.isFinite(arrLon)
        ? [
            {
              id: "alt-start",
              ident: ofp.dest?.icao || "DEST",
              name: ofp.dest?.name || ofp.dest?.icao || "DEST",
              kind: "airport",
              lat: arrLat,
              lon: arrLon,
              fl: "ARR",
              airway: "DEST",
            },
          ]
        : []),
      ...(ofp.altnRows || [])
        .filter((r) => Number.isFinite(Number(r.lat)) && Number.isFinite(Number(r.lon)))
        .map((r, i) => ({
          id: `alt-wp-${i}`,
          ident: r.ident,
          name: r.name || r.ident,
          kind: "waypoint",
          lat: Number(r.lat),
          lon: Number(r.lon),
          fl: r.fl || "ALTN",
          airway: r.airway || "ALTN",
          legDistNm: r.legDist,
        })),
    ];

    if (
      altnPoints.length === 1 &&
      Number.isFinite(Number(ofp.altn1?.lat)) &&
      Number.isFinite(Number(ofp.altn1?.lon))
    ) {
      altnPoints.push({
        id: "alt-dest",
        ident: ofp.altn1.icao || "ALTN",
        name: ofp.altn1.name || ofp.altn1.icao || "ALTERNATE",
        kind: "airport",
        lat: Number(ofp.altn1.lat),
        lon: Number(ofp.altn1.lon),
        fl: "ALTN",
        airway: "DCT",
      });
    }

    if (altnPoints.length >= 2) {
      routes.push({
        id: `altn-${ofp.dest?.icao}-${ofp.altn1?.icao || "ALTN"}`,
        type: "alternate",
        name: `Alternate (${ofp.dest?.icao || "DEST"} → ${ofp.altn1?.icao || "ALTN"})`,
        color: "#475569",
        dashArray: "4 5",
        weight: 1.8,
        waypoints: enrichWaypointsWithDistances(altnPoints),
      });
    }

    // Return Route: if an explicit returnSector is linked (e.g. DEST -> DEP or reverse leg)
    if (
      returnSector &&
      Number.isFinite(Number(returnSector.depLat)) &&
      Number.isFinite(Number(returnSector.arrLat))
    ) {
      const retWps = enrichWaypointsWithDistances([
        {
          id: "ret-dep",
          ident: returnSector.dep,
          name: returnSector.depName || returnSector.dep,
          kind: "airport",
          lat: Number(returnSector.depLat),
          lon: Number(returnSector.depLon),
          fl: "DEP",
          airway: returnSector.flightNo || "RET",
        },
        ...(Array.isArray(returnSector.midWaypoints) ? returnSector.midWaypoints : []),
        {
          id: "ret-arr",
          ident: returnSector.arr,
          name: returnSector.arrName || returnSector.arr,
          kind: "airport",
          lat: Number(returnSector.arrLat),
          lon: Number(returnSector.arrLon),
          fl: "ARR",
          airway: "RET",
        },
      ]);
      routes.push({
        id: `return-${returnSector.dep}-${returnSector.arr}`,
        type: "return",
        name: `Return (${returnSector.dep} → ${returnSector.arr})`,
        color: "#6366f1",
        dashArray: null,
        weight: 2.5,
        curved: true,
        waypoints: retWps,
      });
    }

    const airports = [];
    if (Number.isFinite(depLat) && Number.isFinite(depLon)) {
      airports.push({
        ident: ofp.dep.icao,
        name: ofp.dep.name || ofp.dep.icao,
        lat: depLat,
        lon: depLon,
        elevFt: ofp.dep.elevationFt ?? 0,
        kind: "airport",
        role: "DEP",
        priority: 10,
      });
    }
    if (Number.isFinite(arrLat) && Number.isFinite(arrLon)) {
      airports.push({
        ident: ofp.dest.icao,
        name: ofp.dest.name || ofp.dest.icao,
        lat: arrLat,
        lon: arrLon,
        elevFt: ofp.dest.elevationFt ?? 0,
        kind: "airport",
        role: "DEST",
        priority: 10,
      });
    }
    if (
      ofp.altn1?.icao &&
      ofp.altn1.icao !== ofp.dep?.icao &&
      ofp.altn1.icao !== ofp.dest?.icao &&
      Number.isFinite(Number(ofp.altn1?.lat)) &&
      Number.isFinite(Number(ofp.altn1?.lon))
    ) {
      airports.push({
        ident: ofp.altn1.icao,
        name: ofp.altn1.name || ofp.altn1.icao,
        lat: Number(ofp.altn1.lat),
        lon: Number(ofp.altn1.lon),
        elevFt: ofp.altn1.elevationFt ?? 0,
        kind: "airport",
        role: "ALTN",
        priority: 7,
      });
    }

    return {
      id: `${ofp.flightNo || "FLT"}-${ofp.dep?.icao}-${ofp.dest?.icao}`,
      title: `${ofp.dep?.icao} → ${ofp.dest?.icao}`,
      airports,
      routes,
    };
  }

  // 4) Fallback structured mock/sample dataset
  return {
    ...DEFAULT_ROUTE_DATASET,
    routes: DEFAULT_ROUTE_DATASET.routes.map((r) => ({
      ...r,
      waypoints: enrichWaypointsWithDistances(r.waypoints),
    })),
  };
}

/**
 * Parses a GeoJSON object or string (FeatureCollection / Feature / Geometry)
 * into our unified routes & airports dataset.
 */
export function parseGeoJsonToRouteDataset(input) {
  let obj = input;
  if (typeof input === "string") {
    obj = JSON.parse(input);
  }
  if (!obj || typeof obj !== "object") {
    throw new Error("Invalid GeoJSON payload");
  }

  const features =
    obj.type === "FeatureCollection" && Array.isArray(obj.features)
      ? obj.features
      : obj.type === "Feature"
      ? [obj]
      : obj.coordinates
      ? [{ type: "Feature", properties: { name: "GeoJSON Route" }, geometry: obj }]
      : [];

  if (features.length === 0) {
    throw new Error("No GeoJSON features found");
  }

  const pointFeatures = [];
  const routes = [];
  const airports = [];

  features.forEach((feat, idx) => {
    const geom = feat?.geometry;
    const props = feat?.properties || {};
    if (!geom) return;

    if (geom.type === "Point" && Array.isArray(geom.coordinates) && geom.coordinates.length >= 2) {
      const [lon, lat, altM] = geom.coordinates.map(Number);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
      const kind = String(props.kind || props.type || "waypoint").toLowerCase();
      const ident = String(props.ident || props.icao || props.code || props.name || `WPT${idx + 1}`).toUpperCase();
      const pt = {
        id: props.id || `gj-pt-${idx}`,
        ident,
        name: props.name || ident,
        kind: kind.includes("airport") ? "airport" : "waypoint",
        lat,
        lon,
        altFt: Number.isFinite(Number(props.altFt ?? props.elevationFt))
          ? Number(props.altFt ?? props.elevationFt)
          : Number.isFinite(altM)
          ? Math.round(altM * 3.28084)
          : 0,
        fl: props.fl || "—",
        airway: props.airway || "DCT",
      };
      pointFeatures.push(pt);
      if (pt.kind === "airport") {
        airports.push({ ...pt, elevFt: pt.altFt, priority: 9 });
      }
    } else if (geom.type === "LineString" && Array.isArray(geom.coordinates)) {
      const routeType = String(props.routeType || props.type || (routes.length === 0 ? "primary" : "alternate")).toLowerCase();
      const wps = geom.coordinates
        .filter((c) => Array.isArray(c) && c.length >= 2)
        .map((c, wi) => {
          const [lon, lat, altM] = c.map(Number);
          const nearPt = pointFeatures.find(
            (p) => Math.abs(p.lat - lat) < 0.02 && Math.abs(p.lon - lon) < 0.02
          );
          return {
            id: `gj-r${idx}-w${wi}`,
            ident: nearPt?.ident || `PT${wi + 1}`,
            name: nearPt?.name || `Point ${wi + 1}`,
            kind: nearPt?.kind || (wi === 0 || wi === geom.coordinates.length - 1 ? "airport" : "waypoint"),
            lat,
            lon,
            altFt: Number.isFinite(altM) ? Math.round(altM * 3.28084) : nearPt?.altFt || 0,
            fl: nearPt?.fl || "—",
            airway: props.airway || "GEOJSON",
          };
        });

      if (wps.length >= 2) {
        routes.push({
          id: props.id || `gj-route-${idx}`,
          type: routeType === "return" ? "return" : routeType === "alternate" ? "alternate" : "primary",
          name: props.name || `Route ${idx + 1}`,
          color: props.color || (routeType === "return" ? "#6366f1" : routeType === "alternate" ? "#475569" : "#1e40af"),
          dashArray: routeType === "alternate" ? "4 5" : null,
          weight: routeType === "primary" ? 3.2 : 2.2,
          curved: routeType === "return",
          waypoints: enrichWaypointsWithDistances(wps),
        });
      }
    }
  });

  // If GeoJSON only contained Point waypoints, synthesize a primary route linking them in order
  if (routes.length === 0 && pointFeatures.length >= 2) {
    routes.push({
      id: "gj-points-route",
      type: "primary",
      name: obj.name || "Imported GeoJSON Route",
      color: "#1e40af",
      dashArray: null,
      weight: 3.2,
      waypoints: enrichWaypointsWithDistances(pointFeatures),
    });
  }

  return {
    id: `GEOJSON-${Date.now()}`,
    title: obj.name || "Imported GeoJSON",
    airports,
    routes,
    pointFeatures,
  };
}

/**
 * Parses a KML XML string into our unified routes & airports dataset.
 */
export function parseKmlToRouteDataset(kmlText) {
  if (typeof kmlText !== "string" || !kmlText.trim()) {
    throw new Error("Empty KML content");
  }
  const parser = new DOMParser();
  const doc = parser.parseFromString(kmlText, "application/xml");
  const parseErr = doc.querySelector("parsererror");
  if (parseErr) {
    throw new Error("Invalid KML XML format");
  }

  const placemarks = Array.from(doc.querySelectorAll("Placemark"));
  const pointFeatures = [];
  const routes = [];
  const airports = [];

  const parseCoordsText = (txt) =>
    String(txt || "")
      .trim()
      .split(/\s+/)
      .map((pair) => {
        const [lon, lat, alt] = pair.split(",").map(Number);
        return Number.isFinite(lat) && Number.isFinite(lon)
          ? { lat, lon, altM: Number.isFinite(alt) ? alt : 0 }
          : null;
      })
      .filter(Boolean);

  placemarks.forEach((pm, idx) => {
    const name = pm.querySelector("name")?.textContent?.trim() || `KML-${idx + 1}`;
    const desc = pm.querySelector("description")?.textContent?.trim() || "";
    const pointCoordNode = pm.querySelector("Point > coordinates");
    const lineCoordNode = pm.querySelector("LineString > coordinates");

    if (pointCoordNode) {
      const coords = parseCoordsText(pointCoordNode.textContent);
      if (coords[0]) {
        const isApt = /airport|icao|hllm|dep|dest/i.test(`${name} ${desc}`);
        const pt = {
          id: `kml-pt-${idx}`,
          ident: name.slice(0, 8).toUpperCase(),
          name,
          kind: isApt ? "airport" : "waypoint",
          lat: coords[0].lat,
          lon: coords[0].lon,
          altFt: Math.round(coords[0].altM * 3.28084),
          fl: "—",
          airway: "KML",
        };
        pointFeatures.push(pt);
        if (isApt) airports.push({ ...pt, elevFt: pt.altFt, priority: 9 });
      }
    }

    if (lineCoordNode) {
      const coords = parseCoordsText(lineCoordNode.textContent);
      if (coords.length >= 2) {
        const isReturn = /return|inbound|ret/i.test(`${name} ${desc}`);
        const isAltn = /alt|altn|alternate/i.test(`${name} ${desc}`);
        const type = isReturn ? "return" : isAltn ? "alternate" : "primary";
        const wps = coords.map((c, wi) => {
          const nearPt = pointFeatures.find(
            (p) => Math.abs(p.lat - c.lat) < 0.02 && Math.abs(p.lon - c.lon) < 0.02
          );
          return {
            id: `kml-r${idx}-w${wi}`,
            ident: nearPt?.ident || `K${wi + 1}`,
            name: nearPt?.name || `${name} #${wi + 1}`,
            kind: nearPt?.kind || (wi === 0 || wi === coords.length - 1 ? "airport" : "waypoint"),
            lat: c.lat,
            lon: c.lon,
            altFt: Math.round(c.altM * 3.28084),
            fl: "—",
            airway: "KML",
          };
        });
        routes.push({
          id: `kml-route-${idx}`,
          type,
          name,
          color: type === "return" ? "#6366f1" : type === "alternate" ? "#475569" : "#1e40af",
          dashArray: type === "alternate" ? "4 5" : null,
          weight: type === "primary" ? 3.2 : 2.2,
          curved: type === "return",
          waypoints: enrichWaypointsWithDistances(wps),
        });
      }
    }
  });

  if (routes.length === 0 && pointFeatures.length >= 2) {
    routes.push({
      id: "kml-points-route",
      type: "primary",
      name: doc.querySelector("Document > name")?.textContent?.trim() || "Imported KML Route",
      color: "#1e40af",
      dashArray: null,
      weight: 3.2,
      waypoints: enrichWaypointsWithDistances(pointFeatures),
    });
  }

  if (routes.length === 0 && pointFeatures.length === 0) {
    throw new Error("No coordinates found in KML file");
  }

  return {
    id: `KML-${Date.now()}`,
    title: doc.querySelector("Document > name")?.textContent?.trim() || "Imported KML",
    airports,
    routes,
    pointFeatures,
  };
}

/**
 * Exports active routes & waypoints as a standard GeoJSON FeatureCollection.
 */
export function exportRoutesToGeoJson(dataset) {
  const features = [];
  const seenPts = new Set();

  (dataset?.routes || []).forEach((route) => {
    const wps = route.waypoints || [];
    if (wps.length >= 2) {
      features.push({
        type: "Feature",
        properties: {
          id: route.id,
          name: route.name,
          routeType: route.type,
          color: route.color,
        },
        geometry: {
          type: "LineString",
          coordinates: wps.map((p) => [p.lon, p.lat, Math.round((Number(p.altFt) || 0) / 3.28084)]),
        },
      });
    }
    wps.forEach((p) => {
      const key = `${p.ident}-${p.lat.toFixed(4)}-${p.lon.toFixed(4)}`;
      if (seenPts.has(key)) return;
      seenPts.add(key);
      features.push({
        type: "Feature",
        properties: {
          ident: p.ident,
          name: p.name,
          kind: p.kind,
          altFt: p.altFt || 0,
          fl: p.fl || "—",
          airway: p.airway || "DCT",
          cumulativeNm: p.cumulativeNm || 0,
        },
        geometry: {
          type: "Point",
          coordinates: [p.lon, p.lat, Math.round((Number(p.altFt) || 0) / 3.28084)],
        },
      });
    });
  });

  return {
    type: "FeatureCollection",
    name: dataset?.title || "Flight Route Plan",
    features,
  };
}
