/* ═══════════════════════════════════════════════════════════
 * CREW CONTACT CARD & HOVER/CLICK POPOVER
 * Refined hairline-divided design with tabular-nums:
 * - Qualifications / Type Ratings
 * - Document Expiry (Passport, License, Medical)
 * - Daily FTL progress & sector hops
 * - Quick contact (Phone, WhatsApp, Email)
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useRef, useMemo, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import {
  User,
  Phone,
  Mail,
  MapPin,
  MessageCircle,
  Clock,
  ShieldAlert,
  Globe,
  Plane,
  FileText,
  AlertTriangle,
  CheckCircle2,
} from "lucide-react";
import { toDisplayImageUrl, readSheetCache } from "../api";
import { getCrewDailyFtlDetailed } from "../utils/multiSectorFtl";
import { useBiText } from "../contexts";
import { getPositionOptions } from "../config/constants";

export const CREW_CARD_SIZE_MAP = {
  xs: { width: 230, pad: "p-2.5 space-y-2 text-[10px]", avatar: "w-7 h-7", title: "text-[11px]" },
  sm: { width: 265, pad: "p-3 space-y-2 text-[11px]", avatar: "w-8 h-8", title: "text-xs" },
  md: { width: 305, pad: "p-3.5 space-y-2.5 text-xs", avatar: "w-9 h-9", title: "text-xs" },
  lg: { width: 350, pad: "p-4 space-y-2.5 text-xs", avatar: "w-11 h-11", title: "text-sm" },
  xl: { width: 400, pad: "p-4.5 space-y-3 text-sm", avatar: "w-12 h-12", title: "text-base" },
};

export const DEFAULT_CREW_CARD_CONFIG = {
  cardSize: "sm", // "xs" | "sm" | "md" | "lg" | "xl"
  triggerMode: "both", // "both" | "hover" | "click"
  showAvatar: true,
  showEmpNo: true,
  showRole: true,
  showBase: true,
  showNationality: true,
  showQualifications: true,
  showDocuments: true,
  showPhone: true,
  showWhatsApp: true,
  showEmail: true,
  showFtlStats: true,
  showFtlAlert: true,
};

export function getCrewContactCardConfig() {
  if (typeof window === "undefined") return { ...DEFAULT_CREW_CARD_CONFIG };
  try {
    const raw = localStorage.getItem("aeroops.crewContactCard");
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        return { ...DEFAULT_CREW_CARD_CONFIG, ...parsed };
      }
    }
  } catch (err) {
    console.warn("Failed reading crewContactCard config:", err);
  }
  return { ...DEFAULT_CREW_CARD_CONFIG };
}

export function saveCrewContactCardConfig(newConfig) {
  if (typeof window === "undefined") return;
  try {
    const merged = { ...DEFAULT_CREW_CARD_CONFIG, ...newConfig };
    localStorage.setItem("aeroops.crewContactCard", JSON.stringify(merged));
    window.dispatchEvent(new Event("aeroops:prefsChanged"));
    window.dispatchEvent(new Event("aeroops:crewContactCardChanged"));
  } catch (err) {
    console.warn("Failed saving crewContactCard config:", err);
  }
}

export function getCrewDailyFtlStats(crewId, dateStr, flights = []) {
  if (!crewId || !flights.length) return null;
  const detailed = getCrewDailyFtlDetailed(crewId, dateStr, flights, {
    crewList: readSheetCache("Crew"),
  });
  if (!detailed) return null;

  return {
    sectorsCount: detailed.sectorsCount,
    dutyMin: detailed.dutyMin,
    maxMin: detailed.maxFdpMin,
    actualStr: detailed.dutyStr,
    maxStr: detailed.maxFdpStr,
    isExceeded: detailed.isExceeded,
    pct: detailed.pct,
    sectors: detailed.sectors,
    totalBlockStr: detailed.totalBlockStr,
    restBeforeStr: detailed.restBeforeStr,
    nextEobtStr: detailed.nextEobtStr,
    detailed,
  };
}

function getExpiryStatus(dateStr) {
  if (!dateStr) return null;
  const exp = new Date(dateStr);
  if (isNaN(exp.getTime())) return null;
  const now = new Date();
  const diffDays = Math.ceil((exp.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return { status: "expired", label: "منتهي", color: "text-rose-600 dark:text-rose-400 font-bold" };
  if (diffDays <= 30) return { status: "warning", label: `${diffDays}d`, color: "text-amber-600 dark:text-amber-400 font-bold" };
  return { status: "valid", label: "ساري", color: "text-emerald-600 dark:text-emerald-400" };
}

export function CrewContactCard({
  member,
  dateStr,
  flights = [],
  children,
  className = "",
  showFtlAlert = true,
  inlineAlert = true,
  expiredDocs = null,
  configOverride,
}) {
  const lbl = useBiText();
  const [isOpen, setIsOpen] = useState(false);
  const [cardConfig, setCardConfig] = useState(() => configOverride || getCrewContactCardConfig());
  const [coords, setCoords] = useState({ top: 0, left: 0, placement: "bottom", width: 280 });

  const triggerRef = useRef(null);
  const cardRef = useRef(null);
  const timeoutRef = useRef(null);

  useEffect(() => {
    if (configOverride) {
      setCardConfig(configOverride);
      return;
    }
    const reloadConfig = () => {
      setCardConfig(getCrewContactCardConfig());
    };
    window.addEventListener("aeroops:prefsChanged", reloadConfig);
    window.addEventListener("aeroops:crewContactCardChanged", reloadConfig);
    return () => {
      window.removeEventListener("aeroops:prefsChanged", reloadConfig);
      window.removeEventListener("aeroops:crewContactCardChanged", reloadConfig);
    };
  }, [configOverride]);

  const sizeKey = CREW_CARD_SIZE_MAP[cardConfig.cardSize] ? cardConfig.cardSize : "sm";
  const sizeSpec = CREW_CARD_SIZE_MAP[sizeKey];

  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const width = Math.max(sizeSpec.width, 272);
    const estHeight = cardConfig.showFtlStats ? 290 : 200;

    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;

    let placement = "bottom";
    let top = 0;

    if (spaceBelow < estHeight + 12 && spaceAbove > spaceBelow) {
      placement = "top";
      top = rect.top - 6;
    } else {
      placement = "bottom";
      top = rect.bottom + 6;
    }

    let left = rect.left + rect.width / 2 - width / 2;
    left = Math.max(10, Math.min(window.innerWidth - width - 10, left));

    setCoords({ top, left, placement, width });
  }, [sizeSpec.width, cardConfig.showFtlStats]);

  const openCard = useCallback(() => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    updatePosition();
    setIsOpen(true);
  }, [updatePosition]);

  const scheduleClose = useCallback(() => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => {
      setIsOpen(false);
    }, 220);
  }, []);

  const handleMouseEnter = () => {
    const mode = cardConfig.triggerMode || "both";
    if (mode === "hover" || mode === "both") openCard();
  };

  const handleMouseLeave = () => {
    const mode = cardConfig.triggerMode || "both";
    if (mode === "hover" || mode === "both") scheduleClose();
  };

  const handleClick = (e) => {
    e.stopPropagation();
    const mode = cardConfig.triggerMode || "both";
    if (mode === "click" || mode === "both") {
      if (isOpen) setIsOpen(false);
      else openCard();
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (e) => {
      if (
        triggerRef.current &&
        !triggerRef.current.contains(e.target) &&
        cardRef.current &&
        !cardRef.current.contains(e.target)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    updatePosition();
    const onScrollOrResize = () => updatePosition();
    window.addEventListener("scroll", onScrollOrResize, true);
    window.addEventListener("resize", onScrollOrResize);
    return () => {
      window.removeEventListener("scroll", onScrollOrResize, true);
      window.removeEventListener("resize", onScrollOrResize);
    };
  }, [isOpen, updatePosition]);

  const ftlStats = useMemo(() => {
    if (!member || !member.id) return null;
    return getCrewDailyFtlStats(member.id, dateStr, flights);
  }, [member, dateStr, flights]);

  if (!member) {
    return <span className={className}>{children}</span>;
  }

  const isExceeded = Boolean(ftlStats?.isExceeded);
  const avatarUrl = toDisplayImageUrl(member.avatar);
  const cleanPhone = String(member.phone || member.mobile || "").replace(/[^\d+]/g, "");
  const effectiveFtlAlert = cardConfig.showFtlAlert && showFtlAlert;

  // Qualifications / Type ratings
  const ratings = Array.isArray(member.assignedAircraft)
    ? member.assignedAircraft
    : Array.isArray(member.typeRatings)
    ? member.typeRatings
    : typeof member.ratings === "string"
    ? member.ratings.split(",").map((s) => s.trim()).filter(Boolean)
    : [];

  const passportExp = getExpiryStatus(member.passportExpiry || member.passport_expiry);
  const licenseExp = getExpiryStatus(member.licenseExpiry || member.license_expiry);
  const medicalExp = getExpiryStatus(member.medicalExpiry || member.medical_expiry);
  const hasAnyDoc = Boolean(passportExp || licenseExp || medicalExp || member.licenseNo || member.licenseNumber);

  // Determine expired doc labels cleanly (prefer explicit prop if passed from ScheduleBoard)
  const resolvedExpiredList = Array.isArray(expiredDocs)
    ? expiredDocs
    : [
        passportExp?.status === "expired" && { ar: "الجواز", en: "Passport" },
        licenseExp?.status === "expired" && { ar: "الرخصة", en: "License" },
        medicalExp?.status === "expired" && { ar: "الفحص الطبي", en: "Medical" },
      ].filter(Boolean);
  const hasExpiredDocs = resolvedExpiredList.length > 0;
  const hasTopAlert = (isExceeded && effectiveFtlAlert) || hasExpiredDocs;
  const isCritical = isExceeded && effectiveFtlAlert;

  const roleText = (() => {
    const rawRole = member.role || member.rank || "Crew";
    const positionsList = getPositionOptions(readSheetCache("Settings", {}));
    const matchedPos = positionsList.find(
      (p) =>
        String(p.key || "").toLowerCase() === String(rawRole).toLowerCase() ||
        String(p.short || "").toLowerCase() === String(rawRole).toLowerCase()
    );
    if (matchedPos) return lbl(matchedPos.ar || matchedPos.short, matchedPos.short || matchedPos.en);
    if (String(rawRole).toLowerCase() === "flightattendant") {
      return lbl("ضيافة", "FA");
    }
    return rawRole;
  })();

  return (
    <>
      <span
        ref={triggerRef}
        className={`inline-block ${className}`}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        onClick={handleClick}
      >
        <span
          className={`inline-flex items-center gap-1 cursor-pointer transition-colors ${
            inlineAlert && isExceeded && effectiveFtlAlert
              ? "text-rose-700 dark:text-rose-300 font-bold bg-rose-500/12 px-1.5 py-0.5 rounded-full border border-rose-500/25"
              : "hover:opacity-90"
          }`}
        >
          {children}
          {inlineAlert && isExceeded && effectiveFtlAlert && (
            <ShieldAlert
              className="w-3 h-3 text-rose-500 shrink-0"
              title={lbl("تحذير: تجاوز الساعات القانونية", "Warning: Daily FTL Exceeded")}
            />
          )}
        </span>
      </span>

      {isOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={cardRef}
            onMouseEnter={() => {
              if (timeoutRef.current) clearTimeout(timeoutRef.current);
            }}
            onMouseLeave={handleMouseLeave}
            className="rounded-2xl shadow-xl border overflow-hidden backdrop-blur-md transition-all animate-in fade-in zoom-in-95 duration-100 select-text"
            style={{
              position: "fixed",
              left: `${coords.left}px`,
              ...(coords.placement === "top"
                ? { bottom: `${window.innerHeight - coords.top}px` }
                : { top: `${coords.top}px` }),
              width: `${coords.width}px`,
              zIndex: 999999,
              backgroundColor: "var(--bg-card)",
              borderColor: isCritical
                ? "rgba(244, 63, 94, 0.35)"
                : hasExpiredDocs
                ? "rgba(245, 158, 11, 0.35)"
                : "var(--border-default)",
              color: "var(--text-primary)",
            }}
          >
            {/* Soft Semantic Alert Strip */}
            {hasTopAlert && (
              <div
                className={`px-3.5 py-2 border-b text-[10.5px] leading-snug space-y-0.5 ${
                  isCritical
                    ? "bg-rose-500/8 border-rose-500/18 text-rose-700 dark:text-rose-300"
                    : "bg-amber-500/8 border-amber-500/18 text-amber-800 dark:text-amber-300"
                }`}
              >
                {isCritical && (
                  <div className="flex items-center gap-1.5 font-bold">
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />
                    <span>
                      {lbl("تجاوز الحد اليومي FTL", "Daily FTL Exceeded")} ({ftlStats.actualStr} / {ftlStats.maxStr})
                    </span>
                  </div>
                )}
                {hasExpiredDocs && (
                  <div className="flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                    <span className="truncate">
                      {lbl("وثائق منتهية", "Expired")}:{" "}
                      {resolvedExpiredList.map((d) => lbl(d.ar, d.en)).join(" · ")}
                    </span>
                  </div>
                )}
              </div>
            )}

            <div className={sizeSpec.pad}>
              {/* Header */}
              <div className="flex items-center gap-3 pb-1">
                {cardConfig.showAvatar && (
                  <div
                    className={`${sizeSpec.avatar} rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 border shrink-0 flex items-center justify-center`}
                    style={{ borderColor: "var(--border-default)" }}
                  >
                    {avatarUrl ? (
                      <img src={avatarUrl} alt={member.fullName} className="w-full h-full object-cover" />
                    ) : (
                      <User className="w-4 h-4 text-slate-400" />
                    )}
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <div
                    className={`font-bold truncate leading-tight ${sizeSpec.title}`}
                    style={{ color: "var(--text-primary)" }}
                  >
                    {lbl(
                      member.fullNameAr || member.nameAr || member.fullName || member.name,
                      member.fullName || member.name || member.fullNameAr || member.nameAr
                    )}
                  </div>

                  {/* Clean unboxed metadata separated by · */}
                  <div
                    className="flex items-center gap-x-1.5 flex-wrap mt-0.5 text-[10px]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {cardConfig.showRole && (
                      <span className="font-semibold text-sky-600 dark:text-sky-400">
                        {roleText}
                      </span>
                    )}
                    {cardConfig.showEmpNo && member.empNo && (
                      <>
                        {cardConfig.showRole && <span aria-hidden="true">·</span>}
                        <span className="font-mono tabular-nums">#{member.empNo}</span>
                      </>
                    )}
                    {cardConfig.showBase && member.base && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono font-semibold" style={{ color: "var(--text-primary)" }}>
                          {member.base}
                        </span>
                      </>
                    )}
                    {cardConfig.showNationality && member.nationality && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-0.5 truncate max-w-[70px]">
                          <Globe className="w-2.5 h-2.5 shrink-0 opacity-70" />
                          {member.nationality}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Qualifications / Ratings Hairline Row */}
              {cardConfig.showQualifications && ratings.length > 0 && (
                <div
                  className="pt-2 border-t flex items-center justify-between gap-2 text-[10.5px]"
                  style={{ borderColor: "var(--border-default)" }}
                >
                  <span className="inline-flex items-center gap-1.5 shrink-0" style={{ color: "var(--text-muted)" }}>
                    <Plane className="w-3 h-3 text-sky-500 shrink-0" />
                    <span>{lbl("الطرازات", "Ratings")}</span>
                  </span>
                  <span className="font-mono text-[10px] font-semibold truncate" style={{ color: "var(--text-primary)" }}>
                    {ratings.join(" · ")}
                  </span>
                </div>
              )}

              {/* Documents & Expiry — clean unboxed 3-column hairline row */}
              {cardConfig.showDocuments && hasAnyDoc && (
                <div className="pt-2 border-t space-y-1.5 text-[10px]" style={{ borderColor: "var(--border-default)" }}>
                  <div className="flex items-center justify-between gap-1 font-semibold" style={{ color: "var(--text-muted)" }}>
                    <span className="flex items-center gap-1.5">
                      <FileText className="w-3 h-3 text-amber-500" />
                      <span>{lbl("الوثائق والتراخيص", "Documents")}</span>
                    </span>
                    {(member.licenseNo || member.licenseNumber) && (
                      <span className="font-mono tabular-nums text-[9.5px]">#{member.licenseNo || member.licenseNumber}</span>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2 font-mono tabular-nums text-center">
                    <div>
                      <div className="text-[9px]" style={{ color: "var(--text-muted)" }}>{lbl("الجواز", "Passport")}</div>
                      <div className={`mt-0.5 text-[10.5px] ${passportExp?.status === "expired" ? "text-amber-700 dark:text-amber-300 font-bold" : passportExp?.color || "text-slate-400"}`}>
                        {passportExp ? passportExp.label : "—"}
                      </div>
                    </div>

                    <div>
                      <div className="text-[9px]" style={{ color: "var(--text-muted)" }}>{lbl("الرخصة", "License")}</div>
                      <div className={`mt-0.5 text-[10.5px] ${licenseExp?.status === "expired" ? "text-amber-700 dark:text-amber-300 font-bold" : licenseExp?.color || "text-slate-400"}`}>
                        {licenseExp ? licenseExp.label : "—"}
                      </div>
                    </div>

                    <div>
                      <div className="text-[9px]" style={{ color: "var(--text-muted)" }}>{lbl("الطبية", "Medical")}</div>
                      <div className={`mt-0.5 text-[10.5px] ${medicalExp?.status === "expired" ? "text-amber-700 dark:text-amber-300 font-bold" : medicalExp?.color || "text-slate-400"}`}>
                        {medicalExp ? medicalExp.label : "—"}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Daily FTL Section */}
              {cardConfig.showFtlStats && ftlStats && (
                <div
                  className="pt-2 border-t space-y-2"
                  style={{ borderColor: "var(--border-default)" }}
                >
                  <div className="flex items-center justify-between text-[10.5px] font-semibold">
                    <span className="flex items-center gap-1.5" style={{ color: "var(--text-primary)" }}>
                      <Clock className="w-3 h-3 text-sky-500 shrink-0" />
                      <span>{lbl("FTL اليومي", "Daily FTL")}</span>
                    </span>
                    {isExceeded && effectiveFtlAlert ? (
                      <span className="text-[10px] font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" />
                        <span>{lbl("تجاوز الحد", "Exceeded")}</span>
                      </span>
                    ) : (
                      <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>{lbl("ضمن الحدود", "Within Limit")}</span>
                      </span>
                    )}
                  </div>

                  <div className="flex items-baseline justify-between gap-2 font-mono tabular-nums text-[10.5px]">
                    <div>
                      <span className="text-[9.5px] me-1" style={{ color: "var(--text-muted)" }}>
                        {lbl("الفعلي", "Actual")}
                      </span>
                      <span
                        className={`font-bold text-xs ${
                          isExceeded && effectiveFtlAlert ? "text-rose-600 dark:text-rose-400" : ""
                        }`}
                      >
                        {ftlStats.actualStr}
                      </span>
                      <span className="text-[9.5px] ms-1" style={{ color: "var(--text-muted)" }}>
                        ({ftlStats.sectorsCount} {lbl("سكتر", "sct")})
                      </span>
                    </div>
                    <div className="text-end">
                      <span className="text-[9.5px] me-1" style={{ color: "var(--text-muted)" }}>
                        {lbl("الحد", "Max")}
                      </span>
                      <span className="font-semibold text-xs">{ftlStats.maxStr}</span>
                    </div>
                  </div>

                  {/* Sleek 4px Progress bar */}
                  <div className="w-full h-1.5 bg-slate-200/80 dark:bg-slate-700/70 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        isExceeded && effectiveFtlAlert ? "bg-rose-500" : "bg-sky-500"
                      }`}
                      style={{ width: `${Math.min(100, ftlStats.pct || 0)}%` }}
                    />
                  </div>

                  {/* Sector Hops — clean unboxed text */}
                  {Array.isArray(ftlStats.sectors) && ftlStats.sectors.length > 0 && (
                    <div className="flex items-center justify-between gap-2 text-[9.5px] font-mono tabular-nums" style={{ color: "var(--text-muted)" }}>
                      <div className="truncate">
                        {ftlStats.sectors.slice(0, 4).map((sec) => `${sec.dep}→${sec.arr}`).join(" · ")}
                      </div>
                      <span className="font-semibold shrink-0" style={{ color: "var(--text-primary)" }}>
                        BLK {ftlStats.totalBlockStr}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Quick Contacts Hairline Row */}
              {(cardConfig.showPhone && member.phone) || (cardConfig.showEmail && member.email) ? (
                <div className="pt-2 border-t space-y-1.5" style={{ borderColor: "var(--border-default)" }}>
                  {cardConfig.showPhone && member.phone && (
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 truncate" style={{ color: "var(--text-muted)" }}>
                        <Phone className="w-3 h-3 shrink-0 text-sky-500" />
                        <span className="font-mono tabular-nums text-[10.5px] truncate">{member.phone}</span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <a
                          href={`tel:${cleanPhone}`}
                          className="p-1.5 rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400 hover:bg-sky-500/20 transition cursor-pointer"
                          title={lbl("اتصال", "Call")}
                        >
                          <Phone className="w-3 h-3" />
                        </a>
                        {cardConfig.showWhatsApp && (
                          <a
                            href={`https://wa.me/${cleanPhone}`}
                            target="_blank"
                            rel="noreferrer"
                            className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20 transition cursor-pointer"
                            title={lbl("واتساب", "WhatsApp")}
                          >
                            <MessageCircle className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  )}

                  {cardConfig.showEmail && member.email && (
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 truncate" style={{ color: "var(--text-muted)" }}>
                        <Mail className="w-3 h-3 shrink-0 text-amber-500" />
                        <span className="font-mono text-[10px] truncate">{member.email}</span>
                      </div>
                      <a
                        href={`mailto:${member.email}`}
                        className="p-1.5 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 hover:bg-amber-500/20 transition shrink-0 cursor-pointer"
                        title={lbl("إرسال بريد", "Send Email")}
                      >
                        <Mail className="w-3 h-3" />
                      </a>
                    </div>
                  )}
                </div>
              ) : null}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}

export default CrewContactCard;
