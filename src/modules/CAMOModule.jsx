/* ═══════════════════════════════════════════════════════════
 * CAMO MODULE — Continuous Airworthiness Management (v2.0)
 * Linked Bidirectionally with Fleet (Aircraft + Documents + Certificates)
 * 5 Tabs: Aircraft / Checks / Components / Documents / MEL
 * ═══════════════════════════════════════════════════════════ */
import {
  showToast,
  confirmAction,
  openPreviewModal,
} from "../utils/dialog";
import React, { useState, useEffect, useMemo } from "react";
import {
  Plus,
  Edit,
  Trash2,
  Search,
  Save,
  ShieldCheck,
  Plane,
  AlertTriangle,
  Wrench,
  FileText,
  Eye,
  Calendar,
  CheckCircle2,
  Paperclip,
  RefreshCw,
  Activity,
  Gauge,
  History,
  Settings,
  Check,
  Clock,
  User,
} from "lucide-react";
import { Field } from "../components/ui/Field";
import { Input } from "../components/ui/Input";
import { Select } from "../components/ui/Select";
import { Modal } from "../components/ui/Modal";
import { AttachmentsEditor } from "../components/AttachmentsEditor";
import { UpdateHistoryModal } from "../components/UpdateHistoryModal";
import { ReadOnlyDocsList } from "./Fleet";
import { camoAPI, melAPI } from "../api";
import { IntegrityDashboard } from "../components/IntegrityDashboard";
import { EmbeddedSectionDashboard } from "../dashboard/EmbeddedSectionDashboard";
import { can as checkPerm } from "../config/permissions";
import { useBiText } from "../contexts";
import { AIRCRAFT_STATUSES } from "../config/constants";
import { fmtDate, daysUntil } from "../utils/helpers";
import { logSafe } from "../utils/audit";
import {
  normalizeReg,
  parseDocsList,
  buildUnifiedFleetAndCamo,
  saveAircraftFromCamo,
  saveAircraftDocsBothWays,
  syncAllFleetAndCamo,
} from "../utils/fleetCamoSync";

/* ═══ Helpers ═══ */
const cardStyle = {
  backgroundColor: "var(--bg-card)",
  border: "1px solid var(--border-default)",
  boxShadow: "var(--shadow-sm)",
};
const innerBoxStyle = {
  backgroundColor: "var(--bg-app)",
  border: "1px solid var(--border-default)",
};

const STATUS_COLORS = {
  AIRWORTHY: {
    bg: "bg-emerald-500/15",
    text: "text-emerald-500",
    label: "AIRWORTHY",
  },
  "DUE SOON": {
    bg: "bg-amber-500/15",
    text: "text-amber-500",
    label: "DUE SOON",
  },
  OVERDUE: {
    bg: "bg-rose-500/15",
    text: "text-rose-500",
    label: "OVERDUE",
  },
  GROUNDED: {
    bg: "bg-slate-500/15",
    text: "text-slate-400",
    label: "GROUNDED",
  },
};

const MEL_STATUS_COLORS = {
  OPEN: { bg: "bg-amber-500/15", text: "text-amber-500", label: "OPEN" },
  CLOSED: {
    bg: "bg-emerald-500/15",
    text: "text-emerald-500",
    label: "CLOSED",
  },
  DEFERRED: {
    bg: "bg-orange-500/15",
    text: "text-orange-500",
    label: "DEFERRED",
  },
};

const CATEGORY_DAYS = { A: 1, B: 3, C: 10, D: 120 };

const fmtDateTime = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return fmtDate(iso);
  return `${fmtDate(iso)} ${String(d.getHours()).padStart(2, "0")}:${String(
    d.getMinutes()
  ).padStart(2, "0")}`;
};

const getCheckStatus = (acft) => {
  if (acft?.status === "GROUNDED") return "GROUNDED";
  const nextCheckDate = acft?.nextCheckDate;
  if (!nextCheckDate) return "AIRWORTHY";
  const days = daysUntil(nextCheckDate);
  if (days === null) return "AIRWORTHY";
  if (days < 0) return "OVERDUE";
  if (days <= 30) return "DUE SOON";
  return "AIRWORTHY";
};

/* ═══ MAIN COMPONENT ═══ */
export function CAMOModule({
  fleet = [],
  rawFleet,
  setFleet,
  camoList: propCamoList,
  setCamoList: propSetCamoList,
  unifiedCamo: propUnifiedCamo,
  melList: propMelList,
  setMelList: propSetMelList,
  flights = [],
  crew = [],
  users = [],
  roles = [],
  leave = [],
  roster = [],
  standby = [],
  training = [],
  auditLogs = [],
  loginHistory = [],
  settings,
  user,
  syncStatus = "idle",
  onRefresh,
  setTab,
  lang,
  setSyncStatus,
}) {
  const lbl = useBiText();
  const canDashboardView =
    checkPerm(user, "camo.dashboard_view") || checkPerm(user, "camo.view");
  const [activeTab, setActiveTab] = useState(() =>
    canDashboardView ? "dashboard" : "aircraft"
  );

  // Support both controlled props from App.tsx and standalone fallback
  const [localCamoList, setLocalCamoList] = useState([]);
  const [localMelList, setLocalMelList] = useState([]);
  const [loading, setLoading] = useState(false);
  const [syncingBoth, setSyncingBoth] = useState(false);
  const [search, setSearch] = useState("");

  const camoList = propCamoList !== undefined ? propCamoList : localCamoList;
  const setCamoList = propSetCamoList || setLocalCamoList;
  const melList = propMelList !== undefined ? propMelList : localMelList;
  const setMelList = propSetMelList || setLocalMelList;
  const sourceFleet = rawFleet || fleet;

  const [editingAircraft, setEditingAircraft] = useState(null);
  const [beforeEditReg, setBeforeEditReg] = useState("");
  const [draftAircraft, setDraftAircraft] = useState({});
  const [updateReason, setUpdateReason] = useState("");
  const [savingAircraft, setSavingAircraft] = useState(false);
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

  const [editingMel, setEditingMel] = useState(null);
  const [draftMel, setDraftMel] = useState({});

  const canEdit =
    checkPerm(user, "camo.edit") || checkPerm(user, "fleet.edit");
  const canDocsView =
    checkPerm(user, "camo.view") || checkPerm(user, "fleet.docs");
  const canDocsEdit =
    checkPerm(user, "camo.edit") || checkPerm(user, "fleet.docs_edit");
  const canDocsDownload =
    checkPerm(user, "camo.view") || checkPerm(user, "fleet.docs_download");
  const canViewHistory = checkPerm(user, "fleet.history");
  const canMelEdit = checkPerm(user, "mel.edit");
  const canManageInSettings =
    checkPerm(user, "settings.fleet_manage") ||
    checkPerm(user, "settings.general_edit") ||
    checkPerm(user, "settings.view");

  // Only load locally if parent didn't pass camoList/melList
  useEffect(() => {
    if (propCamoList !== undefined && propMelList !== undefined) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const [camo, mel] = await Promise.all([
          camoAPI.list().catch(() => []),
          melAPI.list().catch(() => []),
        ]);
        if (!cancelled) {
          if (propCamoList === undefined) setLocalCamoList(camo);
          if (propMelList === undefined) setLocalMelList(mel);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [propCamoList, propMelList]);

  // Unified CAMO list linked with Fleet by registration
  const displayCamo = useMemo(() => {
    if (propUnifiedCamo) return propUnifiedCamo;
    return buildUnifiedFleetAndCamo(sourceFleet, camoList).unifiedCamo;
  }, [propUnifiedCamo, sourceFleet, camoList]);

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
        "✅ تمت مزامنة جميع الطائرات والمستندات بين CAMO والأسطول",
        "success"
      );
    } catch (e) {
      setSyncStatus?.("error");
      showToast("❌ فشلت المزامنة: " + e.message, "error");
    } finally {
      setSyncingBoth(false);
    }
  };

  /* ═══ Aircraft Data Update Only (Add & Delete managed exclusively in Settings) ═══ */
  const openEditAircraft = (a) => {
    if (!canEdit) return showToast(lbl("ليس لديك صلاحية تحديث بيانات الطائرة", "No permission to update aircraft"), "warning");
    setBeforeEditReg(a.reg || "");
    setUpdateReason("");
    setDraftAircraft({
      ...a,
      msn: a.msn || a.serialNo || "",
      lastCheckDate: (a.lastCheckDate || a.lastCheck)
        ? String(a.lastCheckDate || a.lastCheck).slice(0, 10)
        : "",
      nextCheckDate: (a.nextCheckDate || a.nextCheck)
        ? String(a.nextCheckDate || a.nextCheck).slice(0, 10)
        : "",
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
    setEditingAircraft(a.id);
  };

  const saveAircraft = async () => {
    if (!editingAircraft || editingAircraft === "new" || !canEdit) return;
    if (!draftAircraft.reg)
      return showToast(lbl("يرجى التأكد من رقم تسجيل الطائرة", "Registration is required"), "warning");
    setSavingAircraft(true);
    setSyncStatus?.("syncing");
    try {
      const { camoItem } = await saveAircraftFromCamo({
        draft: draftAircraft,
        isNew: false,
        beforeReg: beforeEditReg,
        fleet: sourceFleet,
        setFleet,
        camoList,
        setCamoList,
        userName: user?.fullName || "",
        updateContext: {
          user,
          sourceModule: "CAMO",
          reason: updateReason,
        },
      });

      logSafe(
        user,
        "UPDATE",
        "CAMO+Fleet",
        camoItem.id,
        camoItem.reg,
        { reg: camoItem.reg, type: camoItem.type, reason: updateReason || undefined }
      );

      setEditingAircraft(null);
      setUpdateReason("");
      setSyncStatus?.("synced");
      showToast(lbl("تم تحديث بيانات الطائرة وحفظ سجل التحديثات بنجاح", "Aircraft data updated & history logged"), "success");
    } catch (e) {
      showToast(lbl("فشل التحديث: ", "Update failed: ") + e.message, "error");
      setSyncStatus?.("error");
    } finally {
      setSavingAircraft(false);
    }
  };

  /* ═══ Documents & Certificates Modal (Two-Way Synced with Fleet) ═══ */
  const openDocsModal = (a) => {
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

  const saveDocsModal = async () => {
    if (!canDocsEdit) {
      showToast(lbl("ليس لديك صلاحية تحديث المستندات", "No permission to update documents"), "warning");
      return;
    }
    if (!docsAcft) return;
    setDocsSaving(true);
    setSyncStatus?.("syncing");
    try {
      await saveAircraftDocsBothWays({
        reg: docsAcft.reg,
        docs: docsDraft,
        certDates: certDatesDraft,
        fleet: sourceFleet,
        setFleet,
        camoList,
        setCamoList,
        userName: user?.fullName || "",
        updateContext: {
          user,
          sourceModule: "CAMO (Docs)",
          reason: docsUpdateReason,
        },
      });

      logSafe(
        user,
        "UPDATE",
        "CAMO+Fleet (Documents)",
        docsAcft.id,
        docsAcft.reg,
        { count: docsDraft.length, reason: docsUpdateReason || undefined }
      );

      setDocsAcft(null);
      setDocsDraft([]);
      setDocsUpdateReason("");
      setSyncStatus?.("synced");
      showToast(
        lbl("تم تحديث المستندات والشهادات ومزامنتها مع الأسطول بنجاح", "Documents & certificates updated and synced with Fleet"),
        "success"
      );
    } catch (e) {
      setSyncStatus?.("error");
      showToast(lbl("فشل الحفظ: ", "Save failed: ") + e.message, "error");
    } finally {
      setDocsSaving(false);
    }
  };

  /* ═══ MEL CRUD ═══ */
  const openNewMel = () => {
    if (!canMelEdit) return showToast("⚠️ ليس لديك صلاحية", "warning");
    setDraftMel({
      reg: displayCamo[0]?.reg || "",
      melRef: "",
      item: "",
      status: "OPEN",
      category: "C",
      openedDate: new Date().toISOString().slice(0, 10),
      dueDate: "",
      closedDate: "",
      restrictions: "",
      remarks: "",
    });
    setEditingMel("new");
  };

  const openEditMel = (m) => {
    if (!canMelEdit) return showToast("⚠️ ليس لديك صلاحية", "warning");
    setDraftMel({ ...m });
    setEditingMel(m.id);
  };

  const saveMel = async () => {
    if (!draftMel.reg || !draftMel.melRef) {
      return showToast("⚠️ أدخل Reg + MEL Ref", "warning");
    }
    const payload = { ...draftMel };
    if (payload.status === "OPEN" && payload.openedDate && payload.category) {
      const opened = new Date(payload.openedDate);
      const days = CATEGORY_DAYS[payload.category] || 10;
      opened.setDate(opened.getDate() + days);
      payload.dueDate = opened.toISOString().slice(0, 10);
    }
    setSyncStatus?.("syncing");
    try {
      if (editingMel === "new") {
        const created = await melAPI.create(payload);
        setMelList([...melList, { ...payload, id: created.id }]);
      } else {
        await melAPI.update(editingMel, payload);
        setMelList(
          melList.map((m) =>
            m.id === editingMel ? { ...payload, id: editingMel } : m
          )
        );
      }
      setEditingMel(null);
      setSyncStatus?.("synced");
      showToast("✅ تم حفظ عنصر MEL", "success");
    } catch (e) {
      showToast("فشل: " + e.message, "error");
      setSyncStatus?.("error");
    }
  };

  const closeMel = async (id) => {
    if (!canMelEdit) return showToast("⚠️ ليس لديك صلاحية", "warning");
    const m = melList.find((x) => x.id === id);
    if (!m) return;
    if (!(await confirmAction(`إغلاق MEL ${m.melRef}؟`))) return;
    try {
      const updated = {
        ...m,
        status: "CLOSED",
        closedDate: new Date().toISOString().slice(0, 10),
      };
      await melAPI.update(id, updated);
      setMelList(melList.map((x) => (x.id === id ? updated : x)));
    } catch (e) {
      showToast("فشل: " + e.message, "error");
    }
  };

  const removeMel = async (id) => {
    if (!canMelEdit) return showToast("⚠️ ليس لديك صلاحية", "warning");
    if (!(await confirmAction("حذف هذا MEL؟"))) return;
    try {
      await melAPI.remove(id);
      setMelList(melList.filter((m) => m.id !== id));
    } catch (e) {
      showToast("فشل: " + e.message, "error");
    }
  };

  /* ═══ Filtering ═══ */
  const filteredCamo = useMemo(() => {
    if (!search) return displayCamo;
    const q = search.toLowerCase();
    return displayCamo.filter((a) =>
      `${a.reg || ""} ${a.type || ""}`.toLowerCase().includes(q)
    );
  }, [displayCamo, search]);

  const filteredMel = useMemo(() => {
    if (!search) return melList;
    const q = search.toLowerCase();
    return melList.filter((m) =>
      `${m.reg || ""} ${m.melRef || ""} ${m.item || ""}`
        .toLowerCase()
        .includes(q)
    );
  }, [melList, search]);

  const counters = {
    total: displayCamo.length,
    airworthy: displayCamo.filter((a) => getCheckStatus(a) === "AIRWORTHY")
      .length,
    dueSoon: displayCamo.filter((a) => getCheckStatus(a) === "DUE SOON").length,
    overdue: displayCamo.filter((a) => getCheckStatus(a) === "OVERDUE").length,
    openMel: melList.filter((m) => m.status === "OPEN").length,
  };

  /* ═══ RENDER ═══ */
  return (
    <div className="space-y-4 fade-in">
      {/* Header */}
      <div className="rounded-xl p-3" style={cardStyle}>
        <div className="flex flex-wrap gap-2 items-center justify-between mb-3">
          <div className="flex items-center gap-3">
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center shadow-xs shrink-0"
              style={{ background: "var(--brand-gradient)" }}
            >
              <ShieldCheck className="w-4 h-4 text-white" />
            </div>
            <div>
              <h2
                className="text-lg font-bold flex items-center gap-2 flex-wrap"
                style={{ color: "var(--text-primary)" }}
              >
                <span>{lbl("إدارة الصلاحية المستمرة (CAMO)", "CAMO — Continuous Airworthiness")}</span>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-500">
                  ⇄ {lbl("مرتبط بالأسطول", "Fleet Linked")}
                </span>
              </h2>
              <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                {counters.total} {lbl("طائرة", "aircraft")} · {counters.openMel} {lbl("عنصر MEL مفتوح", "open MEL items")}
              </p>
            </div>
          </div>

          {canManageInSettings && setTab && (
            <button
              type="button"
              onClick={() => setTab("settings.fleet-setup")}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition hover:opacity-90 cursor-pointer"
              style={{
                borderColor: "var(--border-default)",
                color: "var(--brand-primary)",
                backgroundColor: "var(--bg-app)",
              }}
              title={lbl("إضافة أو حذف الطائرات يتم من الإعدادات فقط", "Add / Delete aircraft exclusively in Settings")}
            >
              <Settings className="w-3.5 h-3.5" />
              <span>{lbl("إضافة / حذف الطائرات من الإعدادات", "Add / Delete in Settings")}</span>
            </button>
          )}
        </div>

        {/* Tabs */}
        <div
          className="flex flex-wrap gap-1 border-b"
          style={{ borderColor: "var(--border-default)" }}
        >
          {[
            ...(canDashboardView
              ? [
                  {
                    id: "dashboard",
                    label: lbl("لوحة الكامو والصلاحية", "CAMO Dashboard"),
                    icon: Gauge,
                  },
                ]
              : []),
            { id: "aircraft", label: lbl("الطائرات", "Aircraft"), icon: Plane },
            { id: "checks", label: lbl("الفحوصات", "Checks"), icon: Calendar },
            { id: "components", label: lbl("المكونات", "Components"), icon: Wrench },
            { id: "documents", label: lbl("المستندات", "Documents"), icon: FileText },
            { id: "mel", label: "MEL", icon: AlertTriangle },
            { id: "integrity", label: lbl("فحص الترابط", "Integrity"), icon: Activity },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold border-b-2 transition whitespace-nowrap shrink-0 cursor-pointer"
                style={{
                  borderColor: active ? "var(--brand-primary)" : "transparent",
                  color: active ? "var(--brand-primary)" : "var(--text-muted)",
                  backgroundColor: active ? "var(--bg-app)" : "transparent",
                }}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Search + MEL Add */}
        {activeTab !== "dashboard" && activeTab !== "integrity" && (
          <div className="flex flex-wrap gap-2 items-center mt-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search
                className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3"
                style={{ color: "var(--text-muted)" }}
              />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={lbl("ابحث برقم التسجيل أو الطراز أو MEL...", "Search aircraft, registration, MEL…")}
                className="ps-9"
              />
            </div>
            {activeTab === "mel" && canMelEdit && (
              <button
                onClick={openNewMel}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-bold text-white whitespace-nowrap shrink-0 cursor-pointer"
                style={{ background: "var(--brand-gradient)" }}
              >
                <Plus className="w-4 h-4" /> {lbl("إضافة MEL", "Add MEL")}
              </button>
            )}
          </div>
        )}

        {/* Counters */}
        <div
          className="flex flex-wrap gap-4 mt-3 pt-3 border-t text-xs"
          style={{
            borderColor: "var(--border-default)",
            color: "var(--text-muted)",
          }}
        >
          <span>
            {lbl("صالحة للطيران", "Airworthy")}: <b className="text-emerald-500">{counters.airworthy}</b>
          </span>
          <span>·</span>
          <span>
            {lbl("مستحقة قريباً", "Due Soon")}: <b className="text-amber-500">{counters.dueSoon}</b>
          </span>
          <span>·</span>
          <span>
            {lbl("متأخرة", "Overdue")}: <b className="text-rose-500">{counters.overdue}</b>
          </span>
          <span>·</span>
          <span>
            {lbl("عناصر MEL مفتوحة", "Open MEL")}: <b className="text-amber-500">{counters.openMel}</b>
          </span>
        </div>
      </div>

      {loading && displayCamo.length === 0 && (
        <div
          className="text-center py-12"
          style={{ color: "var(--text-muted)" }}
        >
          {lbl("جاري تحميل بيانات الصلاحية...", "Loading airworthiness data...")}
        </div>
      )}

      {/* ═══ TAB: CAMO DASHBOARD ═══ */}
      {activeTab === "dashboard" && canDashboardView && (
        <EmbeddedSectionDashboard
          scope="camo"
          defaultPresetKey="camo"
          flights={flights}
          crew={crew}
          fleet={fleet}
          camoList={displayCamo}
          melList={melList}
          users={users}
          roles={roles}
          leave={leave}
          roster={roster}
          standby={standby}
          training={training}
          auditLogs={auditLogs}
          loginHistory={loginHistory}
          settings={settings}
          syncStatus={syncStatus}
          onRefresh={onRefresh}
          setTab={setTab}
          lang={lang}
        />
      )}

      {/* ═══ TAB: AIRCRAFT ═══ */}
      {activeTab === "aircraft" && (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredCamo.map((a) => {
            const status = getCheckStatus(a);
            const sc = STATUS_COLORS[status] || STATUS_COLORS.AIRWORTHY;
            const docs = parseDocsList(a.attachments);
            const openMel = melList.filter(
              (m) =>
                normalizeReg(m.reg) === normalizeReg(a.reg) &&
                m.status === "OPEN"
            ).length;

            return (
              <div
                key={a.id}
                className="rounded-xl p-4 space-y-3"
                style={cardStyle}
              >
                <div className="flex justify-between items-start gap-2">
                  <div>
                    <div
                      className="font-bold text-lg font-mono"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {a.reg}
                    </div>
                    <div
                      className="text-sm"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {a.type || "—"}
                    </div>
                  </div>
                  <span
                    className={`px-2 py-1 rounded text-xs font-bold ${sc.bg} ${sc.text}`}
                  >
                    {sc.label}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2 rounded" style={innerBoxStyle}>
                    <div style={{ color: "var(--text-muted)" }}>TAH</div>
                    <div
                      className="font-mono font-bold"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {a.tah?.toLocaleString() || 0}
                    </div>
                  </div>
                  <div className="p-2 rounded" style={innerBoxStyle}>
                    <div style={{ color: "var(--text-muted)" }}>TAC</div>
                    <div
                      className="font-mono font-bold"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {a.tac?.toLocaleString() || 0}
                    </div>
                  </div>
                  <div className="p-2 rounded col-span-2" style={innerBoxStyle}>
                    <div style={{ color: "var(--text-muted)" }}>{lbl("الفحص القادم", "Next Check")}</div>
                    <div
                      className="font-mono font-bold"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {fmtDate(a.nextCheckDate) || "—"} (
                      {a.nextCheckType || "—"})
                    </div>
                  </div>
                </div>

                {(a.lastUpdatedBy || a.lastUpdatedAt) && (
                  <div className="text-[10.5px] px-2 py-1 rounded flex items-center justify-between gap-2" style={innerBoxStyle}>
                    <span className="truncate" style={{ color: "var(--text-muted)" }}>
                      {lbl("آخر تحديث", "Updated")}:{" "}
                      <b style={{ color: "var(--text-primary)" }}>{a.lastUpdatedBy || "—"}</b>
                      {a.lastUpdatedSource && (
                        <span className="ms-1 text-[9px] font-mono text-sky-500">
                          ({a.lastUpdatedSource})
                        </span>
                      )}
                    </span>
                    <span className="font-mono text-[9.5px] shrink-0" style={{ color: "var(--text-muted)" }}>
                      {a.lastUpdatedAt ? fmtDateTime(a.lastUpdatedAt) : ""}
                    </span>
                  </div>
                )}

                {openMel > 0 && (
                  <div className="p-2 rounded text-xs bg-amber-500/15 text-amber-500 border border-amber-500/30">
                    ⚠️ {openMel} {lbl("عنصر MEL مفتوح", openMel > 1 ? "MEL items open" : "MEL item open")}
                  </div>
                )}

                <div
                  className="flex gap-1.5 pt-2"
                  style={{ borderTop: "1px solid var(--border-default)" }}
                >
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => openEditAircraft(a)}
                      className="flex-1 py-2 rounded-lg bg-amber-500/15 text-amber-500 hover:bg-amber-500/25 text-xs font-bold flex items-center justify-center gap-1 transition cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> {lbl("تحديث البيانات", "Update Data")}
                    </button>
                  )}
                  {canDocsView && (
                    <button
                      type="button"
                      onClick={() => openDocsModal(a)}
                      className="flex-1 py-2 rounded-lg bg-purple-500/15 text-purple-500 hover:bg-purple-500/25 text-xs font-bold flex items-center justify-center gap-1 transition cursor-pointer"
                    >
                      <Paperclip className="w-3.5 h-3.5" />
                      <span>{lbl("المستندات", "Docs")}</span>
                      <span className="ms-0.5 bg-purple-600 text-white text-[10px] font-bold rounded-full px-1.5">
                        {docs.length}
                      </span>
                    </button>
                  )}
                  {canViewHistory && (
                    <button
                      type="button"
                      onClick={() => setHistoryAcft(a)}
                      className="py-2 px-2.5 rounded-lg bg-sky-500/15 text-sky-500 hover:bg-sky-500/25 text-xs font-bold flex items-center justify-center gap-1 transition cursor-pointer"
                      title={lbl("سجل التحديثات", "Update History")}
                    >
                      <History className="w-3.5 h-3.5" />
                      {(a.updateHistory || []).length > 0 && (
                        <span className="font-mono text-[10px]">{(a.updateHistory || []).length}</span>
                      )}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ═══ TAB: CHECKS ═══ */}
      {activeTab === "checks" && (
        <div className="overflow-x-auto rounded-xl" style={cardStyle}>
          <table className="w-full text-sm">
            <thead
              style={{
                backgroundColor: "var(--bg-app)",
                borderBottom: "1px solid var(--border-default)",
              }}
            >
              <tr>
                {[
                  lbl("التسجيل", "Reg"),
                  lbl("طراز الطائرة", "Aircraft Type"),
                  lbl("آخر فحص", "Last Check"),
                  lbl("نوع الفحص", "Check Type"),
                  lbl("الفحص القادم", "Next Check"),
                  lbl("النوع القادم", "Next Type"),
                  lbl("الأيام المتبقية", "Days Left"),
                  lbl("الحالة", "Status"),
                ].map((h, idx) => (
                  <th
                    key={`${h}-${idx}`}
                    className="px-3 py-3 text-start font-semibold"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filteredCamo.map((a) => {
                const status = getCheckStatus(a);
                const sc = STATUS_COLORS[status] || STATUS_COLORS.AIRWORTHY;
                const days = a.nextCheckDate
                  ? daysUntil(a.nextCheckDate)
                  : null;
                return (
                  <tr
                    key={a.id}
                    style={{ borderTop: "1px solid var(--border-default)" }}
                  >
                    <td
                      className="px-3 py-2 font-mono font-bold"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {a.reg}
                    </td>
                    <td
                      className="px-3 py-2"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {a.type}
                    </td>
                    <td
                      className="px-3 py-2 text-xs"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {fmtDate(a.lastCheckDate) || "—"}
                    </td>
                    <td
                      className="px-3 py-2 text-center font-mono"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {a.lastCheckType || "—"}
                    </td>
                    <td
                      className="px-3 py-2 text-xs"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {fmtDate(a.nextCheckDate) || "—"}
                    </td>
                    <td
                      className="px-3 py-2 text-center font-mono"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {a.nextCheckType || "—"}
                    </td>
                    <td
                      className="px-3 py-2 text-center font-mono font-bold"
                      style={{
                        color:
                          days === null
                            ? "var(--text-muted)"
                            : days < 0
                            ? "#ef4444"
                            : days <= 30
                            ? "#f59e0b"
                            : "#22c55e",
                      }}
                    >
                      {days !== null
                        ? days < 0
                          ? lbl(`متأخر ${Math.abs(days)} يوم`, `${Math.abs(days)} overdue`)
                          : lbl(`${days} يوم`, `${days}d`)
                        : "—"}
                    </td>
                    <td className="px-3 py-2">
                      <span
                        className={`px-2 py-1 rounded text-xs font-bold ${sc.bg} ${sc.text}`}
                      >
                        {sc.label}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* ═══ TAB: COMPONENTS ═══ */}
      {activeTab === "components" && (
        <div className="grid md:grid-cols-2 gap-4">
          {filteredCamo.map((a) => (
            <div
              key={a.id}
              className="rounded-xl p-4 space-y-2"
              style={cardStyle}
            >
              <div className="flex items-center justify-between gap-2">
                <div
                  className="font-bold font-mono"
                  style={{ color: "var(--text-primary)" }}
                >
                  {a.reg} · {a.type}
                </div>
                <div className="flex items-center gap-1.5">
                  {canViewHistory && (
                    <button
                      type="button"
                      onClick={() => setHistoryAcft(a)}
                      className="px-2 py-1 rounded bg-sky-500/15 text-sky-500 text-xs font-bold flex items-center gap-1 cursor-pointer"
                      title={lbl("سجل التحديثات", "Update History")}
                    >
                      <History className="w-3 h-3" />
                      {(a.updateHistory || []).length > 0 && (
                        <span className="font-mono text-[10px]">{(a.updateHistory || []).length}</span>
                      )}
                    </button>
                  )}
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => openEditAircraft(a)}
                      className="px-2.5 py-1 rounded bg-amber-500/15 text-amber-500 text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" /> {lbl("تحديث البيانات", "Update Data")}
                    </button>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-2 rounded" style={innerBoxStyle}>
                  <div style={{ color: "var(--text-muted)" }}>{lbl("المحرك 1", "Engine 1")}</div>
                  <div
                    className="font-mono font-bold"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {(a.engine1Hours || 0).toLocaleString()}h /{" "}
                    {(a.engine1Cycles || 0).toLocaleString()}c
                  </div>
                </div>
                <div className="p-2 rounded" style={innerBoxStyle}>
                  <div style={{ color: "var(--text-muted)" }}>{lbl("المحرك 2", "Engine 2")}</div>
                  <div
                    className="font-mono font-bold"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {(a.engine2Hours || 0).toLocaleString()}h /{" "}
                    {(a.engine2Cycles || 0).toLocaleString()}c
                  </div>
                </div>
                <div className="p-2 rounded" style={innerBoxStyle}>
                  <div style={{ color: "var(--text-muted)" }}>APU</div>
                  <div
                    className="font-mono font-bold"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {(a.apuHours || 0).toLocaleString()}h /{" "}
                    {(a.apuCycles || 0).toLocaleString()}c
                  </div>
                </div>
                <div className="p-2 rounded" style={innerBoxStyle}>
                  <div style={{ color: "var(--text-muted)" }}>LLP</div>
                  <div
                    className="font-mono font-bold"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {(a.llpHours || 0).toLocaleString()}h /{" "}
                    {(a.llpCycles || 0).toLocaleString()}c
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ═══ TAB: DOCUMENTS (Two-Way Editable with Fleet) ═══ */}
      {activeTab === "documents" && (
        <div className="overflow-x-auto rounded-xl" style={cardStyle}>
          <table className="w-full text-sm">
            <thead
              style={{
                backgroundColor: "var(--bg-app)",
                borderBottom: "1px solid var(--border-default)",
              }}
            >
              <tr>
                {[
                  lbl("التسجيل", "Reg"),
                  lbl("الطراز", "Type"),
                  lbl("انتهاء الصلاحية COA", "COA Expiry"),
                  lbl("التأمين", "Insurance"),
                  lbl("شهادة الضوضاء", "Noise Cert"),
                  lbl("المستندات المرفقة (الأسطول ⇄ الكامو)", "Attached Documents (Fleet ⇄ CAMO)"),
                  lbl("الإجراءات", "Actions"),
                ].map((h, idx) => (
                  <th
                    key={`${h}-${idx}`}
                    className="px-3 py-3 text-start font-semibold"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filteredCamo.map((a) => {
                const docs = parseDocsList(a.attachments);
                const docColor = (d) => {
                  if (!d) return "";
                  const days = daysUntil(d);
                  if (days < 0) return "text-rose-500 font-bold";
                  if (days <= 30) return "text-amber-500 font-bold";
                  return "text-emerald-500";
                };
                return (
                  <tr
                    key={a.id}
                    style={{ borderTop: "1px solid var(--border-default)" }}
                  >
                    <td
                      className="px-3 py-3 font-mono font-bold"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {a.reg}
                    </td>
                    <td
                      className="px-3 py-3"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {a.type}
                    </td>
                    <td
                      className={`px-3 py-3 text-xs font-mono ${docColor(
                        a.coaExpiry
                      )}`}
                    >
                      {fmtDate(a.coaExpiry) || "—"}
                    </td>
                    <td
                      className={`px-3 py-3 text-xs font-mono ${docColor(
                        a.insuranceExpiry
                      )}`}
                    >
                      {fmtDate(a.insuranceExpiry) || "—"}
                    </td>
                    <td
                      className={`px-3 py-3 text-xs font-mono ${docColor(
                        a.noiseCertExpiry
                      )}`}
                    >
                      {fmtDate(a.noiseCertExpiry) || "—"}
                    </td>
                    <td className="px-3 py-3">
                      {docs.length === 0 ? (
                        <span
                          className="text-xs"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {lbl("لا توجد مرفقات بعد", "No attachments yet")}
                        </span>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {docs.slice(0, 3).map((d, dIdx) => (
                            <button
                              key={`${d.id}-${dIdx}`}
                              type="button"
                              onClick={() =>
                                d.url
                                  ? openPreviewModal({
                                      title: `${a.reg} — ${d.name}`,
                                      blobUrl: d.url,
                                      fileName: d.fileName || d.name,
                                    })
                                  : openDocsModal(a)
                              }
                              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-purple-500/15 text-purple-600 dark:text-purple-400 hover:bg-purple-500/25 text-xs font-semibold max-w-[160px]"
                              title={d.name}
                            >
                              <Paperclip className="w-3 h-3 flex-shrink-0" />
                              <span className="truncate">{d.name}</span>
                            </button>
                          ))}
                          {docs.length > 3 && (
                            <button
                              type="button"
                              onClick={() => openDocsModal(a)}
                              className="px-2 py-1 rounded bg-slate-500/15 text-xs font-bold"
                              style={{ color: "var(--text-muted)" }}
                            >
                              +{docs.length - 3}
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <button
                        type="button"
                        onClick={() => openDocsModal(a)}
                        className="px-3 py-1.5 rounded-lg text-xs font-bold text-white flex items-center gap-1.5 transition hover:opacity-90 whitespace-nowrap cursor-pointer"
                        style={{ background: "var(--brand-gradient)" }}
                      >
                        <Paperclip className="w-3.5 h-3.5" />
                        {canDocsEdit
                          ? lbl(`تحديث (${docs.length})`, `Update (${docs.length})`)
                          : lbl(`عرض (${docs.length})`, `View (${docs.length})`)}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* ═══ TAB: MEL ═══ */}
      {activeTab === "mel" && (
        <div className="space-y-3">
          {filteredMel.length === 0 ? (
            <div className="text-center py-12 rounded-xl" style={cardStyle}>
              <AlertTriangle
                className="w-12 h-12 mx-auto mb-2 opacity-40"
                style={{ color: "var(--text-muted)" }}
              />
              <div style={{ color: "var(--text-muted)" }}>
                {lbl("لا توجد عناصر MEL مسجلة", "No MEL items recorded")}
              </div>
            </div>
          ) : (
            filteredMel.map((m) => {
              const sc = MEL_STATUS_COLORS[m.status] || MEL_STATUS_COLORS.OPEN;
              const days = m.dueDate ? daysUntil(m.dueDate) : null;
              const isOverdue =
                days !== null && days < 0 && m.status === "OPEN";
              return (
                <div
                  key={m.id}
                  className={`rounded-xl p-4 space-y-2 border ${
                    isOverdue ? "border-rose-500/50" : ""
                  }`}
                  style={cardStyle}
                >
                  <div className="flex justify-between items-start">
                    <div>
                      <div
                        className="font-bold text-sm font-mono"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {m.reg} · MEL {m.melRef}
                      </div>
                      <div
                        className="text-sm"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {m.item}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-sky-500/15 text-sky-500">
                        Cat {m.category}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-xs font-bold ${sc.bg} ${sc.text}`}
                      >
                        {sc.label}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div className="p-2 rounded" style={innerBoxStyle}>
                      <div style={{ color: "var(--text-muted)" }}>{lbl("تاريخ الفتح", "Opened")}</div>
                      <div
                        className="font-mono"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {fmtDate(m.openedDate)}
                      </div>
                    </div>
                    <div className="p-2 rounded" style={innerBoxStyle}>
                      <div style={{ color: "var(--text-muted)" }}>{lbl("الاستحقاق", "Due")}</div>
                      <div
                        className={`font-mono ${
                          isOverdue ? "text-rose-500 font-bold" : ""
                        }`}
                        style={{
                          color: isOverdue ? "#ef4444" : "var(--text-primary)",
                        }}
                      >
                        {fmtDate(m.dueDate) || "—"}
                      </div>
                    </div>
                    <div className="p-2 rounded" style={innerBoxStyle}>
                      <div style={{ color: "var(--text-muted)" }}>
                        {lbl("الأيام المتبقية", "Days Left")}
                      </div>
                      <div
                        className={`font-mono font-bold ${
                          isOverdue
                            ? "text-rose-500"
                            : days !== null && days <= 3
                            ? "text-amber-500"
                            : "text-emerald-500"
                        }`}
                      >
                        {days !== null
                          ? days < 0
                            ? lbl(`متأخر ${Math.abs(days)} يوم`, `${Math.abs(days)} overdue`)
                            : lbl(`${days} يوم`, `${days}d`)
                          : "—"}
                      </div>
                    </div>
                  </div>

                  {m.restrictions && (
                    <div className="p-2 rounded text-xs" style={innerBoxStyle}>
                      <div style={{ color: "var(--text-muted)" }}>
                        {lbl("القيود التشغيلية:", "Restrictions:")}
                      </div>
                      <div style={{ color: "var(--text-primary)" }}>
                        {m.restrictions}
                      </div>
                    </div>
                  )}

                  {m.remarks && (
                    <div
                      className="text-xs italic"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {m.remarks}
                    </div>
                  )}

                  {canMelEdit && (
                    <div
                      className="flex gap-2 pt-2"
                      style={{ borderTop: "1px solid var(--border-default)" }}
                    >
                      <button
                        onClick={() => openEditMel(m)}
                        className="flex-1 py-1.5 rounded bg-amber-500/15 text-amber-500 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Edit className="w-3.5 h-3.5" /> {lbl("تحديث", "Edit")}
                      </button>
                      {m.status === "OPEN" && (
                        <button
                          onClick={() => closeMel(m.id)}
                          className="flex-1 py-1.5 rounded bg-emerald-500/15 text-emerald-500 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> {lbl("إغلاق", "Close")}
                        </button>
                      )}
                      <button
                        onClick={() => removeMel(m.id)}
                        className="py-1.5 px-3 rounded bg-rose-500/15 text-rose-500 text-xs cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {activeTab === "integrity" && (
        <IntegrityDashboard
          fleet={sourceFleet}
          camoList={camoList}
          syncAll={handleManualSync}
          setSyncStatus={setSyncStatus}
        />
      )}

      {/* ═══ FULL-SCREEN SINGLE-PAGE AIRCRAFT UPDATE (Mirrored & Synced 2-Way with Settings Fleet) ═══ */}
      <Modal
        open={!!editingAircraft}
        title={`${lbl("تحديد وتحديث بيانات الطائرة الشاملة", "Aircraft Master & CAMO Profile")} — ${draftAircraft.reg || ""}`}
        onClose={() => setEditingAircraft(null)}
        size="screen"
        footer={
          <>
            <button
              type="button"
              onClick={() => setEditingAircraft(null)}
              className="px-3.5 py-1.5 rounded-lg text-xs font-bold border cursor-pointer"
              style={{
                borderColor: "var(--border-default)",
                color: "var(--text-muted)",
              }}
            >
              {lbl("إلغاء", "Cancel")}
            </button>
            <button
              type="button"
              onClick={saveAircraft}
              disabled={savingAircraft}
              className="px-4 py-1.5 rounded-lg text-xs font-bold text-white flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              style={{ background: "var(--brand-gradient)" }}
            >
              <Save className="w-3.5 h-3.5" />{" "}
              {savingAircraft
                ? lbl("جاري المزامنة…", "Syncing…")
                : lbl("حفظ ومزامنة مع الإعدادات والأسطول", "Save & Sync with Settings/Fleet")}
            </button>
          </>
        }
      >
        <div className="w-full grid grid-cols-1 xl:grid-cols-12 gap-2 items-start">
          {/* LEFT COLUMN (7 cols): Identity, Hours, Status & Technical Specs */}
          <div className="xl:col-span-7 space-y-2">
            {/* Identity, Operational Hours & Status */}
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
                  {draftAircraft.reg || "AIRCRAFT"}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1.5">
                <Field label={lbl("رقم التسجيل *", "Registration *")} compact>
                  <Input
                    value={draftAircraft.reg || ""}
                    onChange={(e) =>
                      setDraftAircraft({
                        ...draftAircraft,
                        reg: e.target.value.toUpperCase(),
                      })
                    }
                    className="font-mono h-7 text-[11px] px-2"
                  />
                </Field>
                <Field label={lbl("طراز الطائرة", "Aircraft Type")} compact>
                  <Input
                    value={draftAircraft.type || ""}
                    onChange={(e) =>
                      setDraftAircraft({ ...draftAircraft, type: e.target.value })
                    }
                    className="h-7 text-[11px] px-2"
                  />
                </Field>
                <Field label={lbl("رمز الإيكاو (ICAO)", "ICAO Type")} compact>
                  <Input
                    value={draftAircraft.icaoCode || ""}
                    onChange={(e) =>
                      setDraftAircraft({
                        ...draftAircraft,
                        icaoCode: e.target.value.toUpperCase().slice(0, 6),
                      })
                    }
                    className="font-mono h-7 text-[11px] px-2"
                  />
                </Field>
                <Field label={lbl("الشركة المصنعة", "Manufacturer")} compact>
                  <Input
                    value={draftAircraft.manufacturer || ""}
                    onChange={(e) =>
                      setDraftAircraft({
                        ...draftAircraft,
                        manufacturer: e.target.value,
                      })
                    }
                    className="h-7 text-[11px] px-2"
                  />
                </Field>
                <Field label={lbl("الرقم التسلسلي MSN", "MSN")} compact>
                  <Input
                    value={draftAircraft.msn || ""}
                    onChange={(e) =>
                      setDraftAircraft({ ...draftAircraft, msn: e.target.value })
                    }
                    className="font-mono h-7 text-[11px] px-2"
                  />
                </Field>
                <Field label={lbl("سنة الصنع", "Year")} compact>
                  <Input
                    type="number"
                    value={draftAircraft.yearBuilt || ""}
                    onChange={(e) =>
                      setDraftAircraft({ ...draftAircraft, yearBuilt: e.target.value })
                    }
                    className="font-mono h-7 text-[11px] px-2 tabular-nums"
                  />
                </Field>
                <Field label={lbl("القاعدة (Base)", "Home Base")} compact>
                  <Input
                    value={draftAircraft.homeBase || ""}
                    onChange={(e) =>
                      setDraftAircraft({
                        ...draftAircraft,
                        homeBase: e.target.value.toUpperCase().slice(0, 4),
                      })
                    }
                    className="font-mono h-7 text-[11px] px-2"
                  />
                </Field>
                <Field label={lbl("المشغل / المالك", "Operator")} compact>
                  <Input
                    value={draftAircraft.operatorName || ""}
                    onChange={(e) =>
                      setDraftAircraft({
                        ...draftAircraft,
                        operatorName: e.target.value,
                      })
                    }
                    className="h-7 text-[11px] px-2"
                  />
                </Field>
                <Field label="TAH (Hours)" compact>
                  <Input
                    type="number"
                    value={draftAircraft.tah || 0}
                    onChange={(e) =>
                      setDraftAircraft({ ...draftAircraft, tah: +e.target.value })
                    }
                    className="font-mono h-7 text-[11px] px-2 tabular-nums"
                  />
                </Field>
                <Field label="TAC (Cycles)" compact>
                  <Input
                    type="number"
                    value={draftAircraft.tac || 0}
                    onChange={(e) =>
                      setDraftAircraft({ ...draftAircraft, tac: +e.target.value })
                    }
                    className="font-mono h-7 text-[11px] px-2 tabular-nums"
                  />
                </Field>
              </div>

              {/* Operational Status Selector */}
              <div className="pt-0.5">
                <div className="text-[10px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  {lbl("حالة الطائرة (Status)", "Aircraft Status")}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-1">
                  {AIRCRAFT_STATUSES.map((s) => {
                    const active = draftAircraft.status === s.key;
                    return (
                      <button
                        key={s.key}
                        type="button"
                        onClick={() =>
                          setDraftAircraft({ ...draftAircraft, status: s.key })
                        }
                        className="flex items-center gap-1.5 px-2 py-1 rounded border text-[10.5px] font-semibold cursor-pointer transition"
                        style={{
                          backgroundColor: active ? "var(--bg-card)" : "transparent",
                          borderColor: active
                            ? "var(--brand-primary)"
                            : "var(--border-default)",
                        }}
                      >
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ background: s.dot }}
                        />
                        <span
                          className="truncate flex-1 text-start"
                          style={{ color: "var(--text-primary)" }}
                        >
                          {lbl(s.ar, s.en)}
                        </span>
                        {active && (
                          <Check
                            className="w-3 h-3 shrink-0"
                            style={{ color: "var(--brand-primary)" }}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Technical Specs, Capacity & Notes */}
            <section
              className="p-2.5 rounded-lg border space-y-1.5"
              style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
            >
              <div
                className="text-[11px] font-bold flex items-center gap-1.5 pb-1 border-b"
                style={{ color: "var(--text-primary)", borderColor: "var(--border-default)" }}
              >
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                <span>{lbl("المواصفات الفنية والأداء والملاحظات", "Technical Specs, Performance & Notes")}</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1.5">
                <Field label={lbl("سعة الركاب Max PAX", "Max PAX")} compact>
                  <Input
                    type="number"
                    value={draftAircraft.maxPax || ""}
                    onChange={(e) =>
                      setDraftAircraft({ ...draftAircraft, maxPax: e.target.value })
                    }
                    className="font-mono h-7 text-[11px] px-2 tabular-nums"
                  />
                </Field>
                <Field label={lbl("أقصى وزن MTOW kg", "MTOW (kg)")} compact>
                  <Input
                    type="number"
                    value={draftAircraft.mtowKg || ""}
                    onChange={(e) =>
                      setDraftAircraft({ ...draftAircraft, mtowKg: e.target.value })
                    }
                    className="font-mono h-7 text-[11px] px-2 tabular-nums"
                  />
                </Field>
                <Field label={lbl("المدى Range NM", "Range (NM)")} compact>
                  <Input
                    type="number"
                    value={draftAircraft.rangeNm || ""}
                    onChange={(e) =>
                      setDraftAircraft({ ...draftAircraft, rangeNm: e.target.value })
                    }
                    className="font-mono h-7 text-[11px] px-2 tabular-nums"
                  />
                </Field>
                <Field label={lbl("سعة الوقود", "Fuel Capacity")} compact>
                  <Input
                    value={draftAircraft.fuelCapacity || ""}
                    onChange={(e) =>
                      setDraftAircraft({
                        ...draftAircraft,
                        fuelCapacity: e.target.value,
                      })
                    }
                    className="font-mono h-7 text-[11px] px-2"
                  />
                </Field>
                <Field label={lbl("سرعة الطيران", "Cruise Speed")} compact>
                  <Input
                    value={draftAircraft.cruiseSpeed || ""}
                    onChange={(e) =>
                      setDraftAircraft({
                        ...draftAircraft,
                        cruiseSpeed: e.target.value,
                      })
                    }
                    className="font-mono h-7 text-[11px] px-2"
                  />
                </Field>
                <div className="col-span-2 sm:col-span-3 lg:col-span-5">
                  <Field
                    label={lbl(
                      "ملاحظات فنية وتشغيلية",
                      "Technical & Operational Notes (RVSM / ETOPS / Equipment)"
                    )}
                    compact
                  >
                    <Input
                      value={draftAircraft.notes || ""}
                      onChange={(e) =>
                        setDraftAircraft({ ...draftAircraft, notes: e.target.value })
                      }
                      className="h-7 text-[11px] px-2"
                    />
                  </Field>
                </div>
              </div>
            </section>

            {/* Engines, APU & LLP Counters */}
            <section
              className="p-2.5 rounded-lg border space-y-1.5"
              style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
            >
              <div
                className="text-[11px] font-bold flex items-center gap-1.5 pb-1 border-b"
                style={{ color: "var(--text-primary)", borderColor: "var(--border-default)" }}
              >
                <Wrench className="w-3.5 h-3.5 text-amber-500" />
                <span>{lbl("عدادات المحركات و APU و LLP", "Engines, APU & LLP Counters")}</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-1.5">
                <Field label={lbl("محرك 1 (ساعات)", "ENG 1 (h)")} compact>
                  <Input
                    type="number"
                    value={draftAircraft.engine1Hours || 0}
                    onChange={(e) =>
                      setDraftAircraft({
                        ...draftAircraft,
                        engine1Hours: +e.target.value,
                      })
                    }
                    className="font-mono h-7 text-[11px] px-2 tabular-nums"
                  />
                </Field>
                <Field label={lbl("محرك 1 (دورات)", "ENG 1 (c)")} compact>
                  <Input
                    type="number"
                    value={draftAircraft.engine1Cycles || 0}
                    onChange={(e) =>
                      setDraftAircraft({
                        ...draftAircraft,
                        engine1Cycles: +e.target.value,
                      })
                    }
                    className="font-mono h-7 text-[11px] px-2 tabular-nums"
                  />
                </Field>
                <Field label={lbl("محرك 2 (ساعات)", "ENG 2 (h)")} compact>
                  <Input
                    type="number"
                    value={draftAircraft.engine2Hours || 0}
                    onChange={(e) =>
                      setDraftAircraft({
                        ...draftAircraft,
                        engine2Hours: +e.target.value,
                      })
                    }
                    className="font-mono h-7 text-[11px] px-2 tabular-nums"
                  />
                </Field>
                <Field label={lbl("محرك 2 (دورات)", "ENG 2 (c)")} compact>
                  <Input
                    type="number"
                    value={draftAircraft.engine2Cycles || 0}
                    onChange={(e) =>
                      setDraftAircraft({
                        ...draftAircraft,
                        engine2Cycles: +e.target.value,
                      })
                    }
                    className="font-mono h-7 text-[11px] px-2 tabular-nums"
                  />
                </Field>
                <Field label="APU (h)" compact>
                  <Input
                    type="number"
                    value={draftAircraft.apuHours || 0}
                    onChange={(e) =>
                      setDraftAircraft({
                        ...draftAircraft,
                        apuHours: +e.target.value,
                      })
                    }
                    className="font-mono h-7 text-[11px] px-2 tabular-nums"
                  />
                </Field>
                <Field label="APU (c)" compact>
                  <Input
                    type="number"
                    value={draftAircraft.apuCycles || 0}
                    onChange={(e) =>
                      setDraftAircraft({
                        ...draftAircraft,
                        apuCycles: +e.target.value,
                      })
                    }
                    className="font-mono h-7 text-[11px] px-2 tabular-nums"
                  />
                </Field>
                <Field label="LLP (h)" compact>
                  <Input
                    type="number"
                    value={draftAircraft.llpHours || 0}
                    onChange={(e) =>
                      setDraftAircraft({
                        ...draftAircraft,
                        llpHours: +e.target.value,
                      })
                    }
                    className="font-mono h-7 text-[11px] px-2 tabular-nums"
                  />
                </Field>
                <Field label="LLP (c)" compact>
                  <Input
                    type="number"
                    value={draftAircraft.llpCycles || 0}
                    onChange={(e) =>
                      setDraftAircraft({
                        ...draftAircraft,
                        llpCycles: +e.target.value,
                      })
                    }
                    className="font-mono h-7 text-[11px] px-2 tabular-nums"
                  />
                </Field>
              </div>
            </section>
          </div>

          {/* RIGHT COLUMN (5 cols): Maintenance Checks, Certificates & Two-Way Audit Trail */}
          <div className="xl:col-span-5 space-y-2">
            <section
              className="p-2.5 rounded-lg border space-y-1.5"
              style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
            >
              <div
                className="text-[11px] font-bold flex items-center justify-between gap-1.5 pb-1 border-b"
                style={{ color: "var(--text-primary)", borderColor: "var(--border-default)" }}
              >
                <span>{lbl("الفحوصات الدورية والشهادات الرسمية", "Maintenance Checks & Statutory Certificates")}</span>
                <span className="text-[9.5px] font-mono text-emerald-500">FLEET ⇄ CAMO</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                <Field label={lbl("آخر فحص", "Last Check")} compact>
                  <Input
                    type="date"
                    value={draftAircraft.lastCheckDate || ""}
                    onChange={(e) =>
                      setDraftAircraft({
                        ...draftAircraft,
                        lastCheckDate: e.target.value,
                        lastCheck: e.target.value,
                      })
                    }
                    className="h-7 text-[11px] px-1.5 font-mono"
                  />
                </Field>
                <Field label={lbl("نوع آخر فحص", "Last Type")} compact>
                  <Select
                    value={draftAircraft.lastCheckType || "A"}
                    onChange={(e) =>
                      setDraftAircraft({
                        ...draftAircraft,
                        lastCheckType: e.target.value,
                      })
                    }
                    className="h-7 text-[11px] py-0"
                  >
                    {["A", "B", "C", "D"].map((ct) => (
                      <option key={ct} value={ct}>
                        {ct}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label={lbl("نوع الفحص القادم", "Next Type")} compact>
                  <Select
                    value={draftAircraft.nextCheckType || "A"}
                    onChange={(e) =>
                      setDraftAircraft({
                        ...draftAircraft,
                        nextCheckType: e.target.value,
                      })
                    }
                    className="h-7 text-[11px] py-0"
                  >
                    {["A", "B", "C", "D"].map((ct) => (
                      <option key={ct} value={ct}>
                        {ct}
                      </option>
                    ))}
                  </Select>
                </Field>
                {[
                  { key: "nextCheckDate", altKey: "nextCheck", ar: "الفحص القادم", en: "Next Check", showDays: true },
                  { key: "coaExpiry", ar: "انتهاء COA", en: "COA Expiry", showDays: true },
                  { key: "insuranceExpiry", ar: "التأمين (INS)", en: "Insurance Expiry", showDays: true },
                  { key: "noiseCertExpiry", ar: "شهادة الضوضاء", en: "Noise Cert Expiry", showDays: true },
                  { key: "arcExpiry", ar: "مراجعة ARC", en: "ARC Expiry", showDays: true },
                  { key: "radioLicenseExpiry", ar: "رخصة اللاسلكي", en: "Radio License", showDays: true },
                ].map((cf) => {
                  const left =
                    cf.showDays && draftAircraft[cf.key]
                      ? daysUntil(draftAircraft[cf.key])
                      : null;
                  return (
                    <Field
                      key={cf.key}
                      label={lbl(cf.ar, cf.en)}
                      compact
                      rightHint={
                        left !== null ? (
                          <span
                            className="font-mono text-[9px] font-bold tabular-nums"
                            style={{
                              color:
                                left < 0 ? "#ef4444" : left <= 30 ? "#f59e0b" : "#10b981",
                            }}
                          >
                            {left < 0 ? `${Math.abs(left)}d EXP` : `${left}d`}
                          </span>
                        ) : null
                      }
                    >
                      <Input
                        type="date"
                        value={draftAircraft[cf.key] || ""}
                        onChange={(e) =>
                          setDraftAircraft({
                            ...draftAircraft,
                            [cf.key]: e.target.value,
                            ...(cf.altKey ? { [cf.altKey]: e.target.value } : {}),
                          })
                        }
                        className="h-7 text-[11px] px-1.5 font-mono"
                      />
                    </Field>
                  );
                })}
              </div>
            </section>

            {/* Sync Audit Stamp & History Card */}
            <section
              className="p-2.5 rounded-lg border space-y-2"
              style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
            >
              <div className="flex items-center justify-between gap-2 pb-1 border-b" style={{ borderColor: "var(--border-default)" }}>
                <span className="text-[11px] font-bold flex items-center gap-1.5" style={{ color: "var(--text-primary)" }}>
                  <Clock className="w-3.5 h-3.5 text-sky-500" />
                  <span>{lbl("سجل المزامنة والتحديث", "Sync Status & Audit Trail")}</span>
                </span>
                {canViewHistory && (
                  <button
                    type="button"
                    onClick={() => setHistoryAcft(draftAircraft)}
                    className="px-2 py-0.5 rounded bg-sky-500/15 text-sky-600 dark:text-sky-400 text-[10.5px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <History className="w-3 h-3" />
                    <span>{lbl("عرض السجل الكامل", "Full History")}</span>
                  </button>
                )}
              </div>

              {(draftAircraft.lastUpdatedBy || draftAircraft.lastUpdatedAt) && (
                <div
                  className="p-2 rounded border text-[11px] flex flex-wrap items-center justify-between gap-2"
                  style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)" }}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <User className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span style={{ color: "var(--text-muted)" }}>
                      {lbl("آخر تحديث بواسطة:", "Last updated by:")}
                    </span>
                    <b style={{ color: "var(--text-primary)" }}>
                      {draftAircraft.lastUpdatedBy || "—"}
                    </b>
                    {draftAircraft.lastUpdatedByUsername && (
                      <span className="font-mono text-[10px]" style={{ color: "var(--text-muted)" }}>
                        (@{draftAircraft.lastUpdatedByUsername})
                      </span>
                    )}
                    {draftAircraft.lastUpdatedSource && (
                      <span className="px-1.5 py-0.2 rounded bg-sky-500/12 text-sky-600 dark:text-sky-400 font-mono text-[9.5px] font-bold">
                        {draftAircraft.lastUpdatedSource}
                      </span>
                    )}
                  </div>
                  <div className="font-mono text-[10.5px] tabular-nums" style={{ color: "var(--text-primary)" }}>
                    {fmtDateTime(draftAircraft.lastUpdatedAt)}
                  </div>
                </div>
              )}

              <div className="text-[10.5px] font-semibold text-emerald-600 dark:text-emerald-400">
                ⇄{" "}
                {lbl(
                  "أي تحديث هنا يُحفظ فوراً في الإعدادات (سجل الأسطول الرئيسي) واللودشيت مع توثيق التاريخ واسم المسؤول.",
                  "Updates sync immediately to Settings Master Fleet & Loadsheet with timestamp & responsible user."
                )}
              </div>

              <Field
                label={lbl(
                  "سبب / ملاحظة التحديث (اختياري — يُحفظ في السجل)",
                  "Update Reason / Note (Optional — saved to history)"
                )}
                compact
              >
                <Input
                  value={updateReason}
                  onChange={(e) => setUpdateReason(e.target.value)}
                  placeholder={lbl(
                    "مثال: تحديث ساعات الطيران بعد الفحص الدوري A-Check",
                    "e.g. Updated flight hours after scheduled A-Check"
                  )}
                  className="h-7 text-[11px] px-2"
                />
              </Field>
            </section>
          </div>
        </div>
      </Modal>

      {/* ═══ MODAL: TWO-WAY DOCUMENTS & CERTIFICATES (CAMO ⇄ FLEET) ═══ */}
      {docsAcft && (
        <Modal
          open={!!docsAcft}
          title={`📎 ${lbl("تحديث مستندات وشهادات الطائرة", "Update Aircraft Docs & Certs")} — ${docsAcft.reg}`}
          onClose={() => {
            setDocsAcft(null);
            setDocsDraft([]);
            setDocsUpdateReason("");
          }}
          wide
          footer={
            <>
              <button
                type="button"
                onClick={() => {
                  setDocsAcft(null);
                  setDocsDraft([]);
                  setDocsUpdateReason("");
                }}
                className="px-4 py-2 rounded-lg text-sm font-bold border cursor-pointer"
                style={{
                  borderColor: "var(--border-default)",
                  color: "var(--text-muted)",
                }}
              >
                {lbl("إغلاق", "Close")}
              </button>
              {canDocsEdit && (
                <button
                  type="button"
                  onClick={saveDocsModal}
                  disabled={docsSaving}
                  className="px-5 py-2 rounded-lg text-sm font-bold text-white flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                  style={{ background: "var(--brand-gradient)" }}
                >
                  <Save className="w-4 h-4" />
                  {docsSaving
                    ? lbl("جاري التحديث…", "Updating…")
                    : lbl("حفظ التحديثات", "Save Updates")}
                </button>
              )}
            </>
          }
        >
          <div className="space-y-4">
            <div
              className="p-3 rounded-lg flex flex-wrap items-center gap-3"
              style={{
                backgroundColor: "rgba(168, 85, 247, 0.1)",
                border: "1px solid rgba(168, 85, 247, 0.3)",
              }}
            >
              <div
                className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                style={{ background: "var(--brand-gradient)" }}
              >
                <ShieldCheck className="w-4 h-4 text-white" />
              </div>
              <div className="flex-1 min-w-0">
                <div
                  className="font-bold font-mono"
                  style={{ color: "var(--text-primary)" }}
                >
                  {docsAcft.reg} · {docsAcft.type}
                </div>
                <div className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
                  ⇄ {lbl("ربط ثنائي مع الأسطول مع حفظ سجل التحديثات", "Bidirectional sync with Fleet & Update History")}
                </div>
              </div>
              <span className="px-3 py-1 rounded-lg bg-purple-500/20 text-purple-500 text-xs font-bold">
                {docsDraft.length} {lbl("مستندات", "Docs")}
              </span>
            </div>

            {/* Statutory Certificate Dates */}
            <div className="p-3 rounded-xl border space-y-2.5" style={innerBoxStyle}>
              <div
                className="text-xs font-bold flex items-center gap-1.5"
                style={{ color: "var(--text-primary)" }}
              >
                <FileText className="w-4 h-4 text-sky-500" />
                تواريخ انتهاء الشهادات الرسمية (COA / Insurance / Noise)
              </div>
              <div className="grid sm:grid-cols-3 gap-3">
                <Field label="COA Expiry (شهادة الصلاحية)">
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
                  />
                </Field>
                <Field label="Insurance Expiry (التأمين)">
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
                  />
                </Field>
                <Field label="Noise Cert Expiry (الضوضاء)">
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
                  />
                </Field>
              </div>
            </div>

            {!canDocsEdit && (
              <div className="p-3 rounded-lg text-xs flex items-center gap-2 bg-amber-500/15 border border-amber-500/40 text-amber-500">
                <Eye className="w-4 h-4" />
                {lbl("وضع العرض فقط — لا يمكنك تعديل المستندات", "View-only mode — cannot edit documents")}
              </div>
            )}

            {canDocsEdit && (
              <Field label={lbl("سبب / ملاحظة تحديث المستندات (اختياري)", "Document Update Reason (Optional)")}>
                <Input
                  value={docsUpdateReason}
                  onChange={(e) => setDocsUpdateReason(e.target.value)}
                  placeholder={lbl("مثال: تجديد شهادة الصلاحية أو إرفاق بوليصة التأمين", "e.g. COA renewal or insurance upload")}
                />
              </Field>
            )}

            {canDocsEdit ? (
              <AttachmentsEditor
                value={docsDraft}
                onChange={(v) => setDocsDraft(v)}
                folder="aircraft-docs"
              />
            ) : (
              <ReadOnlyDocsList
                docs={docsDraft}
                canDownload={canDocsDownload}
              />
            )}
          </div>
        </Modal>
      )}

      {/* ═══ MODAL: AIRCRAFT UPDATE HISTORY ═══ */}
      <UpdateHistoryModal
        open={!!historyAcft}
        onClose={() => setHistoryAcft(null)}
        title={`${lbl("سجل تحديثات الطائرة", "Aircraft Update History")} — ${historyAcft?.reg || ""}`}
        subtitle={historyAcft?.type || ""}
        record={historyAcft}
      />

      {/* ═══ MODAL: MEL ═══ */}
      <Modal
        open={!!editingMel}
        title={
          editingMel === "new"
            ? lbl("إضافة عنصر MEL", "Add MEL Item")
            : lbl("تحديث عنصر MEL", "Update MEL Item")
        }
        onClose={() => setEditingMel(null)}
        wide
        footer={
          <>
            <button
              onClick={() => setEditingMel(null)}
              className="px-4 py-2 rounded-lg text-sm font-bold border cursor-pointer"
              style={{
                borderColor: "var(--border-default)",
                color: "var(--text-muted)",
              }}
            >
              {lbl("إلغاء", "Cancel")}
            </button>
            <button
              onClick={saveMel}
              className="px-4 py-2 rounded-lg text-sm font-bold text-white flex items-center gap-2 cursor-pointer"
              style={{ background: "var(--brand-gradient)" }}
            >
              <Save className="w-4 h-4" /> {lbl("حفظ", "Save")}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid md:grid-cols-3 gap-3">
            <Field label="Aircraft Reg">
              <Select
                value={draftMel.reg || ""}
                onChange={(e) =>
                  setDraftMel({ ...draftMel, reg: e.target.value })
                }
              >
                <option value="">—</option>
                {displayCamo.map((a) => (
                  <option key={a.id} value={a.reg}>
                    {a.reg} ({a.type})
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="MEL Ref">
              <Input
                value={draftMel.melRef || ""}
                onChange={(e) =>
                  setDraftMel({ ...draftMel, melRef: e.target.value })
                }
                placeholder="24-30-01"
              />
            </Field>
            <Field label="Category">
              <Select
                value={draftMel.category || "C"}
                onChange={(e) =>
                  setDraftMel({ ...draftMel, category: e.target.value })
                }
              >
                <option value="A">A (1 day)</option>
                <option value="B">B (3 days)</option>
                <option value="C">C (10 days)</option>
                <option value="D">D (120 days)</option>
              </Select>
            </Field>
          </div>

          <Field label="Item Description">
            <Input
              value={draftMel.item || ""}
              onChange={(e) =>
                setDraftMel({ ...draftMel, item: e.target.value })
              }
              placeholder="APU, Weather Radar, etc."
            />
          </Field>

          <div className="grid md:grid-cols-3 gap-3">
            <Field label="Status">
              <Select
                value={draftMel.status || "OPEN"}
                onChange={(e) =>
                  setDraftMel({ ...draftMel, status: e.target.value })
                }
              >
                <option value="OPEN">OPEN</option>
                <option value="CLOSED">CLOSED</option>
                <option value="DEFERRED">DEFERRED</option>
              </Select>
            </Field>
            <Field label="Opened Date">
              <Input
                type="date"
                value={draftMel.openedDate || ""}
                onChange={(e) =>
                  setDraftMel({ ...draftMel, openedDate: e.target.value })
                }
              />
            </Field>
            <Field label="Due Date (auto)">
              <Input
                type="date"
                value={draftMel.dueDate || ""}
                onChange={(e) =>
                  setDraftMel({ ...draftMel, dueDate: e.target.value })
                }
              />
            </Field>
          </div>

          <Field label="Restrictions">
            <textarea
              value={draftMel.restrictions || ""}
              onChange={(e) =>
                setDraftMel({ ...draftMel, restrictions: e.target.value })
              }
              rows={2}
              className="w-full px-3 py-2 rounded-lg text-sm border outline-none"
              style={{
                borderColor: "var(--border-default)",
                color: "var(--text-primary)",
                backgroundColor: "var(--bg-card)",
              }}
              placeholder="e.g., APU not available, Day VMC only"
            />
          </Field>

          <Field label="Remarks">
            <textarea
              value={draftMel.remarks || ""}
              onChange={(e) =>
                setDraftMel({ ...draftMel, remarks: e.target.value })
              }
              rows={2}
              className="w-full px-3 py-2 rounded-lg text-sm border outline-none"
              style={{
                borderColor: "var(--border-default)",
                color: "var(--text-primary)",
                backgroundColor: "var(--bg-card)",
              }}
            />
          </Field>
        </div>
      </Modal>
    </div>
  );
}

export default CAMOModule;
