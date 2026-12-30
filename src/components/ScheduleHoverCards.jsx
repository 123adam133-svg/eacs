/* ═══════════════════════════════════════════════════════════
 * SCHEDULE HOVER CARDS
 * Compact, portal-rendered hover cards for:
 * - FlightHoverCard: Quick flight details on hovering Flight No
 * - AircraftHoverCard: Aircraft specs & live status on hovering Reg
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useRef, useMemo, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import {
  Plane,
  Calendar,
  Clock,
  ArrowRight,
  Users,
  MapPin,
  FileText,
  Briefcase,
  CheckCircle2,
  AlertTriangle,
  Gauge,
  Hash,
  Wrench,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { useBiText } from "../contexts";
import { readSheetCache } from "../api";
import {
  getFlightStatus,
  getFlightType,
  getAircraftStatus,
} from "../config/constants";
import { useFlightTypes, useFlightStatuses } from "../utils/flightSettings";
import { findAirportDetails } from "../utils/airportDatabase";
import { mergeDocsLists, normalizeReg } from "../utils/fleetCamoSync";
import { fmtTime, fmtDateParts, safeArray } from "../utils/helpers";

/* ── Shared portal hover hook ── */
function useHoverPopover(estHeight = 200, width = 276) {
  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0, placement: "bottom" });
  const triggerRef = useRef(null);
  const cardRef = useRef(null);
  const openTimerRef = useRef(null);
  const closeTimerRef = useRef(null);

  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;

    const placement =
      spaceBelow < estHeight + 14 && spaceAbove > spaceBelow ? "top" : "bottom";
    const top = placement === "top" ? rect.top - 6 : rect.bottom + 6;

    let left = rect.left + rect.width / 2 - width / 2;
    left = Math.max(10, Math.min(window.innerWidth - width - 10, left));
    setCoords({ top, left, placement });
  }, [estHeight, width]);

  const handleEnter = useCallback(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (openTimerRef.current) clearTimeout(openTimerRef.current);
    openTimerRef.current = setTimeout(() => {
      updatePosition();
      setIsOpen(true);
    }, 110);
  }, [updatePosition]);

  const handleLeave = useCallback(() => {
    if (openTimerRef.current) {
      clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => setIsOpen(false), 120);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const onScrollOrResize = () => updatePosition();
    window.addEventListener("scroll", onScrollOrResize, true);
    window.addEventListener("resize", onScrollOrResize);
    return () => {
      window.removeEventListener("scroll", onScrollOrResize, true);
      window.removeEventListener("resize", onScrollOrResize);
    };
  }, [isOpen, updatePosition]);

  useEffect(() => {
    return () => {
      if (openTimerRef.current) clearTimeout(openTimerRef.current);
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  return { isOpen, coords, triggerRef, cardRef, handleEnter, handleLeave };
}

function calcBlockDuration(std, sta) {
  const s = Date.parse(std);
  const e = Date.parse(sta);
  if (isNaN(s) || isNaN(e) || e <= s) return "";
  const mins = Math.round((e - s) / 60000);
  if (mins <= 0 || mins > 24 * 60) return "";
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}:${String(m).padStart(2, "0")}`;
}

function getDocExpiryInfo(dateStr) {
  if (!dateStr) return null;
  const clean = String(dateStr).trim().slice(0, 10);
  const d = new Date(clean + "T00:00:00");
  if (isNaN(d.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.round((d.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (days < 0) return { level: "expired", days, date: clean };
  if (days <= 30) return { level: "soon", days, date: clean };
  return { level: "valid", days, date: clean };
}

/* ═══════════════════════════════════════════════════════════
 * FLIGHT HOVER CARD
 * ═══════════════════════════════════════════════════════════ */
export function FlightHoverCard({
  row,
  flight,
  timeMode = "utc",
  sectorCount = 1,
  children,
  className = "",
}) {
  const lbl = useBiText();
  const flightTypes = useFlightTypes();
  const flightStatuses = useFlightStatuses();
  const WIDTH = 292;
  const { isOpen, coords, triggerRef, cardRef, handleEnter, handleLeave } =
    useHoverPopover(200, WIDTH);

  const src = row || flight || {};
  const parent = flight || row?.flight || {};

  const statusObj = useMemo(() => {
    const k = String(src.status || parent.status || "SCHEDULED").toUpperCase().trim();
    return flightStatuses.find((s) => String(s.key).toUpperCase() === k) || getFlightStatus(k);
  }, [src.status, parent.status, flightStatuses]);

  const rawType = String(src.flightType || parent.flightType || "").trim();
  const typeObj = useMemo(() => {
    if (!rawType) return null;
    const k = rawType.toUpperCase();
    return flightTypes.find((t) => String(t.key).toUpperCase() === k) || getFlightType(rawType);
  }, [rawType, flightTypes]);

  const depCode = String(src.dep || parent.dep || "").toUpperCase();
  const arrCode = String(src.arr || parent.arr || "").toUpperCase();
  const depInfo = useMemo(() => (depCode ? findAirportDetails(depCode) : null), [depCode]);
  const arrInfo = useMemo(() => (arrCode ? findAirportDetails(arrCode) : null), [arrCode]);

  const stdVal = src.std || parent.std || "";
  const staVal = src.sta || parent.sta || "";
  const { day, date } = fmtDateParts(stdVal, timeMode);
  const blockStr = calcBlockDuration(stdVal, staVal);

  const nature = src.flightNature || parent.flightNature || "PAX";
  const paxVal =
    nature === "FERRY"
      ? lbl("فارغة", "FERRY")
      : src.pax !== undefined && src.pax !== null && src.pax !== ""
      ? `${src.pax} PAX`
      : "—";

  const flightNo = src.flightNo || parent.flightNo || "—";
  const acftReg = src.acft || parent.acft || "";
  const altn = String(src.altn || parent.altn || "").toUpperCase();
  const notes = String(src.notes || parent.notes || "").trim();

  return (
    <span
      ref={triggerRef}
      onMouseEnter={handleEnter}
      onMouseLeave={handleLeave}
      className={`inline-flex items-center ${className}`}
    >
      {children}
      {isOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={cardRef}
            onMouseEnter={handleEnter}
            onMouseLeave={handleLeave}
            className="fixed z-[9999] rounded-2xl border shadow-xl overflow-hidden pointer-events-auto text-start backdrop-blur-md transition-opacity"
            style={{
              width: WIDTH,
              top: coords.top,
              left: coords.left,
              transform: coords.placement === "top" ? "translateY(-100%)" : undefined,
              backgroundColor: "var(--bg-card)",
              borderColor: "var(--border-default)",
              color: "var(--text-primary)",
            }}
          >
            {/* Header: Flight No + Status */}
            <div className="px-3.5 pt-3 pb-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <Plane className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                <span className="font-mono font-bold text-sm tracking-tight truncate">
                  {flightNo}
                </span>
              </div>
              <span
                className="text-[10.5px] font-semibold shrink-0"
                style={{ color: statusObj.dot || "var(--text-muted)" }}
              >
                {lbl(statusObj.ar, statusObj.en)}
              </span>
            </div>

            {/* Body */}
            <div className="px-3.5 pb-3.5 space-y-3 text-[11px]">
              {/* Clean Route Flow */}
              <div
                className="pt-2.5 border-t flex items-center justify-between gap-3"
                style={{ borderColor: "var(--border-default)" }}
              >
                <div className="min-w-0">
                  <div className="font-mono font-bold text-sm leading-tight">{depCode || "—"}</div>
                  {depInfo?.city && (
                    <div className="text-[10px] truncate max-w-[92px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                      {depInfo.city}
                    </div>
                  )}
                </div>
                <div className="flex-1 flex flex-col items-center gap-0.5 min-w-[48px]">
                  <div className="w-full flex items-center gap-1">
                    <span className="flex-1 h-px bg-slate-300/80 dark:bg-slate-600/80" />
                    <ArrowRight className="w-3 h-3 text-sky-500 shrink-0" />
                    <span className="flex-1 h-px bg-slate-300/80 dark:bg-slate-600/80" />
                  </div>
                  {blockStr && (
                    <span className="text-[9.5px] font-mono tabular-nums" style={{ color: "var(--text-muted)" }}>
                      {blockStr}h
                    </span>
                  )}
                </div>
                <div className="min-w-0 text-end">
                  <div className="font-mono font-bold text-sm leading-tight">{arrCode || "—"}</div>
                  {arrInfo?.city && (
                    <div className="text-[10px] truncate max-w-[92px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                      {arrInfo.city}
                    </div>
                  )}
                </div>
              </div>

              {/* Date / Times Grid */}
              <div className="grid grid-cols-3 gap-2 font-mono tabular-nums text-[11px]">
                <div>
                  <div className="text-[9.5px] flex items-center gap-1" style={{ color: "var(--text-muted)" }}>
                    <Calendar className="w-2.5 h-2.5" />
                    <span>{lbl("التاريخ", "Date")}</span>
                  </div>
                  <div className="font-semibold mt-0.5 truncate">
                    {date || "—"} {day ? `· ${day}` : ""}
                  </div>
                </div>
                <div className="text-center">
                  <div className="text-[9.5px] flex items-center justify-center gap-1" style={{ color: "var(--text-muted)" }}>
                    <Clock className="w-2.5 h-2.5" />
                    <span>STD</span>
                  </div>
                  <div className="font-bold mt-0.5">{fmtTime(stdVal, timeMode) || "—"}</div>
                </div>
                <div className="text-end">
                  <div className="text-[9.5px] flex items-center justify-end gap-1" style={{ color: "var(--text-muted)" }}>
                    <Clock className="w-2.5 h-2.5" />
                    <span>STA</span>
                  </div>
                  <div className="font-bold mt-0.5">{fmtTime(staVal, timeMode) || "—"}</div>
                </div>
              </div>

              {/* Quiet Unboxed Flight Info Metadata */}
              <div
                className="pt-2.5 border-t flex flex-wrap items-center gap-x-2 gap-y-1 text-[10.5px]"
                style={{ borderColor: "var(--border-default)", color: "var(--text-muted)" }}
              >
                {acftReg && (
                  <span className="font-mono font-semibold" style={{ color: "var(--text-primary)" }}>
                    {acftReg}
                  </span>
                )}
                {typeObj && (
                  <>
                    {acftReg && <span aria-hidden="true">·</span>}
                    <span style={{ color: "var(--text-primary)" }}>
                      {lbl(typeObj.ar, typeObj.key)}
                    </span>
                  </>
                )}
                {(acftReg || typeObj) && <span aria-hidden="true">·</span>}
                <span className="font-mono font-semibold" style={{ color: "var(--text-primary)" }}>
                  {paxVal}
                </span>
                {altn && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">
                      ALTN <b style={{ color: "var(--text-primary)" }}>{altn}</b>
                    </span>
                  </>
                )}
                {sectorCount > 1 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      {sectorCount} {lbl("قطاعات", "sectors")}
                    </span>
                  </>
                )}
              </div>

              {notes && (
                <div
                  className="pt-2 border-t flex items-start gap-1.5 text-[10.5px]"
                  style={{ borderColor: "var(--border-default)", color: "var(--text-muted)" }}
                >
                  <FileText className="w-3 h-3 shrink-0 mt-0.5" />
                  <span className="line-clamp-2 leading-snug">{notes}</span>
                </div>
              )}
            </div>
          </div>,
          document.body
        )}
    </span>
  );
}

/* ═══════════════════════════════════════════════════════════
 * AIRCRAFT HOVER CARD
 * ═══════════════════════════════════════════════════════════ */
export function AircraftHoverCard({
  reg,
  fleet = [],
  camoList = [],
  melList = [],
  children,
  className = "",
}) {
  const lbl = useBiText();
  const WIDTH = 296;
  const { isOpen, coords, triggerRef, cardRef, handleEnter, handleLeave } =
    useHoverPopover(260, WIDTH);

  const cleanReg = normalizeReg(reg);

  const aircraft = useMemo(() => {
    if (!cleanReg) return null;
    return (fleet || []).find((a) => normalizeReg(a?.reg) === cleanReg) || null;
  }, [fleet, cleanReg]);

  const camoItem = useMemo(() => {
    if (!cleanReg) return null;
    return (camoList || []).find((c) => normalizeReg(c?.reg) === cleanReg) || null;
  }, [camoList, cleanReg]);

  const record = aircraft || camoItem;

  const statusObj = useMemo(
    () => (record ? getAircraftStatus(camoItem?.status || aircraft?.status || "AIRWORTHY") : null),
    [record, camoItem?.status, aircraft?.status]
  );

  // Active MEL items (prefer live prop, fallback to cached MEL list)
  const activeMels = useMemo(() => {
    if (!cleanReg) return [];
    const source =
      Array.isArray(melList) && melList.length > 0
        ? melList
        : readSheetCache("MEL", []);
    return safeArray(source)
      .filter((m) => {
        if (!m || normalizeReg(m.reg) !== cleanReg) return false;
        const st = String(m.status || "OPEN").trim().toUpperCase();
        return st !== "CLOSED";
      })
      .sort((a, b) => {
        const da = a?.dueDate ? Date.parse(a.dueDate) : Number.POSITIVE_INFINITY;
        const db = b?.dueDate ? Date.parse(b.dueDate) : Number.POSITIVE_INFINITY;
        return da - db;
      });
  }, [melList, cleanReg]);

  // CAMO remarks / notes
  const camoNote = useMemo(() => {
    const cNote = String(camoItem?.notes || "").trim();
    const fNote = String(aircraft?.notes || "").trim();
    if (cNote && fNote && cNote !== fNote) return `${cNote} · ${fNote}`;
    return cNote || fNote;
  }, [camoItem?.notes, aircraft?.notes]);

  // Document & certificate validity entries (statutory certs + dated attachments)
  const docEntries = useMemo(() => {
    if (!record) return [];
    const pickDate = (field) =>
      camoItem?.[field] || aircraft?.[field] || "";

    const items = [];
    const statutory = [
      { key: "COA", ar: "الصلاحية COA", en: "COA", val: pickDate("coaExpiry") },
      { key: "INS", ar: "التأمين", en: "INS", val: pickDate("insuranceExpiry") },
      { key: "ARC", ar: "مراجعة ARC", en: "ARC", val: pickDate("arcExpiry") },
      { key: "NOISE", ar: "الضوضاء", en: "Noise", val: pickDate("noiseCertExpiry") },
      { key: "RADIO", ar: "الراديو", en: "Radio", val: pickDate("radioLicenseExpiry") },
      { key: "CHK", ar: "الفحص الدوري", en: "Next Check", val: pickDate("nextCheck") },
    ];

    statutory.forEach((s) => {
      const info = getDocExpiryInfo(s.val);
      if (info) {
        items.push({
          id: `stat_${s.key}`,
          labelAr: s.ar,
          labelEn: s.en,
          ...info,
        });
      }
    });

    const mergedAttachments = mergeDocsLists(
      camoItem?.attachments,
      aircraft?.attachments
    );
    mergedAttachments.forEach((doc, idx) => {
      if (!doc?.expiry) return;
      const info = getDocExpiryInfo(doc.expiry);
      if (!info) return;
      const shortName = String(doc.name || "Doc").trim();
      items.push({
        id: doc.id || `att_${idx}`,
        labelAr: shortName,
        labelEn: shortName,
        ...info,
      });
    });

    const extraDocs = [
      ...safeArray(camoItem?.documents),
      ...safeArray(aircraft?.documents),
    ];
    extraDocs.forEach((doc, idx) => {
      const exp = doc?.expiry || doc?.expiryDate || doc?.validUntil || "";
      const info = getDocExpiryInfo(exp);
      if (!info) return;
      const name = String(doc?.name || doc?.title || doc?.type || "Doc").trim();
      if (items.some((x) => x.labelEn.toLowerCase() === name.toLowerCase() && x.date === info.date)) {
        return;
      }
      items.push({
        id: `doc_${idx}_${name}`,
        labelAr: name,
        labelEn: name,
        ...info,
      });
    });

    const rank = { expired: 0, soon: 1, valid: 2 };
    return items.sort((a, b) => rank[a.level] - rank[b.level] || a.days - b.days);
  }, [record, camoItem, aircraft]);

  const docSummary = useMemo(() => {
    let expired = 0;
    let soon = 0;
    let valid = 0;
    for (const d of docEntries) {
      if (d.level === "expired") expired++;
      else if (d.level === "soon") soon++;
      else valid++;
    }
    return { expired, soon, valid };
  }, [docEntries]);

  const hasOverdueMel = useMemo(
    () => activeMels.some((m) => getDocExpiryInfo(m.dueDate)?.level === "expired"),
    [activeMels]
  );
  const hasDocWarning = docSummary.expired > 0 || docSummary.soon > 0 || activeMels.length > 0;
  const hasTopAlert = hasOverdueMel || docSummary.expired > 0;

  if (!cleanReg) {
    return <span className={className}>{children}</span>;
  }

  return (
    <span
      ref={triggerRef}
      onMouseEnter={handleEnter}
      onMouseLeave={handleLeave}
      className={`inline-flex items-center justify-center ${className}`}
    >
      {children}
      {isOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={cardRef}
            onMouseEnter={handleEnter}
            onMouseLeave={handleLeave}
            className="fixed z-[9999] rounded-2xl border shadow-xl overflow-hidden pointer-events-auto text-start backdrop-blur-md transition-opacity max-h-[75vh] overflow-y-auto"
            style={{
              width: WIDTH,
              top: coords.top,
              left: coords.left,
              transform: coords.placement === "top" ? "translateY(-100%)" : undefined,
              backgroundColor: "var(--bg-card)",
              borderColor: hasOverdueMel
                ? "rgba(244, 63, 94, 0.35)"
                : docSummary.expired > 0
                ? "rgba(245, 158, 11, 0.35)"
                : "var(--border-default)",
              color: "var(--text-primary)",
            }}
          >
            {/* Soft Semantic Alert Strip */}
            {hasTopAlert && (
              <div
                className={`px-3.5 py-2 border-b text-[10.5px] leading-snug ${
                  hasOverdueMel
                    ? "bg-rose-500/8 border-rose-500/18 text-rose-700 dark:text-rose-300"
                    : "bg-amber-500/8 border-amber-500/18 text-amber-800 dark:text-amber-300"
                }`}
              >
                <div className="flex items-center gap-1.5 font-bold">
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      hasOverdueMel ? "bg-rose-500" : "bg-amber-500"
                    }`}
                  />
                  <span>
                    {hasOverdueMel
                      ? lbl("بند MEL متجاوز المدة", "Overdue MEL item")
                      : lbl(`${docSummary.expired} مستند منتهي الصلاحية`, `${docSummary.expired} expired aircraft document${docSummary.expired > 1 ? "s" : ""}`)}
                    {hasOverdueMel && docSummary.expired > 0
                      ? ` · ${lbl(`${docSummary.expired} مستند منتهي`, `${docSummary.expired} expired doc`)}`
                      : ""}
                  </span>
                </div>
              </div>
            )}

            {/* Header: Registration · ICAO · Status */}
            <div className="px-3.5 pt-3 pb-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <Plane
                  className={`w-3.5 h-3.5 shrink-0 ${
                    hasDocWarning ? "text-amber-500" : "text-sky-500"
                  }`}
                />
                <span className="font-mono font-bold text-sm tracking-tight truncate">
                  {cleanReg}
                </span>
                {record?.icaoCode && (
                  <span className="text-[10.5px] font-mono shrink-0" style={{ color: "var(--text-muted)" }}>
                    · {record.icaoCode}
                  </span>
                )}
              </div>
              {statusObj ? (
                <span
                  className="text-[10.5px] font-semibold shrink-0"
                  style={{ color: statusObj.dot || "var(--text-muted)" }}
                >
                  {lbl(statusObj.ar, statusObj.en)}
                </span>
              ) : (
                <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400 shrink-0">
                  {lbl("خارج الأسطول", "External")}
                </span>
              )}
            </div>

            {/* Body */}
            <div className="px-3.5 pb-3.5 space-y-3 text-[11px]">
              {!record ? (
                <div className="pt-2 border-t text-[10.5px]" style={{ borderColor: "var(--border-default)", color: "var(--text-muted)" }}>
                  {lbl(
                    "تسجيل مكتوب يدوياً — غير مسجل ضمن بيانات الأسطول.",
                    "Manual tail registration — not found in Fleet setup."
                  )}
                </div>
              ) : (
                <div className="pt-2 border-t space-y-1.5" style={{ borderColor: "var(--border-default)" }}>
                  <div className="font-semibold text-xs leading-tight truncate">
                    {[record.manufacturer, record.type].filter(Boolean).join(" ") ||
                      lbl("طراز غير محدد", "Unspecified Model")}
                  </div>
                  <div
                    className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-mono tabular-nums"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {record.homeBase && (
                      <span className="inline-flex items-center gap-0.5">
                        <MapPin className="w-2.5 h-2.5 text-sky-500 shrink-0" />
                        <b style={{ color: "var(--text-primary)" }}>{record.homeBase}</b>
                      </span>
                    )}
                    {record.msn && (
                      <span className="inline-flex items-center gap-0.5">
                        <Hash className="w-2.5 h-2.5 shrink-0" />
                        <b style={{ color: "var(--text-primary)" }}>{record.msn}</b>
                      </span>
                    )}
                    {Number(record.maxPax) > 0 && (
                      <span className="inline-flex items-center gap-0.5">
                        <Users className="w-2.5 h-2.5 shrink-0" />
                        <b style={{ color: "var(--text-primary)" }}>{record.maxPax}</b>
                      </span>
                    )}
                    {Number(record.mtowKg) > 0 && (
                      <span className="inline-flex items-center gap-0.5">
                        <Gauge className="w-2.5 h-2.5 shrink-0" />
                        <b style={{ color: "var(--text-primary)" }}>
                          {Number(record.mtowKg).toLocaleString()}kg
                        </b>
                      </span>
                    )}
                    {Number(record.tah || record.totalHours || record.fh) > 0 && (
                      <span>
                        TTAF <b style={{ color: "var(--text-primary)" }}>{record.tah || record.totalHours || record.fh}h</b>
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Active MEL Items — clean hairline rows */}
              {activeMels.length > 0 && (
                <div className="pt-2.5 border-t space-y-1.5" style={{ borderColor: "var(--border-default)" }}>
                  <div className="flex items-center justify-between gap-1 text-[10.5px] font-semibold">
                    <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-300">
                      <Wrench className="w-3 h-3 shrink-0" />
                      <span>MEL</span>
                    </span>
                    <span className="font-mono text-[10px]" style={{ color: "var(--text-muted)" }}>
                      {activeMels.length} {lbl("مفتوح", "open")}
                    </span>
                  </div>
                  <div className="divide-y" style={{ borderColor: "var(--border-default)" }}>
                    {activeMels.slice(0, 3).map((m, i) => {
                      const dueInfo = getDocExpiryInfo(m.dueDate);
                      const isOverdue = dueInfo?.level === "expired";
                      const isSoon = dueInfo && dueInfo.days >= 0 && dueInfo.days <= 3;
                      const noteText = String(m.restrictions || m.remarks || "").trim();
                      return (
                        <div
                          key={m.id || `${m.melRef}_${i}`}
                          className={`py-1.5 text-[10px] ${i === 0 ? "pt-0.5" : ""}`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0 font-mono font-semibold">
                              <span
                                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                  isOverdue ? "bg-rose-500" : "bg-amber-500"
                                }`}
                              />
                              <span className="truncate">{m.melRef || "MEL"}</span>
                              {m.category && (
                                <span className="text-[9.5px] font-normal shrink-0" style={{ color: "var(--text-muted)" }}>
                                  CAT {String(m.category).toUpperCase()}
                                </span>
                              )}
                            </div>
                            {dueInfo && (
                              <span
                                className={`font-mono shrink-0 font-semibold text-[9.5px] tabular-nums ${
                                  isOverdue
                                    ? "text-rose-600 dark:text-rose-400"
                                    : isSoon
                                    ? "text-amber-600 dark:text-amber-400"
                                    : ""
                                }`}
                                style={!isOverdue && !isSoon ? { color: "var(--text-muted)" } : undefined}
                              >
                                {isOverdue
                                  ? lbl(`متأخر ${Math.abs(dueInfo.days)}ي`, `-${Math.abs(dueInfo.days)}d`)
                                  : dueInfo.days === 0
                                  ? lbl("اليوم", "Today")
                                  : dueInfo.date.slice(5)}
                              </span>
                            )}
                          </div>
                          {m.item && (
                            <div className="truncate mt-0.5 ps-3 font-medium" style={{ color: "var(--text-primary)" }}>
                              {m.item}
                            </div>
                          )}
                          {noteText && (
                            <div className="truncate ps-3 text-[9.5px]" style={{ color: "var(--text-muted)" }}>
                              {noteText}
                            </div>
                          )}
                        </div>
                      );
                    })}
                    {activeMels.length > 3 && (
                      <div className="pt-1 text-[9.5px] font-semibold text-amber-600 dark:text-amber-400">
                        +{activeMels.length - 3} {lbl("بنود MEL أخرى", "more MEL items")}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* CAMO Notes / Remarks */}
              {camoNote && (
                <div
                  className="pt-2.5 border-t space-y-1"
                  style={{ borderColor: "var(--border-default)" }}
                >
                  <div
                    className="flex items-center gap-1.5 text-[10px] font-semibold"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <FileText className="w-3 h-3 text-sky-500 shrink-0" />
                    <span>{lbl("ملاحظة CAMO", "CAMO Note")}</span>
                  </div>
                  <div className="text-[10.5px] leading-snug line-clamp-3 break-words" style={{ color: "var(--text-primary)" }}>
                    {camoNote}
                  </div>
                </div>
              )}

              {/* Document Validity — clean unboxed rows */}
              {record && (
                <div
                  className="pt-2.5 border-t space-y-1.5"
                  style={{ borderColor: "var(--border-default)" }}
                >
                  <div className="flex items-center justify-between gap-1 text-[10.5px] font-semibold">
                    <span className="inline-flex items-center gap-1.5" style={{ color: "var(--text-muted)" }}>
                      <ShieldCheck
                        className={`w-3 h-3 shrink-0 ${
                          docSummary.expired > 0
                            ? "text-amber-500"
                            : docSummary.soon > 0
                            ? "text-amber-500"
                            : docEntries.length > 0
                            ? "text-emerald-500"
                            : "text-slate-400"
                        }`}
                      />
                      <span>{lbl("صلاحية الوثائق", "Docs Validity")}</span>
                    </span>
                    {docEntries.length > 0 && (
                      <span className="font-mono text-[9.5px] tabular-nums" style={{ color: "var(--text-muted)" }}>
                        {[
                          docSummary.expired > 0 && (
                            <span key="exp" className="text-amber-700 dark:text-amber-300 font-bold">
                              {docSummary.expired} {lbl("منتهية", "exp")}
                            </span>
                          ),
                          docSummary.soon > 0 && (
                            <span key="soon" className="text-amber-600 dark:text-amber-400">
                              {docSummary.soon} {lbl("قريبة", "soon")}
                            </span>
                          ),
                          docSummary.valid > 0 && (
                            <span key="ok" className="text-emerald-600 dark:text-emerald-400">
                              {docSummary.valid} {lbl("سارية", "ok")}
                            </span>
                          ),
                        ]
                          .filter(Boolean)
                          .reduce((acc, el, i) => (i === 0 ? [el] : [...acc, <span key={`sep-${i}`}> · </span>, el]), [])}
                      </span>
                    )}
                  </div>

                  {docEntries.length === 0 ? (
                    <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>
                      {lbl("لا توجد تواريخ صلاحية وثائق مسجلة.", "No document expiry dates recorded.")}
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[10px]">
                      {docEntries.slice(0, 6).map((doc) => {
                        const isExp = doc.level === "expired";
                        const isSoon = doc.level === "soon";
                        return (
                          <div
                            key={doc.id}
                            className="flex items-center justify-between gap-1.5 min-w-0"
                            title={`${lbl(doc.labelAr, doc.labelEn)} · ${doc.date}`}
                          >
                            <span className="inline-flex items-center gap-1 min-w-0">
                              {isExp ? (
                                <XCircle className="w-2.5 h-2.5 text-amber-500 shrink-0" />
                              ) : isSoon ? (
                                <AlertTriangle className="w-2.5 h-2.5 text-amber-500 shrink-0" />
                              ) : (
                                <CheckCircle2 className="w-2.5 h-2.5 text-emerald-500 shrink-0" />
                              )}
                              <span className="truncate font-medium" style={{ color: "var(--text-primary)" }}>
                                {lbl(doc.labelAr, doc.labelEn)}
                              </span>
                            </span>
                            <span
                              className={`font-mono shrink-0 font-semibold tabular-nums ${
                                isExp
                                  ? "text-amber-700 dark:text-amber-300"
                                  : isSoon
                                  ? "text-amber-600 dark:text-amber-400"
                                  : "text-emerald-600 dark:text-emerald-400"
                              }`}
                            >
                              {isExp
                                ? lbl("منتهي", "EXP")
                                : isSoon
                                ? doc.days === 0
                                  ? lbl("اليوم", "0d")
                                  : `${doc.days}d`
                                : doc.date.slice(2, 7)}
                            </span>
                          </div>
                        );
                      })}
                      {docEntries.length > 6 && (
                        <div
                          className="col-span-2 text-[9.5px] font-medium"
                          style={{ color: "var(--text-muted)" }}
                        >
                          +{docEntries.length - 6} {lbl("وثائق أخرى", "more documents")}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>,
          document.body
        )}
    </span>
  );
}
