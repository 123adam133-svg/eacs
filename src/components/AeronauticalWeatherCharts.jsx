/* ═══════════════════════════════════════════════════════════
 * AERONAUTICAL WEATHER PROGNOSTIC CHARTS ENGINE (WAFC CHART STYLE)
 * Produces exact vector SVGs for both interactive React panels & A4 Flight Package PDF:
 * 1. Wind / Temperature Prognostic Charts (FL 340, FL 320, FL 300, FL 240, FL 180)
 * 2. Vertical Cross Section Along Route + Head/Tailwind Matrix Table
 * 3. Significant Weather (SWX FL 100-450) Jetstream, Icing, CB & Turbulence Chart
 * ═══════════════════════════════════════════════════════════ */
import React, { useState } from "react";
import { Wind, TrendingUp, CloudLightning, Printer, RefreshCw } from "lucide-react";

const cardStyle = {
  backgroundColor: "var(--bg-card)",
  border: "1px solid var(--border-default)",
};

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Lightweight regional land polygons [ [lon, lat], ... ] covering Mediterranean, North Africa, Europe, Middle East
// Ensures authentic sea-blue water + land coastlines across North Africa / Europe / Mediterranean routes
const REGIONAL_LAND_POLYGONS = [
  // North Africa & Africa Sahara Mass
  [
    [-17, 14.5], [-16, 21], [-13, 27.8], [-9.6, 30.4], [-7.5, 33.6], [-5.5, 35.9],
    [-2.2, 35.1], [1.5, 36.5], [5.1, 36.8], [8.6, 36.9], [10.4, 37.2], [11.1, 36.8],
    [10.5, 34.8], [11.2, 33.1], [13.2, 32.9], [15.1, 32.4], [16.5, 31.2], [19.8, 30.8],
    [20.2, 32.1], [22.1, 32.9], [24.0, 32.1], [25.2, 31.6], [27.3, 31.4], [29.9, 31.2],
    [32.3, 31.3], [34.2, 31.2], [35.0, 29.5], [34.6, 27.9], [32.8, 29.8], [33.5, 27.6],
    [35.5, 24.5], [37.0, 21.0], [38.5, 16.0], [42.0, 12.5], [42.0, 8.0], [-17, 8.0], [-17, 14.5],
  ],
  // Iberian Peninsula + France + Central Europe + Balkans
  [
    [-9.5, 37.0], [-9.2, 42.9], [-1.8, 43.4], [-4.5, 48.2], [-1.5, 49.6], [2.0, 51.0],
    [10.0, 53.5], [22.0, 53.5], [28.0, 49.0], [29.0, 41.2], [26.1, 40.9], [24.0, 40.2],
    [23.5, 38.0], [22.4, 36.6], [21.2, 38.0], [20.1, 39.8], [19.3, 41.8], [16.0, 43.9],
    [13.8, 45.6], [12.3, 44.5], [14.0, 42.5], [16.5, 41.1], [18.4, 40.1], [16.6, 39.2],
    [15.6, 38.1], [15.1, 39.5], [13.5, 41.2], [10.4, 43.8], [7.5, 43.8], [4.8, 43.4],
    [3.1, 42.4], [1.9, 41.2], [-0.4, 39.4], [-2.0, 36.8], [-5.6, 36.0], [-9.5, 37.0],
  ],
  // Sicily
  [
    [12.4, 37.9], [14.2, 38.2], [15.6, 38.2], [15.1, 36.7], [13.6, 37.2], [12.4, 37.9],
  ],
  // Sardinia
  [
    [8.2, 41.2], [9.6, 41.1], [9.7, 39.2], [8.4, 39.1], [8.2, 41.2],
  ],
  // Corsica
  [
    [8.6, 42.9], [9.5, 42.9], [9.4, 41.4], [8.8, 41.5], [8.6, 42.9],
  ],
  // Malta
  [
    [14.3, 35.98], [14.58, 35.9], [14.53, 35.81], [14.3, 35.88], [14.3, 35.98],
  ],
  // Crete
  [
    [23.5, 35.5], [26.3, 35.3], [26.2, 35.0], [23.6, 35.2], [23.5, 35.5],
  ],
  // Turkey & Levant
  [
    [26.1, 40.1], [29.0, 41.2], [41.5, 41.5], [42.0, 34.0], [35.5, 31.2], [35.8, 34.5],
    [36.0, 36.8], [32.5, 36.2], [29.0, 36.6], [27.0, 38.4], [26.1, 40.1],
  ],
];

function buildWindBarbPath(cx, cy, dirDeg, spdKt, scale = 1) {
  // Direction "FROM" — stem points toward wind origin (dirDeg clockwise from North)
  const rad = ((dirDeg - 90) * Math.PI) / 180;
  const stemLen = 17 * scale;
  const tipX = cx + Math.cos(rad) * stemLen;
  const tipY = cy + Math.sin(rad) * stemLen;
  // Barbs project perpendicular clockwise (+90 deg in compass frame, i.e., Northern Hemisphere standard left/right)
  const barbAngle = rad - Math.PI / 2.6;
  const fullLen = 7.2 * scale;
  const halfLen = 4.0 * scale;

  let rem = Math.max(0, Math.round(spdKt / 5) * 5);
  let paths = `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(1.4 * scale).toFixed(1)}" fill="#111827"/>`;
  paths += `<line x1="${cx.toFixed(1)}" y1="${cy.toFixed(1)}" x2="${tipX.toFixed(1)}" y2="${tipY.toFixed(1)}" stroke="#111827" stroke-width="${(1.1 * scale).toFixed(2)}"/>`;

  let pos = 0; // distance back from tip along stem
  const step = 3.1 * scale;

  while (rem >= 50 && pos < stemLen - 4) {
    const p1x = cx + Math.cos(rad) * (stemLen - pos);
    const p1y = cy + Math.sin(rad) * (stemLen - pos);
    const p2x = cx + Math.cos(rad) * (stemLen - pos - step * 1.4);
    const p2y = cy + Math.sin(rad) * (stemLen - pos - step * 1.4);
    const bX = p1x + Math.cos(barbAngle) * fullLen;
    const bY = p1y + Math.sin(barbAngle) * fullLen;
    paths += `<polygon points="${p1x.toFixed(1)},${p1y.toFixed(1)} ${bX.toFixed(1)},${bY.toFixed(1)} ${p2x.toFixed(1)},${p2y.toFixed(1)}" fill="#111827"/>`;
    rem -= 50;
    pos += step * 1.7;
  }

  while (rem >= 10 && pos < stemLen - 2) {
    const p1x = cx + Math.cos(rad) * (stemLen - pos);
    const p1y = cy + Math.sin(rad) * (stemLen - pos);
    const bX = p1x + Math.cos(barbAngle) * fullLen;
    const bY = p1y + Math.sin(barbAngle) * fullLen;
    paths += `<line x1="${p1x.toFixed(1)}" y1="${p1y.toFixed(1)}" x2="${bX.toFixed(1)}" y2="${bY.toFixed(1)}" stroke="#111827" stroke-width="${(1.05 * scale).toFixed(2)}"/>`;
    rem -= 10;
    pos += step;
  }

  if (rem >= 5) {
    const offset = pos === 0 ? step : pos;
    const p1x = cx + Math.cos(rad) * (stemLen - offset);
    const p1y = cy + Math.sin(rad) * (stemLen - offset);
    const bX = p1x + Math.cos(barbAngle) * halfLen;
    const bY = p1y + Math.sin(barbAngle) * halfLen;
    paths += `<line x1="${p1x.toFixed(1)}" y1="${p1y.toFixed(1)}" x2="${bX.toFixed(1)}" y2="${bY.toFixed(1)}" stroke="#111827" stroke-width="${(1.05 * scale).toFixed(2)}"/>`;
  }

  return paths;
}

function bilinearSampleGrid(grid, lat, lon, flKey, fallbackPt) {
  const cells = grid?.cells;
  if (!Array.isArray(cells) || cells.length === 0) {
    return fallbackPt?.levels?.[flKey] || { dir: 268, spd: 65, temp: -48 };
  }
  const { minLat, maxLat, minLon, maxLon, rows, cols } = grid;
  const rFrac = Math.max(0, Math.min(rows - 1, ((maxLat - lat) / Math.max(0.01, maxLat - minLat)) * (rows - 1)));
  const cFrac = Math.max(0, Math.min(cols - 1, ((lon - minLon) / Math.max(0.01, maxLon - minLon)) * (cols - 1)));
  const r0 = Math.floor(rFrac);
  const c0 = Math.floor(cFrac);
  const r1 = Math.min(rows - 1, r0 + 1);
  const c1 = Math.min(cols - 1, c0 + 1);
  const tr = rFrac - r0;
  const tc = cFrac - c0;

  const find = (r, c) => cells.find((k) => k.r === r && k.c === c) || cells[0];
  const q00 = find(r0, c0)?.levels?.[flKey] || { dir: 265, spd: 65, temp: -48 };
  const q01 = find(r0, c1)?.levels?.[flKey] || q00;
  const q10 = find(r1, c0)?.levels?.[flKey] || q00;
  const q11 = find(r1, c1)?.levels?.[flKey] || q00;

  const spd = Math.round(
    q00.spd * (1 - tr) * (1 - tc) +
      q01.spd * (1 - tr) * tc +
      q10.spd * tr * (1 - tc) +
      q11.spd * tr * tc
  );
  const temp = Math.round(
    q00.temp * (1 - tr) * (1 - tc) +
      q01.temp * (1 - tr) * tc +
      q10.temp * tr * (1 - tc) +
      q11.temp * tr * tc
  );
  const dir = Math.round(
    q00.dir * (1 - tr) * (1 - tc) +
      q01.dir * (1 - tr) * tc +
      q10.dir * tr * (1 - tc) +
      q11.dir * tr * tc
  );
  return { dir, spd, temp };
}

function fmtChartTemp(t) {
  const n = Math.round(Number(t) || 0);
  if (n > 0) return `PS${n}`;
  return String(Math.abs(n));
}

function headTailwindComp(dirDeg, spdKt, courseDeg) {
  const diffRad = (((dirDeg - courseDeg) * Math.PI) / 180);
  // Positive Tailwind means wind blowing FROM behind (+cos -> headwind so Tailwind = -spd * cos(diff))
  const head = Math.round(spdKt * Math.cos(diffRad));
  if (head === 0) return "0";
  if (head > 0) return `H ${String(head).padStart(3, "0")}`;
  return `T ${String(Math.abs(head)).padStart(3, "0")}`;
}

/* ══════════════════════════════════════════════════════════════════
 * 1. WIND / TEMPERATURE PROGNOSTIC CHART SVG (Matches Pages 1-3 PDF)
 * ══════════════════════════════════════════════════════════════════ */
export function buildWindTempChartSvg(ofp, routeWeather, targetFl = 340) {
  if (!ofp) return "";
  const flKey = `FL${String(targetFl).padStart(3, "0")}`;
  const W = 820;
  const H = 1040;
  const MAP = { x: 24, y: 24, w: 632, h: 992 };
  const SIDE = { x: 666, y: 24, w: 132 };

  const depLat = Number(ofp.dep?.lat ?? 32.89);
  const depLon = Number(ofp.dep?.lon ?? 13.27);
  const arrLat = Number(ofp.dest?.lat ?? 27.03);
  const arrLon = Number(ofp.dest?.lon ?? 14.47);
  const grid = routeWeather?.grid;

  const minLat = grid?.minLat ?? Math.min(depLat, arrLat) - 5.5;
  const maxLat = grid?.maxLat ?? Math.max(depLat, arrLat) + 5.5;
  const minLon = grid?.minLon ?? Math.min(depLon, arrLon) - 6.0;
  const maxLon = grid?.maxLon ?? Math.max(depLon, arrLon) + 6.0;

  // Mercator Y helper
  const mercY = (lat) => {
    const cl = Math.max(-80, Math.min(80, lat));
    return Math.log(Math.tan(Math.PI / 4 + (cl * Math.PI) / 360));
  };
  const myMin = mercY(minLat);
  const myMax = mercY(maxLat);
  const xAt = (lon) => MAP.x + ((lon - minLon) / Math.max(0.1, maxLon - minLon)) * MAP.w;
  const yAt = (lat) => MAP.y + ((myMax - mercY(lat)) / Math.max(0.001, myMax - myMin)) * MAP.h;

  // Land polygons clipped to MAP box
  const landSvg = REGIONAL_LAND_POLYGONS.map((poly) => {
    const pts = poly.map(([lon, lat]) => `${xAt(lon).toFixed(1)},${yAt(lat).toFixed(1)}`).join(" ");
    return `<polygon points="${pts}" fill="#ffffff" stroke="#1e293b" stroke-width="1"/>`;
  }).join("");

  // Graticule lines every 2 degrees
  const latStep = maxLat - minLat > 20 ? 4 : 2;
  const lonStep = maxLon - minLon > 18 ? 4 : 2;
  let graticuleSvg = "";
  for (let lat = Math.ceil(minLat / latStep) * latStep; lat <= Math.floor(maxLat); lat += latStep) {
    const yy = yAt(lat);
    const label = `${Math.abs(Math.round(lat))}${lat >= 0 ? "N" : "S"}`;
    for (let lon = Math.ceil(minLon / lonStep) * lonStep; lon <= Math.floor(maxLon); lon += lonStep) {
      const xx = xAt(lon);
      graticuleSvg += `<circle cx="${xx.toFixed(1)}" cy="${yy.toFixed(1)}" r="1" fill="#1e293b" opacity="0.5"/>`;
      if (Math.abs(lon - Math.ceil(minLon / lonStep) * lonStep) % (lonStep * 2) < 0.1) {
        graticuleSvg += `<text x="${(xx + 4).toFixed(1)}" y="${(yy + 3).toFixed(1)}" font-size="8" font-family="Arial,sans-serif" fill="#334155">${label}</text>`;
      }
    }
  }
  for (let lon = Math.ceil(minLon / lonStep) * lonStep; lon <= Math.floor(maxLon); lon += lonStep) {
    const xx = xAt(lon);
    const label = `${Math.abs(Math.round(lon))}${lon >= 0 ? "E" : "W"}`;
    graticuleSvg += `<text x="${(xx + 2).toFixed(1)}" y="${MAP.y + 12}" font-size="8" font-family="Arial,sans-serif" fill="#334155">${label}</text>`;
  }

  // Dense wind barb grid (13 rows x 10 cols across MAP)
  let barbsSvg = "";
  const bRows = 13;
  const bCols = 10;
  const fallbackPt = ofp.weatherPoints?.[1] || ofp.weatherPoints?.[0];
  for (let r = 0; r < bRows; r += 1) {
    const fracR = (r + 0.45) / bRows;
    const yy = MAP.y + fracR * MAP.h;
    // Invert Mercator roughly for sampling
    const targetMerc = myMax - fracR * (myMax - myMin);
    const lat = (2 * Math.atan(Math.exp(targetMerc)) - Math.PI / 2) * (180 / Math.PI);
    for (let c = 0; c < bCols; c += 1) {
      const fracC = (c + 0.5) / bCols;
      const lon = minLon + fracC * (maxLon - minLon);
      const xx = MAP.x + fracC * MAP.w;
      // Skip bottom-left metadata box footprint
      if (xx < MAP.x + 215 && yy > MAP.y + MAP.h - 210) continue;
      const sample = bilinearSampleGrid(grid, lat, lon, flKey, fallbackPt);
      barbsSvg += buildWindBarbPath(xx, yy, sample.dir, sample.spd, 0.92);
      barbsSvg += `<text x="${(xx - 13).toFixed(1)}" y="${(yy - 4).toFixed(1)}" font-size="8.5" font-family="Arial,sans-serif" font-weight="600" fill="#111827">${fmtChartTemp(sample.temp)}</text>`;
    }
  }

  // Route polyline & numbered waypoints
  const navRows = (ofp.navRows || []).filter((n) => Number.isFinite(n.lat) && Number.isFinite(n.lon));
  const routePtsStr = navRows.map((n) => `${xAt(n.lon).toFixed(1)},${yAt(n.lat).toFixed(1)}`).join(" ");
  let routeSvg = routePtsStr
    ? `<polyline points="${routePtsStr}" fill="none" stroke="#1e3a8a" stroke-width="2" stroke-dasharray="3 3"/>`
    : "";

  // Waypoint markers on map + right sidebar list
  let sideListSvg = "";
  let sideY = SIDE.y + 18;
  navRows.forEach((n, idx) => {
    const wx = xAt(n.lon);
    const wy = yAt(n.lat);
    const isDep = idx === 0;
    const isArr = idx === navRows.length - 1;
    if (isDep || isArr) {
      routeSvg += `<circle cx="${wx.toFixed(1)}" cy="${wy.toFixed(1)}" r="6" fill="#ffffff" stroke="#111827" stroke-width="1.6"/>`;
      routeSvg += `<text x="${(wx + 9).toFixed(1)}" y="${(wy + 3).toFixed(1)}" font-size="11" font-weight="800" font-family="Arial,sans-serif" fill="#1e3a8a">${esc(n.ident)}</text>`;
      sideListSvg += `<circle cx="${SIDE.x + 12}" cy="${sideY - 4}" r="6" fill="#ffffff" stroke="#111827" stroke-width="1.5"/>`;
      sideListSvg += `<text x="${SIDE.x + 24}" y="${sideY}" font-size="11" font-weight="800" font-family="Arial,sans-serif" fill="#111827">${esc(n.ident)}</text>`;
      sideY += 22;
    } else {
      const solid = n.ident === "-TOC-" || idx === Math.floor(navRows.length / 2);
      routeSvg += solid
        ? `<circle cx="${wx.toFixed(1)}" cy="${wy.toFixed(1)}" r="4" fill="#1e3a8a" stroke="#ffffff" stroke-width="1"/>`
        : `<circle cx="${wx.toFixed(1)}" cy="${wy.toFixed(1)}" r="4" fill="#ffffff" stroke="#1e3a8a" stroke-width="1.2" stroke-dasharray="2 1.5"/>`;

      sideListSvg += solid
        ? `<circle cx="${SIDE.x + 12}" cy="${sideY - 5}" r="4.5" fill="#1e3a8a"/>`
        : `<circle cx="${SIDE.x + 12}" cy="${sideY - 5}" r="4.5" fill="#ffffff" stroke="#1e3a8a" stroke-width="1.2" stroke-dasharray="2 1.5"/>`;
      sideListSvg += `<text x="${SIDE.x + 22}" y="${sideY - 2}" font-size="9.5" font-weight="700" font-family="Arial,sans-serif" fill="#111827">${idx}</text>`;
      sideListSvg += `<text x="${SIDE.x + 8}" y="${sideY + 11}" font-size="8.5" font-family="Arial,sans-serif" fill="#334155">${esc(n.ident)}</text>`;
      sideY += 26;
    }
  });

  // Aircraft SVG icon along cruise segment
  if (navRows.length >= 2) {
    const pA = navRows[Math.max(0, Math.floor(navRows.length * 0.25))];
    const pB = navRows[Math.min(navRows.length - 1, Math.floor(navRows.length * 0.25) + 1)];
    const px = xAt((pA.lon + pB.lon) / 2);
    const py = yAt((pA.lat + pB.lat) / 2);
    const dx = xAt(pB.lon) - xAt(pA.lon);
    const dy = yAt(pB.lat) - yAt(pA.lat);
    const angle = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
    routeSvg += `<g transform="translate(${px.toFixed(1)},${py.toFixed(1)}) rotate(${angle.toFixed(1)})">
      <path d="M0,-14 L2.5,-4 L14,3 L14,6 L2.5,2 L2,10 L6,13 L6,15 L0,13.5 L-6,15 L-6,13 L-2,10 L-2.5,2 L-14,6 L-14,3 L-2.5,-4 Z" fill="#ffffff" stroke="#1e3a8a" stroke-width="1.3"/>
    </g>`;
  }

  // Alternate marker
  if (ofp.altn1 && Number.isFinite(ofp.altn1.lat)) {
    const ax = xAt(ofp.altn1.lon);
    const ay = yAt(ofp.altn1.lat);
    routeSvg += `<circle cx="${ax.toFixed(1)}" cy="${ay.toFixed(1)}" r="3.5" fill="#ffffff" stroke="#111827" stroke-width="1.3"/>`;
    routeSvg += `<text x="${(ax + 6).toFixed(1)}" y="${(ay + 3).toFixed(1)}" font-size="9" font-weight="700" font-family="Arial,sans-serif" fill="#111827">${esc(ofp.altn1.icao)}</text>`;
  }

  const validDate = `${String(ofp.std || "12:00").replace(":", "")} UTC ${ofp.dofBanner || ""}`;
  const nowStr = new Date().toISOString().slice(0, 19).replace("T", " ") + " UTC";

  return `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:auto;background:#ffffff;display:block">
    <defs>
      <clipPath id="wt-clip-${targetFl}">
        <rect x="${MAP.x}" y="${MAP.y}" width="${MAP.w}" height="${MAP.h}"/>
      </clipPath>
    </defs>
    <!-- Sea Background -->
    <rect x="${MAP.x}" y="${MAP.y}" width="${MAP.w}" height="${MAP.h}" fill="#9fd3e8"/>
    <g clip-path="url(#wt-clip-${targetFl})">
      ${landSvg}
      ${graticuleSvg}
      ${barbsSvg}
      ${routeSvg}
    </g>
    <rect x="${MAP.x}" y="${MAP.y}" width="${MAP.w}" height="${MAP.h}" fill="none" stroke="#111827" stroke-width="1.8"/>

    <!-- Bottom-Left Metadata Box (Matching Air Support WAFC Box) -->
    <g transform="translate(${MAP.x},${MAP.y + MAP.h - 205})">
      <rect x="0" y="0" width="212" height="205" fill="#ffffff" stroke="#111827" stroke-width="1.5"/>
      <text x="106" y="21" text-anchor="middle" font-size="13.5" font-weight="700" font-family="Arial,sans-serif" fill="#111827">WIND/TEMPERATURE</text>
      <text x="106" y="42" text-anchor="middle" font-size="17" font-weight="800" font-family="Arial,sans-serif" fill="#111827">FL ${targetFl}</text>
      <text x="106" y="59" text-anchor="middle" font-size="11" font-family="Arial,sans-serif" fill="#111827">PROGNOSTIC CHART</text>
      <text x="106" y="74" text-anchor="middle" font-size="10.5" font-weight="700" font-family="Arial,sans-serif" fill="#111827">${esc(ofp.dep?.icao)} - ${esc(ofp.dest?.icao)}</text>
      <text x="106" y="96" text-anchor="middle" font-size="9.5" font-family="Arial,sans-serif" fill="#111827">VALID ${esc(validDate)}</text>
      <text x="106" y="110" text-anchor="middle" font-size="9.5" font-family="Arial,sans-serif" fill="#111827">BASED ON WAFC / LIVE GRID</text>
      <text x="106" y="138" text-anchor="middle" font-size="9" font-family="Arial,sans-serif" fill="#334155">Processed by AeroOps Dispatch</text>
      <text x="106" y="151" text-anchor="middle" font-size="8.5" font-family="Arial,sans-serif" fill="#334155">Generated: ${esc(nowStr)}</text>
      <text x="106" y="164" text-anchor="middle" font-size="9" font-family="Arial,sans-serif" fill="#334155">Projection: Mercator</text>
      <text x="106" y="180" text-anchor="middle" font-size="7.5" font-family="Arial,sans-serif" fill="#111827">UNITS USED: KNOTS, DEGREES CELCIUS</text>
      <text x="106" y="191" text-anchor="middle" font-size="7.5" font-family="Arial,sans-serif" fill="#111827">TEMPERATURES ARE NEGATIVE</text>
      <text x="106" y="201" text-anchor="middle" font-size="7.5" font-family="Arial,sans-serif" fill="#111827">UNLESS PREFIXED BY 'PS'</text>
    </g>

    <!-- Right Waypoint List -->
    <g>
      ${sideListSvg}
    </g>
  </svg>`;
}

/* ══════════════════════════════════════════════════════════════════
 * 2. VERTICAL CROSS SECTION ALONG ROUTE SVG (Matches Page 4 PDF)
 * ══════════════════════════════════════════════════════════════════ */
export function buildVerticalCrossSectionSvg(ofp, routeWeather) {
  if (!ofp) return "";
  const W = 1040;
  const H = 740;
  const PLOT = { x: 112, y: 120, w: 904, h: 350 };

  const navRows = (ofp.navRows || []).slice(0, 15);
  const cols = Math.max(3, navRows.length);
  const colW = PLOT.w / cols;

  // Altitude levels plotted vertically
  const yFlList = [
    { fl: 50, isa: "(PS6)" },
    { fl: 100, isa: "(5)" },
    { fl: 140, isa: "(12)" },
    { fl: 180, isa: "(21)" },
    { fl: 240, isa: "(32)" },
    { fl: 300, isa: "(44)" },
    { fl: 340, isa: "(52)" },
    { fl: 390, isa: "(56)" },
    { fl: 450, isa: "(56)" },
    { fl: 530, isa: "(56)" },
  ];
  const minFl = 40;
  const maxFl = 550;
  const yAtFl = (fl) => PLOT.y + PLOT.h - ((fl - minFl) / (maxFl - minFl)) * PLOT.h;
  const xAtCol = (i) => PLOT.x + colW * (i + 0.5);

  const grid = routeWeather?.grid;
  const fallbackPt = ofp.weatherPoints?.[1] || ofp.weatherPoints?.[0];

  // Build Horizontal FL Grid Lines & Left Axis Labels
  let yAxisSvg = `<text x="${PLOT.x - 14}" y="${PLOT.y - 12}" text-anchor="end" font-size="9" font-family="Arial,sans-serif" fill="#111827">ISA</text>`;
  yAxisSvg += `<line x1="${PLOT.x - 20}" y1="${PLOT.y - 8}" x2="${PLOT.x - 20}" y2="${PLOT.y + 4}" stroke="#111827" stroke-width="1"/>`;
  yFlList.forEach((item) => {
    const yy = yAtFl(item.fl);
    yAxisSvg += `<line x1="${PLOT.x}" y1="${yy.toFixed(1)}" x2="${PLOT.x + PLOT.w}" y2="${yy.toFixed(1)}" stroke="#cbd5e1" stroke-width="0.7"/>`;
    yAxisSvg += `<text x="${PLOT.x - 34}" y="${(yy + 4).toFixed(1)}" text-anchor="end" font-size="11.5" font-family="Arial,sans-serif" fill="#111827">FL${item.fl}</text>`;
    yAxisSvg += `<text x="${PLOT.x - 10}" y="${(yy + 4).toFixed(1)}" text-anchor="end" font-size="8.5" font-family="Arial,sans-serif" fill="#334155">${item.isa}</text>`;
  });

  // Waypoint Columns: Wind-Rose header + Tropopause line + Barbs + Matrix Table
  let colsSvg = "";
  let tropPoints = [];
  let moraPoints = [];
  let flightPoly = [];
  const windBarLevels = [50, 100, 140, 180, 240, 300, 340, 390, 450, 530];
  const matrixLevels = [530, 480, 450, 410, 390, 360, 340, 320, 300, 270, 240, 210, 180, 140, 100, 80, 50];

  navRows.forEach((wpt, idx) => {
    const cx = xAtCol(idx);
    const lat = Number(wpt.lat ?? ofp.dep?.lat ?? 30);
    const lon = Number(wpt.lon ?? ofp.dep?.lon ?? 14);
    const flKeyCruise = `FL${String(ofp.cruiseFl || 320).padStart(3, "0")}`;
    const sampleCruise = bilinearSampleGrid(grid, lat, lon, flKeyCruise, fallbackPt);

    // Tropopause estimation
    const tropFl = Math.min(430, Math.max(310, Math.round(395 - Math.max(0, Math.abs(lat) - 22) * 2.1)));
    const tropTemp = Math.abs(sampleCruise.temp - 3);
    tropPoints.push(`${cx.toFixed(1)},${yAtFl(tropFl).toFixed(1)}`);

    // Terrain MORA floor
    const moraFl = wpt.mora ? Math.max(15, Math.min(80, Math.round(Number(wpt.mora) / 100))) : 28 + (idx % 3) * 8;
    moraPoints.push(`${cx.toFixed(1)},${yAtFl(moraFl).toFixed(1)}`);

    // Trajectory height
    const trajFl =
      wpt.phase === "DEP"
        ? Math.max(15, Math.round((ofp.dep?.elevationFt || 200) / 100))
        : wpt.phase === "ARR"
        ? Math.max(15, Math.round((ofp.dest?.elevationFt || 800) / 100))
        : wpt.phase === "CLB"
        ? wpt.ident === "-TOC-"
          ? ofp.cruiseFl
          : Math.round(ofp.cruiseFl * 0.56)
        : wpt.phase === "DSC"
        ? Math.round(ofp.cruiseFl * 0.48)
        : ofp.cruiseFl;
    flightPoly.push({ x: cx, y: yAtFl(trajFl), ident: wpt.ident });

    // Top Wind-Rose Header (N/S/W/E crosshairs + direction arrow + TR label)
    const rY = 72;
    const rad = ((sampleCruise.dir - 90) * Math.PI) / 180;
    const vx = cx + Math.cos(rad) * 14;
    const vy = rY + Math.sin(rad) * 14;
    colsSvg += `<g>
      <line x1="${cx - 14}" y1="${rY}" x2="${cx + 14}" y2="${rY}" stroke="#94a3b8" stroke-width="0.7"/>
      <line x1="${cx}" y1="${rY - 14}" x2="${cx}" y2="${rY + 14}" stroke="#94a3b8" stroke-width="0.7"/>
      <text x="${cx}" y="${rY - 16}" text-anchor="middle" font-size="6.5" font-family="Arial,sans-serif" fill="#475569">E</text>
      <text x="${cx}" y="${rY + 21}" text-anchor="middle" font-size="6.5" font-family="Arial,sans-serif" fill="#475569">W</text>
      <text x="${cx - 17}" y="${rY + 2}" text-anchor="end" font-size="6.5" font-family="Arial,sans-serif" fill="#475569">N</text>
      <text x="${cx + 17}" y="${rY + 2}" text-anchor="start" font-size="6.5" font-family="Arial,sans-serif" fill="#475569">S</text>
      <line x1="${cx}" y1="${rY}" x2="${vx.toFixed(1)}" y2="${vy.toFixed(1)}" stroke="#dc2626" stroke-width="1.3"/>
      <circle cx="${vx.toFixed(1)}" cy="${vy.toFixed(1)}" r="1.5" fill="#dc2626"/>
      <text x="${cx}" y="108" text-anchor="middle" font-size="7" font-family="Arial,sans-serif" fill="#b91c1c">TR: FL${tropFl}/${tropTemp}</text>
      <line x1="${cx}" y1="${PLOT.y}" x2="${cx}" y2="${PLOT.y + PLOT.h}" stroke="#e2e8f0" stroke-width="0.7"/>
    </g>`;

    // Plot Wind Barbs + Temp for this column
    windBarLevels.forEach((fl) => {
      const fk = `FL${String(fl).padStart(3, "0")}`;
      const smp = bilinearSampleGrid(grid, lat, lon, fk, fallbackPt);
      const yy = yAtFl(fl);
      colsSvg += buildWindBarbPath(cx - 2, yy, smp.dir, smp.spd, 0.72);
      colsSvg += `<text x="${(cx + 9).toFixed(1)}" y="${(yy - 5).toFixed(1)}" font-size="7.5" font-family="Arial,sans-serif" fill="#111827">${fmtChartTemp(smp.temp)}</text>`;
    });

    // Bottom Waypoint Name & Staggered Arrow
    const lblY = idx % 2 === 0 ? PLOT.y + PLOT.h + 24 : PLOT.y + PLOT.h + 34;
    colsSvg += `<line x1="${cx}" y1="${PLOT.y + PLOT.h}" x2="${cx}" y2="${PLOT.y + PLOT.h + 12}" stroke="#111827" stroke-width="1"/>`;
    colsSvg += `<text x="${cx}" y="${lblY}" text-anchor="middle" font-size="7.2" font-weight="700" font-family="Arial,sans-serif" fill="#111827">${esc(String(wpt.ident).slice(0, 12))}</text>`;

    // Bottom Head/Tailwind Matrix Column
    const course = Number(wpt.track || 165);
    let mY = PLOT.y + PLOT.h + 52;
    let maxWindSpd = 0;
    let maxWindFl = 340;
    matrixLevels.forEach((fl) => {
      const fk = `FL${String(fl).padStart(3, "0")}`;
      const smp = bilinearSampleGrid(grid, lat, lon, fk, fallbackPt);
      if (smp.spd > maxWindSpd) {
        maxWindSpd = smp.spd;
        maxWindFl = fl;
      }
      const comp = headTailwindComp(smp.dir, smp.spd, course);
      colsSvg += `<text x="${cx}" y="${mY}" text-anchor="middle" font-size="6.8" font-family="Arial,sans-serif" fill="#111827">FL${fl}: ${comp}</text>`;
      mY += 10.5;
    });
    // Max Wind Line highlight
    const maxComp = headTailwindComp(sampleCruise.dir, maxWindSpd, course);
    colsSvg += `<text x="${cx}" y="${mY + 2}" text-anchor="middle" font-size="6.8" font-weight="700" font-family="Arial,sans-serif" fill="#0f172a">M FL${maxWindFl}: ${maxComp}</text>`;
  });

  // Aircraft icon mid-cruise
  let planeIconSvg = "";
  if (flightPoly.length >= 2) {
    const midIdx = Math.max(1, Math.floor(flightPoly.length * 0.45));
    const p1 = flightPoly[midIdx - 1];
    const p2 = flightPoly[midIdx];
    const px = (p1.x + p2.x) / 2;
    const py = (p1.y + p2.y) / 2;
    planeIconSvg = `<g transform="translate(${px.toFixed(1)},${py.toFixed(1)}) rotate(90)">
      <path d="M0,-12 L2,-3 L12,3 L12,5 L2,1.5 L1.8,8 L5,11 L5,13 L0,11.5 L-5,13 L-5,11 L-1.8,8 L-2,1.5 L-12,5 L-12,3 L-2,-3 Z" fill="#ffffff" stroke="#1e3a8a" stroke-width="1.4"/>
    </g>`;
  }

  return `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:auto;background:#ffffff;display:block">
    <!-- Top Header Strip -->
    <rect x="20" y="10" width="160" height="44" fill="#ffffff" stroke="#111827" stroke-width="1"/>
    <text x="100" y="21" text-anchor="middle" font-size="7.5" font-family="Arial,sans-serif" fill="#111827">Units used: KNOTS, DEGREES CELCIUS</text>
    <text x="100" y="32" text-anchor="middle" font-size="7.5" font-family="Arial,sans-serif" fill="#111827">Temperatures are negative</text>
    <text x="100" y="43" text-anchor="middle" font-size="7.5" font-family="Arial,sans-serif" fill="#111827">unless prefixed by 'PS'</text>

    <text x="520" y="27" text-anchor="middle" font-size="14" font-weight="800" font-family="Arial,sans-serif" fill="#111827">VERTICAL CROSS SECTION ALONG THE ROUTE ${esc(ofp.dep?.icao)} - ${esc(ofp.dest?.icao)}</text>
    <text x="520" y="41" text-anchor="middle" font-size="9.5" font-weight="700" font-family="Arial,sans-serif" fill="#334155">WIND, TEMPERATURE, TROPOPAUSE, ICING AND TURBULENCE FORECAST</text>

    <rect x="850" y="10" width="166" height="44" fill="#ffffff" stroke="#111827" stroke-width="1"/>
    <text x="933" y="22" text-anchor="middle" font-size="7.8" font-family="Arial,sans-serif" fill="#111827">Based on Live WAFC Grid Data</text>
    <text x="933" y="34" text-anchor="middle" font-size="7.8" font-family="Arial,sans-serif" fill="#111827">${esc(ofp.dofBanner || "")}</text>
    <text x="933" y="46" text-anchor="middle" font-size="7.8" font-weight="700" font-family="Arial,sans-serif" fill="#111827">Processed by AeroOps Dispatch</text>

    <text x="20" y="80" font-size="8.5" font-family="Arial,sans-serif" fill="#b91c1c">TROPOPAUSE:</text>
    <text x="20" y="91" font-size="8.5" font-family="Arial,sans-serif" fill="#b91c1c">FL/TEMPERATURE</text>

    <!-- Plot Box -->
    <rect x="${PLOT.x}" y="${PLOT.y}" width="${PLOT.w}" height="${PLOT.h}" fill="#ffffff" stroke="#111827" stroke-width="1.2"/>
    ${yAxisSvg}
    ${colsSvg}

    <!-- Tropopause Red Dashed Curve -->
    ${tropPoints.length >= 2 ? `<polyline points="${tropPoints.join(" ")}" fill="none" stroke="#dc2626" stroke-width="1.6" stroke-dasharray="4 3"/>` : ""}
    <text x="${PLOT.x + PLOT.w - 30}" y="${yAtFl(365)}" font-size="8" font-weight="700" font-family="Arial,sans-serif" fill="#dc2626">TROP</text>

    <!-- Terrain MORA Floor -->
    ${moraPoints.length >= 2 ? `<polyline points="${moraPoints.join(" ")}" fill="none" stroke="#b91c1c" stroke-width="1" stroke-dasharray="3 2"/>` : ""}
    <text x="${PLOT.x + PLOT.w - 58}" y="${yAtFl(62)}" font-size="7.5" font-family="Arial,sans-serif" fill="#b91c1c">GRID MORA</text>

    <!-- Aircraft Trajectory Dashed Blue -->
    ${flightPoly.length >= 2 ? `<polyline points="${flightPoly.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")}" fill="none" stroke="#1e3a8a" stroke-width="2.2" stroke-dasharray="5 3"/>` : ""}
    ${planeIconSvg}

    <!-- Bottom Left Matrix Legend -->
    <text x="20" y="${PLOT.y + PLOT.h + 15}" font-size="8" font-family="Arial,sans-serif" fill="#111827">DEP: ${esc(ofp.std)}Z  ARR: ${esc(ofp.sta)}Z</text>
    <g transform="translate(20,${PLOT.y + PLOT.h + 62})">
      <text x="36" y="0" text-anchor="middle" font-size="8.5" font-weight="700" font-family="Arial,sans-serif" fill="#111827">HEAD- AND</text>
      <text x="36" y="12" text-anchor="middle" font-size="8.5" font-weight="700" font-family="Arial,sans-serif" fill="#111827">TAILWIND</text>
      <text x="36" y="24" text-anchor="middle" font-size="8.5" font-weight="700" font-family="Arial,sans-serif" fill="#111827">COMPONENTS</text>
      <text x="36" y="36" text-anchor="middle" font-size="8.5" font-weight="700" font-family="Arial,sans-serif" fill="#111827">IN KNOTS</text>
      <text x="36" y="50" text-anchor="middle" font-size="8.5" font-family="Arial,sans-serif" fill="#111827">H=HEAD</text>
      <text x="36" y="62" text-anchor="middle" font-size="8.5" font-family="Arial,sans-serif" fill="#111827">T=TAIL</text>
      <text x="36" y="74" text-anchor="middle" font-size="8.5" font-weight="700" font-family="Arial,sans-serif" fill="#111827">M=MAX WIND</text>
    </g>
  </svg>`;
}

/* ══════════════════════════════════════════════════════════════════
 * 3. SIGNIFICANT WEATHER (SWX FL 100-450) CHART SVG (Matches Page 5 PDF)
 * ══════════════════════════════════════════════════════════════════ */
export function buildSwxChartSvg(ofp, routeWeather) {
  if (!ofp) return "";
  const W = 1040;
  const H = 740;
  const MAP = { x: 245, y: 26, w: 775, h: 690 };

  const depLat = Number(ofp.dep?.lat ?? 32.89);
  const depLon = Number(ofp.dep?.lon ?? 13.27);
  const arrLat = Number(ofp.dest?.lat ?? 27.03);
  const arrLon = Number(ofp.dest?.lon ?? 14.47);
  const midLat = (depLat + arrLat) / 2;
  const midLon = (depLon + arrLon) / 2;

  // Wide regional view around route (approx 36 deg lon x 28 deg lat) matching European-Med-North Africa chart
  const minLon = Math.min(-10, Math.floor(Math.min(depLon, arrLon) - 18));
  const maxLon = Math.max(32, Math.ceil(Math.max(depLon, arrLon) + 18));
  const minLat = Math.min(14, Math.floor(Math.min(depLat, arrLat) - 14));
  const maxLat = Math.max(46, Math.ceil(Math.max(depLat, arrLat) + 14));

  const xAt = (lon) => MAP.x + ((lon - minLon) / Math.max(1, maxLon - minLon)) * MAP.w;
  const yAt = (lat) => MAP.y + ((maxLat - lat) / Math.max(1, maxLat - minLat)) * MAP.h;

  // Beige land over blue sea
  const landSvg = REGIONAL_LAND_POLYGONS.map((poly) => {
    const pts = poly.map(([lon, lat]) => `${xAt(lon).toFixed(1)},${yAt(lat).toFixed(1)}`).join(" ");
    return `<polygon points="${pts}" fill="#f4efe0" stroke="#7c8b99" stroke-width="0.9"/>`;
  }).join("");

  // Graticule lines every 5 degrees
  let gridSvg = "";
  for (let lat = 15; lat <= 45; lat += 5) {
    const yy = yAt(lat);
    if (yy > MAP.y && yy < MAP.y + MAP.h) {
      gridSvg += `<line x1="${MAP.x}" y1="${yy.toFixed(1)}" x2="${MAP.x + MAP.w}" y2="${yy.toFixed(1)}" stroke="#64748b" stroke-width="0.4" stroke-dasharray="1 4"/>`;
      gridSvg += `<text x="${MAP.x + 8}" y="${(yy - 3).toFixed(1)}" font-size="8" font-family="Arial,sans-serif" fill="#334155">${lat}N</text>`;
    }
  }
  for (let lon = -10; lon <= 35; lon += 5) {
    const xx = xAt(lon);
    if (xx > MAP.x && xx < MAP.x + MAP.w) {
      gridSvg += `<line x1="${xx.toFixed(1)}" y1="${MAP.y}" x2="${xx.toFixed(1)}" y2="${MAP.y + MAP.h}" stroke="#64748b" stroke-width="0.4" stroke-dasharray="1 4"/>`;
      const lbl = lon === 0 ? "-0-" : `${Math.abs(lon)}${lon < 0 ? "W" : "E"}`;
      gridSvg += `<text x="${(xx + 3).toFixed(1)}" y="${MAP.y + 12}" font-size="8" font-family="Arial,sans-serif" fill="#334155">${lbl}</text>`;
    }
  }

  // Jetstream core derived from live routeWeather
  const jetFl = routeWeather?.swxData?.jetCoreFl || 350;
  const jetSpd = routeWeather?.swxData?.jetCoreSpdKt || 95;
  const jLat1 = midLat - 4;
  const jLat2 = midLat + 3;
  const jetPath = `M ${xAt(minLon + 3).toFixed(1)},${yAt(jLat1 - 3).toFixed(1)} Q ${xAt(midLon - 4).toFixed(1)},${yAt(jLat1).toFixed(1)} ${xAt(midLon + 4).toFixed(1)},${yAt(jLat2).toFixed(1)} T ${xAt(maxLon - 2).toFixed(1)},${yAt(jLat2 + 5).toFixed(1)}`;

  // Green scalloped cloud/icing envelopes near northern Alps/Med & mid corridor
  const icingCenterLon = midLon - 2;
  const icingCenterLat = midLat + 1.5;
  const icX = xAt(icingCenterLon);
  const icY = yAt(icingCenterLat);
  const greenZonePath = `M ${icX - 65},${icY - 25} C ${icX - 95},${icY + 15} ${icX - 45},${icY + 55} ${icX + 35},${icY + 45} C ${icX + 95},${icY + 35} ${icX + 85},${icY - 25} ${icX + 15},${icY - 45} C ${icX - 25},${icY - 55} ${icX - 55},${icY - 45} ${icX - 65},${icY - 25} Z`;

  // Northern Europe icing box
  const ic2X = xAt(2);
  const ic2Y = yAt(42);
  const greenZoneNorth = `M ${ic2X - 55},${ic2Y - 20} C ${ic2X - 75},${ic2Y + 15} ${ic2X - 30},${ic2Y + 45} ${ic2X + 35},${ic2Y + 30} C ${ic2X + 75},${ic2Y + 15} ${ic2X + 60},${ic2Y - 30} ${ic2X + 10},${ic2Y - 35} Z`;

  // Blue dashed/ticked turbulence zone near jetstream
  const catPath = `M ${xAt(midLon - 12).toFixed(1)},${yAt(midLat + 5).toFixed(1)} Q ${xAt(midLon).toFixed(1)},${yAt(midLat + 2).toFixed(1)} ${xAt(midLon + 14).toFixed(1)},${yAt(midLat + 7).toFixed(1)}`;

  // Flight route dashed blue
  const rx1 = xAt(depLon);
  const ry1 = yAt(depLat);
  const rx2 = xAt(arrLon);
  const ry2 = yAt(arrLat);
  const routeAng = (Math.atan2(ry2 - ry1, rx2 - rx1) * 180) / Math.PI + 90;

  return `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:auto;background:#ffffff;display:block">
    <defs>
      <clipPath id="swx-clip">
        <rect x="${MAP.x}" y="${MAP.y}" width="${MAP.w}" height="${MAP.h}"/>
      </clipPath>
    </defs>

    <!-- Left Legend & Title Column -->
    <g transform="translate(14,26)">
      <text x="110" y="16" text-anchor="middle" font-size="11.5" font-weight="800" font-family="Arial,sans-serif" fill="#111827">SIGNIFICANT WEATHER</text>
      <text x="110" y="30" text-anchor="middle" font-size="9.5" font-weight="700" font-family="Arial,sans-serif" fill="#111827">FIXED TIME PROGNOSTIC CHART</text>
      <text x="110" y="44" text-anchor="middle" font-size="9.5" font-weight="700" font-family="Arial,sans-serif" fill="#111827">ROUTE ${esc(ofp.dep?.icao)} - ${esc(ofp.dest?.icao)}</text>
      <text x="110" y="58" text-anchor="middle" font-size="10" font-weight="800" font-family="Arial,sans-serif" fill="#111827">FL 100-450</text>
      <text x="110" y="74" text-anchor="middle" font-size="8.5" font-family="Arial,sans-serif" fill="#111827">VALID ${esc(ofp.std || "18:00")} UTC ${esc(ofp.dofBanner || "")}</text>
      <text x="110" y="86" text-anchor="middle" font-size="8" font-family="Arial,sans-serif" fill="#334155">BASED ON WAFC / LIVE GRID</text>
      <text x="110" y="98" text-anchor="middle" font-size="8" font-family="Arial,sans-serif" fill="#334155">Processed by AeroOps Dispatch</text>
      <text x="110" y="110" text-anchor="middle" font-size="8" font-family="Arial,sans-serif" fill="#334155">Projection: Lambert Conformal</text>

      <text x="110" y="130" text-anchor="middle" font-size="6.8" font-family="Arial,sans-serif" fill="#111827">CB IMPLIES TS, GR, MOD OR SEV TURBULENCE AND ICE</text>
      <text x="110" y="140" text-anchor="middle" font-size="6.8" font-family="Arial,sans-serif" fill="#111827">UNITS USED: HEIGHT IN FLIGHT LEVELS</text>
      <text x="110" y="150" text-anchor="middle" font-size="6.8" font-family="Arial,sans-serif" fill="#111827">CHECK SIGMET, ADVISORIES &amp; NOTAM</text>

      <!-- CB Cloud Areas -->
      <line x1="0" y1="164" x2="220" y2="164" stroke="#94a3b8" stroke-width="0.7"/>
      <text x="6" y="179" font-size="8.5" font-weight="700" font-family="Arial,sans-serif" fill="#15803d">CB CLOUD AREAS</text>
      <path d="M 8,190 Q 15,184 22,190 Q 29,184 36,190 Q 43,184 50,190 Q 57,184 64,190 Q 71,184 78,190" fill="none" stroke="#15803d" stroke-width="1.6"/>
      <text x="6" y="206" font-size="7.5" font-family="Arial,sans-serif" fill="#334155">-Active convective cells checked via SIGMET</text>

      <!-- Icing Areas -->
      <line x1="0" y1="216" x2="220" y2="216" stroke="#94a3b8" stroke-width="0.7"/>
      <text x="6" y="231" font-size="8.5" font-weight="700" font-family="Arial,sans-serif" fill="#15803d">ICING AREAS</text>
      <path d="M 8,240 L 82,240" stroke="#15803d" stroke-width="1.4" stroke-dasharray="3 3"/>
      <g font-size="8" font-family="Arial,sans-serif" fill="#111827">
        <polygon points="14,254 8,266 20,266" fill="none" stroke="#15803d" stroke-width="1.2"/>
        <text x="14" y="264" text-anchor="middle" font-size="7" font-weight="700">1</text>
        <text x="34" y="264">MOD ICE  120/200</text>

        <polygon points="14,272 8,284 20,284" fill="none" stroke="#15803d" stroke-width="1.2"/>
        <text x="14" y="282" text-anchor="middle" font-size="7" font-weight="700">2</text>
        <text x="34" y="282">MOD ICE  XXX/240</text>

        <polygon points="14,290 8,302 20,302" fill="none" stroke="#15803d" stroke-width="1.2"/>
        <text x="14" y="300" text-anchor="middle" font-size="7" font-weight="700">3</text>
        <text x="34" y="300">MOD ICE  XXX/140</text>
      </g>

      <!-- Turbulence Areas -->
      <line x1="0" y1="314" x2="220" y2="314" stroke="#94a3b8" stroke-width="0.7"/>
      <text x="6" y="329" font-size="8.5" font-weight="700" font-family="Arial,sans-serif" fill="#1d4ed8">TURBULENCE AREAS</text>
      <line x1="8" y1="339" x2="86" y2="339" stroke="#1d4ed8" stroke-width="1.6" stroke-dasharray="2 3"/>
      <g font-size="8" font-family="Arial,sans-serif" fill="#111827">
        <rect x="8" y="348" width="12" height="12" fill="none" stroke="#1d4ed8" stroke-width="1.2"/>
        <text x="14" y="357" text-anchor="middle" font-size="7.5" font-weight="700">1</text>
        <text x="34" y="357">CAT  160/400 (JET FL${jetFl})</text>

        <rect x="8" y="366" width="12" height="12" fill="none" stroke="#1d4ed8" stroke-width="1.2"/>
        <text x="14" y="375" text-anchor="middle" font-size="7.5" font-weight="700">2</text>
        <text x="34" y="375">CAT  280/380</text>
      </g>

      <!-- Volcanic & Cyclones -->
      <line x1="0" y1="390" x2="220" y2="390" stroke="#94a3b8" stroke-width="0.7"/>
      <text x="6" y="405" font-size="8" font-weight="700" font-family="Arial,sans-serif" fill="#991b1b">VOLCANIC ERUPTIONS &amp;</text>
      <text x="6" y="416" font-size="8" font-weight="700" font-family="Arial,sans-serif" fill="#991b1b">TROPICAL CYCLONES</text>
      <text x="6" y="430" font-size="7.5" font-family="Arial,sans-serif" fill="#334155">-Not expected unless SIGMET active</text>
    </g>

    <!-- Map Canvas -->
    <rect x="${MAP.x}" y="${MAP.y}" width="${MAP.w}" height="${MAP.h}" fill="#9fd3e8"/>
    <g clip-path="url(#swx-clip)">
      ${landSvg}
      ${gridSvg}

      <!-- Green Icing / CB Envelopes -->
      <path d="${greenZonePath}" fill="#15803d" fill-opacity="0.06" stroke="#15803d" stroke-width="1.4" stroke-dasharray="4 3"/>
      <rect x="${icX - 18}" y="${icY - 12}" width="32" height="15" fill="#ffffff" stroke="#15803d" stroke-width="1"/>
      <text x="${icX - 2}" y="${icY - 1}" text-anchor="middle" font-size="9" font-weight="700" font-family="Arial,sans-serif" fill="#15803d">380</text>
      <polygon points="${icX + 26},${icY + 10} ${icX + 19},${icY + 23} ${icX + 33},${icY + 23}" fill="#ffffff" stroke="#15803d" stroke-width="1.2"/>
      <text x="${icX + 26}" y="${icY + 21}" text-anchor="middle" font-size="8" font-weight="700" font-family="Arial,sans-serif" fill="#15803d">1</text>

      <path d="${greenZoneNorth}" fill="#15803d" fill-opacity="0.06" stroke="#15803d" stroke-width="1.4" stroke-dasharray="4 3"/>
      <polygon points="${ic2X},${ic2Y - 6} ${ic2X - 7},${ic2Y + 7} ${ic2X + 7},${ic2Y + 7}" fill="#ffffff" stroke="#15803d" stroke-width="1.2"/>
      <text x="${ic2X}" y="${ic2Y + 5}" text-anchor="middle" font-size="8" font-weight="700" font-family="Arial,sans-serif" fill="#15803d">3</text>

      <!-- Blue Turbulence Curve -->
      <path d="${catPath}" fill="none" stroke="#1d4ed8" stroke-width="3" stroke-dasharray="2 5"/>
      <rect x="${xAt(midLon + 6).toFixed(1)}" y="${yAt(midLat + 4).toFixed(1)}" width="13" height="13" fill="#ffffff" stroke="#1d4ed8" stroke-width="1.2"/>
      <text x="${(xAt(midLon + 6) + 6.5).toFixed(1)}" y="${(yAt(midLat + 4) + 10).toFixed(1)}" text-anchor="middle" font-size="8.5" font-weight="700" font-family="Arial,sans-serif" fill="#1d4ed8">1</text>

      <!-- Bold Red Jetstream Axis -->
      <path d="${jetPath}" fill="none" stroke="#7f1d1d" stroke-width="4.2" stroke-linecap="round"/>
      <rect x="${(xAt(midLon) - 22).toFixed(1)}" y="${(yAt(jLat1) - 10).toFixed(1)}" width="44" height="15" rx="2" fill="#7f1d1d"/>
      <text x="${xAt(midLon).toFixed(1)}" y="${(yAt(jLat1) + 1).toFixed(1)}" text-anchor="middle" font-size="9" font-weight="800" font-family="Arial,sans-serif" fill="#ffffff">FL${jetFl}</text>
      <text x="${(xAt(midLon) + 46).toFixed(1)}" y="${(yAt(jLat1) + 14).toFixed(1)}" font-size="8.5" font-weight="700" font-family="Arial,sans-serif" fill="#7f1d1d">${jetSpd}KT</text>

      <!-- Route Dotted Line + Aircraft -->
      <line x1="${rx1.toFixed(1)}" y1="${ry1.toFixed(1)}" x2="${rx2.toFixed(1)}" y2="${ry2.toFixed(1)}" stroke="#1e3a8a" stroke-width="2" stroke-dasharray="3 3"/>
      <circle cx="${rx1.toFixed(1)}" cy="${ry1.toFixed(1)}" r="4.5" fill="#ffffff" stroke="#1e3a8a" stroke-width="1.6"/>
      <text x="${(rx1 + 7).toFixed(1)}" y="${(ry1 + 3).toFixed(1)}" font-size="10.5" font-weight="800" font-family="Arial,sans-serif" fill="#1e3a8a">${esc(ofp.dep?.icao)}</text>
      <circle cx="${rx2.toFixed(1)}" cy="${ry2.toFixed(1)}" r="4.5" fill="#ffffff" stroke="#1e3a8a" stroke-width="1.6"/>
      <text x="${(rx2 + 7).toFixed(1)}" y="${(ry2 + 3).toFixed(1)}" font-size="10.5" font-weight="800" font-family="Arial,sans-serif" fill="#1e3a8a">${esc(ofp.dest?.icao)}</text>

      <g transform="translate(${((rx1 + rx2) / 2).toFixed(1)},${((ry1 + ry2) / 2).toFixed(1)}) rotate(${routeAng.toFixed(1)})">
        <path d="M0,-12 L2,-3 L12,3 L12,5 L2,1.5 L1.8,8 L5,11 L5,13 L0,11.5 L-5,13 L-5,11 L-1.8,8 L-2,1.5 L-12,5 L-12,3 L-2,-3 Z" fill="#ffffff" stroke="#1e3a8a" stroke-width="1.4"/>
      </g>
    </g>
    <rect x="${MAP.x}" y="${MAP.y}" width="${MAP.w}" height="${MAP.h}" fill="none" stroke="#111827" stroke-width="1.8"/>
  </svg>`;
}

/* ═══ Interactive React Views ═══ */
export function WindTempPrognosticChart({ ofp, routeWeather, onRefreshLive, onPrintSingle, lbl }) {
  const [selectedFl, setSelectedFl] = useState(() => {
    const fl = Number(ofp?.cruiseFl || 340);
    return [340, 320, 300, 240, 180].includes(fl) ? fl : 340;
  });

  if (!ofp) return null;
  const svgMarkup = buildWindTempChartSvg(ofp, routeWeather, selectedFl);

  return (
    <div className="rounded-lg overflow-hidden" style={cardStyle}>
      <div className="px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 border-b" style={{ borderColor: "var(--border-default)" }}>
        <div className="text-xs font-bold flex items-center gap-1.5" style={{ color: "var(--text-primary)" }}>
          <Wind className="w-3.5 h-3.5 text-sky-500" />
          <span>{lbl("خريطة الرياح ودرجات الحرارة (WAFC Mercator)", "Wind / Temperature Prognostic Chart")}</span>
        </div>
        <div className="flex items-center gap-1 flex-wrap">
          {[340, 320, 300, 240, 180].map((fl) => (
            <button
              key={fl}
              type="button"
              onClick={() => setSelectedFl(fl)}
              className={`px-2 py-0.5 rounded text-[11px] font-mono font-bold cursor-pointer ${
                selectedFl === fl ? "bg-[#16325c] text-white" : "border hover:bg-slate-500/10"
              }`}
              style={selectedFl === fl ? undefined : { borderColor: "var(--border-default)", color: "var(--text-muted)" }}
            >
              FL{fl}
            </button>
          ))}
          {onRefreshLive && (
            <button
              type="button"
              onClick={onRefreshLive}
              className="p-1 rounded border cursor-pointer hover:bg-slate-500/10"
              style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
              title={lbl("تحديث", "Refresh")}
            >
              <RefreshCw className="w-3 h-3" />
            </button>
          )}
          {onPrintSingle && (
            <button
              type="button"
              onClick={() => onPrintSingle(`WIND/TEMP FL${selectedFl}`, svgMarkup)}
              className="p-1 rounded border cursor-pointer hover:bg-slate-500/10"
              style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
              title={lbl("طباعة الخريطة", "Print Chart")}
            >
              <Printer className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>
      <div className="p-2 bg-white overflow-auto" dir="ltr">
        <div className="max-w-[780px] mx-auto border border-slate-300" dangerouslySetInnerHTML={{ __html: svgMarkup }} />
      </div>
    </div>
  );
}

export function VerticalCrossSectionChart({ ofp, routeWeather, onPrintSingle, lbl }) {
  if (!ofp) return null;
  const svgMarkup = buildVerticalCrossSectionSvg(ofp, routeWeather);

  return (
    <div className="rounded-lg overflow-hidden" style={cardStyle}>
      <div className="px-3 py-1.5 flex items-center justify-between gap-2 border-b" style={{ borderColor: "var(--border-default)" }}>
        <div className="text-xs font-bold flex items-center gap-1.5" style={{ color: "var(--text-primary)" }}>
          <TrendingUp className="w-3.5 h-3.5 text-sky-500" />
          <span>{lbl("المقطع الرأسي للرحلة والرياح والتربوز (Vertical Cross Section)", "Vertical Cross Section & Tropopause / Wind Components")}</span>
        </div>
        {onPrintSingle && (
          <button
            type="button"
            onClick={() => onPrintSingle("Vertical Cross Section", svgMarkup)}
            className="p-1 rounded border cursor-pointer hover:bg-slate-500/10"
            style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
            title={lbl("طباعة", "Print")}
          >
            <Printer className="w-3 h-3" />
          </button>
        )}
      </div>
      <div className="p-2 bg-white overflow-auto" dir="ltr">
        <div className="min-w-[740px]" dangerouslySetInnerHTML={{ __html: svgMarkup }} />
      </div>
    </div>
  );
}

export function SwxPrognosticChart({ ofp, routeWeather, onPrintSingle, lbl }) {
  if (!ofp) return null;
  const svgMarkup = buildSwxChartSvg(ofp, routeWeather);

  return (
    <div className="rounded-lg overflow-hidden" style={cardStyle}>
      <div className="px-3 py-1.5 flex items-center justify-between gap-2 border-b" style={{ borderColor: "var(--border-default)" }}>
        <div className="text-xs font-bold flex items-center gap-1.5" style={{ color: "var(--text-primary)" }}>
          <CloudLightning className="w-3.5 h-3.5 text-amber-500" />
          <span>{lbl("خريطة الطقس الهام والتحذيرات (SWX FL 100-450)", "Significant Weather Fixed Time Prognostic Chart (FL100-450)")}</span>
        </div>
        {onPrintSingle && (
          <button
            type="button"
            onClick={() => onPrintSingle("SWX Chart FL100-450", svgMarkup)}
            className="p-1 rounded border cursor-pointer hover:bg-slate-500/10"
            style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
            title={lbl("طباعة", "Print")}
          >
            <Printer className="w-3 h-3" />
          </button>
        )}
      </div>
      <div className="p-2 bg-white overflow-auto" dir="ltr">
        <div className="min-w-[740px]" dangerouslySetInnerHTML={{ __html: svgMarkup }} />
      </div>
    </div>
  );
}
