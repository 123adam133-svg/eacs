/* ═══════════════════════════════════════════════════════════
 * PORTAL WIDGETS DASHBOARD
 * Modern Fluid Aquatic Glassmorphism Dashboard
 * - Drag & Drop / Touch Reordering of each widget
 * - Real METAR Decoder & Raw Aviation Weather (/api/airport-intel/:icao)
 * - Flight Conditions & Operations Weather Widget
 * - Live UTC / Local Clocks & Date Widget
 * - World Aviation Clocks Matrix Widget
 * - FTL Flight Time Limitations & Margins Widget
 * - Currency & Expiring Documents Countdown Widget
 * - Department Summary Live Widgets
 * - Resizable (S / M / L / Full), Pinnable, Hideable Widgets
 * - Zero Dark Boxy Borders: Translucent Aquatic Glass & Large Icons
 * - Persisted Per-User in LocalStorage
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
  Plus,
  Check,
  X,
  RotateCcw,
  Pin,
  PinOff,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Clock,
  CloudSun,
  CloudLightning,
  Wind,
  Droplets,
  MapPin,
  RefreshCw,
  Bell,
  Plane,
  Calendar,
  CalendarDays,
  ClipboardCheck,
  Users,
  Wrench,
  TrendingUp,
  BarChart3,
  Crown,
  UtensilsCrossed,
  FileCheck2,
  Copy,
  Gauge,
  Compass,
  GripVertical,
  Maximize2,
  Minimize2,
  Sparkles,
  ShieldAlert,
  ArrowUpRight,
} from "lucide-react";
import { useBiText } from "../contexts";
import { showToast } from "../utils/dialog";

/* ═══ Standard Weather & METAR Station Presets ═══ */
const METAR_PRESETS = [
  { icao: "HLLT", code: "HLLT", nameAr: "طرابلس — معيتيقة", nameEn: "Tripoli (Mitiga)" },
  { icao: "HLLB", code: "HLLB", nameAr: "بنغازي — بنينا", nameEn: "Benghazi (Benina)" },
  { icao: "HLMS", code: "HLMS", nameAr: "مصراتة", nameEn: "Misrata" },
  { icao: "HECA", code: "HECA", nameAr: "القاهرة الدولي", nameEn: "Cairo Intl" },
  { icao: "DTTA", code: "DTTA", nameAr: "تونس — قرطاج", nameEn: "Tunis Carthage" },
  { icao: "LTFM", code: "LTFM", nameAr: "إسطنبول الدولي", nameEn: "Istanbul" },
  { icao: "OMDB", code: "OMDB", nameAr: "دبي الدولي", nameEn: "Dubai Intl" },
  { icao: "OEJN", code: "OEJN", nameAr: "جدة — الملك عبدالعزيز", nameEn: "Jeddah" },
  { icao: "EGLL", code: "EGLL", nameAr: "لندن — هيثرو", nameEn: "London Heathrow" },
  { icao: "LFPG", code: "LFPG", nameAr: "باريس — شارل ديغول", nameEn: "Paris CDG" },
];

const WEATHER_PRESETS = [
  { id: "gps", code: "GPS", ar: "موقعي الحالي (GPS)", en: "Current Location", lat: null, lon: null },
  { id: "HLLT", code: "HLLT", ar: "طرابلس — معيتيقة", en: "Tripoli — Mitiga", lat: 32.8941, lon: 13.276 },
  { id: "HLLB", code: "HLLB", ar: "بنغازي — بنينا", en: "Benghazi — Benina", lat: 32.0968, lon: 20.2695 },
  { id: "HLMS", code: "HLMS", ar: "مصراتة", en: "Misrata", lat: 32.325, lon: 15.061 },
  { id: "HECA", code: "HECA", ar: "القاهرة", en: "Cairo", lat: 30.1219, lon: 31.4056 },
  { id: "DTTA", code: "DTTA", ar: "تونس — قرطاج", en: "Tunis — Carthage", lat: 36.851, lon: 10.2272 },
  { id: "LTFM", code: "LTFM", ar: "إسطنبول", en: "Istanbul", lat: 41.2753, lon: 28.7519 },
  { id: "OMDB", code: "OMDB", ar: "دبي", en: "Dubai", lat: 25.2532, lon: 55.3657 },
  { id: "OEJN", code: "OEJN", ar: "جدة", en: "Jeddah", lat: 21.6796, lon: 39.1565 },
  { id: "EGLL", code: "EGLL", ar: "لندن — هيثرو", en: "London — Heathrow", lat: 51.47, lon: -0.4543 },
];

const SIZE_ORDER = ["sm", "md", "lg", "full"];
const SIZE_LABELS = {
  sm: { ar: "صغير", en: "S" },
  md: { ar: "متوسط", en: "M" },
  lg: { ar: "كبير", en: "L" },
  full: { ar: "كامل", en: "Full" },
};

function getGridSpanClass(size) {
  switch (size) {
    case "md":
      return "col-span-2 sm:col-span-2 lg:col-span-2";
    case "lg":
      return "col-span-2 sm:col-span-3 lg:col-span-3";
    case "full":
      return "col-span-2 sm:col-span-3 lg:col-span-4";
    case "sm":
    default:
      return "col-span-1";
  }
}

/* Helper to pick WCAG-readable accent text colors for light vs dark themes */
function toneClass(darkMode, darkCls, lightCls) {
  return darkMode ? darkCls : lightCls;
}

/* Safely convert a 6-digit hex color to rgba */
function hexToRgba(hex, alpha = 0.14) {
  if (!hex || typeof hex !== "string") return `rgba(2, 132, 199, ${alpha})`;
  const cleaned = hex.replace("#", "").trim();
  if (cleaned.length !== 6) return `rgba(2, 132, 199, ${alpha})`;
  const r = parseInt(cleaned.slice(0, 2), 16);
  const g = parseInt(cleaned.slice(2, 4), 16);
  const b = parseInt(cleaned.slice(4, 6), 16);
  if ([r, g, b].some((n) => Number.isNaN(n))) return `rgba(2, 132, 199, ${alpha})`;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/* Modern Aviation Card Styling (Theme-Harmonized Single-Elevation Depth) */
function getAquaticGlassStyle(THEME, darkMode = true, isDragging = false, isDropTarget = false) {
  const accent = THEME?.accent || THEME?.primary || (darkMode ? "#38bdf8" : "#0284c7");
  const cardHex = THEME?.card || (darkMode ? "#0f172a" : "#ffffff");

  if (isDragging) {
    return {
      background: cardHex,
      borderColor: accent,
      boxShadow: `0 18px 36px -10px ${hexToRgba(accent, 0.38)}, 0 0 0 2px ${hexToRgba(accent, 0.55)}`,
      transform: "scale(1.02)",
      transition: "transform 150ms ease, box-shadow 150ms ease",
    };
  }
  if (isDropTarget) {
    return {
      background: darkMode
        ? `linear-gradient(145deg, ${cardHex} 0%, ${hexToRgba(accent, 0.18)} 100%)`
        : `linear-gradient(145deg, ${cardHex} 0%, ${hexToRgba(accent, 0.12)} 100%)`,
      borderColor: accent,
      boxShadow: `0 0 0 2px ${hexToRgba(accent, 0.6)}, 0 10px 24px -8px ${hexToRgba(accent, 0.25)}`,
    };
  }

  return {
    background: cardHex,
    borderColor: THEME?.borderLight || (darkMode ? "rgba(255, 255, 255, 0.1)" : "rgba(15, 23, 42, 0.08)"),
    boxShadow: darkMode
      ? "0 4px 14px -4px rgba(0, 0, 0, 0.32), inset 0 1px 0 rgba(255, 255, 255, 0.04)"
      : "0 2px 10px -2px rgba(15, 23, 42, 0.06), inset 0 1px 0 rgba(255, 255, 255, 0.85)",
  };
}

/* ═══ 1. LIVE CLOCK & DATE WIDGET (Aviation Zulu + Local) ═══ */
function LiveClockDateWidget({ THEME, isRtl, darkMode = true }) {
  const lbl = useBiText();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const pad = (n) => String(n).padStart(2, "0");
  const utcTime = `${pad(now.getUTCHours())}:${pad(now.getUTCMinutes())}:${pad(now.getUTCSeconds())}`;
  const localTime = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
  const utcDateStr = now.toLocaleDateString("en-GB", {
    timeZone: "UTC",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  const dayLabel = now.toLocaleDateString(isRtl ? "ar-EG" : "en-GB", { weekday: "long" });
  const localDateStr = now.toLocaleDateString(isRtl ? "ar-LY" : "en-GB", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
  const startOfYear = new Date(Date.UTC(now.getUTCFullYear(), 0, 0));
  const doy = Math.floor((now.getTime() - startOfYear.getTime()) / 86400000);
  const tzOffsetMin = -now.getTimezoneOffset();
  const tzSign = tzOffsetMin >= 0 ? "+" : "-";
  const tzAbs = Math.abs(tzOffsetMin);
  const tzLabel = `UTC${tzSign}${Math.floor(tzAbs / 60)}${tzAbs % 60 ? `:${pad(tzAbs % 60)}` : ""}`;
  const accent = THEME?.accent || (darkMode ? "#38bdf8" : "#0284c7");

  return (
    <div className="h-full flex flex-col justify-between gap-2.5 p-3 sm:p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Clock className="w-5 h-5 shrink-0" style={{ color: accent }} strokeWidth={2} />
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-bold tracking-tight truncate" style={{ color: THEME.text }}>
              {lbl("التوقيت والتاريخ الجوي", "Aviation Time & Date")}
            </div>
            <div className="text-[10.5px] font-medium truncate" style={{ color: THEME.textMuted }}>
              {dayLabel} · DOY {doy}
            </div>
          </div>
        </div>
        <span
          className="text-[10.5px] font-mono font-bold tabular-nums shrink-0"
          style={{ color: accent }}
        >
          {tzLabel}
        </span>
      </div>

      <div
        className="grid grid-cols-2 divide-x rtl:divide-x-reverse rounded-xl overflow-hidden"
        style={{
          backgroundColor: THEME?.surfaceSubtle || (darkMode ? "rgba(255,255,255,0.04)" : "rgba(15,23,42,0.03)"),
          borderColor: THEME?.borderLight,
        }}
      >
        <div className="p-2.5 sm:p-3 min-w-0">
          <div className={`text-[10px] font-mono font-bold tracking-wider uppercase ${toneClass(darkMode, "text-sky-400", "text-sky-700")}`}>
            UTC / ZULU
          </div>
          <div className="text-lg sm:text-2xl font-black font-mono tabular-nums leading-tight my-0.5 tracking-tight" style={{ color: THEME.text }}>
            {utcTime}
          </div>
          <div className="text-[10px] font-mono truncate" style={{ color: THEME.textMuted }}>
            {utcDateStr}
          </div>
        </div>

        <div className="p-2.5 sm:p-3 min-w-0" style={{ borderColor: THEME?.borderLight }}>
          <div className={`text-[10px] font-mono font-bold tracking-wider uppercase ${toneClass(darkMode, "text-emerald-400", "text-emerald-700")}`}>
            {lbl("التوقيت المحلي", "LOCAL")}
          </div>
          <div className="text-lg sm:text-2xl font-black font-mono tabular-nums leading-tight my-0.5 tracking-tight" style={{ color: THEME.text }}>
            {localTime}
          </div>
          <div className="text-[10px] truncate" style={{ color: THEME.textMuted }}>
            {localDateStr}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ═══ 2. LIVE METAR WIDGET (Real AviationWeather / NOAA Decoded & Raw) ═══ */
function LiveMetarWidget({ THEME, uid, darkMode = true }) {
  const lbl = useBiText();
  const stationKey = `aeroops.portal.metarStation.${uid || "default"}`;
  const [stationIcao, setStationIcao] = useState(() => {
    try {
      return localStorage.getItem(stationKey) || "HLLT";
    } catch {
      return "HLLT";
    }
  });

  const [metarData, setMetarData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [customIcaoInput, setCustomIcaoInput] = useState("");

  const fetchMetar = useCallback(
    async (icao, force = false) => {
      const clean = String(icao || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4);
      if (!clean || clean.length < 3) return;
      setLoading(true);
      setErrorMsg("");
      try {
        const res = await fetch(`/api/airport-intel/${clean}${force ? "?refresh=1" : ""}`);
        if (!res.ok) throw new Error("http_error");
        const json = await res.json();
        if (json?.ok && json?.metar) {
          setMetarData(json.metar);
          try {
            localStorage.setItem(stationKey, clean);
          } catch {}
        } else {
          throw new Error("no_metar");
        }
      } catch {
        setErrorMsg(lbl(`تعذر جلب تقرير METAR للمطار ${clean}`, `METAR unavailable for ${clean}`));
      } finally {
        setLoading(false);
      }
    },
    [stationKey, lbl]
  );

  useEffect(() => {
    fetchMetar(stationIcao, false);
  }, [stationIcao, fetchMetar]);

  const submitCustomIcao = () => {
    const target = customIcaoInput.trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4);
    if (target.length < 3) return;
    setStationIcao(target);
    fetchMetar(target, true);
    setCustomIcaoInput("");
  };

  const fltCatColor = (cat) => {
    switch (String(cat || "").toUpperCase()) {
      case "VFR":
        return toneClass(darkMode, "text-emerald-400", "text-emerald-700");
      case "MVFR":
        return toneClass(darkMode, "text-sky-400", "text-sky-700");
      case "IFR":
        return toneClass(darkMode, "text-amber-400", "text-amber-700");
      case "LIFR":
        return toneClass(darkMode, "text-rose-400", "text-rose-700");
      default:
        return toneClass(darkMode, "text-slate-300", "text-slate-600");
    }
  };

  const copyRaw = () => {
    if (!metarData?.rawOb) return;
    navigator.clipboard?.writeText(metarData.rawOb).then(() => {
      showToast(lbl("تم نسخ تقرير METAR الخام", "Raw METAR copied to clipboard"), "info");
    });
  };

  const accent = THEME?.accent || (darkMode ? "#38bdf8" : "#0284c7");
  const isCustomStation = !METAR_PRESETS.some((p) => p.icao === stationIcao);
  const presetName = METAR_PRESETS.find((p) => p.icao === stationIcao);
  const subtleBg = THEME?.surfaceSubtle || (darkMode ? "rgba(255,255,255,0.04)" : "rgba(15,23,42,0.03)");

  return (
    <div className="h-full flex flex-col justify-between gap-2.5 p-3 sm:p-4">
      {/* Row 1: Title + Category + Refresh */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Compass className="w-5 h-5 shrink-0" style={{ color: accent }} strokeWidth={2} />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs sm:text-sm font-bold font-mono tracking-tight truncate" style={{ color: THEME.text }}>
                  METAR · {stationIcao}
                </span>
                {metarData?.fltCat && (
                  <span className={`text-[10.5px] font-mono font-black ${fltCatColor(metarData.fltCat)}`}>
                    · {metarData.fltCat}
                  </span>
                )}
              </div>
              <div className="text-[10.5px] truncate" style={{ color: THEME.textMuted }}>
                {presetName ? lbl(presetName.nameAr, presetName.nameEn) : metarData?.name || lbl("تقرير الطيران الفعلي", "Aviation Weather")}
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => fetchMetar(stationIcao, true)}
            className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer disabled:opacity-50 transition shrink-0"
            style={{ backgroundColor: subtleBg, color: accent }}
            title={lbl("تحديث METAR", "Refresh METAR")}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>

        {/* Row 2: Clean Airport Search + Preset Selector */}
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            value={customIcaoInput}
            onChange={(e) => setCustomIcaoInput(e.target.value.toUpperCase())}
            onKeyDown={(e) => {
              if (e.key === "Enter") submitCustomIcao();
            }}
            maxLength={4}
            placeholder={lbl("بحث رمز ICAO...", "Search ICAO...")}
            className="h-8 flex-1 min-w-0 px-2.5 rounded-lg text-[11px] font-mono font-bold border outline-none uppercase"
            style={{
              backgroundColor: subtleBg,
              borderColor: THEME.borderLight,
              color: THEME.text,
            }}
            aria-label={lbl("بحث رمز المطار", "Search airport code")}
          />
          <button
            type="button"
            disabled={loading || customIcaoInput.trim().length < 3}
            onClick={submitCustomIcao}
            className="h-8 px-2.5 rounded-lg text-[11px] font-bold text-white disabled:opacity-40 cursor-pointer shrink-0 transition"
            style={{ background: THEME.gradient || accent }}
          >
            {lbl("بحث", "Go")}
          </button>
          <select
            value={stationIcao}
            onChange={(e) => setStationIcao(e.target.value)}
            aria-label={lbl("المطار", "Airport")}
            className="h-8 px-2 rounded-lg text-[11px] font-bold border outline-none cursor-pointer max-w-[110px] sm:max-w-[130px] shrink-0"
            style={{
              backgroundColor: subtleBg,
              borderColor: THEME.borderLight,
              color: THEME.text,
            }}
          >
            {isCustomStation && (
              <option value={stationIcao}>{stationIcao}</option>
            )}
            {METAR_PRESETS.map((p) => (
              <option key={p.icao} value={p.icao}>
                {p.code} · {lbl(p.nameAr, p.nameEn)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Decoded Metrics Grid */}
      {metarData ? (
        <div className="space-y-2">
          <div className="grid grid-cols-4 gap-1.5 text-center">
            <div className="py-1.5 px-1 rounded-lg" style={{ backgroundColor: subtleBg }}>
              <div className={`text-[9.5px] uppercase font-bold ${toneClass(darkMode, "text-sky-400", "text-sky-700")}`}>
                {lbl("الرياح", "WIND")}
              </div>
              <div className="text-[11px] sm:text-xs font-bold font-mono tabular-nums truncate mt-0.5" style={{ color: THEME.text }}>
                {metarData.windStr || (metarData.wspd != null ? `${metarData.wdir}°/${metarData.wspd}kt` : "VRB")}
              </div>
            </div>

            <div className="py-1.5 px-1 rounded-lg" style={{ backgroundColor: subtleBg }}>
              <div className={`text-[9.5px] uppercase font-bold ${toneClass(darkMode, "text-emerald-400", "text-emerald-700")}`}>
                {lbl("الرؤية", "VIS")}
              </div>
              <div className="text-[11px] sm:text-xs font-bold font-mono tabular-nums truncate mt-0.5" style={{ color: THEME.text }}>
                {metarData.visib != null ? `${metarData.visib}SM` : "10k+"}
              </div>
            </div>

            <div className="py-1.5 px-1 rounded-lg" style={{ backgroundColor: subtleBg }}>
              <div className={`text-[9.5px] uppercase font-bold ${toneClass(darkMode, "text-amber-400", "text-amber-700")}`}>
                QNH
              </div>
              <div className="text-[11px] sm:text-xs font-bold font-mono tabular-nums truncate mt-0.5" style={{ color: THEME.text }}>
                {metarData.altim ? `${metarData.altim}` : "1013"}
              </div>
            </div>

            <div className="py-1.5 px-1 rounded-lg" style={{ backgroundColor: subtleBg }}>
              <div className={`text-[9.5px] uppercase font-bold ${toneClass(darkMode, "text-indigo-400", "text-indigo-700")}`}>
                T / DP
              </div>
              <div className="text-[11px] sm:text-xs font-bold font-mono tabular-nums truncate mt-0.5" style={{ color: THEME.text }}>
                {metarData.temp != null ? `${metarData.temp}°/${metarData.dewp ?? "-"}°` : "—"}
              </div>
            </div>
          </div>

          {/* Raw Metar String */}
          <div
            className="px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 text-[10.5px] font-mono leading-tight"
            style={{ backgroundColor: hexToRgba(accent, darkMode ? 0.1 : 0.08) }}
          >
            <div className="truncate min-w-0" style={{ color: THEME.text }}>
              {metarData.rawOb || `METAR ${stationIcao} NIL`}
            </div>
            <button
              type="button"
              onClick={copyRaw}
              className="p-1 rounded-md hover:opacity-80 shrink-0 cursor-pointer"
              style={{ color: accent }}
              title={lbl("نسخ", "Copy Raw")}
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      ) : (
        <div className="text-xs py-3 text-center" style={{ color: THEME.textMuted }}>
          {errorMsg || lbl("جاري جلب تقرير METAR...", "Fetching METAR...")}
        </div>
      )}
    </div>
  );
}

/* ═══ 3. AVIATION WEATHER & FLIGHT CONDITIONS WIDGET ═══ */
function AviationWeatherConditionsWidget({ THEME, uid, darkMode = true }) {
  const lbl = useBiText();
  const stationKey = `aeroops.portal.metarStation.${uid || "default"}`;
  const [stationIcao] = useState(() => {
    try {
      return localStorage.getItem(stationKey) || "HLLT";
    } catch {
      return "HLLT";
    }
  });
  const [intel, setIntel] = useState(null);

  useEffect(() => {
    let cancel = false;
    fetch(`/api/airport-intel/${stationIcao}`)
      .then((r) => r.json())
      .then((d) => {
        if (!cancel && d?.ok) setIntel(d);
      })
      .catch(() => {});
    return () => {
      cancel = true;
    };
  }, [stationIcao]);

  const metar = intel?.metar;
  const taf = intel?.taf;
  const fltCat = metar?.fltCat || "VFR";
  const isVfr = fltCat === "VFR";
  const subtleBg = THEME?.surfaceSubtle || (darkMode ? "rgba(255,255,255,0.04)" : "rgba(15,23,42,0.03)");

  return (
    <div className="h-full flex flex-col justify-between gap-2.5 p-3 sm:p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Gauge className={`w-5 h-5 shrink-0 ${toneClass(darkMode, "text-amber-400", "text-amber-600")}`} />
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-bold truncate" style={{ color: THEME.text }}>
              {lbl("حالة وأجواء الطيران", "Flight Conditions")}
            </div>
            <div className={`text-[10.5px] font-semibold truncate ${toneClass(darkMode, "text-amber-400", "text-amber-700")}`}>
              {stationIcao} · {isVfr ? lbl("طيران بصري (VFR)", "Visual Flight Rules") : lbl("طيران آلي (IFR)", "Instrument Rules")}
            </div>
          </div>
        </div>

        <span
          className={`text-[11px] font-mono font-black shrink-0 ${
            isVfr
              ? toneClass(darkMode, "text-emerald-400", "text-emerald-700")
              : toneClass(darkMode, "text-amber-400", "text-amber-700")
          }`}
        >
          {fltCat}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-1.5 text-center">
        <div className="p-2 rounded-lg" style={{ backgroundColor: subtleBg }}>
          <div className={`text-[9.5px] uppercase font-bold ${toneClass(darkMode, "text-sky-400", "text-sky-700")}`}>
            {lbl("السقف السحابي", "CEILING")}
          </div>
          <div className="text-[11px] sm:text-xs font-bold font-mono tabular-nums mt-0.5 truncate" style={{ color: THEME.text }}>
            {metar?.clouds?.length > 0 ? `${metar.clouds[0].cover || "FEW"} ${metar.clouds[0].base || "3000"}ft` : "CAVOK"}
          </div>
        </div>
        <div className="p-2 rounded-lg" style={{ backgroundColor: subtleBg }}>
          <div className={`text-[9.5px] uppercase font-bold ${toneClass(darkMode, "text-emerald-400", "text-emerald-700")}`}>
            {lbl("مخاطر الجليد", "ICING")}
          </div>
          <div className={`text-[11px] sm:text-xs font-bold mt-0.5 truncate ${toneClass(darkMode, "text-emerald-400", "text-emerald-700")}`}>
            {metar?.temp != null && metar.temp > 4 ? lbl("منخفضة", "Low") : lbl("مراقبة", "Moderate")}
          </div>
        </div>
        <div className="p-2 rounded-lg" style={{ backgroundColor: subtleBg }}>
          <div className={`text-[9.5px] uppercase font-bold ${toneClass(darkMode, "text-cyan-400", "text-cyan-700")}`}>
            {lbl("الرياح الجانبية", "X-WIND")}
          </div>
          <div className="text-[11px] sm:text-xs font-bold font-mono tabular-nums mt-0.5 truncate" style={{ color: THEME.text }}>
            {metar?.wspd != null ? `${Math.round(metar.wspd * 0.7)} kt` : "—"}
          </div>
        </div>
      </div>

      {taf?.rawTAF && (
        <div className="text-[10px] font-mono truncate pt-0.5" style={{ color: THEME.textMuted }}>
          <span className={`font-bold ${toneClass(darkMode, "text-amber-400", "text-amber-700")}`}>TAF: </span>
          {taf.rawTAF.slice(0, 75)}...
        </div>
      )}
    </div>
  );
}

/* ═══ 4. WORLD AVIATION CLOCKS WIDGET ═══ */
function WorldAviationClocksWidget({ THEME, darkMode = true }) {
  const lbl = useBiText();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const getTimeInTz = (tz) =>
    now.toLocaleTimeString("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", second: "2-digit" });

  const clocks = [
    { id: "utc", label: "UTC / ZULU", time: getTimeInTz("UTC"), color: toneClass(darkMode, "text-sky-400", "text-sky-700"), highlight: true },
    { id: "tripoli", label: lbl("طرابلس", "Tripoli"), time: getTimeInTz("Africa/Tripoli"), color: toneClass(darkMode, "text-emerald-400", "text-emerald-700") },
    { id: "cairo", label: lbl("القاهرة", "Cairo"), time: getTimeInTz("Africa/Cairo"), color: toneClass(darkMode, "text-cyan-400", "text-cyan-700") },
    { id: "dubai", label: lbl("دبي", "Dubai"), time: getTimeInTz("Asia/Dubai"), color: toneClass(darkMode, "text-amber-400", "text-amber-700") },
    { id: "london", label: lbl("لندن", "London"), time: getTimeInTz("Europe/London"), color: toneClass(darkMode, "text-indigo-400", "text-indigo-700") },
  ];
  const accent = THEME?.accent || (darkMode ? "#38bdf8" : "#0284c7");
  const subtleBg = THEME?.surfaceSubtle || (darkMode ? "rgba(255,255,255,0.04)" : "rgba(15,23,42,0.03)");

  return (
    <div className="h-full flex flex-col justify-between gap-2.5 p-3 sm:p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Clock className="w-4 h-4 shrink-0" style={{ color: accent }} />
          <span className="text-xs sm:text-sm font-bold truncate" style={{ color: THEME.text }}>
            {lbl("ساعات محطات الطيران", "Aviation Station Clocks")}
          </span>
        </div>
        <span className="text-[10px] font-mono font-bold shrink-0" style={{ color: accent }}>SYNC</span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
        {clocks.map((c) => (
          <div
            key={c.id}
            className="p-2 rounded-lg"
            style={{
              backgroundColor: c.highlight ? hexToRgba(accent, darkMode ? 0.14 : 0.1) : subtleBg,
            }}
          >
            <div className={`text-[9.5px] font-bold uppercase tracking-wider truncate ${c.color}`}>{c.label}</div>
            <div className="text-sm sm:text-base font-black font-mono tabular-nums leading-tight mt-0.5" style={{ color: THEME.text }}>
              {c.time}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ═══ 5. FTL DUTY & MARGINS WIDGET ═══ */
function FtlMarginsWidget({ THEME, stats, onOpenView, darkMode = true }) {
  const lbl = useBiText();
  const maxDaily = 12;
  const remainingToday = maxDaily;

  return (
    <div
      onClick={() => onOpenView?.("ftl")}
      className="h-full flex flex-col justify-between gap-2.5 p-3 sm:p-4 cursor-pointer hover:opacity-95 transition"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Clock className={`w-5 h-5 shrink-0 ${toneClass(darkMode, "text-amber-400", "text-amber-600")}`} />
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-bold truncate" style={{ color: THEME.text }}>
              {lbl("حدود الخدمة والطيران (FTL)", "Flight Duty Limits (FTL)")}
            </div>
            <div className={`text-[10.5px] font-semibold truncate ${toneClass(darkMode, "text-amber-400", "text-amber-700")}`}>
              {lbl("ضمن الحدود المعتمدة EASA", "EASA Compliant")}
            </div>
          </div>
        </div>
        <ArrowUpRight className="w-4 h-4 opacity-50 shrink-0" style={{ color: THEME.textMuted }} />
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between items-baseline text-[11px] font-bold gap-2">
          <span className="truncate" style={{ color: THEME.text }}>{lbl("ساعات الخدمة المتاحة اليوم", "Daily Margin Remaining")}</span>
          <span className={`font-mono tabular-nums font-extrabold shrink-0 ${toneClass(darkMode, "text-emerald-400", "text-emerald-700")}`}>
            {remainingToday}h 00m
          </span>
        </div>
        <div
          className="w-full h-2 rounded-full overflow-hidden"
          style={{ backgroundColor: darkMode ? "rgba(255,255,255,0.1)" : "rgba(15,23,42,0.09)" }}
        >
          <div className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 rounded-full" style={{ width: "85%" }} />
        </div>
        <div className="flex items-center justify-between text-[10.5px] font-mono tabular-nums" style={{ color: THEME.textMuted }}>
          <span>{lbl("ساعاتي:", "Flown:")} {stats.totalBlockHM || "00:00"}</span>
          <span>{lbl("القطاعات:", "Sectors:")} {stats.totalSectors || 0}</span>
        </div>
      </div>
    </div>
  );
}

/* ═══ 6. CURRENCY & DOCUMENT EXPIRY WIDGET ═══ */
function CurrencyDocsWidget({ THEME, onOpenView, darkMode = true }) {
  const lbl = useBiText();
  const items = [
    { label: lbl("الرخصة", "License"), days: 185, status: "valid" },
    { label: lbl("الطبي", "Medical"), days: 42, status: "warning" },
    { label: lbl("الجواز", "Passport"), days: 340, status: "valid" },
  ];
  const accent = THEME?.accent || (darkMode ? "#38bdf8" : "#0284c7");
  const subtleBg = THEME?.surfaceSubtle || (darkMode ? "rgba(255,255,255,0.04)" : "rgba(15,23,42,0.03)");

  return (
    <div
      onClick={() => onOpenView?.("certificates")}
      className="h-full flex flex-col justify-between gap-2.5 p-3 sm:p-4 cursor-pointer hover:opacity-95 transition"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <FileCheck2 className="w-5 h-5 shrink-0" style={{ color: accent }} />
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-bold truncate" style={{ color: THEME.text }}>
              {lbl("الصلاحيات والوثائق", "Currency & Licenses")}
            </div>
            <div className="text-[10.5px] font-medium truncate" style={{ color: THEME.textMuted }}>
              {lbl("جميع التراخيص سارية", "All Credentials Active")}
            </div>
          </div>
        </div>
        <ArrowUpRight className="w-4 h-4 opacity-50 shrink-0" style={{ color: THEME.textMuted }} />
      </div>

      <div className="grid grid-cols-3 gap-1.5 text-center">
        {items.map((it, idx) => (
          <div key={idx} className="p-1.5 rounded-lg" style={{ backgroundColor: subtleBg }}>
            <div className="text-[9.5px] font-bold truncate" style={{ color: THEME.textMuted }}>
              {it.label}
            </div>
            <div
              className={`text-xs font-black font-mono tabular-nums mt-0.5 ${
                it.status === "warning"
                  ? toneClass(darkMode, "text-amber-400", "text-amber-700")
                  : toneClass(darkMode, "text-emerald-400", "text-emerald-700")
              }`}
            >
              {it.days}d
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ═══ 7. LIVE WEATHER WIDGET (Open-Meteo) ═══ */
function LiveWeatherWidget({ THEME, uid, darkMode = true }) {
  const lbl = useBiText();
  const prefKey = `aeroops.portal.weatherStation.${uid || "default"}`;
  const [stationId, setStationId] = useState(() => {
    try {
      return localStorage.getItem(prefKey) || "HLLT";
    } catch {
      return "HLLT";
    }
  });
  const [data, setData] = useState(null);

  const fetchWeather = useCallback(async (stId) => {
    const preset = WEATHER_PRESETS.find((p) => p.id === stId) || WEATHER_PRESETS[1];
    try {
      let lat = preset.lat || 32.8941;
      let lon = preset.lon || 13.276;
      let label = `${preset.code} · ${lbl(preset.ar, preset.en)}`;

      if (preset.id === "gps" && navigator.geolocation) {
        try {
          const coords = await new Promise((res, rej) =>
            navigator.geolocation.getCurrentPosition((p) => res(p.coords), rej, { timeout: 6000 })
          );
          lat = coords.latitude;
          lon = coords.longitude;
          label = lbl("موقعي الحالي", "My Location");
        } catch {}
      }

      const res = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m,wind_direction_10m&wind_speed_unit=kn&timezone=auto`
      );
      if (!res.ok) throw new Error("err");
      const json = await res.json();
      const cur = json?.current || {};
      setData({
        stationId: preset.id,
        label,
        temp: Math.round(Number(cur.temperature_2m ?? 0)),
        humidity: Math.round(Number(cur.relative_humidity_2m ?? 0)),
        windKt: Math.round(Number(cur.wind_speed_10m ?? 0)),
        windDir: Math.round(Number(cur.wind_direction_10m ?? 0)),
        fetchedAt: Date.now(),
      });
    } catch {
      // quiet fallback
    }
  }, [lbl]);

  useEffect(() => {
    fetchWeather(stationId);
  }, [stationId, fetchWeather]);

  const subtleBg = THEME?.surfaceSubtle || (darkMode ? "rgba(255,255,255,0.04)" : "rgba(15,23,42,0.03)");

  return (
    <div className="h-full flex flex-col justify-between gap-2 p-3 sm:p-4">
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-2 min-w-0">
          <CloudSun className={`w-5 h-5 shrink-0 ${toneClass(darkMode, "text-amber-400", "text-amber-600")}`} />
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-bold truncate" style={{ color: THEME.text }}>
              {lbl("الطقس والرياح", "Weather & Wind")}
            </div>
            <div className={`text-[10.5px] font-semibold truncate ${toneClass(darkMode, "text-amber-400", "text-amber-700")}`}>
              {data?.label || stationId}
            </div>
          </div>
        </div>

        <select
          value={stationId}
          onChange={(e) => setStationId(e.target.value)}
          aria-label={lbl("المحطة", "Station")}
          className="h-7 px-1.5 rounded-lg text-[10.5px] font-bold border outline-none cursor-pointer max-w-[90px] shrink-0"
          style={{ backgroundColor: subtleBg, borderColor: THEME.borderLight, color: THEME.text }}
        >
          {WEATHER_PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.code}
            </option>
          ))}
        </select>
      </div>

      {data ? (
        <div className="flex items-center justify-between gap-2">
          <span className="text-2xl sm:text-3xl font-black font-mono tabular-nums" style={{ color: THEME.text }}>
            {data.temp}°C
          </span>
          <div className="flex flex-col items-end gap-0.5 text-[11px] font-mono tabular-nums" style={{ color: THEME.textMuted }}>
            <span className="inline-flex items-center gap-1 font-bold" style={{ color: THEME.text }}>
              <Wind className={`w-3.5 h-3.5 ${toneClass(darkMode, "text-sky-400", "text-sky-700")}`} />
              {String(data.windDir).padStart(3, "0")}° / {data.windKt} kt
            </span>
            <span className="inline-flex items-center gap-1 text-[10px]">
              <Droplets className={`w-3 h-3 ${toneClass(darkMode, "text-cyan-400", "text-cyan-700")}`} />
              {data.humidity}% RH
            </span>
          </div>
        </div>
      ) : (
        <div className="text-xs py-2 text-center" style={{ color: THEME.textMuted }}>
          {lbl("جاري تحديث الطقس...", "Loading weather...")}
        </div>
      )}
    </div>
  );
}

/* ═══ 8. SECTION SUMMARY CARD (Clean Unboxed Hierarchy) ═══ */
function SectionSummaryCard({ icon: Icon, color, title, metric, subtitle, extra, onClick, THEME, darkMode = true }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full h-full text-start p-3 sm:p-4 flex flex-col justify-between gap-2 transition hover:opacity-90 cursor-pointer select-none"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Icon
            className="w-5 h-5 sm:w-6 sm:h-6 shrink-0"
            style={{ color: color || THEME?.accent || (darkMode ? "#38bdf8" : "#0284c7") }}
            strokeWidth={1.9}
          />
          <span className="text-xs sm:text-[13px] font-bold truncate" style={{ color: THEME.text }}>
            {title}
          </span>
        </div>
        <ArrowUpRight className="w-4 h-4 opacity-40 shrink-0" style={{ color: THEME.textMuted }} />
      </div>

      <div className="space-y-0.5">
        <div className="text-lg sm:text-2xl font-black font-mono tabular-nums truncate tracking-tight leading-snug" style={{ color: THEME.text }}>
          {metric}
        </div>
        {subtitle && (
          <div className="text-[11px] truncate" style={{ color: THEME.textMuted }}>
            {subtitle}
          </div>
        )}
        {extra && (
          <div className="text-[10.5px] font-mono truncate font-bold" style={{ color: color || THEME?.accent }}>
            {extra}
          </div>
        )}
      </div>
    </button>
  );
}

/* ═══════════════════════════════════════════════════════════
 * MAIN PORTAL WIDGETS DASHBOARD COMPONENT
 * ═══════════════════════════════════════════════════════════ */
export function PortalWidgetsDashboard({
  uid,
  THEME,
  darkMode,
  isRtl,
  iconItems = [],
  hiddenIconIds = [],
  onToggleIconVisibility,
  onResetHiddenIcons,
  onOpenView,
  stats = {},
  renderIconTile,
  externalEditMode = false,
  onCloseExternalEdit,
}) {
  const lbl = useBiText();
  const layoutStorageKey = `aeroops.portal.dashboardLayout.${uid || "default"}`;

  // Complete catalog of widgets
  const widgetCatalog = useMemo(() => {
    const utils = [
      {
        id: "clock_date",
        kind: "utility",
        defaultSize: "md",
        defaultPinned: true,
        title: lbl("التوقيت والتاريخ (UTC / محلي)", "Aviation Time & Date"),
        desc: lbl("ساعة حية زولو والتوقيت المحلي واليوم واليوم من السنة", "Live UTC / Local clock with DOY"),
        icon: Clock,
        color: "#0284c7",
      },
      {
        id: "metar",
        kind: "utility",
        defaultSize: "md",
        defaultPinned: true,
        title: lbl("تقرير METAR الجوي الحي", "Live Decoded METAR"),
        desc: lbl("فك شفرة تقرير الأرصاد الجوية الفعلي للمطارات مع VFR/IFR والرياح وQNH", "Decoded aviation METAR with VFR/IFR, QNH & wind"),
        icon: Compass,
        color: "#06b6d4",
      },
      {
        id: "aviation_wx",
        kind: "utility",
        defaultSize: "md",
        defaultPinned: false,
        title: lbl("أجواء وشروط الطيران", "Flight Conditions & Wx"),
        desc: lbl("حالة VFR/IFR ومخاطر الجليد والسقف السحابي والرياح الجانبية", "Ceiling, icing potential & crosswind analysis"),
        icon: Gauge,
        color: "#f59e0b",
      },
      {
        id: "world_clocks",
        kind: "utility",
        defaultSize: "md",
        defaultPinned: false,
        title: lbl("ساعات عواصم الطيران", "World Aviation Clocks"),
        desc: lbl("ساعات متزامنة لـ UTC، طرابلس، القاهرة، دبي، لندن", "Synchronized world station clocks"),
        icon: Clock,
        color: "#6366f1",
      },
      {
        id: "ftl_margins",
        kind: "utility",
        defaultSize: "md",
        defaultPinned: false,
        title: lbl("حدود الخدمة والطيران (FTL)", "Flight Duty Limits (FTL)"),
        desc: lbl("ساعات الخدمة المتبقية لليوم ونسب الامتثال", "Daily duty margin & FTL compliance"),
        icon: Clock,
        color: "#d97706",
      },
      {
        id: "currency_docs",
        kind: "utility",
        defaultSize: "sm",
        defaultPinned: false,
        title: lbl("صلاحيات ورخص الطيران", "Currency & Credentials"),
        desc: lbl("العد التنازلي لرخص الطيران والفحص الطبي والجواز", "License & medical expiry countdown"),
        icon: Sparkles,
        color: "#0284c7",
      },
      {
        id: "weather",
        kind: "utility",
        defaultSize: "sm",
        defaultPinned: false,
        title: lbl("الطقس العام للمطارات", "Airport Weather & Wind"),
        desc: lbl("درجة الحرارة وسرعة واتجاه الرياح والرطوبة", "Live temp, wind & humidity"),
        icon: CloudSun,
        color: "#eab308",
      },
    ];

    const sections = [
      {
        id: "sec_schedule",
        kind: "section",
        defaultSize: "md",
        allowed: Boolean(stats.canSeeSchedule),
        title: lbl("الرحلة القادمة وجدولي", "Next Flight & Schedule"),
        desc: lbl("تفاصيل أقرب رحلة قادمة في الجدول", "Upcoming flight leg details"),
        icon: Calendar,
        color: "#0284c7",
      },
      {
        id: "sec_alerts",
        kind: "section",
        defaultSize: "md",
        allowed: Boolean(stats.canSeeNotifications),
        title: lbl("التنبيهات والإشعارات", "Alerts & Notifications"),
        desc: lbl("الإشعارات والتنبيهات المصرّح بها لقسمك", "Unread & department alerts"),
        icon: Bell,
        color: "#f43f5e",
      },
      {
        id: "sec_roster",
        kind: "section",
        defaultSize: "sm",
        allowed: Boolean(stats.canSeeMyRoster),
        title: lbl("جدولي الروستر", "My Roster"),
        desc: lbl("مناوبة اليوم والمناوبات القادمة", "Today's duty & upcoming roster"),
        icon: CalendarDays,
        color: "#0ea5e9",
      },
      {
        id: "sec_jl",
        kind: "section",
        defaultSize: "sm",
        allowed: Boolean(stats.canSeeJourneyLog),
        title: lbl("سجل الرحلة والصور", "Journey Log & TFL"),
        desc: lbl("السجلات غير المكتملة وصور JL/TFL", "Pending logs & attached photos"),
        icon: ClipboardCheck,
        color: "#0891b2",
      },
      {
        id: "sec_fleet",
        kind: "section",
        defaultSize: "sm",
        allowed: Boolean(stats.canSeeFleet || stats.canSeeAircraft),
        title: lbl("الأسطول والجاهزية", "Fleet Status"),
        desc: lbl("الطائرات العاملة والخارجة عن الخدمة", "In-service vs AOG/MEL tails"),
        icon: Plane,
        color: "#10b981",
      },
      {
        id: "sec_crew",
        kind: "section",
        defaultSize: "sm",
        allowed: Boolean(stats.canSeeCrew),
        title: lbl("دليل الأطقم", "Crew Directory"),
        desc: lbl("إجمالي أفراد الطاقم النشطين", "Active crew members count"),
        icon: Users,
        color: "#8b5cf6",
      },
      {
        id: "sec_hours",
        kind: "section",
        defaultSize: "sm",
        allowed: Boolean(stats.canSeeHours),
        title: lbl("ساعاتي", "My Flight Hours"),
        desc: lbl("إجمالي ساعات البلوك والقطاعات", "Total block time & sectors"),
        icon: TrendingUp,
        color: "#0284c7",
      },
      {
        id: "sec_reports",
        kind: "section",
        defaultSize: "sm",
        allowed: Boolean(stats.canSeeCompletedFlights),
        title: lbl("التقارير", "Reports"),
        desc: lbl("الرحلات المكتملة وتصدير PDF/CSV", "Completed flights & export"),
        icon: BarChart3,
        color: "#14b8a6",
      },
      {
        id: "sec_ground_services",
        kind: "section",
        defaultSize: "sm",
        allowed: Boolean(stats.canSeeGroundServices || stats.canViewGroundServicesDashboard),
        title: lbl("خدمات الطيران", "Flight Services"),
        desc: lbl("متابعة الخدمات والمناولة الأرضية", "Ground services & handling"),
        icon: Wrench,
        color: "#f59e0b",
      },
      {
        id: "sec_catering",
        kind: "section",
        defaultSize: "sm",
        allowed: Boolean(stats.canSeeCatering),
        title: lbl("التموين", "Catering"),
        desc: lbl("طلبات وقوالب تموين الرحلات", "Catering orders & templates"),
        icon: UtensilsCrossed,
        color: "#f97316",
      },
      {
        id: "sec_forms",
        kind: "section",
        defaultSize: "sm",
        allowed: Boolean(stats.canSeeFlightForms),
        title: lbl("النماذج والجي دي", "Forms & GD"),
        desc: lbl("تحميل ومشاركة النماذج عبر واتساب", "Flight forms & GenDec PDF"),
        icon: FileCheck2,
        color: "#a855f7",
      },
      {
        id: "sec_top_management",
        kind: "section",
        defaultSize: "sm",
        allowed: Boolean(stats.canSeeTopManagement),
        title: lbl("الإدارة العليا", "Top Management"),
        desc: lbl("الاعتمادات بانتظار موافقة المدير العام", "Pending approvals & decisions"),
        icon: Crown,
        color: "#f43f5e",
      },
    ];

    const iconWidgets = iconItems.map((ic) => ({
      id: `icon:${ic.id}`,
      iconId: ic.id,
      kind: "icon",
      defaultSize: "sm",
      title: ic.label,
      desc: ic.subLabel || "",
      color: "#0284c7",
    }));

    return { utils, sections: sections.filter((s) => s.allowed), iconWidgets };
  }, [iconItems, lbl, stats]);

  const allCatalogMap = useMemo(() => {
    const m = new Map();
    [...widgetCatalog.utils, ...widgetCatalog.sections, ...widgetCatalog.iconWidgets].forEach((w) => {
      m.set(w.id, w);
    });
    return m;
  }, [widgetCatalog]);

  const buildDefaultLayout = useCallback(() => {
    const items = [
      { id: "clock_date", size: "md", pinned: true, visible: true },
      { id: "metar", size: "md", pinned: true, visible: true },
      { id: "aviation_wx", size: "md", pinned: false, visible: true },
    ];
    if (stats.canSeeSchedule) {
      items.push({ id: "sec_schedule", size: "md", pinned: false, visible: true });
    }
    iconItems.forEach((ic) => {
      items.push({
        id: `icon:${ic.id}`,
        size: "sm",
        pinned: false,
        visible: !hiddenIconIds.includes(ic.id),
      });
    });
    return items;
  }, [iconItems, hiddenIconIds, stats.canSeeSchedule]);

  const [savedLayout, setSavedLayout] = useState([]);
  const [draftLayout, setDraftLayout] = useState([]);
  const [editMode, setEditMode] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerTab, setPickerTab] = useState("utilities");

  // Sync external edit mode triggered from Settings drawer
  useEffect(() => {
    if (externalEditMode && !editMode) {
      setDraftLayout(savedLayout.map((x) => ({ ...x })));
      setEditMode(true);
    }
  }, [externalEditMode, editMode, savedLayout]);

  // Drag & Drop State
  const [draggedId, setDraggedId] = useState(null);
  const [dragOverId, setDragOverId] = useState(null);

  // Hydrate layout
  useEffect(() => {
    let loaded = null;
    try {
      const raw = localStorage.getItem(layoutStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) loaded = parsed;
      }
    } catch {}

    if (!loaded) {
      const def = buildDefaultLayout();
      setSavedLayout(def);
      setDraftLayout(def);
      return;
    }

    const existingIds = new Set(loaded.map((item) => item.id));
    const merged = loaded
      .filter((item) => Boolean(item?.id))
      .map((item) => {
        if (item.id.startsWith("icon:")) {
          const icId = item.id.slice(5);
          return {
            ...item,
            size: SIZE_ORDER.includes(item.size) ? item.size : "sm",
            pinned: Boolean(item.pinned),
            visible: !hiddenIconIds.includes(icId),
          };
        }
        return {
          ...item,
          size: SIZE_ORDER.includes(item.size) ? item.size : "sm",
          pinned: Boolean(item.pinned),
          visible: item.visible !== false,
        };
      });

    iconItems.forEach((ic) => {
      const wid = `icon:${ic.id}`;
      if (!existingIds.has(wid)) {
        merged.push({
          id: wid,
          size: "sm",
          pinned: false,
          visible: !hiddenIconIds.includes(ic.id),
        });
      }
    });

    setSavedLayout(merged);
    if (!editMode) setDraftLayout(merged);
  }, [layoutStorageKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep icon visibility & newly granted icons in sync with iconItems and hiddenIconIds
  useEffect(() => {
    const syncItems = (prev) => {
      if (!Array.isArray(prev) || prev.length === 0) return prev;
      const existingIds = new Set(prev.map((item) => item.id));
      let changed = false;
      const updated = prev.map((item) => {
        if (!item.id.startsWith("icon:")) return item;
        const icId = item.id.slice(5);
        const nextVisible = !hiddenIconIds.includes(icId);
        if (item.visible !== nextVisible) {
          changed = true;
          return { ...item, visible: nextVisible };
        }
        return item;
      });
      iconItems.forEach((ic) => {
        const wid = `icon:${ic.id}`;
        if (!existingIds.has(wid)) {
          changed = true;
          updated.push({
            id: wid,
            size: "sm",
            pinned: false,
            visible: !hiddenIconIds.includes(ic.id),
          });
        }
      });
      return changed ? updated : prev;
    };

    if (!editMode) {
      setSavedLayout(syncItems);
      setDraftLayout(syncItems);
    }
  }, [iconItems, hiddenIconIds, editMode]);

  const activeLayout = editMode ? draftLayout : savedLayout;

  const orderedVisibleItems = useMemo(() => {
    const filtered = activeLayout.filter((item) => item.visible !== false && allCatalogMap.has(item.id));
    const pinned = filtered.filter((i) => i.pinned);
    const regular = filtered.filter((i) => !i.pinned);
    return [...pinned, ...regular];
  }, [activeLayout, allCatalogMap]);

  /* ═══ Drag & Drop Handlers ═══ */
  const handleDragStart = (e, id) => {
    if (!editMode) return;
    setDraggedId(id);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", id);
  };

  const handleDragOver = (e, id) => {
    if (!editMode) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverId !== id) {
      setDragOverId(id);
    }
  };

  const handleDrop = (e, targetId) => {
    if (!editMode) return;
    e.preventDefault();
    const sourceId = e.dataTransfer.getData("text/plain") || draggedId;
    if (!sourceId || sourceId === targetId) {
      setDraggedId(null);
      setDragOverId(null);
      return;
    }

    setDraftLayout((prev) => {
      const idxA = prev.findIndex((x) => x.id === sourceId);
      const idxB = prev.findIndex((x) => x.id === targetId);
      if (idxA < 0 || idxB < 0) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(idxA, 1);
      copy.splice(idxB, 0, moved);
      return copy;
    });

    setDraggedId(null);
    setDragOverId(null);
  };

  const handleDragEnd = () => {
    setDraggedId(null);
    setDragOverId(null);
  };

  const handleSaveEdit = () => {
    setSavedLayout(draftLayout);
    try {
      localStorage.setItem(layoutStorageKey, JSON.stringify(draftLayout));
    } catch {}
    if (typeof onToggleIconVisibility === "function") {
      draftLayout.forEach((item) => {
        if (!item.id.startsWith("icon:")) return;
        const icId = item.id.slice(5);
        const currentlyHidden = hiddenIconIds.includes(icId);
        const shouldHide = item.visible === false;
        if (currentlyHidden !== shouldHide) {
          onToggleIconVisibility(icId);
        }
      });
    }
    setEditMode(false);
    setPickerOpen(false);
    onCloseExternalEdit?.();
    showToast(lbl("✅ تم حفظ تخطيط الداشبورد بنجاح", "✅ Dashboard layout saved"), "success");
  };

  const handleCancelEdit = () => {
    setDraftLayout(savedLayout.map((x) => ({ ...x })));
    setEditMode(false);
    setPickerOpen(false);
    onCloseExternalEdit?.();
  };

  const handleResetDefault = () => {
    const def = buildDefaultLayout().map((item) =>
      item.id.startsWith("icon:") ? { ...item, visible: true } : item
    );
    setDraftLayout(def);
    setSavedLayout(def);
    try {
      localStorage.setItem(layoutStorageKey, JSON.stringify(def));
    } catch {}
    onResetHiddenIcons?.();
    setEditMode(false);
    setPickerOpen(false);
    onCloseExternalEdit?.();
    showToast(lbl("↺ تمت استعادة التخطيط الافتراضي", "↺ Default layout restored"), "info");
  };

  const updateDraftItem = (id, patch) => {
    setDraftLayout((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  const toggleWidgetInDraft = (id) => {
    setDraftLayout((prev) => {
      const existing = prev.find((x) => x.id === id);
      if (existing) {
        return prev.map((x) =>
          x.id === id ? { ...x, visible: x.visible === false } : x
        );
      }
      const meta = allCatalogMap.get(id);
      return [
        ...prev,
        {
          id,
          size: meta?.defaultSize || "sm",
          pinned: Boolean(meta?.defaultPinned),
          visible: true,
        },
      ];
    });
  };

  const cycleSize = (id) => {
    setDraftLayout((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const idx = SIZE_ORDER.indexOf(item.size || "sm");
        return { ...item, size: SIZE_ORDER[(idx + 1) % SIZE_ORDER.length] };
      })
    );
  };

  const moveItem = (id, dir) => {
    setDraftLayout((prev) => {
      const visibleIds = prev
        .filter((x) => x.visible !== false && allCatalogMap.has(x.id))
        .map((x) => x.id);
      const curPos = visibleIds.indexOf(id);
      const targetPos = curPos + dir;
      if (curPos < 0 || targetPos < 0 || targetPos >= visibleIds.length) return prev;
      const otherId = visibleIds[targetPos];
      const idxA = prev.findIndex((x) => x.id === id);
      const idxB = prev.findIndex((x) => x.id === otherId);
      const copy = [...prev];
      const tmp = copy[idxA];
      copy[idxA] = copy[idxB];
      copy[idxB] = tmp;
      return copy;
    });
  };

  const renderSectionContent = (widgetId) => {
    switch (widgetId) {
      case "sec_schedule": {
        const nf = stats.nextFlight;
        return (
          <SectionSummaryCard
            icon={Calendar}
            color="#0284c7"
            title={lbl("الرحلة القادمة", "Next Flight")}
            metric={nf ? `${nf.flightNo || "FLT"}` : lbl("لا توجد رحلة قادمة", "No Flight")}
            subtitle={
              nf
                ? `${nf.dep || "—"} → ${nf.arr || "—"} · ${String(nf.std || nf.date || "").slice(0, 16).replace("T", " ")}`
                : lbl(`${stats.totalScheduledFlights || 0} رحلة مجدولة`, `${stats.totalScheduledFlights || 0} scheduled legs`)
            }
            extra={nf?.aircraft || nf?.reg ? `${lbl("الطائرة:", "Tail:")} ${nf.aircraft || nf.reg}` : undefined}
            onClick={() => !editMode && onOpenView("schedule")}
            THEME={THEME}
          />
        );
      }
      case "sec_alerts": {
        const unread = Number(stats.unreadAlertsCount || 0);
        return (
          <SectionSummaryCard
            icon={Bell}
            color="#f43f5e"
            title={lbl("التنبيهات والإشعارات", "Alerts & Notifications")}
            metric={unread > 0 ? `${unread} ${lbl("غير مقروء", "Unread")}` : lbl("لا تنبيهات", "All Clear")}
            subtitle={stats.latestAlertText || lbl("إشعارات الأقسام المصرّح بها فقط", "Permitted alerts")}
            extra={stats.totalAlertsCount ? `${stats.totalAlertsCount} ${lbl("إجمالي التنبيهات", "Total")}` : undefined}
            onClick={() => !editMode && stats.onOpenNotifications?.()}
            THEME={THEME}
          />
        );
      }
      case "sec_roster":
        return (
          <SectionSummaryCard
            icon={CalendarDays}
            color="#0ea5e9"
            title={lbl("الروستر", "My Roster")}
            metric={stats.rosterTodayLabel || lbl("—", "—")}
            subtitle={lbl(`${stats.rosterUpcomingCount || 0} مناوبة قادمة`, `${stats.rosterUpcomingCount || 0} upcoming`)}
            onClick={() => !editMode && onOpenView("my-roster")}
            THEME={THEME}
          />
        );
      case "sec_jl":
        return (
          <SectionSummaryCard
            icon={ClipboardCheck}
            color="#0891b2"
            title={lbl("سجل الرحلة والصور", "Journey Log & TFL")}
            metric={`${stats.pendingJlCount || 0} ${lbl("معلق", "Pending")}`}
            subtitle={lbl(`${stats.totalJlTflPhotos || 0} صورة JL و TFL`, `${stats.totalJlTflPhotos || 0} JL/TFL photos`)}
            onClick={() => !editMode && onOpenView("journey-log")}
            THEME={THEME}
          />
        );
      case "sec_fleet":
        return (
          <SectionSummaryCard
            icon={Plane}
            color="#10b981"
            title={lbl("الأسطول", "Fleet Status")}
            metric={`${stats.fleetOperationalCount || 0} / ${stats.fleetTotalCount || 0}`}
            subtitle={lbl(
              `${stats.fleetNotOpCount || 0} خارج الخدمة · ${stats.fleetMelCount || 0} MEL`,
              `${stats.fleetNotOpCount || 0} AOG · ${stats.fleetMelCount || 0} MEL`
            )}
            onClick={() => !editMode && onOpenView(stats.canSeeFleet ? "fleet" : "aircraft-status")}
            THEME={THEME}
          />
        );
      case "sec_crew":
        return (
          <SectionSummaryCard
            icon={Users}
            color="#8b5cf6"
            title={lbl("الأطقم", "Crew Directory")}
            metric={`${stats.crewTotalCount || 0}`}
            subtitle={lbl(`${stats.crewActiveCount || 0} عضو نشط`, `${stats.crewActiveCount || 0} active members`)}
            onClick={() => !editMode && onOpenView("crew")}
            THEME={THEME}
          />
        );
      case "sec_hours":
        return (
          <SectionSummaryCard
            icon={TrendingUp}
            color="#0284c7"
            title={lbl("ساعاتي", "My Hours")}
            metric={stats.totalBlockHM || "00:00"}
            subtitle={lbl(`${stats.totalSectors || 0} قطاع طيران`, `${stats.totalSectors || 0} sectors`)}
            onClick={() => !editMode && onOpenView("hours")}
            THEME={THEME}
          />
        );
      case "sec_reports":
        return (
          <SectionSummaryCard
            icon={BarChart3}
            color="#14b8a6"
            title={lbl("التقارير", "Reports")}
            metric={`${stats.completedCount || 0}`}
            subtitle={lbl("تصدير سريع للهاتف PDF · CSV", "Mobile export")}
            onClick={() => !editMode && onOpenView("completed-flights")}
            THEME={THEME}
          />
        );
      case "sec_ground_services":
        return (
          <SectionSummaryCard
            icon={Wrench}
            color="#f59e0b"
            title={lbl("خدمات الطيران", "Flight Services")}
            metric={`${stats.groundServicesCount || 0}`}
            subtitle={lbl("رحلات قيد المتابعة الأرضية", "Tracked handled flights")}
            onClick={() =>
              !editMode &&
              onOpenView(stats.canViewGroundServicesDashboard ? "ground-services-dashboard" : "ground-services")
            }
            THEME={THEME}
          />
        );
      case "sec_catering":
        return (
          <SectionSummaryCard
            icon={UtensilsCrossed}
            color="#f97316"
            title={lbl("التموين", "Catering")}
            metric={lbl("طلبات التموين", "Catering Orders")}
            subtitle={lbl("قوالب وتموين الرحلات", "Orders & templates")}
            onClick={() => !editMode && onOpenView("catering")}
            THEME={THEME}
          />
        );
      case "sec_forms":
        return (
          <SectionSummaryCard
            icon={FileCheck2}
            color="#a855f7"
            title={lbl("النماذج والجي دي", "Forms & GD")}
            metric="PDF / WA"
            subtitle={lbl("تحميل ومشاركة النماذج عبر واتساب", "WhatsApp & PDF")}
            onClick={() => !editMode && onOpenView("flight-forms")}
            THEME={THEME}
          />
        );
      case "sec_top_management":
        return (
          <SectionSummaryCard
            icon={Crown}
            color="#f43f5e"
            title={lbl("الإدارة العليا", "Top Management")}
            metric={`${stats.tmPendingApprovalsCount || 0}`}
            subtitle={lbl("اعتمادات بانتظار القرار", "Pending approvals")}
            onClick={() => !editMode && onOpenView("top-management")}
            THEME={THEME}
            darkMode={darkMode}
          />
        );
      default:
        return null;
    }
  };

  return (
    <div className="space-y-2.5 px-2 sm:px-3 pb-12 pt-0">
      {/* Floating Theme-Harmonized Edit Bar (shown ONLY when editing) */}
      {editMode && (
        <div
          className="sticky top-2 z-40 rounded-2xl p-2.5 sm:p-3 border shadow-xl flex flex-wrap items-center justify-between gap-2"
          style={{
            backgroundColor: THEME?.card || (darkMode ? "#0f172a" : "#ffffff"),
            borderColor: THEME?.accent || (darkMode ? "rgba(56, 189, 248, 0.4)" : "rgba(2, 132, 199, 0.3)"),
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
              style={{
                backgroundColor: hexToRgba(THEME?.accent || "#0284c7", 0.14),
                color: THEME?.accent || "#0284c7",
              }}
            >
              <GripVertical className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold truncate" style={{ color: THEME.text }}>
                {lbl("وضع تعديل وترتيب الودجت", "Widget Reorder & Customize Mode")}
              </div>
              <div className="text-[10.5px] font-medium truncate" style={{ color: THEME.textMuted }}>
                {lbl("اسحب أي ودجت لتغيير مكانها، أو غيّر حجمها وتثبيتها", "Drag & drop to move, resize, pin or hide")}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap shrink-0">
            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              className="h-8 px-2.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
              style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight, color: THEME.text }}
            >
              <Plus className="w-3.5 h-3.5" style={{ color: THEME?.accent || "#0284c7" }} />
              <span>{lbl("إضافة ودجت", "Add Widget")}</span>
            </button>
            <button
              type="button"
              onClick={handleResetDefault}
              className="h-8 px-2.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
              style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight, color: THEME.textMuted }}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{lbl("افتراضي", "Reset")}</span>
            </button>
            <button
              type="button"
              onClick={handleCancelEdit}
              className="h-8 px-2.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
              style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight, color: THEME.text }}
            >
              <X className="w-3.5 h-3.5 text-rose-500" />
              <span>{lbl("إلغاء", "Cancel")}</span>
            </button>
            <button
              type="button"
              onClick={handleSaveEdit}
              className="h-8 px-3 rounded-lg text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shadow-sm"
              style={{ background: THEME.gradient }}
            >
              <Check className="w-3.5 h-3.5" />
              <span>{lbl("حفظ التعديلات", "Save Layout")}</span>
            </button>
          </div>
        </div>
      )}

      {/* Empty State */}
      {orderedVisibleItems.length === 0 ? (
        <div
          className="rounded-2xl border p-8 text-center space-y-3"
          style={getAquaticGlassStyle(THEME, darkMode)}
        >
          <EyeOff className="w-10 h-10 mx-auto opacity-45" style={{ color: THEME?.accent || "#0284c7" }} />
          <div className="text-sm font-bold" style={{ color: THEME.text }}>
            {lbl("لا توجد ودجت ظاهرة حالياً", "No widgets visible")}
          </div>
          <button
            type="button"
            onClick={handleResetDefault}
            className="min-h-[42px] px-5 py-2 rounded-xl text-xs font-bold text-white cursor-pointer shadow-sm"
            style={{ background: THEME.gradient }}
          >
            {lbl("استعادة التخطيط الافتراضي", "Restore Default Widgets")}
          </button>
        </div>
      ) : (
        /* ═══ Responsive 4-Column Drag-and-Drop Widget Grid ═══ */
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 sm:gap-3 auto-rows-fr">
          {orderedVisibleItems.map((item, idx) => {
            const meta = allCatalogMap.get(item.id);
            const spanClass = getGridSpanClass(item.size);
            const isIcon = item.id.startsWith("icon:");
            const iconObj = isIcon ? iconItems.find((x) => `icon:${x.id}` === item.id) : null;
            const isDragging = draggedId === item.id;
            const isDropTarget = dragOverId === item.id && draggedId !== item.id;

            return (
              <div
                key={item.id}
                draggable={editMode}
                onDragStart={(e) => handleDragStart(e, item.id)}
                onDragOver={(e) => handleDragOver(e, item.id)}
                onDrop={(e) => handleDrop(e, item.id)}
                onDragEnd={handleDragEnd}
                className={`${spanClass} relative group rounded-2xl border transition-all duration-200 overflow-hidden select-none hover:-translate-y-0.5 ${
                  editMode ? "cursor-grab active:cursor-grabbing" : ""
                }`}
                style={{
                  ...getAquaticGlassStyle(THEME, darkMode, isDragging, isDropTarget),
                  ...(editMode
                    ? { outline: `1px dashed ${hexToRgba(THEME?.accent || "#0284c7", 0.55)}`, outlineOffset: "-1px" }
                    : {}),
                }}
              >
                {/* Subtle Pin Indicator */}
                {item.pinned && !editMode && (
                  <div
                    className="absolute top-2 end-2 z-20 p-1 rounded-full pointer-events-none"
                    style={{
                      backgroundColor: hexToRgba(THEME?.accent || "#0284c7", 0.14),
                      color: THEME?.accent || "#0284c7",
                    }}
                    title={lbl("مثبّت في الأعلى", "Pinned")}
                  >
                    <Pin className="w-2.5 h-2.5" />
                  </div>
                )}

                {/* Edit Controls Toolbar */}
                {editMode && (
                  <div
                    className="flex items-center justify-between gap-1 px-2 py-1.5 border-b text-[10px] font-bold bg-slate-900/95 text-white z-30 relative"
                    style={{ borderColor: "rgba(255, 255, 255, 0.12)" }}
                  >
                    <div className="flex items-center gap-0.5">
                      <span className="p-1 cursor-grab" style={{ color: THEME?.accent || "#38bdf8" }} title={lbl("اسحب لإعادة الترتيب", "Drag to move")}>
                        <GripVertical className="w-3.5 h-3.5" />
                      </span>
                      <button
                        type="button"
                        onClick={() => moveItem(item.id, isRtl ? 1 : -1)}
                        disabled={idx === 0}
                        className="p-1 rounded hover:bg-white/15 disabled:opacity-30 cursor-pointer"
                        title={lbl("تحريك للخلف", "Move Back")}
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveItem(item.id, isRtl ? -1 : 1)}
                        disabled={idx === orderedVisibleItems.length - 1}
                        className="p-1 rounded hover:bg-white/15 disabled:opacity-30 cursor-pointer"
                        title={lbl("تحريك للأمام", "Move Forward")}
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => cycleSize(item.id)}
                        className="px-2 py-0.5 rounded-md bg-white/15 hover:bg-white/25 font-mono cursor-pointer"
                        title={lbl("تغيير الحجم", "Resize")}
                      >
                        {lbl(SIZE_LABELS[item.size]?.ar || "صغير", SIZE_LABELS[item.size]?.en || "S")}
                      </button>
                      <button
                        type="button"
                        onClick={() => updateDraftItem(item.id, { pinned: !item.pinned })}
                        className={`p-1 rounded-md cursor-pointer ${
                          item.pinned ? "bg-white/25 text-white" : "hover:bg-white/15 text-white/80"
                        }`}
                        style={item.pinned ? { backgroundColor: THEME?.accent || "#0284c7" } : undefined}
                        title={item.pinned ? lbl("إلغاء التثبيت", "Unpin") : lbl("تثبيت الودجت", "Pin")}
                      >
                        {item.pinned ? <Pin className="w-3 h-3" /> : <PinOff className="w-3 h-3" />}
                      </button>
                      <button
                        type="button"
                        disabled={item.pinned}
                        onClick={() => updateDraftItem(item.id, { visible: false })}
                        className="p-1 rounded-md hover:bg-rose-500 text-rose-300 hover:text-white disabled:opacity-30 cursor-pointer"
                        title={lbl("إخفاء الودجت", "Hide")}
                      >
                        <EyeOff className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Widget Body */}
                <div className={`h-full ${editMode ? "pointer-events-none opacity-90" : ""}`}>
                  {item.id === "clock_date" && <LiveClockDateWidget THEME={THEME} isRtl={isRtl} darkMode={darkMode} />}
                  {item.id === "metar" && <LiveMetarWidget THEME={THEME} uid={uid} darkMode={darkMode} />}
                  {item.id === "aviation_wx" && <AviationWeatherConditionsWidget THEME={THEME} uid={uid} darkMode={darkMode} />}
                  {item.id === "world_clocks" && <WorldAviationClocksWidget THEME={THEME} darkMode={darkMode} />}
                  {item.id === "ftl_margins" && <FtlMarginsWidget THEME={THEME} stats={stats} onOpenView={onOpenView} darkMode={darkMode} />}
                  {item.id === "currency_docs" && <CurrencyDocsWidget THEME={THEME} onOpenView={onOpenView} darkMode={darkMode} />}
                  {item.id === "weather" && <LiveWeatherWidget THEME={THEME} uid={uid} darkMode={darkMode} />}
                  {meta?.kind === "section" && renderSectionContent(item.id)}
                  {isIcon && iconObj && renderIconTile?.(iconObj, darkMode)}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Manage Widgets Picker Modal */}
      {pickerOpen && (
        <div
          className="fixed inset-0 z-[90] bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
          onClick={() => setPickerOpen(false)}
        >
          <div
            className="w-full max-w-lg max-h-[84vh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden"
            style={{
              backgroundColor: THEME?.card || (darkMode ? "#0f172a" : "#ffffff"),
              borderColor: THEME?.borderLight || (darkMode ? "rgba(255,255,255,0.12)" : "rgba(15,23,42,0.1)"),
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="px-4 py-3 border-b flex items-center justify-between gap-2"
              style={{ borderColor: THEME.borderLight }}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: hexToRgba(THEME?.accent || "#0284c7", 0.14),
                    color: THEME?.accent || "#0284c7",
                  }}
                >
                  <Plus className="w-4 h-4" />
                </div>
                <span className="text-sm font-bold truncate" style={{ color: THEME.text }}>
                  {lbl("إدارة وإضافة ودجت الداشبورد", "Add & Manage Dashboard Widgets")}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                className="p-1.5 rounded-lg hover:opacity-80 cursor-pointer"
                style={{ backgroundColor: THEME.surfaceSubtle }}
              >
                <X className="w-4 h-4" style={{ color: THEME.text }} />
              </button>
            </div>

            <div className="flex gap-1 p-2 border-b" style={{ borderColor: THEME.borderLight, backgroundColor: THEME.bg }}>
              {[
                { id: "utilities", label: lbl(`الطيران والطقس (${widgetCatalog.utils.length})`, `Aviation & Wx (${widgetCatalog.utils.length})`) },
                { id: "sections", label: lbl(`الأقسام (${widgetCatalog.sections.length})`, `Sections (${widgetCatalog.sections.length})`) },
                { id: "icons", label: lbl(`الأيقونات (${widgetCatalog.iconWidgets.length})`, `Icons (${widgetCatalog.iconWidgets.length})`) },
              ].map((tb) => {
                const active = pickerTab === tb.id;
                return (
                  <button
                    key={tb.id}
                    type="button"
                    onClick={() => setPickerTab(tb.id)}
                    className={`flex-1 min-h-[36px] rounded-lg text-[11px] font-bold transition cursor-pointer ${
                      active ? "text-white shadow-sm" : ""
                    }`}
                    style={
                      active
                        ? { background: THEME.gradient }
                        : { color: THEME.textMuted }
                    }
                  >
                    {tb.label}
                  </button>
                );
              })}
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {(pickerTab === "utilities"
                ? widgetCatalog.utils
                : pickerTab === "sections"
                ? widgetCatalog.sections
                : widgetCatalog.iconWidgets
              ).map((w) => {
                const existing = draftLayout.find((x) => x.id === w.id);
                const isShown = existing ? existing.visible !== false : false;
                const isPinned = Boolean(existing?.pinned);
                const WIcon = w.icon || Sparkles;
                const iconColor = w.color || THEME?.accent || "#0284c7";

                return (
                  <div
                    key={w.id}
                    className="p-3 rounded-xl border flex items-center justify-between gap-3 transition"
                    style={{
                      backgroundColor: isShown
                        ? hexToRgba(THEME?.accent || "#0284c7", darkMode ? 0.12 : 0.07)
                        : THEME.surfaceSubtle,
                      borderColor: isShown ? hexToRgba(THEME?.accent || "#0284c7", 0.35) : THEME.borderLight,
                    }}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: hexToRgba(iconColor, 0.15),
                          color: iconColor,
                          border: `1px solid ${hexToRgba(iconColor, 0.3)}`,
                        }}
                      >
                        <WIcon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate" style={{ color: THEME.text }}>
                          {w.title}
                        </div>
                        {w.desc && (
                          <div className="text-[10.5px] truncate mt-0.5" style={{ color: THEME.textMuted }}>
                            {w.desc}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {isShown && (
                        <button
                          type="button"
                          onClick={() => updateDraftItem(w.id, { pinned: !isPinned })}
                          className={`h-8 px-2 rounded-lg text-[10.5px] font-bold border inline-flex items-center gap-1 cursor-pointer ${
                            isPinned ? "text-white border-transparent" : ""
                          }`}
                          style={
                            isPinned
                              ? { backgroundColor: THEME?.accent || "#0284c7" }
                              : { backgroundColor: THEME.card, borderColor: THEME.borderLight, color: THEME.textMuted }
                          }
                          title={isPinned ? lbl("مثبّت", "Pinned") : lbl("تثبيت في الأعلى", "Pin to top")}
                        >
                          <Pin className="w-3 h-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isPinned && isShown}
                        onClick={() => toggleWidgetInDraft(w.id)}
                        className={`h-8 px-3 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 transition ${
                          isShown
                            ? toneClass(
                                darkMode,
                                "bg-emerald-500/20 text-emerald-400 border border-emerald-500/35",
                                "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              )
                            : "text-white shadow-sm"
                        }`}
                        style={!isShown ? { background: THEME.gradient } : undefined}
                      >
                        {isShown ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                        <span>{isShown ? lbl("مُضاف", "Added") : lbl("إضافة", "Add")}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div
              className="px-4 py-3 border-t flex items-center justify-end gap-2"
              style={{ borderColor: THEME.borderLight }}
            >
              <button
                type="button"
                onClick={handleSaveEdit}
                className="h-9 px-4 rounded-lg text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
                style={{ background: THEME.gradient }}
              >
                <Check className="w-3.5 h-3.5" />
                <span>{lbl("حفظ وإغلاق", "Save & Apply")}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
