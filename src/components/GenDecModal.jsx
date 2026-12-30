/* ═══════════════════════════════════════════════════════════
 * GEN DEC MODAL — Direct Form View + Stamp / Print / PDF Download
 * Displays the live filled General Declaration (ICAO Annex 9) form directly,
 * with toggle for With Stamp / Without Stamp, Sector switcher, Print, and PDF Download.
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useEffect, useMemo } from "react";
import {
  X,
  Printer,
  Stamp,
  FileX,
  Lock,
  Download,
  Loader2,
  FileText,
  RefreshCw,
} from "lucide-react";
import {
  buildFilledGenDecHTML,
  extractSectors,
  printGenDec,
  downloadGenDec,
} from "../utils/gendecHTML";
import { useAuth } from "../contexts/AuthContext";
import { useBiText } from "../contexts";
import { can as checkPerm } from "../config/permissions";

export function GenDecModal({ flight, crew, settings, user: propUser = null, onClose }) {
  const { user: authUser } = useAuth() || {};
  const currentUser = propUser || authUser;

  const canPrintStamp = checkPerm(currentUser, "schedule.gendec_stamp");
  const canPrintNoStamp = checkPerm(currentUser, "schedule.gendec_no_stamp");
  const canAnyPrint = canPrintStamp || canPrintNoStamp;
  const lbl = useBiText();

  const [showStamp, setShowStamp] = useState(() => (canPrintStamp ? true : false));
  const [sectorIdx, setSectorIdx] = useState(0);
  const [previewHtml, setPreviewHtml] = useState("");
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [previewError, setPreviewError] = useState("");
  const [busyAction, setBusyAction] = useState(""); // "" | "print" | "download"

  useEffect(() => {
    if (showStamp && !canPrintStamp && canPrintNoStamp) {
      setShowStamp(false);
    } else if (!showStamp && !canPrintNoStamp && canPrintStamp) {
      setShowStamp(true);
    }
  }, [canPrintStamp, canPrintNoStamp, showStamp]);

  useEffect(() => {
    setSectorIdx(0);
  }, [flight?.id]);

  const sectors = useMemo(() => (flight ? extractSectors(flight) : []), [flight]);
  const activeSector = sectors[sectorIdx] || sectors[0] || null;
  const effectiveShowStamp = Boolean(showStamp && canPrintStamp);

  const loadPreview = async () => {
    if (!flight) return;
    setLoadingPreview(true);
    setPreviewError("");
    try {
      const html = await buildFilledGenDecHTML(flight, crew, settings, {
        showStamp: effectiveShowStamp,
        sector: activeSector,
      });
      setPreviewHtml(html);
    } catch (err) {
      setPreviewError(err?.message || lbl("تعذر تحميل نموذج التصريح العام", "Failed to load GenDec form"));
    } finally {
      setLoadingPreview(false);
    }
  };

  useEffect(() => {
    loadPreview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flight, crew, settings, effectiveShowStamp, sectorIdx]);

  if (!flight) return null;

  const handlePrint = async () => {
    if (!canAnyPrint) return;
    if (effectiveShowStamp && !canPrintStamp) return;
    if (!effectiveShowStamp && !canPrintNoStamp) return;
    setBusyAction("print");
    try {
      await printGenDec(flight, crew, settings, {
        showStamp: effectiveShowStamp,
        sector: activeSector,
      });
    } finally {
      setBusyAction("");
    }
  };

  const handleDownload = async () => {
    if (!canAnyPrint) return;
    if (effectiveShowStamp && !canPrintStamp) return;
    if (!effectiveShowStamp && !canPrintNoStamp) return;
    setBusyAction("download");
    try {
      await downloadGenDec(flight, crew, settings, {
        showStamp: effectiveShowStamp,
        sector: activeSector,
      });
    } finally {
      setBusyAction("");
    }
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-2 md:p-4 backdrop-blur-xs"
      style={{ backgroundColor: "rgba(0,0,0,0.72)" }}
      onClick={onClose}
    >
      <div
        className="rounded-2xl w-[96vw] max-w-[1440px] h-[94vh] flex flex-col overflow-hidden shadow-2xl border"
        style={{
          backgroundColor: "var(--bg-card)",
          borderColor: "var(--border-default)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* ═══ HEADER + CONTROLS ═══ */}
        <div
          className="px-4 py-3 border-b flex flex-wrap items-center justify-between gap-3 shrink-0"
          style={{ borderColor: "var(--border-default)" }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0"
              style={{ background: "var(--brand-gradient)" }}
            >
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                className="text-sm md:text-base font-bold truncate"
                style={{ color: "var(--text-primary)" }}
              >
                {lbl("التصريح العام (General Declaration)", "General Declaration (GD)")}
              </h2>
              <div
                className="text-xs font-mono tabular-nums truncate"
                style={{ color: "var(--text-muted)" }}
              >
                {activeSector?.flightNo || flight.flightNo || "—"} ·{" "}
                {activeSector?.dep || flight.dep || "—"} →{" "}
                {activeSector?.arr || flight.arr || "—"} ·{" "}
                {activeSector?.acft || flight.acft || "—"} ·{" "}
                {activeSector?.date || (flight.std ? String(flight.std).slice(0, 10) : "—")}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Sector Tabs (if flight has multiple sectors) */}
            {sectors.length > 1 && (
              <div
                className="inline-flex rounded-xl border overflow-hidden"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: "var(--border-default)",
                }}
              >
                {sectors.map((sec, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setSectorIdx(idx)}
                    className={`px-2.5 py-1.5 text-xs font-mono font-bold transition cursor-pointer ${
                      idx === sectorIdx
                        ? "bg-sky-600 text-white"
                        : "hover:opacity-80"
                    }`}
                    style={
                      idx === sectorIdx
                        ? undefined
                        : { color: "var(--text-primary)" }
                    }
                  >
                    S{idx + 1}: {sec.dep}→{sec.arr}
                  </button>
                ))}
              </div>
            )}

            {/* Stamp / No-Stamp Toggle */}
            <div
              className="inline-flex rounded-xl border overflow-hidden"
              style={{
                backgroundColor: "var(--bg-app)",
                borderColor: "var(--border-default)",
              }}
            >
              <button
                type="button"
                disabled={!canPrintStamp}
                onClick={() => canPrintStamp && setShowStamp(true)}
                className={`px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                  effectiveShowStamp
                    ? "bg-emerald-600 text-white"
                    : canPrintStamp
                    ? "hover:opacity-80"
                    : "opacity-45 cursor-not-allowed"
                }`}
                style={
                  effectiveShowStamp
                    ? undefined
                    : { color: "var(--text-primary)" }
                }
                title={
                  !canPrintStamp
                    ? lbl("يتطلب صلاحية الطباعة بالختم الرسمي", "Requires stamp permission")
                    : ""
                }
              >
                <Stamp className="w-3.5 h-3.5" />
                <span>{lbl("بالختم", "With Stamp")}</span>
                {!canPrintStamp && <Lock className="w-3 h-3" />}
              </button>
              <button
                type="button"
                disabled={!canPrintNoStamp}
                onClick={() => canPrintNoStamp && setShowStamp(false)}
                className={`px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 border-s transition cursor-pointer whitespace-nowrap ${
                  !effectiveShowStamp && canPrintNoStamp
                    ? "bg-slate-700 text-white"
                    : canPrintNoStamp
                    ? "hover:opacity-80"
                    : "opacity-45 cursor-not-allowed"
                }`}
                style={{
                  borderColor: "var(--border-default)",
                  ...(!effectiveShowStamp && canPrintNoStamp
                    ? {}
                    : { color: "var(--text-primary)" }),
                }}
                title={
                  !canPrintNoStamp
                    ? lbl("يتطلب صلاحية الطباعة بدون ختم", "Requires no-stamp permission")
                    : ""
                }
              >
                <FileX className="w-3.5 h-3.5" />
                <span>{lbl("بدون ختم", "No Stamp")}</span>
                {!canPrintNoStamp && <Lock className="w-3 h-3" />}
              </button>
            </div>

            {/* Download PDF */}
            <button
              type="button"
              onClick={handleDownload}
              disabled={!canAnyPrint || busyAction === "download"}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-xs transition cursor-pointer"
            >
              {busyAction === "download" ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span>{lbl("تحميل PDF", "Download PDF")}</span>
              {!canAnyPrint && <Lock className="w-3.5 h-3.5" />}
            </button>

            {/* Print */}
            <button
              type="button"
              onClick={handlePrint}
              disabled={!canAnyPrint || busyAction === "print"}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-xs transition cursor-pointer"
            >
              {busyAction === "print" ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Printer className="w-4 h-4" />
              )}
              <span>{lbl("طباعة", "Print")}</span>
              {!canAnyPrint && <Lock className="w-3.5 h-3.5" />}
            </button>

            {/* Close */}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl border transition hover:opacity-80 cursor-pointer"
              style={{
                borderColor: "var(--border-default)",
                color: "var(--text-muted)",
              }}
              title={lbl("إغلاق", "Close")}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* ═══ DIRECT FILLED GENDEC FORM VIEW ═══ */}
        <div
          className="flex-1 overflow-hidden p-2 md:p-3 flex flex-col min-h-0"
          style={{ backgroundColor: "var(--bg-app)" }}
        >
          {loadingPreview && !previewHtml ? (
            <div className="h-full flex flex-col items-center justify-center gap-2">
              <Loader2 className="w-8 h-8 animate-spin text-sky-500" />
              <span className="text-xs" style={{ color: "var(--text-muted)" }}>
                {lbl("جاري تجهيز نموذج التصريح العام...", "Loading General Declaration...")}
              </span>
            </div>
          ) : previewError ? (
            <div className="h-full flex flex-col items-center justify-center gap-3 p-6 text-center">
              <div className="text-sm font-bold text-rose-500">{previewError}</div>
              <button
                type="button"
                onClick={loadPreview}
                className="px-4 py-2 rounded-lg bg-sky-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                {lbl("إعادة المحاولة", "Retry")}
              </button>
            </div>
          ) : (
            <iframe
              title="General Declaration Live Form"
              srcDoc={previewHtml}
              className="w-full h-full rounded-xl border bg-white shadow-sm"
              style={{ borderColor: "var(--border-default)" }}
            />
          )}
        </div>
      </div>
    </div>
  );
}

export default GenDecModal;
