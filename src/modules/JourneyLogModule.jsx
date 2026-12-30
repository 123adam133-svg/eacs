/* ═══════════════════════════════════════════════════════════
 * JOURNEY LOG MODULE — Main Desktop Interface
 * Lists flights with Enter/Update Journey Log (CompleteFlightModal)
 * and displays view-only JL & TFL/FTL photos captured by crew from
 * My Schedule (Crew Portal), linked automatically to each flight.
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  ClipboardCheck,
  Search,
  RefreshCw,
  Plane,
  Camera,
  Clock,
  Image as ImageIcon,
  Eye,
  Download,
  Trash2,
  X,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
} from "lucide-react";
import { flightsAPI, writeSheetCache, toDisplayImageUrl } from "../api";
import { can as checkPerm } from "../config/permissions";
import { biText, normalizeLangMode } from "../utils/langMode";
import { showToast, confirmAction } from "../utils/dialog";
import { CompleteFlightModal } from "../components/CompleteFlightModal";
import { computeAutoStatus } from "./ScheduleBoard";
import {
  listJlPhotosSync,
  fetchJlPhotos,
  deleteJlPhoto,
  resolveJlPhotoPreviewUrl,
  downloadPhotoAsset,
  JL_PHOTOS_EVENT,
} from "../utils/journeyLogPhotosService";
import {
  listFtlPhotosSync,
  fetchFtlPhotos,
  deleteFtlPhoto,
  resolveFtlPhotoPreviewUrl,
  FTL_PHOTOS_EVENT,
} from "../utils/ftlPhotosService";
import {
  isNavigatorOnline,
  isLikelyNetworkError,
  enqueueOfflineAction,
} from "../utils/offlineSyncService";

const fmtHM = (iso) => {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    const m = String(iso).match(/(\d{2}:\d{2})/);
    return m ? m[1] : "—";
  }
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(
    d.getUTCMinutes()
  ).padStart(2, "0")}`;
};

const isFlightCompleted = (f) => {
  const a = f?.actual || {};
  return Boolean(a.std && a.sta && !a.cancelled && f?.status !== "CANCELLED");
};

const doesPhotoMatchFlight = (photo, flight) => {
  if (!photo || !flight) return false;
  if (photo.flightId && flight.id && String(photo.flightId) === String(flight.id)) {
    return true;
  }
  const pNo = String(photo.flightNo || "").trim().toLowerCase().replace(/\s+/g, "");
  const fNo = String(flight.flightNo || "").trim().toLowerCase().replace(/\s+/g, "");
  if (!pNo || !fNo || pNo !== fNo) return false;
  const fDate = String(flight.actual?.std || flight.std || flight.date || "").slice(0, 10);
  const fSchedDate = String(flight.std || flight.date || "").slice(0, 10);
  const pDate = String(photo.flightDate || photo.capturedAt || "").slice(0, 10);
  if (pDate && (pDate === fDate || pDate === fSchedDate)) return true;
  const pDep = String(photo.dep || "").trim().toUpperCase();
  const pArr = String(photo.arr || "").trim().toUpperCase();
  const fDep = String(flight.dep || "").trim().toUpperCase();
  const fArr = String(flight.arr || "").trim().toUpperCase();
  return Boolean(!pDate && pDep && pArr && pDep === fDep && pArr === fArr);
};

export function JourneyLogModule({
  flights = [],
  setFlights,
  fleet = [],
  crew = [],
  user,
  lang = "en",
  langMode,
  setSyncStatus,
}) {
  const resolvedMode = normalizeLangMode(langMode || lang);
  const isRtl = resolvedMode !== "en";
  const lbl = useCallback(
    (ar, en) => biText(resolvedMode, ar, en),
    [resolvedMode]
  );

  const [search, setSearch] = useState("");
  const [filterMode, setFilterMode] = useState("all"); // all | pending | completed | with-photos
  const [editingFlight, setEditingFlight] = useState(null);
  const [jlPhotos, setJlPhotos] = useState(() => listJlPhotosSync() || []);
  const [ftlPhotos, setFtlPhotos] = useState(() => listFtlPhotosSync() || []);
  const [refreshingPhotos, setRefreshingPhotos] = useState(false);
  const [showAllArchive, setShowAllArchive] = useState(false);
  const [expandedFlightId, setExpandedFlightId] = useState(null);
  const [previewPhoto, setPreviewPhoto] = useState(null);

  const canEditJl = useMemo(() => {
    if (!user) return false;
    return (
      checkPerm(user, "schedule.jl_edit") ||
      checkPerm(user, "schedule.edit") ||
      checkPerm(user, "portal.journey_log")
    );
  }, [user]);

  const canDeletePhoto = useMemo(() => {
    if (!user) return false;
    return (
      checkPerm(user, "schedule.jl_edit") ||
      checkPerm(user, "schedule.edit")
    );
  }, [user]);

  const refreshPhotos = useCallback(
    async (silent = false) => {
      if (!silent) setRefreshingPhotos(true);
      try {
        const [jl, ftl] = await Promise.all([
          fetchJlPhotos().catch(() => listJlPhotosSync() || []),
          fetchFtlPhotos().catch(() => listFtlPhotosSync() || []),
        ]);
        if (Array.isArray(jl)) setJlPhotos(jl);
        if (Array.isArray(ftl)) setFtlPhotos(ftl);
        if (!silent) {
          showToast(
            lbl("تم تحديث صور ماي سكجول", "My Schedule photos refreshed"),
            "success"
          );
        }
      } finally {
        if (!silent) setRefreshingPhotos(false);
      }
    },
    [lbl]
  );

  useEffect(() => {
    refreshPhotos(true);
    const onJl = () => setJlPhotos(listJlPhotosSync() || []);
    const onFtl = () => setFtlPhotos(listFtlPhotosSync() || []);
    window.addEventListener(JL_PHOTOS_EVENT, onJl);
    window.addEventListener(FTL_PHOTOS_EVENT, onFtl);
    return () => {
      window.removeEventListener(JL_PHOTOS_EVENT, onJl);
      window.removeEventListener(FTL_PHOTOS_EVENT, onFtl);
    };
  }, [refreshPhotos]);

  const sortedFlights = useMemo(() => {
    return [...(flights || [])].sort(
      (a, b) =>
        new Date(b.std || 0).getTime() - new Date(a.std || 0).getTime()
    );
  }, [flights]);

  const stats = useMemo(() => {
    let pending = 0;
    let completed = 0;
    let withPhotos = 0;
    sortedFlights.forEach((f) => {
      if (isFlightCompleted(f)) completed++;
      else pending++;
      const hasJl = (jlPhotos || []).some((p) => doesPhotoMatchFlight(p, f));
      const hasFtl = (ftlPhotos || []).some((p) => doesPhotoMatchFlight(p, f));
      if (hasJl || hasFtl) withPhotos++;
    });
    return {
      all: sortedFlights.length,
      pending,
      completed,
      withPhotos,
      totalPhotos: (jlPhotos?.length || 0) + (ftlPhotos?.length || 0),
    };
  }, [sortedFlights, jlPhotos, ftlPhotos]);

  const filteredFlights = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sortedFlights.filter((f) => {
      const done = isFlightCompleted(f);
      if (filterMode === "pending" && done) return false;
      if (filterMode === "completed" && !done) return false;
      if (filterMode === "with-photos") {
        const hasJl = (jlPhotos || []).some((p) => doesPhotoMatchFlight(p, f));
        const hasFtl = (ftlPhotos || []).some((p) => doesPhotoMatchFlight(p, f));
        if (!hasJl && !hasFtl) return false;
      }
      if (!q) return true;
      return (
        String(f.flightNo || "").toLowerCase().includes(q) ||
        String(f.dep || "").toLowerCase().includes(q) ||
        String(f.arr || "").toLowerCase().includes(q) ||
        String(f.acft || "").toLowerCase().includes(q) ||
        String(f.std || "").slice(0, 10).includes(q)
      );
    });
  }, [sortedFlights, search, filterMode, jlPhotos, ftlPhotos]);

  const unlinkedJlPhotos = useMemo(
    () =>
      (jlPhotos || []).filter(
        (p) => !sortedFlights.some((f) => doesPhotoMatchFlight(p, f))
      ),
    [jlPhotos, sortedFlights]
  );

  const unlinkedFtlPhotos = useMemo(
    () =>
      (ftlPhotos || []).filter(
        (p) => !sortedFlights.some((f) => doesPhotoMatchFlight(p, f))
      ),
    [ftlPhotos, sortedFlights]
  );

  const handleSaveFlight = async (updatedFlight) => {
    if (!canEditJl) {
      throw new Error(lbl("لا تملك صلاحية تعديل سجل الرحلة", "No permission to edit Journey Log"));
    }
    const autoStatus = computeAutoStatus(updatedFlight);
    const finalFlight = {
      ...updatedFlight,
      status: autoStatus,
      actual: { ...(updatedFlight.actual || {}) },
    };

    const persistOfflineFlight = () => {
      setFlights?.((prev) => {
        if (!Array.isArray(prev)) return prev;
        const next = prev.map((f) =>
          String(f.id) === String(finalFlight.id) ? finalFlight : f
        );
        writeSheetCache("Flights", next);
        return next;
      });
      enqueueOfflineAction({
        type: "UPDATE_FLIGHT",
        key: String(finalFlight.id),
        payload: { id: finalFlight.id, flight: finalFlight },
        labelAr: `حفظ سجل الرحلة ${finalFlight.flightNo || ""}`.trim(),
        labelEn: `Save Journey Log ${finalFlight.flightNo || ""}`.trim(),
      });
      setSyncStatus?.("offline");
      showToast(
        lbl(
          "تم حفظ سجل الرحلة محلياً وسيُرفع تلقائياً عند عودة الاتصال",
          "Flight log saved offline and will sync when reconnected"
        ),
        "info"
      );
    };

    if (!isNavigatorOnline()) {
      persistOfflineFlight();
      return;
    }

    setSyncStatus?.("syncing");
    try {
      const apiResponse = await flightsAPI.update(finalFlight.id, finalFlight);
      const savedFlight = {
        ...finalFlight,
        ...(apiResponse || {}),
        id: finalFlight.id,
        actual: { ...(apiResponse?.actual || {}), ...finalFlight.actual },
      };
      setFlights?.((prev) => {
        if (!Array.isArray(prev)) return prev;
        const next = prev.map((f) =>
          String(f.id) === String(savedFlight.id) ? savedFlight : f
        );
        writeSheetCache("Flights", next);
        return next;
      });
      setSyncStatus?.("synced");
      showToast(lbl("تم حفظ سجل الرحلة بنجاح", "Journey Log saved"), "success");
    } catch (err) {
      if (!isNavigatorOnline() || isLikelyNetworkError(err)) {
        persistOfflineFlight();
        return;
      }
      setSyncStatus?.("error");
      throw err;
    }
  };

  const handleDeletePhoto = async (kind, photoId) => {
    const ok = await confirmAction(
      lbl(
        "هل أنت متأكد من حذف هذه الصورة نهائياً؟",
        "Are you sure you want to permanently delete this photo?"
      ),
      lbl("حذف الصورة", "Delete Photo")
    );
    if (!ok) return;
    try {
      if (kind === "JL") {
        await deleteJlPhoto(photoId);
        setJlPhotos(listJlPhotosSync() || []);
      } else {
        await deleteFtlPhoto(photoId);
        setFtlPhotos(listFtlPhotosSync() || []);
      }
      showToast(lbl("تم حذف الصورة", "Photo deleted"), "success");
    } catch {
      showToast(lbl("تعذر حذف الصورة", "Failed to delete photo"), "error");
    }
  };

  const renderPhotoRow = (p, kind, fallbackDate = "—") => {
    const isJl = kind === "JL";
    const imgUrl = isJl
      ? resolveJlPhotoPreviewUrl(p)
      : resolveFtlPhotoPreviewUrl(p);
    const photoName =
      p.fileName ||
      `${isJl ? "JL" : "TFL"}_${p.flightNo || "FLT"}_${p.flightDate || fallbackDate}.jpg`;
    const refLabel = isJl ? p.tflNo : p.ftlNo || p.tflNo || p.reference;
    const displayKind = isJl ? "JL" : "TFL";
    const capturedDate = p.capturedAt
      ? String(p.capturedAt).slice(0, 10)
      : p.flightDate || fallbackDate;

    return (
      <div
        key={`${kind}-${p.id}`}
        className="flex items-center justify-between gap-2 p-1.5 rounded-lg border"
        style={{
          backgroundColor: "var(--bg-card)",
          borderColor: isJl
            ? "rgba(14, 165, 233, 0.28)"
            : "rgba(245, 158, 11, 0.28)",
        }}
      >
        <button
          type="button"
          onClick={() =>
            setPreviewPhoto({
              name: photoName,
              url: imgUrl,
              kind,
              flightNo: p.flightNo,
              uploadedBy: p.uploadedBy,
              capturedDate,
              notes: p.notes,
            })
          }
          className="flex items-center gap-2.5 min-w-0 flex-1 text-start cursor-pointer"
        >
          <div className="w-12 h-10 rounded overflow-hidden bg-slate-900 shrink-0 relative">
            {imgUrl && (
              <img
                src={imgUrl}
                alt={photoName}
                className="w-full h-full object-cover"
              />
            )}
            <span
              className={`absolute bottom-0 start-0 px-1 text-white text-[8px] font-bold ${
                isJl ? "bg-sky-600/90" : "bg-amber-600/90"
              }`}
            >
              {displayKind}
            </span>
          </div>
          <div className="min-w-0">
            <div
              className="text-[11.5px] font-bold truncate"
              style={{ color: "var(--text-primary)" }}
            >
              {refLabel
                ? `${displayKind} · #${refLabel}`
                : isJl
                ? lbl("صورة جورني لوق (JL)", "Journey Log Photo (JL)")
                : lbl("صورة TFL", "TFL Photo")}
              {p.flightNo ? (
                <span
                  className="font-mono text-[10.5px] ms-1.5 font-semibold"
                  style={{ color: "var(--brand-primary)" }}
                >
                  {p.flightNo}
                </span>
              ) : null}
            </div>
            <div
              className="text-[10px] truncate"
              style={{ color: "var(--text-muted)" }}
            >
              {lbl("بواسطة:", "By:")}{" "}
              {p.uploadedBy || lbl("طاقم", "Crew")} ·{" "}
              <span className="font-mono">{capturedDate}</span>
              {p.notes ? ` · ${p.notes}` : ""}
            </div>
          </div>
        </button>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() =>
              setPreviewPhoto({
                name: photoName,
                url: imgUrl,
                kind,
                flightNo: p.flightNo,
                uploadedBy: p.uploadedBy,
                capturedDate,
                notes: p.notes,
              })
            }
            className="min-h-[34px] px-2 rounded-lg bg-sky-500/15 text-sky-500 hover:bg-sky-500/25 text-[10.5px] font-bold flex items-center cursor-pointer"
            title={lbl("عرض الصورة", "View")}
          >
            <Eye className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() =>
              downloadPhotoAsset(imgUrl, photoName).catch(() =>
                showToast(lbl("تعذر تحميل الصورة", "Download failed"), "error")
              )
            }
            className="min-h-[34px] px-2 rounded-lg bg-emerald-500/15 text-emerald-500 hover:bg-emerald-500/25 text-[10.5px] font-bold flex items-center cursor-pointer"
            title={lbl("تحميل الصورة", "Download")}
          >
            <Download className="w-3.5 h-3.5" />
          </button>
          {canDeletePhoto && (
            <button
              type="button"
              onClick={() => handleDeletePhoto(kind, p.id)}
              className="min-h-[34px] px-2 rounded-lg bg-rose-500/15 text-rose-500 hover:bg-rose-500/25 text-[10.5px] font-bold flex items-center cursor-pointer"
              title={lbl("حذف الصورة", "Delete")}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    );
  };

  const getFlightPhotos = useCallback(
    (f) => {
      const flightJl = (jlPhotos || []).filter((p) => doesPhotoMatchFlight(p, f));
      const flightFtl = (ftlPhotos || []).filter((p) => doesPhotoMatchFlight(p, f));
      return { flightJl, flightFtl, total: flightJl.length + flightFtl.length };
    },
    [jlPhotos, ftlPhotos]
  );

  return (
    <div dir={isRtl ? "rtl" : "ltr"} className="space-y-4">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0 shadow-sm"
            style={{
              background:
                "var(--brand-gradient, linear-gradient(135deg, #16325c 0%, #0284c7 100%))",
            }}
          >
            <ClipboardCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1
              className="text-lg sm:text-xl font-bold tracking-tight truncate"
              style={{ color: "var(--text-primary)" }}
            >
              {lbl("جورني لوق — سجل الرحلات الفعلي", "Journey Log")}
            </h1>
            <p
              className="text-xs truncate"
              style={{ color: "var(--text-muted)" }}
            >
              {lbl(
                "إدارة سجلات الرحلات الفعلية وصور JL و TFL المربوطة من ماي سكجول",
                "Actual flight logs and JL & TFL photos synced from My Schedule"
              )}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => refreshPhotos(false)}
          disabled={refreshingPhotos}
          className="min-h-[38px] px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition shrink-0 cursor-pointer hover:opacity-90 disabled:opacity-60"
          style={{
            backgroundColor: "var(--bg-card)",
            borderColor: "var(--border-default)",
            color: "var(--text-primary)",
          }}
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${refreshingPhotos ? "animate-spin" : ""}`}
            style={{ color: "var(--brand-primary)" }}
          />
          <span>{lbl("تحديث الصور", "Refresh Photos")}</span>
        </button>
      </div>

      {/* Interactive 4-Column KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        {[
          {
            id: "all",
            label: lbl("إجمالي الرحلات", "Total Flights"),
            value: stats.all,
            accent: "var(--brand-primary)",
            icon: Plane,
          },
          {
            id: "pending",
            label: lbl("بانتظار الإدخال", "Pending Logs"),
            value: stats.pending,
            accent: "#d97706",
            icon: AlertCircle,
          },
          {
            id: "completed",
            label: lbl("رحلات مكتملة", "Logged Flights"),
            value: stats.completed,
            accent: "#059669",
            icon: CheckCircle2,
          },
          {
            id: "with-photos",
            label: lbl("رحلات بها صور", "With Photos"),
            value: stats.withPhotos,
            sub: lbl(`${stats.totalPhotos} صورة`, `${stats.totalPhotos} total`),
            accent: "#0284c7",
            icon: Camera,
          },
        ].map((kpi) => {
          const active = filterMode === kpi.id;
          const KIcon = kpi.icon;
          return (
            <button
              key={kpi.id}
              type="button"
              onClick={() => setFilterMode(kpi.id)}
              className="rounded-xl border p-3 sm:p-3.5 text-start flex items-center justify-between gap-2 transition cursor-pointer"
              style={{
                backgroundColor: "var(--bg-card)",
                borderColor: active ? kpi.accent : "var(--border-default)",
                boxShadow: active ? `0 0 0 1px ${kpi.accent}` : undefined,
              }}
            >
              <div className="min-w-0">
                <div
                  className="text-[11px] font-semibold truncate"
                  style={{ color: "var(--text-muted)" }}
                >
                  {kpi.label}
                </div>
                <div className="flex items-baseline gap-1.5 mt-0.5">
                  <span
                    className="text-xl sm:text-2xl font-black font-mono tabular-nums tracking-tight"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {kpi.value}
                  </span>
                  {kpi.sub && (
                    <span
                      className="text-[10.5px] font-mono font-semibold truncate"
                      style={{ color: "var(--text-muted)" }}
                    >
                      · {kpi.sub}
                    </span>
                  )}
                </div>
              </div>
              <KIcon
                className="w-5 h-5 shrink-0 opacity-85"
                style={{ color: kpi.accent }}
              />
            </button>
          );
        })}
      </div>

      {/* Unified Search & Filter Toolbar */}
      <div
        className="rounded-xl p-3 border flex flex-col lg:flex-row lg:items-center gap-2.5"
        style={{
          backgroundColor: "var(--bg-card)",
          borderColor: "var(--border-default)",
        }}
      >
        <div className="relative flex-1 min-w-0">
          <Search
            className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none"
            style={{ color: "var(--text-muted)" }}
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={lbl(
              "ابحث برقم الرحلة، الطائرة، المطار، أو التاريخ...",
              "Search by flight no, aircraft, airport, or date..."
            )}
            className="w-full min-h-[38px] ps-9 pe-8 rounded-lg border text-xs sm:text-sm outline-none focus:ring-2 focus:ring-sky-500/25"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-default)",
              color: "var(--text-primary)",
            }}
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="p-1 rounded-md absolute top-1/2 -translate-y-1/2 end-2 cursor-pointer hover:opacity-70"
              style={{ color: "var(--text-muted)" }}
              aria-label={lbl("مسح البحث", "Clear search")}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {[
            { id: "all", label: lbl("الكل", "All"), count: stats.all },
            { id: "pending", label: lbl("معلقة", "Pending"), count: stats.pending },
            { id: "completed", label: lbl("مكتملة", "Logged"), count: stats.completed },
            { id: "with-photos", label: lbl("بها صور", "With Photos"), count: stats.withPhotos },
          ].map((tabItem) => {
            const active = filterMode === tabItem.id;
            return (
              <button
                key={tabItem.id}
                type="button"
                onClick={() => setFilterMode(tabItem.id)}
                className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer border ${
                  active ? "text-white border-transparent shadow-sm" : ""
                }`}
                style={
                  active
                    ? { backgroundColor: "var(--brand-primary)" }
                    : {
                        backgroundColor: "var(--bg-app)",
                        borderColor: "var(--border-default)",
                        color: "var(--text-muted)",
                      }
                }
              >
                <span>{tabItem.label}</span>
                <span className="font-mono text-[11px] tabular-nums opacity-80">
                  {tabItem.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Empty State */}
      {filteredFlights.length === 0 ? (
        <div
          className="rounded-xl p-12 border text-center space-y-2"
          style={{
            backgroundColor: "var(--bg-card)",
            borderColor: "var(--border-default)",
          }}
        >
          <ClipboardCheck
            className="w-9 h-9 mx-auto opacity-35"
            style={{ color: "var(--text-muted)" }}
          />
          <p
            className="text-sm font-bold"
            style={{ color: "var(--text-primary)" }}
          >
            {lbl("لا توجد رحلات مطابقة للبحث", "No matching flights found")}
          </p>
        </div>
      ) : (
        <>
          {/* ═══ DESKTOP: Modern Operations Table with Expandable Photo Drawers ═══ */}
          <div
            className="hidden lg:block rounded-xl border overflow-hidden"
            style={{
              backgroundColor: "var(--bg-card)",
              borderColor: "var(--border-default)",
            }}
          >
            <div className="overflow-x-auto">
              <table className="w-full text-start border-collapse">
                <thead>
                  <tr
                    className="border-b text-[11px] font-bold uppercase tracking-wider"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      borderColor: "var(--border-default)",
                      color: "var(--text-muted)",
                    }}
                  >
                    <th className="py-2.5 px-4 text-start whitespace-nowrap">{lbl("الرحلة / الطائرة", "Flight · Reg")}</th>
                    <th className="py-2.5 px-3 text-start whitespace-nowrap">{lbl("التاريخ (UTC)", "Date (UTC)")}</th>
                    <th className="py-2.5 px-3 text-start whitespace-nowrap">{lbl("المسار", "Route")}</th>
                    <th className="py-2.5 px-3 text-start whitespace-nowrap">{lbl("المجدول (Z)", "STD / STA")}</th>
                    <th className="py-2.5 px-3 text-start whitespace-nowrap">{lbl("الفعلي / المرجع", "Actual / TFL")}</th>
                    <th className="py-2.5 px-3 text-start whitespace-nowrap">{lbl("الحالة", "Status")}</th>
                    <th className="py-2.5 px-3 text-start whitespace-nowrap">{lbl("صور JL/TFL", "Photos")}</th>
                    <th className="py-2.5 px-4 text-end whitespace-nowrap">{lbl("الإجراء", "Action")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: "var(--border-default)" }}>
                  {filteredFlights.slice(0, 150).map((f) => {
                    const done = isFlightCompleted(f);
                    const a = f.actual || {};
                    const fDate = (a.std || f.std || "").slice(0, 10) || "—";
                    const schedWindow = `${fmtHM(f.std)} → ${fmtHM(f.sta)}`;
                    const actualWindow = done ? `${fmtHM(a.std)} → ${fmtHM(a.sta)}` : null;
                    const { flightJl, flightFtl, total } = getFlightPhotos(f);
                    const isExpanded = expandedFlightId === f.id;

                    return (
                      <React.Fragment key={f.id}>
                        <tr
                          className="transition hover:opacity-95"
                          style={{
                            borderColor: "var(--border-default)",
                            backgroundColor: isExpanded ? "var(--bg-app)" : undefined,
                          }}
                        >
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            <div
                              className="font-mono font-bold text-sm tabular-nums"
                              style={{ color: "var(--text-primary)" }}
                            >
                              {f.flightNo || "—"}
                            </div>
                            <div
                              className="text-[11px] font-mono font-semibold"
                              style={{ color: "var(--brand-primary)" }}
                            >
                              {f.acft || "—"}
                            </div>
                          </td>
                          <td
                            className="py-2.5 px-3 whitespace-nowrap font-mono text-xs tabular-nums"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {fDate}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <div
                              className="inline-flex items-center gap-1.5 font-mono text-xs font-bold tabular-nums"
                              style={{ color: "var(--text-primary)" }}
                            >
                              <span>{f.dep || "—"}</span>
                              <ArrowRight
                                className="w-3.5 h-3.5 shrink-0"
                                style={{ color: "var(--brand-primary)" }}
                              />
                              <span>{f.arr || "—"}</span>
                            </div>
                          </td>
                          <td
                            className="py-2.5 px-3 whitespace-nowrap font-mono text-xs tabular-nums"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {schedWindow}Z
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap font-mono text-xs tabular-nums">
                            {actualWindow ? (
                              <div>
                                <div className="font-bold text-emerald-600 dark:text-emerald-400">
                                  {actualWindow}Z
                                </div>
                                {a.flightLogRef && (
                                  <div
                                    className="text-[10.5px] font-semibold"
                                    style={{ color: "var(--brand-primary)" }}
                                  >
                                    TFL #{a.flightLogRef}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span style={{ color: "var(--text-muted)" }}>—</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1.5 text-xs font-bold ${
                                done
                                  ? "text-emerald-600 dark:text-emerald-400"
                                  : "text-amber-600 dark:text-amber-400"
                              }`}
                            >
                              {done ? (
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              ) : (
                                <AlertCircle className="w-3.5 h-3.5" />
                              )}
                              {done ? lbl("مكتمل", "Logged") : lbl("معلق", "Pending")}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            {total > 0 ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedFlightId(isExpanded ? null : f.id)
                                }
                                className="h-7 px-2.5 rounded-lg border text-[11px] font-mono font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
                                style={{
                                  backgroundColor: isExpanded
                                    ? "var(--brand-primary)"
                                    : "var(--bg-app)",
                                  borderColor: isExpanded
                                    ? "var(--brand-primary)"
                                    : "var(--border-default)",
                                  color: isExpanded ? "#ffffff" : "var(--text-primary)",
                                }}
                              >
                                <Camera className="w-3.5 h-3.5" />
                                <span>
                                  {flightJl.length} / {flightFtl.length}
                                </span>
                                {isExpanded ? (
                                  <ChevronUp className="w-3 h-3" />
                                ) : (
                                  <ChevronDown className="w-3 h-3" />
                                )}
                              </button>
                            ) : (
                              <span
                                className="text-xs font-mono"
                                style={{ color: "var(--text-muted)" }}
                              >
                                —
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap text-end">
                            {canEditJl ? (
                              <button
                                type="button"
                                onClick={() => setEditingFlight(f)}
                                className={`h-8 px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition text-white cursor-pointer ${
                                  done
                                    ? "bg-emerald-600 hover:bg-emerald-700"
                                    : "hover:opacity-90"
                                }`}
                                style={
                                  !done
                                    ? { backgroundColor: "var(--brand-primary)" }
                                    : undefined
                                }
                              >
                                <ClipboardCheck className="w-3.5 h-3.5" />
                                <span>
                                  {done ? lbl("تحديث", "Edit Log") : lbl("إدخال", "Enter Log")}
                                </span>
                              </button>
                            ) : (
                              <span
                                className="text-xs"
                                style={{ color: "var(--text-muted)" }}
                              >
                                {lbl("عرض فقط", "View")}
                              </span>
                            )}
                          </td>
                        </tr>
                        {isExpanded && total > 0 && (
                          <tr
                            style={{
                              backgroundColor: "var(--bg-app)",
                              borderColor: "var(--border-default)",
                            }}
                          >
                            <td colSpan={8} className="p-3.5">
                              <div className="space-y-2">
                                <div
                                  className="text-[11px] font-bold flex items-center gap-2"
                                  style={{ color: "var(--text-muted)" }}
                                >
                                  <ImageIcon
                                    className="w-3.5 h-3.5"
                                    style={{ color: "var(--brand-primary)" }}
                                  />
                                  <span>
                                    {lbl(
                                      `صور ماي سكجول المرفقة بالرحلة ${f.flightNo} (${flightJl.length} JL · ${flightFtl.length} TFL)`,
                                      `My Schedule photos linked to ${f.flightNo} (${flightJl.length} JL · ${flightFtl.length} TFL)`
                                    )}
                                  </span>
                                </div>
                                <div className="grid grid-cols-1 xl:grid-cols-2 gap-2">
                                  {flightJl.map((p) => renderPhotoRow(p, "JL", fDate))}
                                  {flightFtl.map((p) => renderPhotoRow(p, "FTL", fDate))}
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* ═══ MOBILE / TABLET: Compact Stacked Flight Cards ═══ */}
          <div className="lg:hidden space-y-2.5">
            {filteredFlights.slice(0, 100).map((f) => {
              const done = isFlightCompleted(f);
              const a = f.actual || {};
              const fDate = (a.std || f.std || "").slice(0, 10) || "—";
              const schedWindow = `${fmtHM(f.std)} → ${fmtHM(f.sta)}`;
              const actualWindow = done ? `${fmtHM(a.std)} → ${fmtHM(a.sta)}` : null;
              const { flightJl, flightFtl, total } = getFlightPhotos(f);

              return (
                <div
                  key={f.id}
                  className="p-3.5 rounded-xl border space-y-2.5"
                  style={{
                    backgroundColor: "var(--bg-card)",
                    borderColor: "var(--border-default)",
                  }}
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className="font-bold font-mono text-sm tabular-nums"
                          style={{ color: "var(--text-primary)" }}
                        >
                          {f.flightNo || "—"}
                        </span>
                        <span
                          className="text-xs font-mono font-semibold"
                          style={{ color: "var(--brand-primary)" }}
                        >
                          {f.acft || "—"}
                        </span>
                        <span
                          className={`text-[11px] font-bold inline-flex items-center gap-1 ${
                            done
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-amber-600 dark:text-amber-400"
                          }`}
                        >
                          {done ? (
                            <CheckCircle2 className="w-3 h-3" />
                          ) : (
                            <AlertCircle className="w-3 h-3" />
                          )}
                          {done ? lbl("مكتمل", "Logged") : lbl("معلق", "Pending")}
                        </span>
                      </div>

                      <div
                        className="flex items-center gap-1.5 text-xs font-mono font-bold tabular-nums"
                        style={{ color: "var(--text-primary)" }}
                      >
                        <span>{f.dep || "—"}</span>
                        <Plane
                          className="w-3.5 h-3.5"
                          style={{ color: "var(--brand-primary)" }}
                        />
                        <span>{f.arr || "—"}</span>
                        <span
                          className="text-[11px] font-normal ms-1"
                          style={{ color: "var(--text-muted)" }}
                        >
                          · {fDate}
                        </span>
                      </div>

                      <div
                        className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] font-mono tabular-nums"
                        style={{ color: "var(--text-muted)" }}
                      >
                        <span>{schedWindow}Z</span>
                        {actualWindow && (
                          <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                            ACT {actualWindow}Z
                          </span>
                        )}
                        {a.flightLogRef && (
                          <span
                            className="font-bold"
                            style={{ color: "var(--brand-primary)" }}
                          >
                            TFL #{a.flightLogRef}
                          </span>
                        )}
                      </div>
                    </div>

                    {canEditJl && (
                      <button
                        type="button"
                        onClick={() => setEditingFlight(f)}
                        className={`min-h-[40px] px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 shrink-0 text-white cursor-pointer ${
                          done ? "bg-emerald-600" : ""
                        }`}
                        style={
                          !done
                            ? { backgroundColor: "var(--brand-primary)" }
                            : undefined
                        }
                      >
                        <ClipboardCheck className="w-3.5 h-3.5" />
                        <span>{done ? lbl("تحديث", "Edit") : lbl("إدخال", "Log")}</span>
                      </button>
                    )}
                  </div>

                  {total > 0 && (
                    <div
                      className="pt-2 border-t space-y-1.5"
                      style={{ borderColor: "var(--border-default)" }}
                    >
                      <div
                        className="text-[10.5px] font-bold flex items-center gap-1.5"
                        style={{ color: "var(--text-muted)" }}
                      >
                        <Camera
                          className="w-3 h-3"
                          style={{ color: "var(--brand-primary)" }}
                        />
                        <span>
                          {lbl(
                            `JL: ${flightJl.length} · TFL: ${flightFtl.length}`,
                            `JL: ${flightJl.length} · TFL: ${flightFtl.length}`
                          )}
                        </span>
                      </div>
                      {flightJl.map((p) => renderPhotoRow(p, "JL", fDate))}
                      {flightFtl.map((p) => renderPhotoRow(p, "FTL", fDate))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Unlinked Photos Notice (automatically shown if any exist) */}
      {(unlinkedJlPhotos.length > 0 || unlinkedFtlPhotos.length > 0) && (
        <div
          className="rounded-2xl p-4 border space-y-2.5"
          style={{
            backgroundColor: "var(--bg-card)",
            borderColor: "rgba(245, 158, 11, 0.35)",
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <h3
              className="text-xs sm:text-sm font-bold flex items-center gap-1.5 text-amber-500"
            >
              <AlertCircle className="w-4 h-4" />
              {lbl(
                `صور ماي سكجول غير مرتبطة برحلة حالية (${
                  unlinkedJlPhotos.length + unlinkedFtlPhotos.length
                })`,
                `Unlinked My Schedule Photos (${
                  unlinkedJlPhotos.length + unlinkedFtlPhotos.length
                })`
              )}
            </h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {unlinkedJlPhotos.map((p) => renderPhotoRow(p, "JL"))}
            {unlinkedFtlPhotos.map((p) => renderPhotoRow(p, "FTL"))}
          </div>
        </div>
      )}

      {/* Collapsible Full Photo Archive */}
      {stats.totalPhotos > 0 && (
        <div
          className="rounded-2xl border overflow-hidden"
          style={{
            backgroundColor: "var(--bg-card)",
            borderColor: "var(--border-default)",
          }}
        >
          <button
            type="button"
            onClick={() => setShowAllArchive((v) => !v)}
            className="w-full px-4 py-3 flex items-center justify-between gap-2 text-xs sm:text-sm font-bold cursor-pointer"
            style={{ color: "var(--text-primary)" }}
          >
            <span className="flex items-center gap-2">
              <Camera className="w-4 h-4 text-sky-500" />
              {lbl(
                `أرشيف جميع صور JL و TFL (${stats.totalPhotos})`,
                `All JL & TFL Photos Archive (${stats.totalPhotos})`
              )}
            </span>
            {showAllArchive ? (
              <ChevronUp className="w-4 h-4 opacity-60" />
            ) : (
              <ChevronDown className="w-4 h-4 opacity-60" />
            )}
          </button>
          {showAllArchive && (
            <div
              className="p-4 pt-2 border-t grid grid-cols-1 md:grid-cols-2 gap-2"
              style={{ borderColor: "var(--border-default)" }}
            >
              {(jlPhotos || []).map((p) => renderPhotoRow(p, "JL"))}
              {(ftlPhotos || []).map((p) => renderPhotoRow(p, "FTL"))}
            </div>
          )}
        </div>
      )}

      {/* CompleteFlightModal */}
      {editingFlight && (
        <CompleteFlightModal
          flight={editingFlight}
          fleet={fleet}
          crew={crew}
          onClose={() => setEditingFlight(null)}
          onSave={handleSaveFlight}
        />
      )}

      {/* In-App Photo Preview Modal */}
      {previewPhoto && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center p-4"
          style={{
            backgroundColor: "rgba(0,0,0,0.85)",
            backdropFilter: "blur(4px)",
          }}
          onClick={() => setPreviewPhoto(null)}
        >
          <div
            className="rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden border"
            style={{
              backgroundColor: "var(--bg-card)",
              borderColor: "var(--border-default)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="px-4 py-3 flex items-center justify-between gap-2 text-white"
              style={{
                background:
                  "var(--brand-gradient, linear-gradient(135deg, #16325c 0%, #0284c7 100%))",
              }}
            >
              <div className="min-w-0">
                <div className="font-bold text-sm truncate">
                  {previewPhoto.kind} · {previewPhoto.flightNo || previewPhoto.name}
                </div>
                <div className="text-[11px] opacity-85 truncate">
                  {lbl("بواسطة:", "By:")}{" "}
                  {previewPhoto.uploadedBy || lbl("طاقم", "Crew")} ·{" "}
                  {previewPhoto.capturedDate}
                  {previewPhoto.notes ? ` · ${previewPhoto.notes}` : ""}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {previewPhoto.url && (
                  <button
                    type="button"
                    onClick={() =>
                      downloadPhotoAsset(
                        toDisplayImageUrl(previewPhoto.url) || previewPhoto.url,
                        previewPhoto.name || "photo.jpg"
                      ).catch(() =>
                        showToast(lbl("تعذر تحميل الصورة", "Download failed"), "error")
                      )
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{lbl("تحميل", "Download")}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPreviewPhoto(null)}
                  className="p-1.5 rounded-lg hover:bg-white/20 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="flex-1 bg-slate-950 flex items-center justify-center overflow-auto p-3 min-h-[300px]">
              {previewPhoto.url ? (
                <img
                  src={toDisplayImageUrl(previewPhoto.url) || previewPhoto.url}
                  alt={previewPhoto.name}
                  className="max-w-full max-h-[75vh] object-contain rounded-lg"
                />
              ) : (
                <div className="text-slate-400 text-xs">
                  {lbl("الصورة غير متوفرة", "Image unavailable")}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
