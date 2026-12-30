/* ═══════════════════════════════════════════════════════════
 * GEN DEC MULTI MODAL — Live Filled Form Viewer (Pagination)
 * Displays the real filled GD form directly per flight/sector,
 * with Stamp / No-Stamp toggle, Print, Current PDF, and All PDF Download.
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useEffect, useMemo } from "react";
import {
  X,
  Printer,
  Stamp,
  FileX,
  Lock,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  FileText,
} from "lucide-react";
import { showToast } from "../utils/dialog";
import {
  buildFilledGenDecHTML,
  extractSectors,
  printGenDec,
  downloadGenDec,
  downloadMultiGenDec,
} from "../utils/gendecHTML";
import { useAuth } from "../contexts/AuthContext";
import { useBiText } from "../contexts";
import { can as checkPerm } from "../config/permissions";

export function GenDecMultiModal({
  flights,
  crew,
  settings,
  user: propUser = null,
  onClose,
}) {
  const { user: authUser } = useAuth() || {};
  const currentUser = propUser || authUser;

  const canPrintStamp = checkPerm(currentUser, "schedule.gendec_stamp");
  const canPrintNoStamp = checkPerm(currentUser, "schedule.gendec_no_stamp");
  const canAnyPrint = canPrintStamp || canPrintNoStamp;

  const [busyAction, setBusyAction] = useState("");
  const [showStamp, setShowStamp] = useState(() => (canPrintStamp ? true : false));
  const [page, setPage] = useState(0);
  const [sectorIdx, setSectorIdx] = useState(0);
  const [previewHtml, setPreviewHtml] = useState("");
  const [loadingPreview, setLoadingPreview] = useState(false);

  useEffect(() => {
    if (showStamp && !canPrintStamp && canPrintNoStamp) {
      setShowStamp(false);
    } else if (!showStamp && !canPrintNoStamp && canPrintStamp) {
      setShowStamp(true);
    }
  }, [canPrintStamp, canPrintNoStamp, showStamp]);

  useEffect(() => {
    setSectorIdx(0);
  }, [page]);

  const lbl = useBiText();
  const totalPages = flights?.length || 0;
  const flight = flights?.[page] || null;
  const sectors = useMemo(() => (flight ? extractSectors(flight) : []), [flight]);
  const activeSector = sectors[sectorIdx] || sectors[0] || null;
  const effectiveShowStamp = Boolean(showStamp && canPrintStamp);

  useEffect(() => {
    if (!flight) return;
    let cancelled = false;
    setLoadingPreview(true);
    buildFilledGenDecHTML(flight, crew, settings, {
      showStamp: effectiveShowStamp,
      sector: activeSector,
    })
      .then((html) => {
        if (!cancelled) setPreviewHtml(html);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingPreview(false);
      });
    return () => {
      cancelled = true;
    };
  }, [flight, crew, settings, effectiveShowStamp, sectorIdx]);

  if (!flights || flights.length === 0 || !flight) return null;

  const handlePrintCurrent = async () => {
    if (!canAnyPrint) return;
    setBusyAction("print");
    try {
      await printGenDec(flight, crew, settings, {
        showStamp: effectiveShowStamp,
        sector: activeSector,
      });
    } catch (e) {
      showToast(e?.message || "Print failed", "error");
    } finally {
      setBusyAction("");
    }
  };

  const handleDownloadCurrent = async () => {
    if (!canAnyPrint) return;
    setBusyAction("download_one");
    try {
      await downloadGenDec(flight, crew, settings, {
        showStamp: effectiveShowStamp,
        sector: activeSector,
      });
    } catch (e) {
      showToast(e?.message || "Download failed", "error");
    } finally {
      setBusyAction("");
    }
  };

  const handleDownloadAll = async () => {
    if (!canAnyPrint) return;
    setBusyAction("download_all");
    try {
      await downloadMultiGenDec(flights, crew, settings, {
        showStamp: effectiveShowStamp,
      });
    } catch (e) {
      showToast(e?.message || "Download failed", "error");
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
        {/* ═══ HEADER ═══ */}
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
              <h2 className="text-sm md:text-base font-bold truncate" style={{ color: "var(--text-primary)" }}>
                {lbl("التصريح العام", "General Declaration")} ({page + 1}/{totalPages})
              </h2>
              <div className="text-xs font-mono tabular-nums truncate" style={{ color: "var(--text-muted)" }}>
                {activeSector?.flightNo || flight.flightNo || "—"} ·{" "}
                {activeSector?.dep || flight.dep || "—"} → {activeSector?.arr || flight.arr || "—"} ·{" "}
                {activeSector?.acft || flight.acft || "—"}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Stamp / No-Stamp Toggle */}
            <div
              className="inline-flex rounded-xl border overflow-hidden"
              style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
            >
              <button
                type="button"
                disabled={!canPrintStamp}
                onClick={() => canPrintStamp && setShowStamp(true)}
                className={`px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                  effectiveShowStamp
                    ? "bg-emerald-600 text-white"
                    : canPrintStamp
                    ? "hover:opacity-80"
                    : "opacity-45 cursor-not-allowed"
                }`}
                style={effectiveShowStamp ? undefined : { color: "var(--text-primary)" }}
              >
                <Stamp className="w-3.5 h-3.5" />
                <span>{lbl("بالختم", "With Stamp")}</span>
                {!canPrintStamp && <Lock className="w-3 h-3" />}
              </button>
              <button
                type="button"
                disabled={!canPrintNoStamp}
                onClick={() => canPrintNoStamp && setShowStamp(false)}
                className={`px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 border-s transition cursor-pointer ${
                  !effectiveShowStamp && canPrintNoStamp
                    ? "bg-slate-700 text-white"
                    : canPrintNoStamp
                    ? "hover:opacity-80"
                    : "opacity-45 cursor-not-allowed"
                }`}
                style={{
                  borderColor: "var(--border-default)",
                  ...(!effectiveShowStamp && canPrintNoStamp ? {} : { color: "var(--text-primary)" }),
                }}
              >
                <FileX className="w-3.5 h-3.5" />
                <span>{lbl("بدون ختم", "No Stamp")}</span>
                {!canPrintNoStamp && <Lock className="w-3 h-3" />}
              </button>
            </div>

            <button
              type="button"
              onClick={handlePrintCurrent}
              disabled={!canAnyPrint || Boolean(busyAction)}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              {busyAction === "print" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Printer className="w-3.5 h-3.5" />}
              <span>{lbl("طباعة الحالية", "Print Current")}</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadCurrent}
              disabled={!canAnyPrint || Boolean(busyAction)}
              className="px-3.5 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: "var(--bg-app)",
                borderColor: "var(--border-default)",
                color: "var(--text-primary)",
              }}
            >
              {busyAction === "download_one" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5 text-sky-500" />}
              <span>{lbl("تحميل الحالية PDF", "Download Current")}</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadAll}
              disabled={!canAnyPrint || Boolean(busyAction)}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              {busyAction === "download_all" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              <span>{lbl(`تحميل الكل (${totalPages}) PDF`, `Download All (${totalPages})`)}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl border transition hover:opacity-80 cursor-pointer"
              style={{ borderColor: "var(--border-default)", color: "var(--text-muted)" }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* ═══ FLIGHT & SECTOR NAVIGATION BAR ═══ */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 border-b shrink-0"
          style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
        >
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              disabled={page === 0}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold border disabled:opacity-40 cursor-pointer"
              style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
            >
              <ChevronLeft className="w-4 h-4" />
              {lbl("السابق", "Prev")}
            </button>
            <span className="text-xs font-mono font-bold tabular-nums" style={{ color: "var(--text-primary)" }}>
              {lbl("رحلة", "Flight")} {page + 1} / {totalPages}
            </span>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              disabled={page === totalPages - 1}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold border disabled:opacity-40 cursor-pointer"
              style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
            >
              {lbl("التالي", "Next")}
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {sectors.length > 1 && (
            <div className="flex items-center gap-1 flex-wrap">
              {sectors.map((sec, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setSectorIdx(idx)}
                  className={`px-2 py-1 rounded-lg text-xs font-mono font-bold border transition cursor-pointer ${
                    idx === sectorIdx ? "bg-sky-600 text-white border-sky-600" : "hover:opacity-80"
                  }`}
                  style={
                    idx === sectorIdx
                      ? undefined
                      : { backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)", color: "var(--text-primary)" }
                  }
                >
                  S{idx + 1}: {sec.dep}→{sec.arr}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* ═══ DIRECT FILLED GENDEC PREVIEW ═══ */}
        <div
          className="flex-1 overflow-hidden p-2 md:p-3 flex flex-col min-h-0"
          style={{ backgroundColor: "var(--bg-app)" }}
        >
          {loadingPreview && !previewHtml ? (
            <div className="h-full flex flex-col items-center justify-center gap-2">
              <Loader2 className="w-8 h-8 animate-spin text-sky-500" />
              <span className="text-xs" style={{ color: "var(--text-muted)" }}>
                {lbl("جاري تجهيز التصريح العام...", "Loading General Declaration...")}
              </span>
            </div>
          ) : (
            <iframe
              title="Multi Flight General Declaration Live Form"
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

export default GenDecMultiModal;
