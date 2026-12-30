/* ═══════════════════════════════════════════════════════════
 * FTL CALCULATION SUMMARY TABLE & PRINTABLE FTL SHEET MODAL
 * - Unified Leon-style FTL Calculation Summary Panel
 * - Highlights ANY exceeded limit / unmet rest in RED + explicit ⚠️ status
 * - Interactive "View FTL Sheet" Printable Modal
 * ═══════════════════════════════════════════════════════════ */
import React from "react";
import { X, Printer, AlertTriangle, CheckCircle2, FileText } from "lucide-react";
import { useBiText } from "../contexts";
import { printHTMLContent } from "../utils/dialog";
import { toDisplayImageUrl } from "../api";

function StatusCell({ ok, warnText = "Exceeded" }) {
  if (ok === false) {
    return (
      <span
        className="inline-flex items-center gap-0.5 text-rose-600 dark:text-rose-400 font-bold text-[10px]"
        title={warnText}
      >
        <AlertTriangle className="w-3 h-3 shrink-0" />
      </span>
    );
  }
  return <span className="text-emerald-600 dark:text-emerald-400 font-bold">✓</span>;
}

export function FtlSummaryTable({
  detailedFtl,
  onViewSheet,
  compact = false,
  portalMode = false,
}) {
  if (!detailedFtl) return null;

  const displayStd =
    portalMode && String(detailedFtl.standard || "").toUpperCase() === "EASA"
      ? "FTL"
      : detailedFtl.standard || (portalMode ? "FTL" : "EASA");

  const rowClass = (ok) =>
    ok === false
      ? "bg-rose-500/15 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300"
      : "";

  const valClass = (ok) =>
    ok === false
      ? "text-rose-600 dark:text-rose-400 font-black"
      : "text-slate-800 dark:text-slate-200 font-bold";

  return (
    <div
      className="rounded-lg border overflow-hidden"
      style={{
        backgroundColor: "var(--bg-card)",
        borderColor: detailedFtl.hasAnyViolation ? "#e11d48" : "var(--border-default)",
      }}
    >
      <div
        className="px-2.5 py-1.5 font-bold text-[11px] flex items-center justify-between border-b"
        style={{
          backgroundColor: detailedFtl.hasAnyViolation ? "rgba(225,29,72,0.12)" : "var(--bg-app)",
          borderColor: "var(--border-default)",
          color: "var(--text-primary)",
        }}
      >
        <div className="flex items-center gap-1.5">
          <span>FTL Calculation Summary</span>
          {!portalMode && (
            <span className="text-[9.5px] font-mono opacity-75">
              ({displayStd})
            </span>
          )}
        </div>
        {onViewSheet && (
          <button
            type="button"
            onClick={onViewSheet}
            className="text-[10.5px] text-sky-600 dark:text-sky-400 hover:underline font-bold cursor-pointer"
          >
            View FTL Sheet
          </button>
        )}
      </div>

      {detailedFtl.hasAnyViolation && detailedFtl.violations?.length > 0 && (
        <div className="px-2.5 py-1 bg-rose-600 text-white text-[10px] font-bold flex items-center gap-1.5 flex-wrap">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>LIMIT EXCEEDED: {detailedFtl.violations.join(" · ")}</span>
        </div>
      )}

      <table className={`w-full border-collapse ${compact ? "text-[10.5px]" : "text-[11px]"}`}>
        <thead>
          <tr
            className="border-b text-[10px]"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-default)",
              color: "var(--text-muted)",
            }}
          >
            <th className="py-1 px-2 text-start font-bold">Limit</th>
            <th className="py-1 px-2 text-end font-bold">Actual</th>
            <th className="py-1 px-1.5 text-center w-7 font-bold"></th>
          </tr>
        </thead>
        <tbody className="divide-y font-mono tabular-nums" style={{ borderColor: "var(--border-default)" }}>
          <tr className={rowClass(detailedFtl.restBeforeOk)}>
            <td className="py-1 px-2" style={{ color: detailedFtl.restBeforeOk === false ? undefined : "var(--text-muted)" }}>
              Rest before duty{" "}
              <span className="text-[10px] opacity-75">min {detailedFtl.minRestBeforeHours || 12}h</span>
            </td>
            <td className={`py-1 px-2 text-end ${valClass(detailedFtl.restBeforeOk)}`}>
              {detailedFtl.restBeforeStr}
            </td>
            <td className="py-1 px-1.5 text-center">
              <StatusCell ok={detailedFtl.restBeforeOk} warnText="Rest Before Below Min" />
            </td>
          </tr>

          <tr>
            <td className="py-1 px-2" style={{ color: "var(--text-muted)" }}>
              Total block time
            </td>
            <td className="py-1 px-2 text-end font-bold" style={{ color: "var(--text-primary)" }}>
              {detailedFtl.totalBlockStr}
            </td>
            <td className="py-1 px-1.5 text-center">
              <StatusCell ok={true} />
            </td>
          </tr>

          <tr className={rowClass(detailedFtl.fdpOk)}>
            <td className="py-1 px-2" style={{ color: detailedFtl.fdpOk === false ? undefined : "var(--text-muted)" }}>
              Flight Duty Period{" "}
              <span className="text-[10px] opacity-75">max {detailedFtl.maxFdpStr}</span>
            </td>
            <td className={`py-1 px-2 text-end ${valClass(detailedFtl.fdpOk)}`}>
              {detailedFtl.fdpStr}
            </td>
            <td className="py-1 px-1.5 text-center">
              <StatusCell ok={detailedFtl.fdpOk} warnText="FDP Exceeded" />
            </td>
          </tr>

          <tr className={rowClass(detailedFtl.dailyDutyOk)}>
            <td className="py-1 px-2" style={{ color: detailedFtl.dailyDutyOk === false ? undefined : "var(--text-muted)" }}>
              Duty{" "}
              {detailedFtl.maxDailyDutyHours ? (
                <span className="text-[10px] opacity-75">max {detailedFtl.maxDailyDutyHours}h</span>
              ) : null}
            </td>
            <td className={`py-1 px-2 text-end ${valClass(detailedFtl.dailyDutyOk)}`}>
              {detailedFtl.dutyStr}
            </td>
            <td className="py-1 px-1.5 text-center">
              <StatusCell ok={detailedFtl.dailyDutyOk} warnText="Daily Duty Exceeded" />
            </td>
          </tr>

          <tr className={rowClass(detailedFtl.restAfterOk)}>
            <td className="py-1 px-2" style={{ color: detailedFtl.restAfterOk === false ? undefined : "var(--text-muted)" }}>
              Rest after duty{" "}
              <span className="text-[10px] opacity-75">min {detailedFtl.minRestAfterHours || 12}h</span>
            </td>
            <td className={`py-1 px-2 text-end ${valClass(detailedFtl.restAfterOk)}`}>
              {detailedFtl.restAfterStr}
            </td>
            <td className="py-1 px-1.5 text-center">
              <StatusCell ok={detailedFtl.restAfterOk} warnText="Rest After Below Min" />
            </td>
          </tr>

          <tr>
            <td className="py-1 px-2" style={{ color: "var(--text-muted)" }}>Next EOBT</td>
            <td className="py-1 px-2 text-end font-bold text-sky-600 dark:text-sky-400 text-[10px]">
              {detailedFtl.nextEobtStr}
            </td>
            <td className="py-1 px-1.5"></td>
          </tr>

          <tr>
            <td className="py-1 px-2" style={{ color: "var(--text-muted)" }}>
              Next EOBT (with compensation)
            </td>
            <td className="py-1 px-2 text-end font-bold text-[10px]" style={{ color: detailedFtl.nextEobtCompStr && detailedFtl.nextEobtCompStr !== "—" ? "#d97706" : "var(--text-muted)" }}>
              {detailedFtl.nextEobtCompStr || "—"}
            </td>
            <td className="py-1 px-1.5"></td>
          </tr>

          <tr>
            <td className="py-1 px-2" style={{ color: "var(--text-muted)" }}>Acclimatisation</td>
            <td className="py-1 px-2 text-end font-bold" style={{ color: "var(--text-primary)" }}>
              {detailedFtl.acclimatisation}
            </td>
            <td className="py-1 px-1.5"></td>
          </tr>

          <tr className="font-bold text-[10px]" style={{ backgroundColor: "var(--bg-app)", color: "var(--text-primary)" }}>
            <td colSpan={3} className="py-1 px-2">Cumulative Duty</td>
          </tr>

          {["d7", "d14", "d28"].map((k) => {
            const item = detailedFtl.cumulativeDuty?.[k];
            const labelMap = { d7: "7 days", d14: "14 days", d28: "28 days" };
            if (!item) return null;
            return (
              <tr key={k} className={rowClass(item.ok)}>
                <td className="py-0.5 px-3 text-[10px]" style={{ color: item.ok === false ? undefined : "var(--text-muted)" }}>
                  {labelMap[k]} <span className="text-[9.5px] opacity-75">{item.limit}</span>
                </td>
                <td className={`py-0.5 px-2 text-end text-[10.5px] ${valClass(item.ok)}`}>
                  {item.actual}
                </td>
                <td className="py-0.5 px-1.5 text-center text-[10px]">
                  <StatusCell ok={item.ok} warnText={`${labelMap[k]} Duty Exceeded`} />
                </td>
              </tr>
            );
          })}

          <tr className="font-bold text-[10px]" style={{ backgroundColor: "var(--bg-app)", color: "var(--text-primary)" }}>
            <td colSpan={3} className="py-1 px-2">Cumulative Block Time</td>
          </tr>

          {["d28", "year", "m12"].map((k) => {
            const item = detailedFtl.cumulativeBlock?.[k];
            const labelMap = {
              d28: "28 days",
              year: "calendar year",
              m12: "12 calendar months",
            };
            if (!item) return null;
            return (
              <tr key={k} className={rowClass(item.ok)}>
                <td className="py-0.5 px-3 text-[10px]" style={{ color: item.ok === false ? undefined : "var(--text-muted)" }}>
                  {labelMap[k]} <span className="text-[9.5px] opacity-75">{item.limit}</span>
                </td>
                <td className={`py-0.5 px-2 text-end text-[10.5px] ${valClass(item.ok)}`}>
                  {item.actual}
                </td>
                <td className="py-0.5 px-1.5 text-center text-[10px]">
                  <StatusCell ok={item.ok} warnText={`${labelMap[k]} Block Exceeded`} />
                </td>
              </tr>
            );
          })}

          <tr className="font-bold text-[10px]" style={{ backgroundColor: "var(--bg-app)", color: "var(--text-primary)" }}>
            <td colSpan={3} className="py-1 px-2">Cumulative Days Off</td>
          </tr>

          {detailedFtl.cumulativeDaysOff?.d7 && (
            <tr className={rowClass(detailedFtl.cumulativeDaysOff.d7.ok)}>
              <td
                className="py-0.5 px-3 text-[10px]"
                style={{ color: detailedFtl.cumulativeDaysOff.d7.ok === false ? undefined : "var(--text-muted)" }}
              >
                days in 7 days{" "}
                <span className="text-[9.5px] opacity-75">{detailedFtl.cumulativeDaysOff.d7.limit}</span>
              </td>
              <td className={`py-0.5 px-2 text-end text-[10.5px] ${valClass(detailedFtl.cumulativeDaysOff.d7.ok)}`}>
                {detailedFtl.cumulativeDaysOff.d7.actual}
              </td>
              <td className="py-0.5 px-1.5 text-center text-[10px]">
                <StatusCell ok={detailedFtl.cumulativeDaysOff.d7.ok} warnText="Days Off Below Min" />
              </td>
            </tr>
          )}

          {detailedFtl.recoveryRest && (
            <tr className={rowClass(detailedFtl.recoveryRest.ok)}>
              <td
                className="py-1 px-2"
                style={{ color: detailedFtl.recoveryRest.ok === false ? undefined : "var(--text-muted)" }}
              >
                Recovery Rest{" "}
                <span className="text-[10px] opacity-75">{detailedFtl.recoveryRest.limit}</span>
              </td>
              <td className={`py-1 px-2 text-end ${valClass(detailedFtl.recoveryRest.ok)}`}>
                {detailedFtl.recoveryRest.actual}
              </td>
              <td className="py-1 px-1.5 text-center">
                <StatusCell ok={detailedFtl.recoveryRest.ok} warnText="Recovery Rest Exceeded" />
              </td>
            </tr>
          )}

          {detailedFtl.fdpBreakdown?.hasAdvancedAdjustment && (
            <>
              <tr className="font-bold text-[10px]" style={{ backgroundColor: "var(--bg-app)", color: "var(--text-primary)" }}>
                <td colSpan={3} className="py-1 px-2">
                  FDP Adjustments ({detailedFtl.fdpBreakdown.profile || displayStd})
                </td>
              </tr>
              <tr>
                <td className="py-0.5 px-3 text-[10px]" style={{ color: "var(--text-muted)" }}>
                  Base Max FDP
                </td>
                <td className="py-0.5 px-2 text-end text-[10.5px] font-bold" style={{ color: "var(--text-primary)" }}>
                  {`${Math.floor(detailedFtl.fdpBreakdown.baseMaxFdpMinutes / 60)}h ${String(detailedFtl.fdpBreakdown.baseMaxFdpMinutes % 60).padStart(2, "0")}m`}
                </td>
                <td className="py-0.5 px-1.5"></td>
              </tr>
              {detailedFtl.fdpBreakdown.standbyAdjustmentMinutes !== 0 && (
                <tr className="bg-amber-500/10">
                  <td className="py-0.5 px-3 text-[10px] text-amber-700 dark:text-amber-300">
                    Standby ({detailedFtl.fdpBreakdown.standbyType})
                  </td>
                  <td className="py-0.5 px-2 text-end text-[10.5px] font-bold text-amber-700 dark:text-amber-300">
                    {detailedFtl.fdpBreakdown.standbyAdjustmentMinutes} min
                  </td>
                  <td className="py-0.5 px-1.5"></td>
                </tr>
              )}
              {detailedFtl.fdpBreakdown.splitDutyExtensionMinutes > 0 && (
                <tr className="bg-sky-500/10">
                  <td className="py-0.5 px-3 text-[10px] text-sky-700 dark:text-sky-300">
                    Split Duty Ext.
                  </td>
                  <td className="py-0.5 px-2 text-end text-[10.5px] font-bold text-sky-700 dark:text-sky-300">
                    +{detailedFtl.fdpBreakdown.splitDutyExtensionMinutes} min
                  </td>
                  <td className="py-0.5 px-1.5"></td>
                </tr>
              )}
              {detailedFtl.fdpBreakdown.plannedExtensionMinutes > 0 && (
                <tr className="bg-indigo-500/10">
                  <td className="py-0.5 px-3 text-[10px] text-indigo-700 dark:text-indigo-300">
                    Planned Extension
                  </td>
                  <td className="py-0.5 px-2 text-end text-[10.5px] font-bold text-indigo-700 dark:text-indigo-300">
                    +{detailedFtl.fdpBreakdown.plannedExtensionMinutes} min
                  </td>
                  <td className="py-0.5 px-1.5"></td>
                </tr>
              )}
              {Array.isArray(detailedFtl.fdpBreakdown.warnings) &&
                detailedFtl.fdpBreakdown.warnings.length > 0 && (
                  <tr className="bg-amber-500/10">
                    <td colSpan={3} className="py-1 px-2 text-[9.5px] font-sans text-amber-800 dark:text-amber-300 space-y-0.5">
                      {detailedFtl.fdpBreakdown.warnings.map((w, i) => (
                        <div key={i} className="flex items-start gap-1">
                          <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
                          <span>{w}</span>
                        </div>
                      ))}
                    </td>
                  </tr>
                )}
            </>
          )}
        </tbody>
      </table>
    </div>
  );
}

export function FtlSheetModal({ member, detailedFtl, settings, onClose, portalMode = false }) {
  const lbl = useBiText();
  if (!detailedFtl) return null;

  const companyName = settings?.companyName || "Flight Operations";
  const logoUrl = toDisplayImageUrl(settings?.logo);
  const displayStd =
    portalMode && String(detailedFtl.standard || "").toUpperCase() === "EASA"
      ? "FTL"
      : detailedFtl.standard || (portalMode ? "FTL" : "EASA");

  const handlePrint = () => {
    const sectorRowsHtml = (detailedFtl.sectors || [])
      .map(
        (s) => `
        <tr>
          <td>${s.reportOnHhmm || "—"}</td>
          <td><b>${s.flightNo || ""}</b> · ${s.dep} → ${s.arr} (${s.std || ""} - ${s.sta || ""})</td>
          <td>${s.acft || "—"}</td>
          <td>${s.reportOffHhmm || "—"}</td>
        </tr>`
      )
      .join("");

    const summaryRows = [
      ["Rest before duty (min " + detailedFtl.minRestBeforeHours + "h)", detailedFtl.restBeforeStr, detailedFtl.restBeforeOk],
      ["Total block time", detailedFtl.totalBlockStr, true],
      ["Flight Duty Period (max " + detailedFtl.maxFdpStr + ")", detailedFtl.fdpStr, detailedFtl.fdpOk],
      ["Duty (max " + detailedFtl.maxDailyDutyHours + "h)", detailedFtl.dutyStr, detailedFtl.dailyDutyOk],
      ["Rest after duty (min " + detailedFtl.minRestAfterHours + "h)", detailedFtl.restAfterStr, detailedFtl.restAfterOk],
      ["Next EOBT", detailedFtl.nextEobtStr, true],
      ["Next EOBT (with compensation)", detailedFtl.nextEobtCompStr || "—", true],
      ["Acclimatisation", detailedFtl.acclimatisation, true],
      ["Cumulative Duty — 7 days (" + detailedFtl.cumulativeDuty.d7.limit + ")", detailedFtl.cumulativeDuty.d7.actual, detailedFtl.cumulativeDuty.d7.ok],
      ["Cumulative Duty — 14 days (" + detailedFtl.cumulativeDuty.d14.limit + ")", detailedFtl.cumulativeDuty.d14.actual, detailedFtl.cumulativeDuty.d14.ok],
      ["Cumulative Duty — 28 days (" + detailedFtl.cumulativeDuty.d28.limit + ")", detailedFtl.cumulativeDuty.d28.actual, detailedFtl.cumulativeDuty.d28.ok],
      ["Cumulative Block — 28 days (" + detailedFtl.cumulativeBlock.d28.limit + ")", detailedFtl.cumulativeBlock.d28.actual, detailedFtl.cumulativeBlock.d28.ok],
      ["Cumulative Block — calendar year (" + detailedFtl.cumulativeBlock.year.limit + ")", detailedFtl.cumulativeBlock.year.actual, detailedFtl.cumulativeBlock.year.ok],
      ["Cumulative Block — 12 calendar months (" + detailedFtl.cumulativeBlock.m12.limit + ")", detailedFtl.cumulativeBlock.m12.actual, detailedFtl.cumulativeBlock.m12.ok],
      ["Days off in 7 days (" + detailedFtl.cumulativeDaysOff.d7.limit + ")", detailedFtl.cumulativeDaysOff.d7.actual, detailedFtl.cumulativeDaysOff.d7.ok],
      ["Recovery Rest (" + detailedFtl.recoveryRest.limit + ")", detailedFtl.recoveryRest.actual, detailedFtl.recoveryRest.ok],
    ];

    const summaryHtml = summaryRows
      .map(
        ([label, val, ok]) => `
        <tr style="${ok === false ? "background:#fee2e2;color:#b91c1c;font-weight:700;" : ""}">
          <td>${label}</td>
          <td style="text-align:right;font-family:monospace;">${val}</td>
          <td style="text-align:center;">${ok === false ? "EXCEEDED" : "OK"}</td>
        </tr>`
      )
      .join("");

    printHTMLContent(`
      <!doctype html>
      <html>
      <head>
        <meta charset="utf-8" />
        <title>FTL Sheet - ${member?.fullName || ""}</title>
        <style>
          body { font-family: Arial, sans-serif; color: #0f172a; padding: 20px; font-size: 12px; }
          .hdr { display:flex; justify-content:space-between; align-items:center; border-bottom:2px solid #0f172a; padding-bottom:10px; margin-bottom:14px; }
          table { width:100%; border-collapse:collapse; margin-bottom:14px; }
          th, td { border:1px solid #cbd5e1; padding:6px 8px; text-align:left; }
          th { background:#f1f5f9; font-size:11px; }
        </style>
      </head>
      <body>
        <div class="hdr">
          <div>
            <h2 style="margin:0;">FTL CALCULATION SHEET${portalMode ? "" : ` (${displayStd})`}</h2>
            <div><b>${companyName}</b> · Date: ${detailedFtl.targetDate}</div>
          </div>
          <div style="text-align:right;">
            <div><b>${member?.fullName || "Crew Member"}</b></div>
            <div>#${member?.empNo || "—"} · ${member?.role || ""}</div>
          </div>
        </div>
        ${
          sectorRowsHtml
            ? `<table><thead><tr><th>Report On</th><th>Sector</th><th>A/C</th><th>Report Off</th></tr></thead><tbody>${sectorRowsHtml}</tbody></table>`
            : ""
        }
        <table>
          <thead><tr><th>Limit</th><th style="text-align:right;">Actual</th><th style="text-align:center;">Status</th></tr></thead>
          <tbody>${summaryHtml}</tbody>
        </table>
      </body>
      </html>
    `);
  };

  return (
    <div
      className="fixed inset-0 z-[220] bg-black/70 backdrop-blur-xs flex items-center justify-center p-3"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-xl border shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        style={{
          backgroundColor: "var(--bg-card)",
          borderColor: "var(--border-default)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="px-4 py-2.5 border-b flex items-center justify-between gap-2"
          style={{ borderColor: "var(--border-default)", backgroundColor: "var(--bg-app)" }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="w-4 h-4 text-sky-600 shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-extrabold truncate" style={{ color: "var(--text-primary)" }}>
                FTL Sheet — {member?.fullName || "Crew"} ({detailedFtl.targetDate})
              </div>
              <div className="text-[10px] font-mono" style={{ color: "var(--text-muted)" }}>
                {companyName}{portalMode ? "" : ` · Standard: ${displayStd}`} · #{member?.empNo || "—"}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handlePrint}
              className="h-7 px-3 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{lbl("طباعة FTL Sheet", "Print")}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-7 h-7 rounded-lg border flex items-center justify-center cursor-pointer"
              style={{ borderColor: "var(--border-default)", color: "var(--text-muted)" }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-3 overflow-y-auto space-y-3">
          {logoUrl && (
            <div className="flex items-center justify-between border-b pb-2" style={{ borderColor: "var(--border-default)" }}>
              <img src={logoUrl} alt={companyName} className="h-8 object-contain" />
              <div className="text-end text-[11px] font-mono" style={{ color: "var(--text-muted)" }}>
                <div>{member?.fullName} (#{member?.empNo || "—"})</div>
                <div>{detailedFtl.targetDate}{portalMode ? "" : ` · ${displayStd}`}</div>
              </div>
            </div>
          )}

          {detailedFtl.sectors?.length > 0 && (
            <div className="rounded-lg border overflow-hidden" style={{ borderColor: "var(--border-default)" }}>
              <table className="w-full text-[11px] font-mono">
                <thead style={{ backgroundColor: "var(--bg-app)", color: "var(--text-muted)" }}>
                  <tr>
                    <th className="py-1 px-2 text-start">Report On</th>
                    <th className="py-1 px-2 text-start">Sector</th>
                    <th className="py-1 px-2 text-center">A/C</th>
                    <th className="py-1 px-2 text-end">Report Off</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: "var(--border-default)" }}>
                  {detailedFtl.sectors.map((sec, idx) => (
                    <tr key={sec.id || idx}>
                      <td className="py-1 px-2">{sec.reportOnHhmm}</td>
                      <td className="py-1 px-2 font-bold">
                        {sec.flightNo} · {sec.dep} → {sec.arr} ({sec.std} - {sec.sta})
                      </td>
                      <td className="py-1 px-2 text-center">{sec.acft}</td>
                      <td className="py-1 px-2 text-end">{sec.reportOffHhmm}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <FtlSummaryTable detailedFtl={detailedFtl} portalMode={portalMode} />

          <div className="flex items-center justify-between text-[11px]" style={{ color: "var(--text-muted)" }}>
            <span className="flex items-center gap-1">
              {detailedFtl.hasAnyViolation ? (
                <>
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                  <span className="text-rose-600 font-bold">
                    {lbl("توجد تجاوزات مسجلة في الحدود", "Limit Exceeded")}
                  </span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-emerald-600 font-bold">
                    {lbl("ضمن الحدود النظامية", "Legal / Within Limits")}
                  </span>
                </>
              )}
            </span>
            <span className="font-mono">{portalMode ? "FTL Compliance Sheet" : `${displayStd} Compliance Sheet`}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
