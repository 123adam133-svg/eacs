/* ═══════════════════════════════════════════════════════════
 * TIMELINE VIEW
 * Horizontal bars representing flights throughout the day
 * ═══════════════════════════════════════════════════════════ */
import React from "react";
import { BarChart3 } from "lucide-react";
import { useT, useLangMode } from "../contexts";
import { fmtTime } from "../utils/helpers";

export function TimelineView({ flights, timeMode = "UTC", isPast, getFlightAlert }) {
  const t = useT();
  const langMode = useLangMode();

  /* ⭐ لا رحلات */
  if (flights.length === 0) {
    return (
      <div dir={langMode === "en" ? "ltr" : "rtl"} className="bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-12 text-center text-slate-400">
        <BarChart3 className="w-12 h-12 mx-auto mb-2 opacity-30" />
        <div className="text-sm">{t.noFlights}</div>
      </div>
    );
  }

  /* ⭐ حساب النطاق الزمني */
  let minHour = 24;
  let maxHour = 0;
  flights.forEach((f) => {
    if (!f.std) return;
    const d1 = new Date(f.std);
    if (isNaN(d1.getTime())) return;
    const h1 = d1.getUTCHours();
    const d2 = f.sta ? new Date(f.sta) : d1;
    const h2 = isNaN(d2.getTime()) ? h1 : d2.getUTCHours();
    minHour = Math.min(minHour, h1);
    maxHour = Math.max(maxHour, h2);
  });
  if (minHour > maxHour) {
    minHour = 0;
    maxHour = 24;
  } else {
    minHour = Math.max(0, minHour - 1);
    maxHour = Math.min(24, maxHour + 1);
  }
  const totalHours = Math.max(1, maxHour - minHour);
  const tf =
    (typeof window !== "undefined" &&
      (window.__AEROOPS_TIME_FORMAT ||
        window.localStorage?.getItem("aeroops.timeFormat"))) ||
    "24";

  const fmtHeaderHour = (h) => {
    const hh = ((h % 24) + 24) % 24;
    if (tf === "12") {
      const ampm = hh >= 12 ? "PM" : "AM";
      const h12 = hh % 12 === 0 ? 12 : hh % 12;
      return `${h12} ${ampm}`;
    }
    return `${String(hh).padStart(2, "0")}:00`;
  };

  return (
    <div
      dir={langMode === "en" ? "ltr" : "rtl"}
      className="rounded-2xl border overflow-hidden shadow-2xs"
      style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)" }}
    >
      {/* Hours header */}
      <div
        className="flex border-b"
        style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
      >
        <div
          className="w-36 flex-shrink-0 px-3 py-2.5 text-[11px] font-semibold border-e"
          style={{ color: "var(--text-muted)", borderColor: "var(--border-default)" }}
        >
          {t.flightNo}
        </div>
        <div className="flex-1 flex" dir="ltr">
          {Array.from({ length: totalHours }, (_, i) => (
            <div
              key={i}
              className="flex-1 text-center text-[10px] font-mono tabular-nums font-medium py-2.5 border-e"
              style={{ color: "var(--text-muted)", borderColor: "var(--border-default)" }}
            >
              {fmtHeaderHour(minHour + i)}
            </div>
          ))}
        </div>
      </div>

      {/* Flight rows */}
      <div className="divide-y" style={{ borderColor: "var(--border-default)" }}>
        {flights.map((f) => {
          if (!f.std) return null;

          const std = new Date(f.std);
          const sta = f.sta ? new Date(f.sta) : std;

          const startH = std.getUTCHours() + std.getUTCMinutes() / 60;
          const endH = sta.getUTCHours() + sta.getUTCMinutes() / 60;

          const leftPct = ((startH - minHour) / totalHours) * 100;
          const widthPct = Math.max(3, ((endH - startH) / totalHours) * 100);

          const past = isPast ? isPast(f) : false;
          const alertInfo = typeof getFlightAlert === "function" ? getFlightAlert(f) : { hasAlert: false, severity: "none", reasons: [] };
          const hasAlert = Boolean(alertInfo?.hasAlert);
          const isCritical = alertInfo?.severity === "critical";
          void past;

          return (
            <div
              key={f.id}
              className="flex items-center transition hover:bg-slate-50/50 dark:hover:bg-slate-800/30"
            >
              {/* Flight info */}
              <div
                className="w-36 flex-shrink-0 px-3 py-2 border-e"
                style={{ borderColor: "var(--border-default)" }}
              >
                <div className="flex items-center gap-1.5 text-xs font-mono font-bold" style={{ color: "var(--text-primary)" }}>
                  {hasAlert && (
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        isCritical ? "bg-rose-500" : "bg-amber-500"
                      }`}
                    />
                  )}
                  <span className="truncate">{f.flightNo}</span>
                </div>
                <div className="text-[10.5px] font-mono mt-0.5" style={{ color: "var(--text-muted)" }}>
                  {f.dep} → {f.arr}
                </div>
              </div>

              {/* Timeline bar */}
              <div className="flex-1 relative h-12" dir="ltr">
                {/* Grid lines */}
                {Array.from({ length: totalHours }, (_, i) => (
                  <div
                    key={i}
                    className="absolute top-0 bottom-0 border-e opacity-50"
                    style={{ left: `${(i / totalHours) * 100}%`, borderColor: "var(--border-default)" }}
                  />
                ))}

                {/* Bar */}
                <div
                  className={`absolute top-2 bottom-2 rounded-xl flex items-center gap-1.5 px-2.5 text-[10.5px] font-mono tabular-nums font-semibold overflow-hidden border transition-colors ${
                    hasAlert
                      ? isCritical
                        ? "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25"
                        : "bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/25"
                      : "bg-transparent text-slate-700 dark:text-slate-200 border-slate-300/70 dark:border-slate-700"
                  }`}
                  style={{
                    left: `${leftPct}%`,
                    width: `${widthPct}%`,
                    minWidth: "72px",
                  }}
                  title={
                    hasAlert
                      ? `${f.flightNo} · ${alertInfo.reasons.join(" | ")}`
                      : `${f.flightNo} · ${fmtTime(
                          f.std,
                          timeMode
                        )} → ${fmtTime(f.sta, timeMode)}`
                  }
                >
                  {hasAlert && (
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        isCritical ? "bg-rose-500" : "bg-amber-500"
                      }`}
                    />
                  )}
                  <span className="truncate">
                    {fmtTime(f.std, timeMode)} → {fmtTime(f.sta, timeMode)}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default TimelineView;
