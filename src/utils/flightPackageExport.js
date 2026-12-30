/* ═══════════════════════════════════════════════════════════
 * COMPLETE FLIGHT DOSSIER / PACKAGE EXPORTER (ملف الرحلة الكامل)
 * Combines:
 * 1. Loadsheet Mass & Balance + Inline SVG CG Flight Envelope
 * 2. 3-Page Operational Flight Plan Log (Standard OFP Format)
 * 3. Classic ICAO Model ATC Flight Plan Sheet v2.0
 * 4. WAFC Wind/Temp Charts (FL340, FL320, FL300) + Cross Section + SWX
 * 5. Live METAR & TAF Briefing (DEP / DEST / ALTN1 / ALTN2)
 * 6. Live NOTAMs & ICAO SIGMETs
 * ═══════════════════════════════════════════════════════════ */
import { buildOperationalFlightPlanHtml } from "./flightPlanService";
import { buildLoadsheetPrintableHtml, buildLoadsheetEnvelopeSvg } from "./loadsheetService";
import { buildAtcSheetHtml } from "../components/AtcSheetFormView";
import {
  buildWindTempChartSvg,
  buildVerticalCrossSectionSvg,
  buildSwxChartSvg,
} from "../components/AeronauticalWeatherCharts";
import { toDisplayImageUrl } from "../api";

export { buildLoadsheetEnvelopeSvg };

function esc(v) {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function extractBodyContent(fullHtml) {
  const m = String(fullHtml || "").match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  return m ? m[1] : fullHtml;
}

function extractStyles(fullHtml) {
  const matches = String(fullHtml || "").match(/<style[^>]*>([\s\S]*?)<\/style>/gi) || [];
  return matches.join("\n");
}

export function buildCompleteFlightPackageHtml({
  ofp,
  lsRecord,
  lsResult,
  lsConfig,
  aircraft,
  settings,
  langMode = "bi",
  intelMap = {},
  routeWeather = null,
  withStamp = false,
}) {
  if (!ofp) return "";
  const logoSrc = settings?.companyLogo ? toDisplayImageUrl(settings.companyLogo) : "";
  const opName = settings?.companyName || ofp.operatorName || "AEROOPS FLIGHT OPERATIONS";

  // 1. Operational Flight Plan (3 pages)
  const rawOfpHtml = buildOperationalFlightPlanHtml(ofp, settings, withStamp);
  const ofpBody = extractBodyContent(rawOfpHtml);
  const ofpStyles = extractStyles(rawOfpHtml);

  // 2. Loadsheet + CG Envelope
  const rawLsHtml = buildLoadsheetPrintableHtml({
    record: lsRecord,
    result: lsResult,
    config: lsConfig,
    aircraft,
    settings,
    langMode,
    withStamp,
  });
  const lsBody = extractBodyContent(rawLsHtml);
  const envelopeSvg = buildLoadsheetEnvelopeSvg(lsConfig, lsResult);

  // 3. ICAO ATC Sheet v2.0
  const atcSheetHtml = buildAtcSheetHtml(ofp);

  // 4. Aeronautical Weather Charts (FL340, FL320, Cross-Section, SWX)
  const wxObj = routeWeather || ofp.routeWeather;
  const chartFl340 = buildWindTempChartSvg(ofp, wxObj, 340);
  const chartFl320 = buildWindTempChartSvg(ofp, wxObj, 320);
  const chartCross = buildVerticalCrossSectionSvg(ofp, wxObj);
  const chartSwx = buildSwxChartSvg(ofp, wxObj);

  // 5. METAR/TAF + NOTAMs + SIGMETs
  const stationCodes = Array.from(
    new Set([ofp.dep?.icao, ofp.dest?.icao, ofp.altn1?.icao, ofp.altn2Code].filter(Boolean))
  );

  const wxBriefHtml = stationCodes
    .map((icao) => {
      const intel = intelMap[icao] || {};
      const m = intel.metar;
      const t = intel.taf;
      return `
        <div class="brief-card">
          <div class="brief-hdr">
            <span><b>${esc(icao)}</b> — ${esc(intel.airportMeta?.name || "")}</span>
            <span>${m?.fltCat ? `CAT: ${esc(m.fltCat)}` : "LIVE BRIEF"}</span>
          </div>
          <div class="brief-line"><b>METAR:</b> ${esc(m?.rawOb || "Not currently available")}</div>
          <div class="brief-line"><b>TAF:</b> ${esc(t?.rawTAF || "Not currently available")}</div>
        </div>
      `;
    })
    .join("");

  const notamsHtml = stationCodes
    .map((icao) => {
      const list = intelMap[icao]?.notams || [];
      return `
        <div class="brief-card">
          <div class="brief-hdr"><span><b>${esc(icao)} NOTAMs</b></span><span>${list.length} active</span></div>
          ${
            list.length === 0
              ? `<div class="brief-line" style="color:#475569">No active hazard or closure NOTAMs returned.</div>`
              : list
                  .slice(0, 10)
                  .map(
                    (n) =>
                      `<div class="brief-line"><b>${esc(n.number || "NOTAM")}</b> (${esc(n.effectiveStart || "NOW")} → ${esc(
                        n.effectiveEnd || "PERM"
                      )}): ${esc(n.text)}</div>`
                  )
                  .join("")
          }
        </div>
      `;
    })
    .join("");

  const sigmetsList = ofp.sigmets || [];
  const sigmetsHtml =
    sigmetsList.length === 0
      ? `<div class="brief-line">No active ICAO SIGMET hazards reported along flight corridor.</div>`
      : sigmetsList
          .map(
            (s) =>
              `<div class="brief-line"><b>${esc(s.fir)} · ${esc(s.hazard)} ${esc(s.qualifier)}</b>: ${esc(s.raw)}</div>`
          )
          .join("");

  return `<!DOCTYPE html>
<html dir="ltr" lang="en">
<head>
  <meta charset="utf-8" />
  <title>COMPLETE FLIGHT PACKAGE // ${esc(ofp.flightNo)} (${esc(ofp.dep.icao)}-${esc(ofp.dest.icao)})</title>
  ${ofpStyles}
  <style>
    @page { size: A4 portrait; margin: 8mm; }
    body { margin: 0; color: #0f172a; background: #fff; font-family: Arial, Helvetica, sans-serif; font-size: 10px; }
    .pkg-section { page-break-after: always; padding: 6px 2px; }
    .pkg-section:last-child { page-break-after: auto; }
    .pkg-cover-bar { display: flex; align-items: center; justify-content: space-between; border-bottom: 3px solid #16325c; padding-bottom: 8px; margin-bottom: 12px; }
    .pkg-title { font-size: 15px; font-weight: 800; color: #16325c; letter-spacing: 0.4px; }
    .pkg-sub { font-size: 10px; color: #475569; margin-top: 2px; }
    .toc-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 12px; }
    .toc-item { border: 1px solid #cbd5e1; border-radius: 5px; padding: 6px 8px; background: #f8fafc; font-size: 9.5px; }
    .sec-hdr { background: #16325c; color: #fff; padding: 4px 8px; font-weight: 700; font-size: 11px; margin-bottom: 8px; border-radius: 3px; }
    .brief-card { border: 1px solid #94a3b8; border-radius: 4px; margin-bottom: 8px; overflow: hidden; }
    .brief-hdr { background: #e2e8f0; padding: 4px 8px; display: flex; justify-content: space-between; font-size: 10px; }
    .brief-line { padding: 4px 8px; font-family: "Courier New", monospace; font-size: 9.2px; border-top: 1px solid #e2e8f0; white-space: pre-wrap; word-break: break-word; }
    .chart-wrap { border: 1px solid #94a3b8; margin-bottom: 8px; page-break-inside: avoid; }
    @media print { .no-print { display: none !important; } }
  </style>
</head>
<body>
  <!-- SECTION 1: FLIGHT DOSSIER COVER + LOADSHEET + FLIGHT ENVELOPE -->
  <div class="pkg-section">
    <div class="pkg-cover-bar">
      <div>
        <div class="pkg-title">${esc(opName)} — COMPLETE FLIGHT BRIEFING DOSSIER</div>
        <div class="pkg-sub">
          FLIGHT: <b>${esc(ofp.flightNo)}</b> &nbsp;|&nbsp;
          ROUTE: <b>${esc(ofp.dep.icao)} → ${esc(ofp.dest.icao)}</b> (ALTN: ${esc(ofp.altn1.icao)}) &nbsp;|&nbsp;
          ACFT: <b>${esc(ofp.reg)}</b> (${esc(ofp.icaoType)}) &nbsp;|&nbsp;
          DOF: <b>${esc(ofp.dofBanner)}</b>
        </div>
      </div>
      ${logoSrc ? `<img src="${logoSrc}" style="height:36px;object-fit:contain;" />` : ""}
    </div>

    <div class="toc-grid">
      <div class="toc-item"><b>1. Loadsheet & CG Envelope</b><br/>ZFW ${lsResult?.zfw} / TOW ${lsResult?.tow} (${lsResult?.withinLimits ? "OK" : "LIMIT"})</div>
      <div class="toc-item"><b>2. Operational Flight Plan</b><br/>3-Page OFP Log · FL${ofp.cruiseFl} · ${ofp.routeDistNm} NM</div>
      <div class="toc-item"><b>3. ICAO ATC Flight Plan</b><br/>Model v2.0 Sheet · Items 3–19</div>
      <div class="toc-item"><b>4. Upper-Air Prognostic Maps</b><br/>Wind/Temp FL340 & FL320 Mercator</div>
      <div class="toc-item"><b>5. Cross Section & SWX</b><br/>Vertical Profile + Jetstream/Icing</div>
      <div class="toc-item"><b>6. Weather & NOTAM Briefing</b><br/>METAR, TAF, NOTAMs & SIGMETs</div>
    </div>

    <div class="sec-hdr">WEIGHT &amp; BALANCE LOADSHEET + CG FLIGHT ENVELOPE</div>
    <div style="font-family:Arial,sans-serif">${lsBody}</div>
    <div style="margin-top:8px;">
      <div style="font-size:10px;font-weight:700;text-align:center;color:#16325c;">AIRCRAFT WEIGHT &amp; CENTER OF GRAVITY (CG) ENVELOPE</div>
      ${envelopeSvg}
    </div>
  </div>

  <!-- SECTION 2: 3-PAGE OPERATIONAL FLIGHT PLAN LOG -->
  ${ofpBody}

  <!-- SECTION 3: ICAO MODEL ATC FLIGHT PLAN SHEET v2.0 -->
  <div class="pkg-section">
    <div class="sec-hdr">ICAO MODEL ATC FLIGHT PLAN v2.0 (${esc(ofp.flightNo)})</div>
    ${atcSheetHtml}
  </div>

  <!-- SECTION 4: WIND / TEMPERATURE CHART FL 340 -->
  <div class="pkg-section">
    <div class="sec-hdr">AERONAUTICAL WIND / TEMPERATURE PROGNOSTIC CHART — FL 340</div>
    <div class="chart-wrap">${chartFl340}</div>
  </div>

  <!-- SECTION 5: WIND / TEMPERATURE CHART FL 320 -->
  <div class="pkg-section">
    <div class="sec-hdr">AERONAUTICAL WIND / TEMPERATURE PROGNOSTIC CHART — FL 320</div>
    <div class="chart-wrap">${chartFl320}</div>
  </div>

  <!-- SECTION 6: VERTICAL CROSS SECTION & SWX CHART -->
  <div class="pkg-section">
    <div class="sec-hdr">VERTICAL CROSS SECTION ALONG ROUTE (${esc(ofp.dep.icao)} - ${esc(ofp.dest.icao)})</div>
    <div class="chart-wrap">${chartCross}</div>
    <div class="sec-hdr" style="margin-top:10px;">SIGNIFICANT WEATHER PROGNOSTIC CHART (SWX FL 100-450)</div>
    <div class="chart-wrap">${chartSwx}</div>
  </div>

  <!-- SECTION 7: METAR / TAF / SIGMET / NOTAM BRIEFING -->
  <div class="pkg-section">
    <div class="sec-hdr">AERODROME METAR &amp; TAF WEATHER BRIEFING</div>
    ${wxBriefHtml}

    <div class="sec-hdr" style="margin-top:10px;">ICAO SIGMET CORRIDOR ADVISORIES (${sigmetsList.length})</div>
    <div class="brief-card">${sigmetsHtml}</div>

    <div class="sec-hdr" style="margin-top:10px;">ROUTE &amp; AERODROME NOTAM BRIEFING</div>
    ${notamsHtml}
  </div>
</body>
</html>`;
}
