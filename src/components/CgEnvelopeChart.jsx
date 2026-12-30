/* ═══════════════════════════════════════════════════════════
 * SHARED CG ENVELOPE CHART COMPONENT
 * Realistic Certified Weight & Balance CG Envelope with
 * Operational Curtailed Safe Band, Structural Datums,
 * ZFW -> TOW -> LW Trajectory (+FUEL / -BURN), ARM & %MAC Readouts
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useMemo, useCallback, useId } from "react";
import { Scale } from "lucide-react";
import {
  getEnvelopeBoundsAtWeight,
  buildCurtailedEnvelope,
  macPercentToArm,
} from "../utils/loadsheetService";

const cardStyle = {
  backgroundColor: "var(--bg-card)",
  border: "1px solid var(--border-default)",
};

function buildNiceTicks(minVal, maxVal, targetCount = 5) {
  const span = Math.max(1e-6, maxVal - minVal);
  const rawStep = span / Math.max(1, targetCount);
  const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const norm = rawStep / mag;
  const niceNorm = norm <= 1.2 ? 1 : norm <= 2.2 ? 2 : norm <= 5 ? 5 : 10;
  const step = niceNorm * mag;
  const start = Math.ceil(minVal / step) * step;
  const ticks = [];
  for (let v = start; v <= maxVal + step * 1e-6; v += step) {
    ticks.push(Number(v.toFixed(4)));
  }
  return { ticks, step };
}

export function CgEnvelopeChart({ config, result, lbl }) {
  const rawId = useId();
  const uid = String(rawId || "env").replace(/[^a-zA-Z0-9_-]/g, "");
  const [showMinorGrid, setShowMinorGrid] = useState(true);
  const [showDowMarker, setShowDowMarker] = useState(true);
  const [showCurtailed, setShowCurtailed] = useState(true);
  const [hoverInfo, setHoverInfo] = useState(null);

  const pts = useMemo(() => {
    return (Array.isArray(config?.envelope) ? config.envelope : [])
      .map((p) => ({
        weight: Number(p.weight) || 0,
        fwd: Number(p.fwd) || 0,
        aft: Number(p.aft) || 0,
      }))
      .filter((p) => p.weight > 0)
      .sort((a, b) => a.weight - b.weight);
  }, [config]);

  const curtailedPts = useMemo(() => {
    return buildCurtailedEnvelope(pts, config?.cgUnit === "ARM" ? 0.08 : 1.6);
  }, [pts, config?.cgUnit]);

  const W = 740;
  const H = 420;
  const PAD = { top: 26, right: 98, bottom: 44, left: 70 };
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;

  const allCgs = [
    ...pts.flatMap((p) => [p.fwd, p.aft]),
    result?.dowCg,
    result?.zfwCg,
    result?.towCg,
    result?.lwCg,
  ].filter((n) => Number.isFinite(n));
  const rawMinCg = Math.min(...allCgs, 10);
  const rawMaxCg = Math.max(...allCgs, 38);
  const cgPad = Math.max(3, (rawMaxCg - rawMinCg) * 0.15);
  const minCg = Math.floor((rawMinCg - cgPad) / 2) * 2;
  const maxCg = Math.ceil((rawMaxCg + cgPad) / 2) * 2;

  const allWts = [
    ...pts.map((p) => p.weight),
    result?.dow,
    result?.zfw,
    result?.tow,
    result?.lw,
    config?.bew,
    config?.mrw,
    config?.mtow,
    config?.mlw,
    config?.mzfw,
  ].filter((n) => Number.isFinite(n) && n > 0);
  const rawMinWt = Math.min(...allWts, 12000);
  const rawMaxWt = Math.max(...allWts, 42000);
  const wtSpan = Math.max(4000, rawMaxWt - rawMinWt);
  const minWt = Math.max(0, Math.floor((rawMinWt - wtSpan * 0.1) / 500) * 500);
  const maxWt = Math.ceil((rawMaxWt + wtSpan * 0.12) / 500) * 500;

  const xScale = useCallback(
    (cg) => PAD.left + ((cg - minCg) / Math.max(1, maxCg - minCg)) * plotW,
    [minCg, maxCg, plotW]
  );
  const yScale = useCallback(
    (wt) => PAD.top + plotH - ((wt - minWt) / Math.max(1, maxWt - minWt)) * plotH,
    [minWt, maxWt, plotH]
  );
  const invX = useCallback(
    (px) => minCg + ((px - PAD.left) / Math.max(1, plotW)) * (maxCg - minCg),
    [minCg, maxCg, plotW]
  );
  const invY = useCallback(
    (py) => minWt + ((PAD.top + plotH - py) / Math.max(1, plotH)) * (maxWt - minWt),
    [minWt, maxWt, plotH]
  );

  const { ticks: yMajorTicks, step: yStep } = useMemo(
    () => buildNiceTicks(minWt, maxWt, 6),
    [minWt, maxWt]
  );
  const { ticks: xMajorTicks, step: xStep } = useMemo(
    () => buildNiceTicks(minCg, maxCg, 7),
    [minCg, maxCg]
  );

  const yMinorLines = useMemo(() => {
    if (!showMinorGrid) return [];
    const sub = yStep / 2;
    if (sub <= 0) return [];
    const out = [];
    const start = Math.ceil(minWt / sub) * sub;
    for (let v = start; v <= maxWt; v += sub) {
      if (!yMajorTicks.some((m) => Math.abs(m - v) < 1e-3)) out.push(v);
    }
    return out;
  }, [showMinorGrid, yStep, minWt, maxWt, yMajorTicks]);

  const xMinorLines = useMemo(() => {
    if (!showMinorGrid) return [];
    const sub = xStep >= 4 ? xStep / 4 : xStep / 2;
    if (sub <= 0) return [];
    const out = [];
    const start = Math.ceil(minCg / sub) * sub;
    for (let v = start; v <= maxCg; v += sub) {
      if (!xMajorTicks.some((m) => Math.abs(m - v) < 1e-3)) out.push(v);
    }
    return out;
  }, [showMinorGrid, xStep, minCg, maxCg, xMajorTicks]);

  const envelopeGeom = useMemo(() => {
    if (pts.length < 2) return null;
    const fwdPts = pts.map((p) => ({ x: xScale(p.fwd), y: yScale(p.weight), w: p.weight, cg: p.fwd }));
    const aftPts = pts.map((p) => ({ x: xScale(p.aft), y: yScale(p.weight), w: p.weight, cg: p.aft }));
    const polyPoints = [
      ...fwdPts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`),
      ...[...aftPts].reverse().map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`),
    ].join(" ");
    const fwdLine = fwdPts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
    const aftLine = aftPts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");

    let curtailedPoly = "";
    if (curtailedPts.length >= 2) {
      const cFwd = curtailedPts.map((p) => `${xScale(p.fwd).toFixed(1)},${yScale(p.weight).toFixed(1)}`);
      const cAft = [...curtailedPts].reverse().map((p) => `${xScale(p.aft).toFixed(1)},${yScale(p.weight).toFixed(1)}`);
      curtailedPoly = [...cFwd, ...cAft].join(" ");
    }

    const labelY = yScale((pts[0].weight + pts[pts.length - 1].weight) / 2);
    const midBounds = getEnvelopeBoundsAtWeight(pts, (pts[0].weight + pts[pts.length - 1].weight) / 2);
    return {
      polyPoints,
      curtailedPoly,
      fwdLine,
      aftLine,
      fwdPts,
      aftPts,
      topFloor: { x1: fwdPts[pts.length - 1].x, y1: fwdPts[pts.length - 1].y, x2: aftPts[pts.length - 1].x, y2: aftPts[pts.length - 1].y },
      botFloor: { x1: fwdPts[0].x, y1: fwdPts[0].y, x2: aftPts[0].x, y2: aftPts[0].y },
      labelY,
      fwdLabelX: midBounds?.fwd != null ? xScale(midBounds.fwd) : fwdPts[0].x,
      aftLabelX: midBounds?.aft != null ? xScale(midBounds.aft) : aftPts[0].x,
    };
  }, [pts, curtailedPts, xScale, yScale]);

  const structuralLines = useMemo(() => {
    const raw = [
      { key: "MRW", wt: Number(config?.mrw) || 0, color: "#6366f1" },
      { key: "MTOW", wt: Number(config?.mtow) || 0, color: "#0284c7" },
      { key: "MLW", wt: Number(config?.mlw) || 0, color: "#059669" },
      { key: "MZFW", wt: Number(config?.mzfw) || 0, color: "#d97706" },
    ]
      .filter((l) => l.wt > 0 && l.wt >= minWt && l.wt <= maxWt)
      .sort((a, b) => b.wt - a.wt);

    const deduped = [];
    for (const item of raw) {
      const same = deduped.find((d) => Math.abs(d.wt - item.wt) < 1 && d.key !== item.key);
      if (same && ((same.key === "MRW" && item.key === "MTOW") || (same.key === "MTOW" && item.key === "MRW"))) {
        same.key = "MRW/MTOW";
      } else {
        deduped.push({ ...item, rawY: yScale(item.wt), labelY: yScale(item.wt) });
      }
    }
    for (let i = 1; i < deduped.length; i++) {
      if (deduped[i].labelY - deduped[i - 1].labelY < 13) {
        deduped[i].labelY = deduped[i - 1].labelY + 13;
      }
    }
    return deduped;
  }, [config, minWt, maxWt, yScale]);

  const conditionNodes = useMemo(() => {
    const nodes = [];
    if (showDowMarker && Number.isFinite(result?.dow) && Number.isFinite(result?.dowCg) && result.dow >= minWt) {
      nodes.push({
        id: "DOW",
        shape: "diamond",
        wt: result.dow,
        cg: result.dowCg,
        x: xScale(result.dowCg),
        y: yScale(result.dow),
        ok: true,
        color: "#64748b",
      });
    }
    if (Number.isFinite(result?.zfw) && Number.isFinite(result?.zfwCg)) {
      const ok = result.zfwCgOk !== false && (!config?.mzfw || result.zfw <= config.mzfw);
      nodes.push({
        id: "ZFW",
        shape: "square",
        wt: result.zfw,
        cg: result.zfwCg,
        x: xScale(result.zfwCg),
        y: yScale(result.zfw),
        ok,
        color: ok ? "#d97706" : "#dc2626",
      });
    }
    if (Number.isFinite(result?.tow) && Number.isFinite(result?.towCg)) {
      const ok = result.towCgOk !== false && (!config?.mtow || result.tow <= config.mtow);
      nodes.push({
        id: "TOW",
        shape: "target",
        wt: result.tow,
        cg: result.towCg,
        x: xScale(result.towCg),
        y: yScale(result.tow),
        ok,
        color: ok ? "#0284c7" : "#dc2626",
      });
    }
    if (Number.isFinite(result?.lw) && Number.isFinite(result?.lwCg)) {
      const ok = result.lwCgOk !== false && (!config?.mlw || result.lw <= config.mlw);
      nodes.push({
        id: "LW",
        shape: "triangle",
        wt: result.lw,
        cg: result.lwCg,
        x: xScale(result.lwCg),
        y: yScale(result.lw),
        ok,
        color: ok ? "#059669" : "#dc2626",
      });
    }

    const placed = [];
    const sorted = [...nodes].sort((a, b) => a.y - b.y);
    for (const n of sorted) {
      const preferRight = n.x < PAD.left + plotW * 0.62;
      const boxW = n.id === "DOW" ? 78 : 96;
      const boxH = 18;
      let tx = preferRight ? n.x + 14 : n.x - 14 - boxW;
      let ty = n.y - boxH / 2;

      tx = Math.max(PAD.left + 4, Math.min(W - PAD.right - boxW - 4, tx));
      ty = Math.max(PAD.top + 4, Math.min(H - PAD.bottom - boxH - 4, ty));

      for (let attempt = 0; attempt < 6; attempt++) {
        const hit = placed.find(
          (p) =>
            tx < p.tx + p.boxW + 4 &&
            tx + boxW + 4 > p.tx &&
            ty < p.ty + p.boxH + 3 &&
            ty + boxH + 3 > p.ty
        );
        if (!hit) break;
        const moveDown = hit.ty + hit.boxH + 4;
        if (moveDown + boxH <= H - PAD.bottom - 4) {
          ty = moveDown;
        } else {
          ty = Math.max(PAD.top + 4, hit.ty - boxH - 4);
        }
      }

      placed.push({ ...n, tx, ty, boxW, boxH, anchorX: preferRight ? tx : tx + boxW, anchorY: ty + boxH / 2 });
    }
    return placed;
  }, [result, config, showDowMarker, minWt, xScale, yScale, plotW]);

  const zfwNode = conditionNodes.find((n) => n.id === "ZFW");
  const towNode = conditionNodes.find((n) => n.id === "TOW");
  const lwNode = conditionNodes.find((n) => n.id === "LW");

  const handleMouseMove = (e) => {
    const svg = e.currentTarget;
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const sx = ((e.clientX - rect.left) / rect.width) * W;
    const sy = ((e.clientY - rect.top) / rect.height) * H;
    if (sx < PAD.left || sx > W - PAD.right || sy < PAD.top || sy > H - PAD.bottom) {
      if (hoverInfo) setHoverInfo(null);
      return;
    }
    const cg = invX(sx);
    const wt = invY(sy);
    const b = getEnvelopeBoundsAtWeight(pts, wt);
    const inEnv =
      b.fwd != null && b.aft != null
        ? cg >= b.fwd - 0.05 && cg <= b.aft + 0.05
        : true;
    const armM = config?.cgUnit === "ARM" ? cg : macPercentToArm(cg, config);
    setHoverInfo({ sx, sy, cg, armM, wt, fwd: b.fwd, aft: b.aft, inEnv });
  };

  const trimBar = useMemo(() => {
    const b = result?.towBounds;
    const span = Math.max(1, maxCg - minCg);
    const pct = (v) => Math.max(0, Math.min(100, ((v - minCg) / span) * 100));
    const fwdMargin = b?.fwd != null && Number.isFinite(result?.towCg) ? result.towCg - b.fwd : null;
    const aftMargin = b?.aft != null && Number.isFinite(result?.towCg) ? b.aft - result.towCg : null;
    return {
      bandLeft: b?.fwd != null ? pct(b.fwd) : null,
      bandWidth: b?.fwd != null && b?.aft != null ? Math.max(1, pct(b.aft) - pct(b.fwd)) : null,
      zfwPct: Number.isFinite(result?.zfwCg) ? pct(result.zfwCg) : null,
      towPct: Number.isFinite(result?.towCg) ? pct(result.towCg) : null,
      lwPct: Number.isFinite(result?.lwCg) ? pct(result.lwCg) : null,
      fwdMargin,
      aftMargin,
    };
  }, [result, minCg, maxCg]);

  const cgUnit = result?.cgUnit || config?.cgUnit || "%MAC";
  const weightUnit = result?.weightUnit || config?.weightUnit || "kg";
  const unitSuffix = config?.cgUnit === "ARM" ? "m" : "%";

  return (
    <div className="rounded-xl p-2 sm:p-2.5 space-y-2" style={cardStyle}>
      <div className="flex items-center justify-between gap-2 flex-wrap border-b pb-1.5" style={{ borderColor: "var(--border-default)" }}>
        <div className="flex items-center gap-2 min-w-0">
          <Scale className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-extrabold truncate" style={{ color: "var(--text-primary)" }}>
              {lbl("مخطط حدود التوازن التشغيلي (Certified CG Envelope)", "Certified Weight & CG Flight Envelope")}
            </div>
            <div className="text-[10px] font-mono tabular-nums flex items-center gap-1.5 flex-wrap" style={{ color: "var(--text-muted)" }}>
              <span>{config?.reg || "ACFT"}</span>
              <span>·</span>
              <span>{weightUnit} vs {cgUnit}</span>
              {config?.lemac && config?.macLength ? (
                <>
                  <span>·</span>
                  <span>LEMAC {config.lemac}m / MAC {config.macLength}m</span>
                </>
              ) : null}
              <span>·</span>
              <span className={result?.withinLimits ? "text-emerald-600 dark:text-emerald-400 font-bold" : "text-rose-600 font-bold"}>
                {result?.withinLimits ? lbl("ضمن الحدود", "WITHIN LIMITS") : lbl("تجاوز حد", "LIMIT ALERT")}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-2 text-[10px] font-mono font-bold">
            <span className="text-amber-600 dark:text-amber-400">■ ZFW</span>
            <span className="text-sky-600 dark:text-sky-400">◎ TOW</span>
            <span className="text-emerald-600 dark:text-emerald-400">▲ LW</span>
            {showDowMarker && <span style={{ color: "var(--text-muted)" }}>◆ DOW</span>}
          </div>

          <div className="flex items-center gap-1 border-s ps-2" style={{ borderColor: "var(--border-default)" }}>
            <button
              type="button"
              onClick={() => setShowCurtailed((v) => !v)}
              className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold cursor-pointer border transition ${
                showCurtailed ? "bg-teal-700 text-white border-teal-700" : ""
              }`}
              style={showCurtailed ? undefined : { borderColor: "var(--border-default)", color: "var(--text-muted)" }}
            >
              Curtailed
            </button>
            <button
              type="button"
              onClick={() => setShowMinorGrid((v) => !v)}
              className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold cursor-pointer border transition ${
                showMinorGrid ? "bg-[#16325c] text-white border-[#16325c]" : ""
              }`}
              style={showMinorGrid ? undefined : { borderColor: "var(--border-default)", color: "var(--text-muted)" }}
            >
              Grid
            </button>
            <button
              type="button"
              onClick={() => setShowDowMarker((v) => !v)}
              className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold cursor-pointer border transition ${
                showDowMarker ? "bg-[#16325c] text-white border-[#16325c]" : ""
              }`}
              style={showDowMarker ? undefined : { borderColor: "var(--border-default)", color: "var(--text-muted)" }}
            >
              DOW
            </button>
          </div>
        </div>
      </div>

      <div className="relative rounded-lg overflow-hidden border" style={{ borderColor: "var(--border-default)", backgroundColor: "var(--bg-app)" }}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full h-auto select-none block cursor-crosshair"
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoverInfo(null)}
        >
          <defs>
            <clipPath id={`clip-${uid}`}>
              <rect x={PAD.left} y={PAD.top} width={plotW} height={plotH} />
            </clipPath>
            <pattern id={`hatch-${uid}`} width="8" height="8" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
              <line x1="0" y1="0" x2="0" y2="8" stroke="currentColor" strokeOpacity="0.075" strokeWidth="1.2" />
            </pattern>
            <linearGradient id={`envFill-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0284c7" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#0d9488" stopOpacity="0.12" />
            </linearGradient>
            <marker id={`arrowFuel-${uid}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#0284c7" />
            </marker>
            <marker id={`arrowBurn-${uid}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#059669" />
            </marker>
          </defs>

          <rect x={PAD.left} y={PAD.top} width={plotW} height={plotH} fill={`url(#hatch-${uid})`} />

          <g clipPath={`url(#clip-${uid})`}>
            {yMinorLines.map((wt) => (
              <line
                key={`ym-${wt}`}
                x1={PAD.left}
                y1={yScale(wt)}
                x2={W - PAD.right}
                y2={yScale(wt)}
                stroke="currentColor"
                strokeOpacity="0.06"
                strokeWidth="0.7"
              />
            ))}
            {xMinorLines.map((cg) => (
              <line
                key={`xm-${cg}`}
                x1={xScale(cg)}
                y1={PAD.top}
                x2={xScale(cg)}
                y2={H - PAD.bottom}
                stroke="currentColor"
                strokeOpacity="0.06"
                strokeWidth="0.7"
              />
            ))}
          </g>

          {yMajorTicks.map((wt) => {
            const y = yScale(wt);
            return (
              <g key={`y-${wt}`}>
                <line
                  x1={PAD.left}
                  y1={y}
                  x2={W - PAD.right}
                  y2={y}
                  stroke="currentColor"
                  strokeOpacity="0.14"
                  strokeWidth="0.9"
                />
                <line x1={PAD.left - 4} y1={y} x2={PAD.left} y2={y} stroke="currentColor" strokeOpacity="0.45" strokeWidth="1" />
                <text
                  x={PAD.left - 7}
                  y={y + 3}
                  textAnchor="end"
                  fontSize="9.5"
                  fill="currentColor"
                  opacity="0.75"
                  fontFamily="ui-monospace, SFMono-Regular, monospace"
                >
                  {Math.round(wt).toLocaleString()}
                </text>
              </g>
            );
          })}

          {xMajorTicks.map((cg) => {
            const x = xScale(cg);
            return (
              <g key={`x-${cg}`}>
                <line
                  x1={x}
                  y1={PAD.top}
                  x2={x}
                  y2={H - PAD.bottom}
                  stroke="currentColor"
                  strokeOpacity="0.14"
                  strokeWidth="0.9"
                />
                <line x1={x} y1={H - PAD.bottom} x2={x} y2={H - PAD.bottom + 4} stroke="currentColor" strokeOpacity="0.45" strokeWidth="1" />
                <line x1={x} y1={PAD.top - 4} x2={x} y2={PAD.top} stroke="currentColor" strokeOpacity="0.3" strokeWidth="1" />
                <text
                  x={x}
                  y={H - PAD.bottom + 15}
                  textAnchor="middle"
                  fontSize="9.5"
                  fill="currentColor"
                  opacity="0.75"
                  fontFamily="ui-monospace, SFMono-Regular, monospace"
                >
                  {Number.isInteger(cg) ? cg : cg.toFixed(1)}
                </text>
              </g>
            );
          })}

          {envelopeGeom && (
            <g clipPath={`url(#clip-${uid})`}>
              <polygon points={envelopeGeom.polyPoints} fill="var(--bg-card)" fillOpacity="0.94" />
              <polygon points={envelopeGeom.polyPoints} fill={`url(#envFill-${uid})`} />

              {showCurtailed && envelopeGeom.curtailedPoly && (
                <polygon
                  points={envelopeGeom.curtailedPoly}
                  fill="#10b981"
                  fillOpacity="0.06"
                  stroke="#0d9488"
                  strokeWidth="1.25"
                  strokeDasharray="4 3"
                />
              )}

              <line
                x1={envelopeGeom.topFloor.x1}
                y1={envelopeGeom.topFloor.y1}
                x2={envelopeGeom.topFloor.x2}
                y2={envelopeGeom.topFloor.y2}
                stroke="#0369a1"
                strokeWidth="2.1"
              />
              <line
                x1={envelopeGeom.botFloor.x1}
                y1={envelopeGeom.botFloor.y1}
                x2={envelopeGeom.botFloor.x2}
                y2={envelopeGeom.botFloor.y2}
                stroke="#0f766e"
                strokeWidth="1.9"
              />

              <polyline points={envelopeGeom.fwdLine} fill="none" stroke="#0f766e" strokeWidth="2.5" strokeLinejoin="round" />
              <polyline points={envelopeGeom.aftLine} fill="none" stroke="#0369a1" strokeWidth="2.5" strokeLinejoin="round" />

              {envelopeGeom.fwdPts.map((p, idx) => (
                <rect key={`fv-${idx}`} x={p.x - 2.2} y={p.y - 2.2} width="4.4" height="4.4" fill="#0f766e" stroke="var(--bg-card)" strokeWidth="0.9" />
              ))}
              {envelopeGeom.aftPts.map((p, idx) => (
                <rect key={`av-${idx}`} x={p.x - 2.2} y={p.y - 2.2} width="4.4" height="4.4" fill="#0369a1" stroke="var(--bg-card)" strokeWidth="0.9" />
              ))}

              <text
                x={Math.max(PAD.left + 8, envelopeGeom.fwdLabelX + 8)}
                y={envelopeGeom.labelY}
                fontSize="8.5"
                fontWeight="800"
                letterSpacing="0.06em"
                fill="#0f766e"
                opacity="0.9"
              >
                FWD LIMIT
              </text>
              <text
                x={Math.min(W - PAD.right - 8, envelopeGeom.aftLabelX - 8)}
                y={envelopeGeom.labelY}
                textAnchor="end"
                fontSize="8.5"
                fontWeight="800"
                letterSpacing="0.06em"
                fill="#0369a1"
                opacity="0.9"
              >
                AFT LIMIT
              </text>
            </g>
          )}

          {structuralLines.map((l) => (
            <g key={l.key}>
              <line
                x1={PAD.left}
                y1={l.rawY}
                x2={W - PAD.right}
                y2={l.rawY}
                stroke={l.color}
                strokeOpacity="0.65"
                strokeDasharray="6 3"
                strokeWidth="1.2"
              />
              <line
                x1={W - PAD.right}
                y1={l.rawY}
                x2={W - PAD.right + 4}
                y2={l.labelY}
                stroke={l.color}
                strokeOpacity="0.65"
                strokeWidth="1"
              />
              <text
                x={W - PAD.right + 6}
                y={l.labelY + 3}
                fontSize="8.5"
                fontWeight="800"
                fontFamily="ui-monospace, SFMono-Regular, monospace"
                fill={l.color}
              >
                {l.key} {Math.round(l.wt).toLocaleString()}
              </text>
            </g>
          ))}

          <g clipPath={`url(#clip-${uid})`}>
            {zfwNode && towNode && (
              <>
                <line
                  x1={zfwNode.x}
                  y1={zfwNode.y}
                  x2={towNode.x}
                  y2={towNode.y}
                  stroke="#0284c7"
                  strokeWidth="2.1"
                  strokeDasharray="5 3"
                  markerEnd={`url(#arrowFuel-${uid})`}
                />
                {result?.takeoffFuel > 0 && (
                  <text
                    x={(zfwNode.x + towNode.x) / 2 - 8}
                    y={(zfwNode.y + towNode.y) / 2}
                    textAnchor="end"
                    fontSize="8"
                    fontWeight="800"
                    fontFamily="ui-monospace, SFMono-Regular, monospace"
                    fill="#0284c7"
                  >
                    +{Math.round(result.takeoffFuel).toLocaleString()}
                  </text>
                )}
              </>
            )}
            {towNode && lwNode && (
              <>
                <line
                  x1={towNode.x}
                  y1={towNode.y}
                  x2={lwNode.x}
                  y2={lwNode.y}
                  stroke="#059669"
                  strokeWidth="2.3"
                  markerEnd={`url(#arrowBurn-${uid})`}
                />
                {result?.tripFuel > 0 && (
                  <text
                    x={(towNode.x + lwNode.x) / 2 + 8}
                    y={(towNode.y + lwNode.y) / 2}
                    textAnchor="start"
                    fontSize="8"
                    fontWeight="800"
                    fontFamily="ui-monospace, SFMono-Regular, monospace"
                    fill="#059669"
                  >
                    -{Math.round(result.tripFuel).toLocaleString()}
                  </text>
                )}
              </>
            )}
          </g>

          {hoverInfo && (
            <g pointerEvents="none">
              <line
                x1={PAD.left}
                y1={hoverInfo.sy}
                x2={W - PAD.right}
                y2={hoverInfo.sy}
                stroke="#0ea5e9"
                strokeOpacity="0.5"
                strokeDasharray="3 3"
                strokeWidth="1"
              />
              <line
                x1={hoverInfo.sx}
                y1={PAD.top}
                x2={hoverInfo.sx}
                y2={H - PAD.bottom}
                stroke="#0ea5e9"
                strokeOpacity="0.5"
                strokeDasharray="3 3"
                strokeWidth="1"
              />
              {hoverInfo.fwd != null && hoverInfo.aft != null && (
                <line
                  x1={xScale(hoverInfo.fwd)}
                  y1={hoverInfo.sy}
                  x2={xScale(hoverInfo.aft)}
                  y2={hoverInfo.sy}
                  stroke={hoverInfo.inEnv ? "#10b981" : "#ef4444"}
                  strokeWidth="3"
                  strokeOpacity="0.55"
                />
              )}
              <circle
                cx={hoverInfo.sx}
                cy={hoverInfo.sy}
                r="4"
                fill={hoverInfo.inEnv ? "#0ea5e9" : "#ef4444"}
                stroke="#ffffff"
                strokeWidth="1.2"
              />
            </g>
          )}

          {conditionNodes.map((n) => (
            <g key={n.id}>
              <line
                x1={n.x}
                y1={n.y}
                x2={n.anchorX}
                y2={n.anchorY}
                stroke={n.color}
                strokeOpacity="0.65"
                strokeWidth="1"
              />

              {n.shape === "square" && (
                <rect
                  x={n.x - 4.8}
                  y={n.y - 4.8}
                  width="9.6"
                  height="9.6"
                  rx="1.2"
                  fill={n.color}
                  stroke="#ffffff"
                  strokeWidth="1.6"
                />
              )}
              {n.shape === "target" && (
                <g>
                  <circle cx={n.x} cy={n.y} r="6.8" fill="var(--bg-card)" stroke={n.color} strokeWidth="2.2" />
                  <circle cx={n.x} cy={n.y} r="3.2" fill={n.color} />
                </g>
              )}
              {n.shape === "triangle" && (
                <polygon
                  points={`${n.x},${n.y - 6.2} ${n.x + 5.6},${n.y + 4.8} ${n.x - 5.6},${n.y + 4.8}`}
                  fill={n.color}
                  stroke="#ffffff"
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                />
              )}
              {n.shape === "diamond" && (
                <polygon
                  points={`${n.x},${n.y - 5.2} ${n.x + 5.2},${n.y} ${n.x},${n.y + 5.2} ${n.x - 5.2},${n.y}`}
                  fill={n.color}
                  stroke="#ffffff"
                  strokeWidth="1.4"
                />
              )}

              <rect
                x={n.tx}
                y={n.ty}
                width={n.boxW}
                height={n.boxH}
                rx="3"
                fill="var(--bg-card)"
                fillOpacity="0.95"
                stroke={n.color}
                strokeOpacity="0.78"
                strokeWidth="1"
              />
              <text
                x={n.tx + n.boxW / 2}
                y={n.ty + 12}
                textAnchor="middle"
                fontSize="9"
                fontWeight="800"
                fontFamily="ui-monospace, SFMono-Regular, monospace"
                fill={n.ok ? "var(--text-primary)" : "#dc2626"}
              >
                {n.id} {Number(n.cg).toFixed(1)}{unitSuffix}
              </text>
            </g>
          ))}

          <rect
            x={PAD.left}
            y={PAD.top}
            width={plotW}
            height={plotH}
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.38"
            strokeWidth="1.3"
          />

          <text
            x={PAD.left + plotW / 2}
            y={H - 8}
            textAnchor="middle"
            fontSize="10"
            fontWeight="800"
            letterSpacing="0.04em"
            fill="currentColor"
            opacity="0.78"
          >
            CG POSITION ({cgUnit}) · SOLID = CERTIFIED · DASHED = CURTAILED
          </text>
          <text
            x={16}
            y={PAD.top + plotH / 2}
            textAnchor="middle"
            transform={`rotate(-90 16 ${PAD.top + plotH / 2})`}
            fontSize="10"
            fontWeight="800"
            letterSpacing="0.04em"
            fill="currentColor"
            opacity="0.78"
          >
            AIRCRAFT WEIGHT ({weightUnit})
          </text>
        </svg>

        <div
          className="px-2.5 py-1.5 border-t flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-mono tabular-nums"
          style={{ borderColor: "var(--border-default)", backgroundColor: "var(--bg-card)" }}
        >
          {hoverInfo ? (
            <>
              <div className="flex items-center gap-3 flex-wrap">
                <span>
                  WT: <b>{Math.round(hoverInfo.wt).toLocaleString()} {weightUnit}</b>
                </span>
                <span>
                  CG: <b>{hoverInfo.cg.toFixed(2)} {cgUnit}</b>
                </span>
                {config?.cgUnit !== "ARM" && Number.isFinite(hoverInfo.armM) && (
                  <span style={{ color: "var(--text-muted)" }}>
                    ARM: <b>{hoverInfo.armM.toFixed(2)} m</b>
                  </span>
                )}
                {hoverInfo.fwd != null && hoverInfo.aft != null && (
                  <span style={{ color: "var(--text-muted)" }}>
                    SAFE: <b>{hoverInfo.fwd.toFixed(1)}–{hoverInfo.aft.toFixed(1)}</b>
                  </span>
                )}
              </div>
              <span className={`font-bold ${hoverInfo.inEnv ? "text-emerald-600 dark:text-emerald-400" : "text-rose-500"}`}>
                {hoverInfo.inEnv ? "IN ENVELOPE" : "OUTSIDE LIMITS"}
              </span>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2.5 flex-wrap" style={{ color: "var(--text-muted)" }}>
                <span>ZFW {result?.zfwCg ?? "—"}{unitSuffix}</span>
                <span>➔</span>
                <span>TOW {result?.towCg ?? "—"}{unitSuffix}</span>
                <span>➔</span>
                <span>LW {result?.lwCg ?? "—"}{unitSuffix}</span>
              </div>
              <span style={{ color: "var(--text-muted)" }}>
                {lbl("حرّك المؤشر لقراءة الإحداثيات والحدود", "Inspect chart coordinates")}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Horizontal TOW CG Trim Band Meter */}
      <div className="rounded-lg p-2 border space-y-1" style={{ borderColor: "var(--border-default)", backgroundColor: "var(--bg-app)" }}>
        <div className="flex items-center justify-between text-[10px] font-mono tabular-nums flex-wrap gap-1">
          <span className="font-bold" style={{ color: "var(--text-primary)" }}>
            {lbl("نطاق اتزان الإقلاع (TOW Trim Band)", "TOW TRIM BALANCE BAND")}
          </span>
          <div className="flex items-center gap-3" style={{ color: "var(--text-muted)" }}>
            {trimBar.fwdMargin != null && (
              <span>
                FWD Margin:{" "}
                <b className={trimBar.fwdMargin >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600"}>
                  {trimBar.fwdMargin >= 0 ? "+" : ""}
                  {trimBar.fwdMargin.toFixed(1)}
                </b>
              </span>
            )}
            {trimBar.aftMargin != null && (
              <span>
                AFT Margin:{" "}
                <b className={trimBar.aftMargin >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600"}>
                  {trimBar.aftMargin >= 0 ? "+" : ""}
                  {trimBar.aftMargin.toFixed(1)}
                </b>
              </span>
            )}
          </div>
        </div>
        <div className="relative h-2.5 rounded-full overflow-hidden border" style={{ borderColor: "var(--border-default)", backgroundColor: "var(--bg-card)" }}>
          {trimBar.bandLeft != null && trimBar.bandWidth != null && (
            <div
              className="absolute inset-y-0 bg-emerald-500/25 border-x-2 border-emerald-600"
              style={{ left: `${trimBar.bandLeft}%`, width: `${trimBar.bandWidth}%` }}
            />
          )}
          {trimBar.zfwPct != null && (
            <div
              className="absolute top-0 bottom-0 w-1.5 rounded-sm bg-amber-500 -translate-x-1/2"
              style={{ left: `${trimBar.zfwPct}%` }}
              title={`ZFW ${result?.zfwCg}${unitSuffix}`}
            />
          )}
          {trimBar.lwPct != null && (
            <div
              className="absolute top-0 bottom-0 w-1.5 rounded-sm bg-emerald-600 -translate-x-1/2"
              style={{ left: `${trimBar.lwPct}%` }}
              title={`LW ${result?.lwCg}${unitSuffix}`}
            />
          )}
          {trimBar.towPct != null && (
            <div
              className={`absolute top-0 bottom-0 w-2.5 rounded-full -translate-x-1/2 ring-2 ring-white dark:ring-slate-900 ${
                result?.towCgOk ? "bg-sky-600" : "bg-rose-600"
              }`}
              style={{ left: `${trimBar.towPct}%` }}
              title={`TOW ${result?.towCg}${unitSuffix}`}
            />
          )}
        </div>
      </div>
    </div>
  );
}

export default CgEnvelopeChart;
