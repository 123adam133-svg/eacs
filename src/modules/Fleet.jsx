/* ═══════════════════════════════════════════════════════════
 * FLEET MODULE — Bidirectional Sync with CAMO + Two-Way Docs Editing
 * v5.0 — مربوط بالكامل مع CAMO ذهاباً وإياباً (الطائرات + المستندات + الشهادات)
 * ═══════════════════════════════════════════════════════════ */
import {
  showToast,
  openPreviewModal,
} from "../utils/dialog";
import React, { useState, useMemo } from "react";
import {
  Search,
  Plane,
  Save,
  Paperclip,
  Eye,
  FileDown,
  Check,
  RefreshCw,
  ShieldCheck,
  AlertTriangle,
  LayoutGrid,
  Table,
  List,
  Settings,
  History,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
} from "lucide-react";
import { useT, useAuth, useBiText } from "../contexts";
import { Field } from "../components/ui/Field";
import { Input } from "../components/ui/Input";
import { Select } from "../components/ui/Select";
import { Modal } from "../components/ui/Modal";
import { FullScreenDocumentManager } from "../components/FullScreenDocumentManager";
import { UpdateHistoryModal } from "../components/UpdateHistoryModal";
import { logSafe } from "../utils/audit";
import {
  fmtDate,
  docStatus,
  daysUntil,
  formatFileSize,
  getStatusColor,
} from "../utils/helpers";
import {
  parseDocsList,
  normalizeReg,
  saveAircraftFromFleet,
  saveAircraftDocsBothWays,
  syncAllFleetAndCamo,
} from "../utils/fleetCamoSync";
import { AIRCRAFT_STATUSES, getAircraftStatus } from "../config/constants";
import { can as checkPerm } from "../config/permissions";
import { useLocalStorage } from "../hooks/useLocalStorage";

const cardStyle = {
  backgroundColor: "var(--bg-card)",
  border: "1px solid var(--border-default)",
};

const innerBoxStyle = {
  backgroundColor: "var(--bg-app)",
  border: "1px solid var(--border-default)",
};

export function Fleet({
  fleet = [],
  rawFleet,
  setFleet,
  camoList = [],
  setCamoList,
  melList = [],
  lang = "en",
  setSyncStatus,
  onOpenSettings,
}) {
  const t = useT();
  const lbl = useBiText();
  const { user } = useAuth();

  const canEdit =
    checkPerm(user, "fleet.edit") || checkPerm(user, "camo.edit");
  const canDocsView =
    checkPerm(user, "fleet.docs") || checkPerm(user, "camo.view");
  const canDocsEdit =
    checkPerm(user, "fleet.docs_edit") || checkPerm(user, "camo.edit");
  const canDocsDownload =
    checkPerm(user, "fleet.docs_download") || checkPerm(user, "camo.view");
  const canViewHistory = checkPerm(user, "fleet.history");
  const canManageInSettings =
    checkPerm(user, "settings.fleet_manage") ||
    checkPerm(user, "settings.general_edit") ||
    checkPerm(user, "settings.view");

  const [editing, setEditing] = useState(null);
  const [beforeEditReg, setBeforeEditReg] = useState("");
  const [draft, setDraft] = useState({});
  const [updateReason, setUpdateReason] = useState("");
  const [savingAcft, setSavingAcft] = useState(false);
  const [historyAcft, setHistoryAcft] = useState(null);

  const [docsAcft, setDocsAcft] = useState(null);
  const [docsDraft, setDocsDraft] = useState([]);
  const [certDatesDraft, setCertDatesDraft] = useState({
    coaExpiry: "",
    insuranceExpiry: "",
    noiseCertExpiry: "",
  });
  const [docsUpdateReason, setDocsUpdateReason] = useState("");
  const [docsSaving, setDocsSaving] = useState(false);
  const [syncingBoth, setSyncingBoth] = useState(false);

  const [viewMode, setViewMode] = useLocalStorage("aeroops.fleetView", "cards");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [melOnlyFilter, setMelOnlyFilter] = useState(false);
  const [sortBy, setSortBy] = useLocalStorage("aeroops.fleetSortBy", "reg");
  const [sortDir, setSortDir] = useLocalStorage("aeroops.fleetSortDir", "asc");

  const sourceFleet = rawFleet || fleet;

  const openMelByReg = useMemo(() => {
    const map = {};
    (melList || []).forEach((m) => {
      if (m.status === "OPEN") {
        const key = normalizeReg(m.reg);
        if (key) map[key] = (map[key] || 0) + 1;
      }
    });
    return map;
  }, [melList]);

  const aircraftTypes = useMemo(() => {
    const set = new Set();
    fleet.forEach((a) => {
      const tp = String(a.type || "").trim();
      if (tp) set.add(tp);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [fleet]);

  const filteredFleet = useMemo(() => {
    const list = fleet.filter((a) => {
      const q = search.trim().toLowerCase();
      const matchesSearch =
        !q ||
        `${a.reg || ""} ${a.type || ""} ${a.icaoCode || ""} ${a.manufacturer || ""} ${a.homeBase || ""}`
          .toLowerCase()
          .includes(q);
      const matchesStatus = !statusFilter || a.status === statusFilter;
      const matchesType = !typeFilter || String(a.type || "").trim() === typeFilter;
      const matchesMel = !melOnlyFilter || (openMelByReg[normalizeReg(a.reg)] || 0) > 0;
      return matchesSearch && matchesStatus && matchesType && matchesMel;
    });

    list.sort((a, b) => {
      let cmp = 0;
      if (sortBy === "reg") {
        cmp = String(a.reg || "").localeCompare(String(b.reg || ""), undefined, { numeric: true });
      } else if (sortBy === "type") {
        cmp = String(a.type || "").localeCompare(String(b.type || ""));
      } else if (sortBy === "tah") {
        cmp = (Number(a.tah) || 0) - (Number(b.tah) || 0);
      } else if (sortBy === "tac") {
        cmp = (Number(a.tac) || 0) - (Number(b.tac) || 0);
      } else if (sortBy === "nextCheck") {
        const dA = a.nextCheck ? String(a.nextCheck).slice(0, 10) : "9999-99-99";
        const dB = b.nextCheck ? String(b.nextCheck).slice(0, 10) : "9999-99-99";
        cmp = dA.localeCompare(dB);
      } else if (sortBy === "status") {
        cmp = String(a.status || "").localeCompare(String(b.status || ""));
      }
      return sortDir === "asc" ? cmp : -cmp;
    });
    return list;
  }, [fleet, search, statusFilter, typeFilter, melOnlyFilter, openMelByReg, sortBy, sortDir]);

  const toggleSort = (col) => {
    if (sortBy === col) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(col);
      setSortDir(col === "tah" || col === "tac" ? "desc" : "asc");
    }
  };

  const handleManualSync = async () => {
    setSyncingBoth(true);
    setSyncStatus?.("syncing");
    try {
      await syncAllFleetAndCamo({
        fleet: sourceFleet,
        setFleet,
        camoList,
        setCamoList,
        userName: user?.fullName || "",
      });
      setSyncStatus?.("synced");
      showToast(
        lbl(
          "تمت مزامنة جميع الطائرات والمستندات بين الأسطول و CAMO بنجاح",
          "Synced all aircraft and documents between Fleet & CAMO"
        ),
        "success"
      );
    } catch (e) {
      setSyncStatus?.("error");
      showToast(lbl("فشلت المزامنة: ", "Sync failed: ") + e.message, "error");
    } finally {
      setSyncingBoth(false);
    }
  };

  const openEdit = (a) => {
    if (!canEdit) {
      showToast(lbl("ليس لديك صلاحية تحديث بيانات الطائرة", "No permission to update aircraft"), "warning");
      return;
    }
    setBeforeEditReg(a.reg || "");
    setUpdateReason("");
    setDraft({
      ...a,
      lastCheck: a.lastCheck ? String(a.lastCheck).slice(0, 10) : "",
      nextCheck: a.nextCheck ? String(a.nextCheck).slice(0, 10) : "",
      coaExpiry: a.coaExpiry ? String(a.coaExpiry).slice(0, 10) : "",
      insuranceExpiry: a.insuranceExpiry
        ? String(a.insuranceExpiry).slice(0, 10)
        : "",
      noiseCertExpiry: a.noiseCertExpiry
        ? String(a.noiseCertExpiry).slice(0, 10)
        : "",
      arcExpiry: a.arcExpiry ? String(a.arcExpiry).slice(0, 10) : "",
      radioLicenseExpiry: a.radioLicenseExpiry
        ? String(a.radioLicenseExpiry).slice(0, 10)
        : "",
    });
    setEditing(a.id);
  };

  const save = async () => {
    if (!editing || editing === "new" || !canEdit) {
      showToast(lbl("ليس لديك صلاحية تحديث بيانات الطائرة", "No permission to update aircraft"), "warning");
      return;
    }
    if (!draft.reg) {
      showToast(lbl("يرجى إدخال تسجيل الطائرة", "Please enter aircraft registration"), "warning");
      return;
    }
    setSavingAcft(true);
    setSyncStatus?.("syncing");
    try {
      const { fleetItem } = await saveAircraftFromFleet({
        draft,
        isNew: false,
        beforeReg: beforeEditReg,
        fleet: sourceFleet,
        setFleet,
        camoList,
        setCamoList,
        userName: user?.fullName || "",
        updateContext: {
          user,
          sourceModule: "Fleet",
          reason: updateReason,
        },
      });

      logSafe(
        user,
        "UPDATE",
        "Fleet+CAMO",
        fleetItem.id,
        fleetItem.reg,
        { reg: fleetItem.reg, type: fleetItem.type, status: fleetItem.status, reason: updateReason || undefined }
      );

      setEditing(null);
      setUpdateReason("");
      setSyncStatus?.("synced");
      showToast(
        lbl("تم تحديث البيانات وحفظ سجل التحديثات ومزامنة CAMO بنجاح", "Data updated, history logged & synced with CAMO"),
        "success"
      );
    } catch (e) {
      showToast(lbl("فشل التحديث: ", "Update failed: ") + e.message, "error");
      setSyncStatus?.("error");
    } finally {
      setSavingAcft(false);
    }
  };

  const openDocs = (a) => {
    if (!canDocsView) {
      showToast(lbl("ليس لديك صلاحية عرض المستندات", "No permission to view documents"), "warning");
      return;
    }
    setDocsAcft(a);
    setDocsDraft(parseDocsList(a.attachments));
    setDocsUpdateReason("");
    setCertDatesDraft({
      coaExpiry: a.coaExpiry ? String(a.coaExpiry).slice(0, 10) : "",
      insuranceExpiry: a.insuranceExpiry
        ? String(a.insuranceExpiry).slice(0, 10)
        : "",
      noiseCertExpiry: a.noiseCertExpiry
        ? String(a.noiseCertExpiry).slice(0, 10)
        : "",
    });
  };

  const saveDocs = async (overrideDocs = null, overrideReason = null) => {
    if (!canDocsEdit) {
      showToast(lbl("ليس لديك صلاحية تحديث المستندات", "No permission to update documents"), "warning");
      return;
    }
    if (!docsAcft) return;
    const nextDocsList = Array.isArray(overrideDocs) ? overrideDocs : docsDraft;
    const nextReason =
      overrideReason !== null && overrideReason !== undefined
        ? overrideReason
        : docsUpdateReason;
    setDocsSaving(true);
    setSyncStatus?.("syncing");
    try {
      await saveAircraftDocsBothWays({
        reg: docsAcft.reg,
        docs: nextDocsList,
        certDates: certDatesDraft,
        fleet: sourceFleet,
        setFleet,
        camoList,
        setCamoList,
        userName: user?.fullName || "",
        updateContext: {
          user,
          sourceModule: "Fleet (Docs)",
          reason: nextReason,
        },
      });

      logSafe(
        user,
        "UPDATE",
        "Fleet+CAMO (Documents)",
        docsAcft.id,
        docsAcft.reg,
        { count: nextDocsList.length, reason: nextReason || undefined }
      );
      setDocsAcft(null);
      setDocsDraft([]);
      setDocsUpdateReason("");
      setSyncStatus?.("synced");
      showToast(
        lbl(
          "تم تحديث المستندات والشهادات ومزامنتها مع CAMO بنجاح",
          "Documents & certificates updated and synced with CAMO"
        ),
        "success"
      );
    } catch (e) {
      setSyncStatus?.("error");
      showToast(lbl("فشل الحفظ: ", "Save failed: ") + e.message, "error");
    } finally {
      setDocsSaving(false);
    }
  };

  const hasAnyAction = canEdit || canDocsView;

  const certBadgeColor = (dateStr) => {
    if (!dateStr) return "var(--text-muted)";
    const d = daysUntil(dateStr);
    if (d === null) return "var(--text-muted)";
    if (d < 0) return "#ef4444";
    if (d <= 30) return "#f59e0b";
    return "#10b981";
  };

  const quickStatuses = useMemo(() => {
    const coreKeys = new Set(["AIRWORTHY", "MAINTENANCE", "AOG"]);
    const counts = {};
    fleet.forEach((a) => {
      const k = String(a.status || "").toUpperCase();
      if (k) counts[k] = (counts[k] || 0) + 1;
    });
    return [
      { key: "", label: lbl("الكل", "All"), count: fleet.length, dot: "var(--brand-primary)" },
      ...AIRCRAFT_STATUSES.filter((s) => coreKeys.has(s.key) || (counts[s.key] || 0) > 0).map((s) => ({
        key: s.key,
        label: lbl(s.ar, s.en),
        count: counts[s.key] || 0,
        dot: s.dot,
      })),
    ];
  }, [fleet, lbl]);

  const totalOpenMelFleet = useMemo(
    () => Object.values(openMelByReg).reduce((sum, n) => sum + (n > 0 ? 1 : 0), 0),
    [openMelByReg]
  );

  const hasActiveFilters = Boolean(search || statusFilter || typeFilter || melOnlyFilter);

  const clearAllFilters = () => {
    setSearch("");
    setStatusFilter("");
    setTypeFilter("");
    setMelOnlyFilter(false);
  };

  const renderStatusDotLabel = (statusKey) => {
    const s = getAircraftStatus(statusKey);
    return (
      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold whitespace-nowrap shrink-0" style={{ color: "var(--text-primary)" }}>
        <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: s.dot }} />
        <span>{lbl(s.ar, s.en)}</span>
      </span>
    );
  };

  return (
    <div className="space-y-2 fade-in">
      {/* ═══ Modern Single-Surface Command Header & Single-Row Filters ═══ */}
      <div className="rounded-xl overflow-hidden" style={cardStyle}>
        {/* Slim Top Identity & Actions Strip */}
        <div
          className="px-3 py-2 flex items-center justify-between gap-2 border-b"
          style={{ borderColor: "var(--border-default)" }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <div
              className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
              style={{ background: "var(--brand-gradient)" }}
            >
              <Plane className="w-3.5 h-3.5 text-white" />
            </div>
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="text-sm font-bold tracking-tight truncate" style={{ color: "var(--text-primary)" }}>
                {t.fleet}
              </h2>
              <span className="text-[11px] font-mono tabular-nums font-semibold shrink-0" style={{ color: "var(--text-muted)" }}>
                · {filteredFleet.length}/{fleet.length}
              </span>
              <span className="hidden sm:inline-flex items-center gap-1 text-[10.5px] font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                <ShieldCheck className="w-3 h-3" /> CAMO Sync
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {canEdit && (
              <button
                type="button"
                onClick={handleManualSync}
                disabled={syncingBoth}
                className="h-7 inline-flex items-center gap-1 px-2.5 rounded-lg text-[11px] font-semibold border transition hover:opacity-90 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                style={{
                  borderColor: "var(--border-default)",
                  color: "var(--text-primary)",
                  backgroundColor: "var(--bg-app)",
                }}
                title={lbl("مزامنة الأسطول مع CAMO", "Sync Fleet & CAMO")}
              >
                <RefreshCw className={`w-3 h-3 text-emerald-500 ${syncingBoth ? "animate-spin" : ""}`} />
                <span className="hidden md:inline">{lbl("مزامنة CAMO", "Sync CAMO")}</span>
              </button>
            )}

            <div
              className="inline-flex items-center p-0.5 rounded-lg"
              style={{
                backgroundColor: "var(--bg-app)",
                border: "1px solid var(--border-default)",
              }}
            >
              {[
                { id: "cards", Icon: LayoutGrid, title: lbl("بطاقات", "Cards") },
                { id: "table", Icon: Table, title: lbl("جدول", "Table") },
                { id: "list", Icon: List, title: lbl("قائمة", "List") },
              ].map((v) => {
                const VIcon = v.Icon;
                const active = viewMode === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setViewMode(v.id)}
                    title={v.title}
                    className="h-6 w-7 rounded-md transition flex items-center justify-center cursor-pointer"
                    style={
                      active
                        ? { background: "var(--brand-gradient)", color: "white" }
                        : { color: "var(--text-muted)" }
                    }
                  >
                    <VIcon className="w-3.5 h-3.5" />
                  </button>
                );
              })}
            </div>

            {canManageInSettings && onOpenSettings && (
              <button
                type="button"
                onClick={() => onOpenSettings("fleet-setup")}
                className="h-7 inline-flex items-center gap-1.5 px-2.5 rounded-lg text-[11px] font-semibold border transition hover:opacity-90 cursor-pointer whitespace-nowrap shrink-0"
                style={{
                  borderColor: "var(--border-default)",
                  color: "var(--brand-primary)",
                  backgroundColor: "var(--bg-app)",
                }}
                title={lbl("إضافة أو حذف الطائرات يتم من الإعدادات", "Add / Delete Aircraft in Settings")}
              >
                <Settings className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden md:inline">{lbl("الإضافة والحذف من الإعدادات", "Manage in Settings")}</span>
              </button>
            )}
          </div>
        </div>

        {/* Single-Line Unified Filter Toolbar */}
        <div
          className="px-3 py-1.5 flex items-center gap-1.5 flex-nowrap overflow-x-auto"
          style={{ backgroundColor: "var(--bg-app)" }}
        >
          {/* Search Input */}
          <div className="relative w-44 sm:w-52 shrink-0">
            <Search
              className="w-3.5 h-3.5 absolute top-1/2 -translate-y-1/2 start-2.5 pointer-events-none"
              style={{ color: "var(--text-muted)" }}
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.search || lbl("بحث بالتسجيل، الطراز، القاعدة...", "Search reg, type, base...")}
              className="ps-8 h-7 text-[11px] rounded-lg"
            />
          </div>

          {/* Segmented Status Filter */}
          <div
            className="inline-flex items-center p-0.5 rounded-lg shrink-0"
            style={{
              backgroundColor: "var(--bg-card)",
              border: "1px solid var(--border-default)",
            }}
          >
            {quickStatuses.map((st) => {
              const isSel = statusFilter === st.key;
              return (
                <button
                  key={st.key || "all"}
                  type="button"
                  onClick={() => setStatusFilter(st.key)}
                  className="h-6 px-2 rounded-md text-[11px] font-semibold transition inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  style={
                    isSel
                      ? {
                          backgroundColor: "var(--bg-app)",
                          color: "var(--text-primary)",
                          boxShadow: "var(--shadow-sm)",
                        }
                      : {
                          backgroundColor: "transparent",
                          color: "var(--text-muted)",
                        }
                  }
                >
                  <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: st.dot }} />
                  <span>{st.label}</span>
                  <span
                    className="font-mono tabular-nums font-bold text-[10.5px]"
                    style={{ color: isSel ? st.dot : "var(--text-muted)" }}
                  >
                    {st.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Full Status Select */}
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-auto min-w-[110px] max-w-[145px] h-7 text-[11px] py-0 px-2 rounded-lg shrink-0"
          >
            <option value="">{t.allStatuses || lbl("كل الحالات", "All Statuses")}</option>
            {AIRCRAFT_STATUSES.map((s) => (
              <option key={s.key} value={s.key}>
                {lbl(s.ar, s.en)}
              </option>
            ))}
          </Select>

          {/* Aircraft Type Select */}
          {aircraftTypes.length > 0 && (
            <Select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="w-auto min-w-[100px] max-w-[140px] h-7 text-[11px] py-0 px-2 rounded-lg shrink-0"
            >
              <option value="">{lbl("كل الطرازات", "All Types")}</option>
              {aircraftTypes.map((tp) => (
                <option key={tp} value={tp}>
                  {tp}
                </option>
              ))}
            </Select>
          )}

          {/* Open MEL Filter Toggle */}
          <button
            type="button"
            onClick={() => setMelOnlyFilter((v) => !v)}
            className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold border transition inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer ${
              melOnlyFilter
                ? "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/40"
                : "hover:opacity-85"
            }`}
            style={
              melOnlyFilter
                ? {}
                : {
                    backgroundColor: "var(--bg-card)",
                    borderColor: "var(--border-default)",
                    color: "var(--text-muted)",
                  }
            }
          >
            <AlertTriangle className={`w-3 h-3 ${melOnlyFilter || totalOpenMelFleet > 0 ? "text-amber-500" : ""}`} />
            <span>MEL</span>
            <span className="font-mono tabular-nums font-bold text-[10.5px]">{totalOpenMelFleet}</span>
          </button>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="h-7 px-2.5 rounded-lg text-[11px] font-semibold bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 border border-rose-500/25 whitespace-nowrap shrink-0 cursor-pointer transition"
            >
              {lbl("مسح", "Clear")}
            </button>
          )}

          {/* Sort Control */}
          <div
            className="ms-auto flex items-center gap-1 px-2 rounded-lg h-7 shrink-0"
            style={{
              backgroundColor: "var(--bg-card)",
              border: "1px solid var(--border-default)",
            }}
          >
            <ArrowUpDown className="w-3 h-3 shrink-0" style={{ color: "var(--text-muted)" }} />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="bg-transparent text-[11px] font-semibold focus:outline-none cursor-pointer whitespace-nowrap"
              style={{ color: "var(--text-primary)" }}
            >
              <option value="reg">{t.registration || lbl("التسجيل", "Reg")}</option>
              <option value="type">{t.type || lbl("الطراز", "Type")}</option>
              <option value="tah">{t.tah || "TAH"}</option>
              <option value="tac">{t.tac || "TAC"}</option>
              <option value="nextCheck">{t.nextCheck || lbl("الفحص القادم", "Next Check")}</option>
              <option value="status">{t.status || lbl("الحالة", "Status")}</option>
            </select>
            <button
              type="button"
              onClick={() => setSortDir((d) => (d === "asc" ? "desc" : "asc"))}
              className="p-0.5 rounded transition hover:opacity-80 cursor-pointer"
              style={{ color: "var(--brand-primary)" }}
              title={sortDir === "asc" ? lbl("تصاعدي", "Ascending") : lbl("تنازلي", "Descending")}
            >
              {sortDir === "asc" ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />}
            </button>
          </div>
        </div>
      </div>

      {!hasAnyAction && (
        <div className="px-3 py-1.5 rounded-lg text-[11px] flex items-center gap-2 bg-amber-500/12 border border-amber-500/30 text-amber-600 dark:text-amber-400">
          <Eye className="w-3.5 h-3.5 shrink-0" /> {lbl("وضع العرض فقط — لا يمكنك التعديل", "Read-only mode")}
        </div>
      )}

      {/* ═══ EMPTY STATE ═══ */}
      {filteredFleet.length === 0 && (
        <div
          className="rounded-xl py-8 px-4 text-center space-y-2"
          style={{
            backgroundColor: "var(--bg-card)",
            border: "1px dashed var(--border-default)",
          }}
        >
          <Plane className="w-8 h-8 mx-auto opacity-35" style={{ color: "var(--text-muted)" }} />
          <div className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
            {hasActiveFilters
              ? lbl("لا توجد طائرات مطابقة للفلاتر المحددة", "No aircraft match the active filters")
              : lbl("لا توجد طائرات مسجلة في الأسطول حالياً", "No aircraft registered in fleet yet")}
          </div>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="px-3 py-1 rounded-lg text-[11px] font-semibold text-white cursor-pointer"
              style={{ background: "var(--brand-gradient)" }}
            >
              {lbl("إعادة ضبط الفلاتر", "Reset Filters")}
            </button>
          )}
        </div>
      )}

      {/* ═══ MODERN COMPACT CARDS VIEW ═══ */}
      {filteredFleet.length > 0 && viewMode === "cards" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-2">
          {filteredFleet.map((a) => {
            const docs = parseDocsList(a.attachments);
            const openMelCount = openMelByReg[normalizeReg(a.reg)] || 0;

            return (
              <div
                key={a.id}
                className="rounded-xl p-2.5 flex flex-col justify-between gap-2 transition hover:border-sky-500/40"
                style={cardStyle}
              >
                <div className="space-y-2">
                  {/* Top Registration + Status Row */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="font-bold text-sm font-mono tracking-tight truncate"
                          style={{ color: "var(--text-primary)" }}
                        >
                          {a.reg}
                        </span>
                        {openMelCount > 0 && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/12 text-amber-600 dark:text-amber-400 border border-amber-500/25 font-mono tabular-nums text-[9.5px] font-bold shrink-0">
                            <AlertTriangle className="w-2.5 h-2.5" />
                            {openMelCount} MEL
                          </span>
                        )}
                      </div>
                      <div
                        className="text-[10.5px] flex items-center gap-1 truncate mt-0.5"
                        style={{ color: "var(--text-muted)" }}
                      >
                        <span className="truncate font-medium">{a.type || "—"}</span>
                        {a.icaoCode && (
                          <>
                            <span>·</span>
                            <span className="font-mono shrink-0">{a.icaoCode}</span>
                          </>
                        )}
                        {a.homeBase && (
                          <>
                            <span>·</span>
                            <span className="font-mono shrink-0">{a.homeBase}</span>
                          </>
                        )}
                        {a.maxPax ? (
                          <>
                            <span>·</span>
                            <span className="font-mono tabular-nums shrink-0">{a.maxPax}P</span>
                          </>
                        ) : null}
                      </div>
                    </div>
                    {renderStatusDotLabel(a.status)}
                  </div>

                  {/* Dense 2x2 Telemetry Strip */}
                  <div
                    className="grid grid-cols-2 rounded-lg border overflow-hidden divide-x divide-y text-[10.5px]"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      borderColor: "var(--border-default)",
                    }}
                  >
                    {[
                      { l: t.tah || "TAH", v: a.tah?.toLocaleString() },
                      { l: t.tac || "TAC", v: a.tac?.toLocaleString() },
                      { l: t.lastCheck || "Last", v: a.lastCheck ? fmtDate(a.lastCheck).slice(2) : "—" },
                      { l: t.nextCheck || "Next", v: a.nextCheck ? fmtDate(a.nextCheck).slice(2) : "—" },
                    ].map((it, idx) => (
                      <div
                        key={idx}
                        className="px-2 py-1 flex items-center justify-between gap-1"
                        style={{ borderColor: "var(--border-default)" }}
                      >
                        <span className="text-[9px] font-medium uppercase truncate" style={{ color: "var(--text-muted)" }}>
                          {it.l}
                        </span>
                        <span className="font-bold font-mono tabular-nums text-[10.5px] truncate" style={{ color: "var(--text-primary)" }}>
                          {it.v || "—"}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Statutory Certificates Row (only when present) */}
                  {(a.coaExpiry || a.insuranceExpiry || a.noiseCertExpiry) && (
                    <div
                      className="px-2 py-1 rounded-lg text-[10px] flex items-center justify-between gap-1 border"
                      style={{
                        backgroundColor: "var(--bg-app)",
                        borderColor: "var(--border-default)",
                      }}
                    >
                      <span style={{ color: "var(--text-muted)" }}>
                        COA{" "}
                        <b className="font-mono tabular-nums" style={{ color: certBadgeColor(a.coaExpiry) }}>
                          {a.coaExpiry ? fmtDate(a.coaExpiry).slice(5) : "—"}
                        </b>
                      </span>
                      <span style={{ color: "var(--text-muted)" }}>
                        INS{" "}
                        <b className="font-mono tabular-nums" style={{ color: certBadgeColor(a.insuranceExpiry) }}>
                          {a.insuranceExpiry ? fmtDate(a.insuranceExpiry).slice(5) : "—"}
                        </b>
                      </span>
                      <span style={{ color: "var(--text-muted)" }}>
                        NOISE{" "}
                        <b className="font-mono tabular-nums" style={{ color: certBadgeColor(a.noiseCertExpiry) }}>
                          {a.noiseCertExpiry ? fmtDate(a.noiseCertExpiry).slice(5) : "—"}
                        </b>
                      </span>
                    </div>
                  )}

                  {a.lastUpdatedBy && (
                    <div
                      className="text-[9.5px] flex items-center justify-between gap-1 px-0.5"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <span className="truncate">
                        {lbl("تحديث", "By")}: <b style={{ color: "var(--text-primary)" }}>{a.lastUpdatedBy}</b>
                      </span>
                      <span className="font-mono tabular-nums shrink-0">
                        {a.lastUpdatedAt ? fmtDate(a.lastUpdatedAt).slice(2) : ""}
                      </span>
                    </div>
                  )}
                </div>

                {/* Single-Row Compact Actions */}
                <div
                  className="flex items-center gap-1 pt-1.5 border-t"
                  style={{ borderColor: "var(--border-default)" }}
                >
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => openEdit(a)}
                      className="flex-1 h-6 rounded-md bg-amber-500/12 text-amber-600 dark:text-amber-400 hover:bg-amber-500/20 text-[10.5px] flex items-center justify-center gap-1 font-bold transition cursor-pointer whitespace-nowrap"
                    >
                      <RefreshCw className="w-3 h-3 shrink-0" />
                      <span className="truncate">{lbl("تحديث البيانات", "Update")}</span>
                    </button>
                  )}
                  {canDocsView && (
                    <button
                      type="button"
                      onClick={() => openDocs(a)}
                      className="h-6 px-2 rounded-md bg-purple-500/12 text-purple-600 dark:text-purple-400 hover:bg-purple-500/20 text-[10.5px] flex items-center justify-center gap-1 font-bold transition cursor-pointer shrink-0"
                      title={lbl("المستندات", "Documents")}
                    >
                      <Paperclip className="w-3 h-3" />
                      <span className="font-mono tabular-nums">{docs.length}</span>
                    </button>
                  )}
                  {canViewHistory && (
                    <button
                      type="button"
                      onClick={() => setHistoryAcft(a)}
                      className="h-6 px-2 rounded-md bg-sky-500/12 text-sky-600 dark:text-sky-400 hover:bg-sky-500/20 text-[10.5px] flex items-center justify-center gap-0.5 font-bold transition cursor-pointer shrink-0"
                      title={lbl("سجل التحديثات", "Update History")}
                    >
                      <History className="w-3 h-3" />
                      {(a.updateHistory || []).length > 0 && (
                        <span className="font-mono tabular-nums text-[9.5px]">{(a.updateHistory || []).length}</span>
                      )}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ═══ HIGH-DENSITY TABLE VIEW ═══ */}
      {filteredFleet.length > 0 && viewMode === "table" && (
        <div className="overflow-x-auto rounded-xl" style={cardStyle}>
          <table className="w-full text-xs">
            <thead
              className="select-none"
              style={{
                backgroundColor: "var(--bg-app)",
                borderBottom: "1px solid var(--border-default)",
              }}
            >
              <tr>
                <th
                  className="px-2.5 py-2 text-start font-semibold w-10 text-[11px]"
                  style={{ color: "var(--text-muted)" }}
                >
                  #
                </th>
                {[
                  { id: "reg", label: t.registration || "Reg" },
                  { id: "type", label: t.type || "Type" },
                  { id: "status", label: t.status || "Status" },
                  { id: "tah", label: t.tah || "TAH" },
                  { id: "tac", label: t.tac || "TAC" },
                  { id: null, label: t.lastCheck || "Last Check" },
                  { id: "nextCheck", label: t.nextCheck || "Next Check" },
                  { id: null, label: lbl("COA", "COA Expiry") },
                  { id: null, label: "MEL" },
                  { id: null, label: lbl("مستندات", "Docs") },
                ].map((col, idx) => (
                  <th
                    key={`${col.label}-${idx}`}
                    onClick={() => (col.id ? toggleSort(col.id) : null)}
                    className="px-2.5 py-2 text-start font-semibold text-[11px] whitespace-nowrap"
                    style={{
                      color: "var(--text-primary)",
                      cursor: col.id ? "pointer" : "default",
                    }}
                  >
                    <div className="flex items-center gap-1">
                      <span>{col.label}</span>
                      {col.id && sortBy === col.id && (
                        <span style={{ color: "var(--brand-primary)" }}>
                          {sortDir === "asc" ? "↑" : "↓"}
                        </span>
                      )}
                    </div>
                  </th>
                ))}
                <th
                  className="px-2.5 py-2 text-end font-semibold text-[11px] whitespace-nowrap"
                  style={{ color: "var(--text-primary)" }}
                >
                  {t.actions || lbl("الإجراءات", "Actions")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: "var(--border-default)" }}>
              {filteredFleet.map((a, idx) => {
                const docs = parseDocsList(a.attachments);
                const openMelCount = openMelByReg[normalizeReg(a.reg)] || 0;
                return (
                  <tr
                    key={a.id}
                    className="transition hover:bg-slate-50/80 dark:hover:bg-slate-800/35"
                    style={{ borderColor: "var(--border-default)" }}
                  >
                    <td
                      className="px-2.5 py-1.5 font-mono tabular-nums text-[11px]"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {idx + 1}
                    </td>
                    <td
                      className="px-2.5 py-1.5 font-bold font-mono whitespace-nowrap"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {a.reg}
                    </td>
                    <td
                      className="px-2.5 py-1.5 whitespace-nowrap"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {a.type || "—"}
                    </td>
                    <td className="px-2.5 py-1.5 whitespace-nowrap">
                      {renderStatusDotLabel(a.status)}
                    </td>
                    <td
                      className="px-2.5 py-1.5 font-mono tabular-nums text-[11px] whitespace-nowrap"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {a.tah?.toLocaleString() || "—"}
                    </td>
                    <td
                      className="px-2.5 py-1.5 font-mono tabular-nums text-[11px] whitespace-nowrap"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {a.tac?.toLocaleString() || "—"}
                    </td>
                    <td
                      className="px-2.5 py-1.5 font-mono tabular-nums text-[11px] whitespace-nowrap"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {a.lastCheck ? fmtDate(a.lastCheck) : "—"}
                    </td>
                    <td
                      className="px-2.5 py-1.5 font-mono tabular-nums text-[11px] whitespace-nowrap"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {a.nextCheck ? fmtDate(a.nextCheck) : "—"}
                    </td>
                    <td
                      className="px-2.5 py-1.5 text-[11px] font-mono tabular-nums font-semibold whitespace-nowrap"
                      style={{ color: certBadgeColor(a.coaExpiry) }}
                    >
                      {a.coaExpiry ? fmtDate(a.coaExpiry) : "—"}
                    </td>
                    <td className="px-2.5 py-1.5 whitespace-nowrap">
                      {openMelCount > 0 ? (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/12 text-amber-600 dark:text-amber-400 font-mono tabular-nums text-[10px] font-bold">
                          <AlertTriangle className="w-2.5 h-2.5" /> {openMelCount}
                        </span>
                      ) : (
                        <span className="font-mono text-[11px]" style={{ color: "var(--text-muted)" }}>—</span>
                      )}
                    </td>
                    <td className="px-2.5 py-1.5 whitespace-nowrap">
                      {canDocsView ? (
                        <button
                          type="button"
                          onClick={() => openDocs(a)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-purple-500/12 text-purple-600 dark:text-purple-400 hover:bg-purple-500/20 text-[11px] font-bold transition cursor-pointer"
                        >
                          <Paperclip className="w-3 h-3" /> {docs.length}
                        </button>
                      ) : (
                        <span className="font-mono tabular-nums text-[11px]" style={{ color: "var(--text-muted)" }}>
                          {docs.length}
                        </span>
                      )}
                    </td>
                    <td className="px-2.5 py-1.5 text-end whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1">
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => openEdit(a)}
                            className="h-6 px-2 rounded-md bg-amber-500/12 text-amber-600 dark:text-amber-400 hover:bg-amber-500/20 text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer"
                            title={lbl("تحديث البيانات", "Update Data")}
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span className="hidden xl:inline">{lbl("تحديث", "Update")}</span>
                          </button>
                        )}
                        {canViewHistory && (
                          <button
                            type="button"
                            onClick={() => setHistoryAcft(a)}
                            className="h-6 px-2 rounded-md bg-sky-500/12 text-sky-600 dark:text-sky-400 hover:bg-sky-500/20 text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer"
                            title={lbl("سجل التحديثات", "Update History")}
                          >
                            <History className="w-3 h-3" />
                            {(a.updateHistory || []).length > 0 && (
                              <span className="font-mono tabular-nums text-[10px]">{(a.updateHistory || []).length}</span>
                            )}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* ═══ COMPACT LIST VIEW ═══ */}
      {filteredFleet.length > 0 && viewMode === "list" && (
        <div
          className="rounded-xl divide-y overflow-hidden"
          style={{ ...cardStyle, borderColor: "var(--border-default)" }}
        >
          {filteredFleet.map((a) => {
            const docs = parseDocsList(a.attachments);
            const openMelCount = openMelByReg[normalizeReg(a.reg)] || 0;
            return (
              <div
                key={a.id}
                className="px-3 py-2 flex flex-wrap sm:flex-nowrap items-center gap-2.5 transition hover:bg-slate-50/80 dark:hover:bg-slate-800/35"
              >
                <div
                  className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                  style={{ background: "var(--brand-gradient)" }}
                >
                  <Plane className="w-4 h-4 text-white" />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-bold text-xs font-mono" style={{ color: "var(--text-primary)" }}>
                      {a.reg}
                    </span>
                    <span className="text-[11px] truncate" style={{ color: "var(--text-muted)" }}>
                      {a.type || "—"} {a.homeBase ? `· ${a.homeBase}` : ""}
                    </span>
                    {openMelCount > 0 && (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/12 text-amber-600 dark:text-amber-400 font-mono tabular-nums text-[9.5px] font-bold shrink-0">
                        <AlertTriangle className="w-2.5 h-2.5" /> {openMelCount} MEL
                      </span>
                    )}
                  </div>
                  <div
                    className="text-[11px] font-mono tabular-nums truncate mt-0.5"
                    style={{ color: "var(--text-muted)" }}
                  >
                    TAH: {a.tah?.toLocaleString() || "—"} · TAC: {a.tac?.toLocaleString() || "—"}
                    {a.nextCheck ? ` · Next: ${fmtDate(a.nextCheck)}` : ""}
                    {a.coaExpiry ? ` · COA: ${fmtDate(a.coaExpiry)}` : ""}
                    {a.lastUpdatedBy ? ` · ${lbl("تحديث", "By")}: ${a.lastUpdatedBy}` : ""}
                  </div>
                </div>

                <div className="shrink-0">
                  {renderStatusDotLabel(a.status)}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {canDocsView && (
                    <button
                      type="button"
                      onClick={() => openDocs(a)}
                      className="h-7 px-2 rounded-lg bg-purple-500/12 text-purple-600 dark:text-purple-400 hover:bg-purple-500/20 text-[11px] font-bold flex items-center gap-1 transition cursor-pointer"
                    >
                      <Paperclip className="w-3 h-3" /> {docs.length}
                    </button>
                  )}
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => openEdit(a)}
                      className="h-7 px-2.5 rounded-lg bg-amber-500/12 text-amber-600 dark:text-amber-400 hover:bg-amber-500/20 text-[11px] font-bold flex items-center gap-1 transition cursor-pointer whitespace-nowrap"
                    >
                      <RefreshCw className="w-3 h-3" /> {lbl("تحديث", "Update")}
                    </button>
                  )}
                  {canViewHistory && (
                    <button
                      type="button"
                      onClick={() => setHistoryAcft(a)}
                      className="h-7 px-2 rounded-lg bg-sky-500/12 text-sky-600 dark:text-sky-400 hover:bg-sky-500/20 text-[11px] font-bold flex items-center gap-1 transition cursor-pointer"
                      title={lbl("سجل التحديثات", "Update History")}
                    >
                      <History className="w-3 h-3" />
                      {(a.updateHistory || []).length > 0 && (
                        <span className="font-mono tabular-nums text-[10px]">{(a.updateHistory || []).length}</span>
                      )}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ═══ FULL-PAGE ULTRA-COMPACT UPDATE AIRCRAFT DATA SCREEN ═══ */}
      <Modal
        open={!!editing}
        title={`${lbl("تحديث بيانات الطائرة", "Update Aircraft Data")}${draft.reg ? ` — ${draft.reg}` : ""}`}
        onClose={() => setEditing(null)}
        size="screen"
        footer={
          <>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer"
              style={{
                border: "1px solid var(--border-default)",
                color: "var(--text-muted)",
              }}
            >
              {t.cancel}
            </button>
            <button
              type="button"
              onClick={save}
              disabled={savingAcft}
              className="px-4 py-1.5 rounded-lg text-xs font-bold text-white flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              style={{
                background: "var(--brand-gradient)",
                boxShadow: "var(--shadow-md)",
              }}
            >
              <Save className="w-3.5 h-3.5" /> {savingAcft ? "..." : lbl("حفظ التحديث", "Save Update")}
            </button>
          </>
        }
      >
        <div className="w-full grid grid-cols-1 xl:grid-cols-12 gap-2 items-start">
          {/* Left Column: Identity, Status & Technical Specs */}
          <div className="xl:col-span-7 space-y-2">
            {/* Identity & Operational Status */}
            <section
              className="p-2.5 rounded-lg border space-y-2"
              style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
            >
              <div className="flex items-center justify-between gap-2 pb-1 border-b" style={{ borderColor: "var(--border-default)" }}>
                <div className="text-[11px] font-bold flex items-center gap-1.5" style={{ color: "var(--text-primary)" }}>
                  <Plane className="w-3.5 h-3.5 text-sky-500" />
                  <span>{lbl("الهوية والتسجيل وساعات التشغيل والحالة", "Identity, Hours & Operational Status")}</span>
                </div>
                <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-600 dark:text-sky-400">
                  {draft.reg || "AIRCRAFT"}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1.5">
                <Field label={t.registration} compact>
                  <Input
                    value={draft.reg || ""}
                    onChange={(e) => setDraft({ ...draft, reg: e.target.value.toUpperCase() })}
                    placeholder="5A-..."
                    className="font-mono h-7 text-[11px] px-2"
                  />
                </Field>
                <Field label={t.type} compact>
                  <Input
                    value={draft.type || ""}
                    onChange={(e) => setDraft({ ...draft, type: e.target.value })}
                    placeholder="CRJ-900 / Falcon 900"
                    className="h-7 text-[11px] px-2"
                  />
                </Field>
                <Field label={lbl("رمز النوع ICAO", "ICAO Type")} compact>
                  <Input
                    value={draft.icaoCode || ""}
                    onChange={(e) => setDraft({ ...draft, icaoCode: e.target.value.toUpperCase() })}
                    placeholder="CRJ9 / F900"
                    className="font-mono h-7 text-[11px] px-2"
                  />
                </Field>
                <Field label={lbl("الشركة المصنعة", "Manufacturer")} compact>
                  <Input
                    value={draft.manufacturer || ""}
                    onChange={(e) => setDraft({ ...draft, manufacturer: e.target.value })}
                    className="h-7 text-[11px] px-2"
                  />
                </Field>
                <Field label={lbl("الرقم التسلسلي MSN", "MSN")} compact>
                  <Input
                    value={draft.msn || ""}
                    onChange={(e) => setDraft({ ...draft, msn: e.target.value })}
                    className="font-mono h-7 text-[11px] px-2"
                  />
                </Field>
                <Field label={lbl("سنة الصنع", "Year Built")} compact>
                  <Input
                    value={draft.yearBuilt || ""}
                    onChange={(e) => setDraft({ ...draft, yearBuilt: e.target.value })}
                    className="font-mono h-7 text-[11px] px-2 tabular-nums"
                  />
                </Field>
                <Field label={lbl("القاعدة الرئيسية", "Home Base")} compact>
                  <Input
                    value={draft.homeBase || ""}
                    onChange={(e) => setDraft({ ...draft, homeBase: e.target.value.toUpperCase() })}
                    placeholder="HLLT / HLLM"
                    className="font-mono h-7 text-[11px] px-2"
                  />
                </Field>
                <Field label={lbl("المشغل / المالك", "Operator")} compact>
                  <Input
                    value={draft.operatorName || ""}
                    onChange={(e) => setDraft({ ...draft, operatorName: e.target.value })}
                    className="h-7 text-[11px] px-2"
                  />
                </Field>
                <Field label={t.tah} compact>
                  <Input
                    type="number"
                    value={draft.tah || 0}
                    onChange={(e) => setDraft({ ...draft, tah: +e.target.value })}
                    className="font-mono h-7 text-[11px] px-2 tabular-nums"
                  />
                </Field>
                <Field label={t.tac} compact>
                  <Input
                    type="number"
                    value={draft.tac || 0}
                    onChange={(e) => setDraft({ ...draft, tac: +e.target.value })}
                    className="font-mono h-7 text-[11px] px-2 tabular-nums"
                  />
                </Field>
              </div>

              {/* Compact Inline Status Selector */}
              <div className="pt-0.5">
                <div className="text-[10px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  {t.status}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1">
                  {AIRCRAFT_STATUSES.map((s) => {
                    const active = draft.status === s.key;
                    return (
                      <button
                        key={s.key}
                        type="button"
                        onClick={() => setDraft({ ...draft, status: s.key })}
                        className="flex items-center gap-1.5 px-2 py-1 rounded border text-[10.5px] font-semibold text-start transition cursor-pointer"
                        style={{
                          backgroundColor: active ? "var(--bg-card)" : "transparent",
                          borderColor: active ? "var(--brand-primary)" : "var(--border-default)",
                        }}
                      >
                        <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: s.dot }} />
                        <span className="flex-1 truncate" style={{ color: "var(--text-primary)" }}>
                          {lbl(s.ar, s.en)}
                        </span>
                        {active && <Check className="w-3 h-3 shrink-0" style={{ color: "var(--brand-primary)" }} />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Technical Specs & Notes */}
            <section
              className="p-2.5 rounded-lg border space-y-1.5"
              style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
            >
              <div className="text-[11px] font-bold flex items-center gap-1.5 pb-1 border-b" style={{ color: "var(--text-primary)", borderColor: "var(--border-default)" }}>
                <span>{lbl("المواصفات الفنية والأداء والملاحظات", "Technical Specs, Performance & Notes")}</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1.5">
                <Field label={lbl("سعة الركاب Max PAX", "Max PAX")} compact>
                  <Input
                    value={draft.maxPax || ""}
                    onChange={(e) => setDraft({ ...draft, maxPax: e.target.value })}
                    className="font-mono h-7 text-[11px] px-2 tabular-nums"
                  />
                </Field>
                <Field label={lbl("الوزن MTOW (kg)", "MTOW (kg)")} compact>
                  <Input
                    value={draft.mtowKg || ""}
                    onChange={(e) => setDraft({ ...draft, mtowKg: e.target.value })}
                    className="font-mono h-7 text-[11px] px-2 tabular-nums"
                  />
                </Field>
                <Field label={lbl("المدى NM", "Range (NM)")} compact>
                  <Input
                    value={draft.rangeNm || ""}
                    onChange={(e) => setDraft({ ...draft, rangeNm: e.target.value })}
                    className="font-mono h-7 text-[11px] px-2 tabular-nums"
                  />
                </Field>
                <Field label={lbl("سعة الوقود", "Fuel Capacity")} compact>
                  <Input
                    value={draft.fuelCapacity || ""}
                    onChange={(e) => setDraft({ ...draft, fuelCapacity: e.target.value })}
                    className="font-mono h-7 text-[11px] px-2"
                  />
                </Field>
                <Field label={lbl("سرعة الطيران", "Cruise Speed")} compact>
                  <Input
                    value={draft.cruiseSpeed || ""}
                    onChange={(e) => setDraft({ ...draft, cruiseSpeed: e.target.value })}
                    className="font-mono h-7 text-[11px] px-2"
                  />
                </Field>
                <div className="col-span-2 sm:col-span-3 lg:col-span-5">
                  <Field label={lbl("ملاحظات", "Notes")} compact>
                    <Input
                      value={draft.notes || ""}
                      onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                      className="h-7 text-[11px] px-2"
                    />
                  </Field>
                </div>
              </div>
            </section>
          </div>

          {/* Right Column: Checks, Certificates & Update Audit */}
          <div className="xl:col-span-5 space-y-2">
            <section
              className="p-2.5 rounded-lg border space-y-1.5"
              style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
            >
              <div className="text-[11px] font-bold flex items-center justify-between gap-1.5 pb-1 border-b" style={{ color: "var(--text-primary)", borderColor: "var(--border-default)" }}>
                <span>{lbl("الفحوصات والشهادات الرسمية (مشتركة مع CAMO)", "Checks & Statutory Certificates (Shared with CAMO)")}</span>
                <span className="text-[9.5px] font-mono text-emerald-500">CAMO SYNC</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {[
                  { key: "lastCheck", label: t.lastCheck, showDays: false },
                  { key: "nextCheck", label: t.nextCheck, showDays: true },
                  { key: "coaExpiry", label: lbl("انتهاء COA", "COA Expiry"), showDays: true },
                  { key: "insuranceExpiry", label: lbl("انتهاء التأمين", "Insurance Expiry"), showDays: true },
                  { key: "noiseCertExpiry", label: lbl("شهادة الضوضاء", "Noise Cert Expiry"), showDays: true },
                  { key: "arcExpiry", label: lbl("انتهاء ARC", "ARC Expiry"), showDays: true },
                  { key: "radioLicenseExpiry", label: lbl("رخصة اللاسلكي", "Radio License"), showDays: true },
                ].map((cf) => {
                  const left = cf.showDays && draft[cf.key] ? daysUntil(draft[cf.key]) : null;
                  return (
                    <Field
                      key={cf.key}
                      label={cf.label}
                      compact
                      rightHint={
                        left !== null ? (
                          <span
                            className="font-mono text-[9px] font-bold tabular-nums"
                            style={{ color: left < 0 ? "#ef4444" : left <= 30 ? "#f59e0b" : "#10b981" }}
                          >
                            {left < 0 ? `${Math.abs(left)}d EXP` : `${left}d`}
                          </span>
                        ) : null
                      }
                    >
                      <Input
                        type="date"
                        value={draft[cf.key] || ""}
                        onChange={(e) => setDraft({ ...draft, [cf.key]: e.target.value })}
                        className="h-7 text-[11px] px-1.5 font-mono"
                      />
                    </Field>
                  );
                })}
              </div>
            </section>

            <section
              className="p-2.5 rounded-lg border space-y-1.5"
              style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
            >
              <div className="text-[10.5px] text-emerald-600 dark:text-emerald-400 font-semibold">
                ⇄ {lbl("تحديث بيانات الطائرة وشهاداتها تلقائياً في الأسطول و CAMO مع حفظ سجل التحديثات واسم القائم بالتحديث.", "Updates sync automatically across Fleet & CAMO with full actor and diff history.")}
              </div>
              <Field label={lbl("سبب / ملاحظة التحديث (اختياري — يُحفظ في السجل)", "Update Reason / Note (Optional — saved to history)")} compact>
                <Input
                  value={updateReason}
                  onChange={(e) => setUpdateReason(e.target.value)}
                  placeholder={lbl("مثال: تحديث حالة الطائرة أو ساعات TAH/TAC", "e.g. Updated aircraft status or TAH/TAC hours")}
                  className="h-7 text-[11px] px-2"
                />
              </Field>
            </section>
          </div>
        </div>
      </Modal>

      {/* ═══ FULL-SCREEN AIRCRAFT DOCS WORKSPACE (FLEET ↔ CAMO) ═══ */}
      <FullScreenDocumentManager
        open={!!docsAcft}
        onClose={() => {
          setDocsAcft(null);
          setDocsDraft([]);
          setDocsUpdateReason("");
        }}
        title={
          docsAcft
            ? `${lbl("مستندات وشهادات الطائرة", "Aircraft Docs & Certificates")} — ${docsAcft.reg}`
            : ""
        }
        subtitle={
          docsAcft
            ? `${docsAcft.type || ""} · ${lbl("ربط ثنائي الاتجاه مع CAMO", "Two-way synced with CAMO")}`
            : ""
        }
        entityType="aircraft"
        docs={docsDraft}
        canEdit={canDocsEdit}
        canDownload={canDocsDownload}
        saving={docsSaving}
        folder="aircraft-docs"
        reason={docsUpdateReason}
        onChangeReason={setDocsUpdateReason}
        onSave={({ docs: nextDocs, reason: nextReason }) =>
          saveDocs(nextDocs, nextReason)
        }
        topExtraContent={
          <div
            className="p-2.5 rounded-xl border space-y-2"
            style={innerBoxStyle}
          >
            <div
              className="text-xs font-bold flex items-center gap-1.5"
              style={{ color: "var(--text-primary)" }}
            >
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
              <span>
                {lbl(
                  "تواريخ الشهادات الأساسية (COA / Insurance / Noise)",
                  "Statutory Cert Expiry (COA / Insurance / Noise)"
                )}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <Field compact label={lbl("صلاحية COA", "COA Expiry")}>
                <Input
                  type="date"
                  disabled={!canDocsEdit}
                  value={certDatesDraft.coaExpiry || ""}
                  onChange={(e) =>
                    setCertDatesDraft({
                      ...certDatesDraft,
                      coaExpiry: e.target.value,
                    })
                  }
                  className="h-7 text-[11px] font-mono tabular-nums"
                />
              </Field>
              <Field compact label={lbl("التأمين", "Insurance")}>
                <Input
                  type="date"
                  disabled={!canDocsEdit}
                  value={certDatesDraft.insuranceExpiry || ""}
                  onChange={(e) =>
                    setCertDatesDraft({
                      ...certDatesDraft,
                      insuranceExpiry: e.target.value,
                    })
                  }
                  className="h-7 text-[11px] font-mono tabular-nums"
                />
              </Field>
              <Field compact label={lbl("الضوضاء", "Noise Cert")}>
                <Input
                  type="date"
                  disabled={!canDocsEdit}
                  value={certDatesDraft.noiseCertExpiry || ""}
                  onChange={(e) =>
                    setCertDatesDraft({
                      ...certDatesDraft,
                      noiseCertExpiry: e.target.value,
                    })
                  }
                  className="h-7 text-[11px] font-mono tabular-nums"
                />
              </Field>
            </div>
          </div>
        }
      />

      {/* ═══ AIRCRAFT UPDATE HISTORY MODAL ═══ */}
      <UpdateHistoryModal
        open={!!historyAcft}
        onClose={() => setHistoryAcft(null)}
        title={`${lbl("سجل تحديثات الطائرة", "Aircraft Update History")} — ${historyAcft?.reg || ""}`}
        subtitle={historyAcft?.type || ""}
        record={historyAcft}
      />
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
 * READ-ONLY DOCS LIST (Theme-Aware & Iframe-Safe Preview)
 * ═══════════════════════════════════════════════════════════ */
export function ReadOnlyDocsList({ docs = [], canDownload = false }) {
  const t = useT();
  const lbl = useBiText();
  if (docs.length === 0) {
    return (
      <div
        className="p-8 text-center text-sm rounded-lg border-2 border-dashed"
        style={{
          color: "var(--text-muted)",
          borderColor: "var(--border-default)",
        }}
      >
        <Paperclip className="w-10 h-10 mx-auto mb-2 opacity-30" />
        <div>{lbl("لا توجد مستندات مرفقة", "No attached documents")}</div>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      {docs.map((doc, idx) => {
        const name = doc.name || doc.fileName || `Document ${idx + 1}`;
        const url = doc.url || doc.fileUrl || doc.data || "";
        const size = doc.size ? formatFileSize(doc.size) : "";
        const type = doc.type || doc.mimeType || doc.mime || "";
        const st = docStatus(doc.expiry);
        const days = daysUntil(doc.expiry);
        const colorCls = getStatusColor(st);
        const cardBg =
          st === "expired"
            ? "rgba(244, 63, 94, 0.1)"
            : st === "critical"
            ? "rgba(249, 115, 22, 0.1)"
            : st === "expiring"
            ? "rgba(245, 158, 11, 0.1)"
            : "var(--bg-app)";
        const cardBorder =
          st === "expired"
            ? "rgba(244, 63, 94, 0.4)"
            : st === "critical"
            ? "rgba(249, 115, 22, 0.4)"
            : st === "expiring"
            ? "rgba(245, 158, 11, 0.4)"
            : "var(--border-default)";
        return (
          <div
            key={`${doc.id || name}-${idx}`}
            className="flex flex-wrap items-center gap-3 p-3 rounded-lg border"
            style={{ backgroundColor: cardBg, borderColor: cardBorder }}
          >
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
              style={{ backgroundColor: "rgba(168, 85, 247, 0.15)" }}
            >
              <Paperclip className="w-4 h-4 text-purple-500" />
            </div>
            <div className="flex-1 min-w-0">
              <div
                className="font-bold text-sm truncate"
                style={{ color: "var(--text-primary)" }}
              >
                {name}
              </div>
              <div
                className="text-[10px]"
                style={{ color: "var(--text-muted)" }}
              >
                {type && <span className="font-mono">{type}</span>}
                {size && <span> · {size}</span>}
              </div>
              {doc.expiry && days !== null && (
                <div className="mt-1 flex items-center gap-2 flex-wrap">
                  <span
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono"
                    style={{
                      backgroundColor: "var(--bg-card)",
                      color: "var(--text-muted)",
                    }}
                  >
                    📅 {String(doc.expiry).slice(0, 10)}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold border ${colorCls}`}
                  >
                    {days < 0
                      ? lbl(`منتهي منذ ${Math.abs(days)} يوم`, `Expired ${Math.abs(days)}d ago`)
                      : days === 0
                      ? lbl("ينتهي اليوم", "Expires today")
                      : lbl(`${days} يوم متبقٍ`, `${days}d remaining`)}
                  </span>
                </div>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              {url && (
                <button
                  type="button"
                  onClick={() =>
                    openPreviewModal({
                      title: name,
                      blobUrl: url,
                      fileName: doc.fileName || name,
                    })
                  }
                  className="px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 bg-sky-500/15 text-sky-500 hover:bg-sky-500/25 transition"
                >
                  <Eye className="w-3.5 h-3.5" /> {lbl("معاينة", "Preview")}
                </button>
              )}
              {canDownload && url ? (
                <a
                  href={url}
                  download={name}
                  className="px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition"
                  style={{
                    backgroundColor: "rgba(99, 102, 241, 0.15)",
                    color: "var(--brand-primary)",
                  }}
                >
                  <FileDown className="w-3.5 h-3.5" /> {t.download || lbl("تحميل", "Download")}
                </a>
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default Fleet;
