/* ═══════════════════════════════════════════════════════════
 * SETTINGS FLEET MASTER MANAGER (ADD / EDIT / DELETE + EXTENDED SPECS)
 * Master registry stored in Google Sheets (Fleet + CAMO two-way sync)
 * Main Navbar Fleet tab is restricted to Read & Operational Edit/Update.
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useMemo, useEffect } from "react";
import {
  Plane,
  Plus,
  Edit2,
  Trash2,
  Search,
  Save,
  Paperclip,
  RefreshCw,
  ShieldCheck,
  AlertTriangle,
  Lock,
  Check,
  X,
  History,
  Clock,
  User,
  Settings,
  Sparkles,
  CheckCircle2,
} from "lucide-react";
import { useT, useAuth, useBiText, useLang } from "../contexts";
import { Input } from "./ui/Input";
import { Select } from "./ui/Select";
import { Field } from "./ui/Field";
import { Modal } from "./ui/Modal";
import { AircraftStatusBadge } from "./ui/AircraftStatusBadge";
import { AttachmentsEditor } from "./AttachmentsEditor";
import { UpdateHistoryModal } from "./UpdateHistoryModal";
import { PpsAircraftSettingsPage } from "./PpsAircraftSettingsPage";
import { CgEnvelopeChart } from "./CgEnvelopeChart";
import { showToast, confirmAction } from "../utils/dialog";
import { logSafe } from "../utils/audit";
import { fmtDate, daysUntil } from "../utils/helpers";
import { AIRCRAFT_STATUSES } from "../config/constants";
import { can as checkPerm } from "../config/permissions";
import {
  parseDocsList,
  normalizeReg,
  saveAircraftFromFleet,
  saveAircraftDocsBothWays,
  deleteAircraftBothWays,
  syncAllFleetAndCamo,
} from "../utils/fleetCamoSync";
import {
  readLoadsheetConfigs,
  saveLoadsheetConfigs,
  hydrateLoadsheetFromSheet,
  LOADSHEET_UPDATED_EVENT,
} from "../utils/loadsheetService";
import {
  readFlightPlanAircraftProfiles,
  saveFlightPlanAircraftProfiles,
  hydrateFlightPlanAircraftProfilesFromSheet,
  FP_PROFILES_UPDATED_EVENT,
} from "../utils/flightPlanService";
import {
  AIRCRAFT_CATALOG,
  AIRCRAFT_MANUFACTURERS,
  getModelsByManufacturer,
  findCatalogModel,
  buildTechnicalProfilesFromCatalog,
} from "../config/aircraftCatalog";

const cardStyle = {
  backgroundColor: "var(--bg-card)",
  border: "1px solid var(--border-default)",
};

const emptyAircraftDraft = () => ({
  reg: "",
  type: "",
  icaoCode: "",
  manufacturer: "",
  msn: "",
  yearBuilt: "",
  homeBase: "",
  maxPax: "",
  rangeNm: "",
  mtowKg: "",
  fuelCapacity: "",
  cruiseSpeed: "",
  operatorName: "",
  status: "AIRWORTHY",
  tah: 0,
  tac: 0,
  lastCheck: "",
  nextCheck: "",
  coaExpiry: "",
  insuranceExpiry: "",
  noiseCertExpiry: "",
  arcExpiry: "",
  radioLicenseExpiry: "",
  lastCheckType: "A",
  nextCheckType: "A",
  engine1Hours: 0,
  engine1Cycles: 0,
  engine2Hours: 0,
  engine2Cycles: 0,
  apuHours: 0,
  apuCycles: 0,
  llpHours: 0,
  llpCycles: 0,
  notes: "",
  attachments: [],
});

const fmtDateTime = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return fmtDate(iso);
  return `${fmtDate(iso)} ${String(d.getHours()).padStart(2, "0")}:${String(
    d.getMinutes()
  ).padStart(2, "0")}`;
};

export function SettingsFleetManager({
  fleet = [],
  rawFleet,
  setFleet,
  camoList = [],
  setCamoList,
  melList = [],
  setSyncStatus,
}) {
  const t = useT();
  const { user } = useAuth();
  const lbl = useBiText();
  const effLang = useLang();

  const canManage =
    checkPerm(user, "settings.fleet_manage") ||
    checkPerm(user, "fleet.create") ||
    checkPerm(user, "fleet.delete") ||
    checkPerm(user, "settings.edit");

  const canCreate =
    canManage || checkPerm(user, "fleet.create") || checkPerm(user, "camo.edit");
  const canEdit =
    canManage || checkPerm(user, "fleet.edit") || checkPerm(user, "camo.edit");
  const canDelete =
    canManage || checkPerm(user, "fleet.delete") || checkPerm(user, "camo.edit");
  const canDocsEdit =
    canManage || checkPerm(user, "fleet.docs_edit") || checkPerm(user, "camo.edit");
  const canViewHistory = checkPerm(user, "fleet.history");

  const sourceFleet = rawFleet || fleet;

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [editing, setEditing] = useState(null);
  const [beforeEditReg, setBeforeEditReg] = useState("");
  const [draft, setDraft] = useState(emptyAircraftDraft);
  const [updateReason, setUpdateReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [historyAcft, setHistoryAcft] = useState(null);
  const [techAcft, setTechAcft] = useState(null);

  // Per-aircraft technical settings (Flight Plan Perf, Loadsheet W&B & RTOW)
  const [configsMap, setConfigsMap] = useState(() => readLoadsheetConfigs());
  const [fpAircraftProfiles, setFpAircraftProfiles] = useState(() =>
    readFlightPlanAircraftProfiles()
  );

  // Catalog Manufacturer / Type auto-initialization state in Add/Edit modal
  const [selectedManufacturer, setSelectedManufacturer] = useState("");
  const [selectedModelId, setSelectedModelId] = useState("");
  const [autoInitTechOnSave, setAutoInitTechOnSave] = useState(false);

  useEffect(() => {
    let cancelled = false;
    hydrateLoadsheetFromSheet().then(({ configs }) => {
      if (!cancelled && configs && Object.keys(configs).length > 0) setConfigsMap(configs);
    });
    hydrateFlightPlanAircraftProfilesFromSheet().then((res) => {
      if (!cancelled && res && typeof res === "object") setFpAircraftProfiles(res);
    });
    const onLsUpdated = () => setConfigsMap(readLoadsheetConfigs());
    const onFpUpdated = () => setFpAircraftProfiles(readFlightPlanAircraftProfiles());
    window.addEventListener(LOADSHEET_UPDATED_EVENT, onLsUpdated);
    window.addEventListener(FP_PROFILES_UPDATED_EVENT, onFpUpdated);
    return () => {
      cancelled = true;
      window.removeEventListener(LOADSHEET_UPDATED_EVENT, onLsUpdated);
      window.removeEventListener(FP_PROFILES_UPDATED_EVENT, onFpUpdated);
    };
  }, []);

  const availableModels = useMemo(() => {
    if (!selectedManufacturer || selectedManufacturer === "__CUSTOM__") {
      return AIRCRAFT_CATALOG;
    }
    return getModelsByManufacturer(selectedManufacturer);
  }, [selectedManufacturer]);

  const activeCatalogModel = useMemo(
    () => (selectedModelId && selectedModelId !== "__CUSTOM__" ? findCatalogModel(selectedModelId) : null),
    [selectedModelId]
  );

  const techPreview = useMemo(
    () => (activeCatalogModel ? buildTechnicalProfilesFromCatalog(activeCatalogModel, draft.reg) : null),
    [activeCatalogModel, draft.reg]
  );

  const [docsAcft, setDocsAcft] = useState(null);
  const [docsDraft, setDocsDraft] = useState([]);
  const [certDatesDraft, setCertDatesDraft] = useState({
    coaExpiry: "",
    insuranceExpiry: "",
    noiseCertExpiry: "",
  });
  const [docsUpdateReason, setDocsUpdateReason] = useState("");
  const [docsSaving, setDocsSaving] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (fleet || []).filter((a) => {
      const hay = `${a.reg || ""} ${a.type || ""} ${a.icaoCode || ""} ${a.manufacturer || ""} ${a.msn || ""} ${a.homeBase || ""}`.toLowerCase();
      const mQ = !q || hay.includes(q);
      const mS = !statusFilter || a.status === statusFilter;
      return mQ && mS;
    });
  }, [fleet, search, statusFilter]);

  const handleSelectManufacturer = (val) => {
    setSelectedManufacturer(val);
    setSelectedModelId("");
    setAutoInitTechOnSave(false);
    if (val && val !== "__CUSTOM__") {
      setDraft((prev) => ({ ...prev, manufacturer: val }));
    }
  };

  const handleSelectCatalogModel = (modelId) => {
    setSelectedModelId(modelId);
    if (!modelId || modelId === "__CUSTOM__") {
      setAutoInitTechOnSave(false);
      return;
    }
    const entry = findCatalogModel(modelId);
    if (!entry) return;
    setSelectedManufacturer(entry.manufacturer);
    setAutoInitTechOnSave(true);
    setDraft((prev) => ({
      ...prev,
      manufacturer: entry.manufacturer,
      type: entry.type,
      icaoCode: entry.icaoCode,
      maxPax: entry.maxPax,
      mtowKg: entry.mtowKg,
      rangeNm: entry.rangeNm,
      fuelCapacity: entry.fuelCapacity,
      cruiseSpeed: entry.cruiseSpeed,
    }));
  };

  const openNew = () => {
    if (!canCreate) {
      showToast(lbl("لا توجد صلاحية إضافة طائرة", "No permission to add aircraft"), "warning");
      return;
    }
    setBeforeEditReg("");
    setUpdateReason("");
    setSelectedManufacturer("");
    setSelectedModelId("");
    setAutoInitTechOnSave(false);
    setDraft(emptyAircraftDraft());
    setEditing("new");
  };

  const openEdit = (a) => {
    if (!canEdit) {
      showToast(lbl("لا توجد صلاحية تحديث الطائرة", "No permission to update aircraft"), "warning");
      return;
    }
    setBeforeEditReg(a.reg || "");
    setUpdateReason("");
    const matchedModel = findCatalogModel(a.type || a.icaoCode, a.manufacturer);
    setSelectedManufacturer(
      matchedModel?.manufacturer ||
        (AIRCRAFT_MANUFACTURERS.includes(a.manufacturer) ? a.manufacturer : a.manufacturer ? "__CUSTOM__" : "")
    );
    setSelectedModelId(matchedModel?.id || (a.type ? "__CUSTOM__" : ""));
    setAutoInitTechOnSave(false);
    setDraft({
      ...emptyAircraftDraft(),
      ...a,
      msn: a.msn || a.serialNo || "",
      lastCheck: (a.lastCheck || a.lastCheckDate) ? String(a.lastCheck || a.lastCheckDate).slice(0, 10) : "",
      nextCheck: (a.nextCheck || a.nextCheckDate) ? String(a.nextCheck || a.nextCheckDate).slice(0, 10) : "",
      coaExpiry: a.coaExpiry ? String(a.coaExpiry).slice(0, 10) : "",
      insuranceExpiry: a.insuranceExpiry ? String(a.insuranceExpiry).slice(0, 10) : "",
      noiseCertExpiry: a.noiseCertExpiry ? String(a.noiseCertExpiry).slice(0, 10) : "",
      arcExpiry: a.arcExpiry ? String(a.arcExpiry).slice(0, 10) : "",
      radioLicenseExpiry: a.radioLicenseExpiry ? String(a.radioLicenseExpiry).slice(0, 10) : "",
    });
    setEditing(a.id || a.reg);
  };

  const saveAircraft = async () => {
    if (editing === "new" && !canCreate) return;
    if (editing !== "new" && !canEdit) return;
    if (!String(draft.reg || "").trim()) {
      showToast(lbl("يرجى إدخال تسجيل الطائرة (Registration)", "Please enter Aircraft Registration"), "warning");
      return;
    }
    setSaving(true);
    setSyncStatus?.("syncing");
    try {
      const { fleetItem } = await saveAircraftFromFleet({
        draft,
        isNew: editing === "new",
        beforeReg: beforeEditReg,
        fleet: sourceFleet,
        setFleet,
        camoList,
        setCamoList,
        userName: user?.fullName || "",
        updateContext: {
          user,
          sourceModule: "Settings:Fleet",
          reason: updateReason,
        },
      });
      const savedReg = String(fleetItem.reg || draft.reg || "").toUpperCase().trim();
      const matchedEntry =
        activeCatalogModel || findCatalogModel(draft.type || draft.icaoCode, draft.manufacturer);

      // Auto-initialize technical profiles (Flight Plan Perf + Loadsheet W&B + RTOW)
      // when adding a NEW aircraft OR when user explicitly picked a catalog model.
      let initializedTech = false;
      if (savedReg && matchedEntry && (editing === "new" || autoInitTechOnSave)) {
        const tech = buildTechnicalProfilesFromCatalog(matchedEntry, savedReg);
        if (tech) {
          const nextFpMap = {
            ...fpAircraftProfiles,
            [savedReg]: {
              ...tech.fpProfile,
              // Honor any custom MTOW/PAX adjusted before saving
            },
          };
          const customMtow = Number(draft.mtowKg) || 0;
          const nextWbMap = {
            ...configsMap,
            [savedReg]: {
              ...tech.wbConfig,
              mtow: customMtow > 0 ? customMtow : tech.wbConfig.mtow,
              mlw:
                customMtow > 0 && customMtow !== tech.wbConfig.mtow
                  ? Math.round(customMtow * 0.89)
                  : tech.wbConfig.mlw,
              mrw:
                customMtow > 0 && customMtow !== tech.wbConfig.mtow
                  ? Math.round(customMtow * 1.006)
                  : tech.wbConfig.mrw,
            },
          };
          saveFlightPlanAircraftProfiles(nextFpMap);
          setFpAircraftProfiles(nextFpMap);
          saveLoadsheetConfigs(nextWbMap);
          setConfigsMap(nextWbMap);
          initializedTech = true;
        }
      }

      logSafe(
        user,
        editing === "new" ? "CREATE" : "UPDATE",
        "Settings:Fleet+CAMO",
        fleetItem.id,
        fleetItem.reg,
        {
          reg: fleetItem.reg,
          type: fleetItem.type,
          icaoCode: draft.icaoCode,
          autoInitTech: initializedTech || undefined,
          reason: updateReason || undefined,
        }
      );
      setEditing(null);
      setUpdateReason("");
      setAutoInitTechOnSave(false);
      setSyncStatus?.("synced");
      showToast(
        editing === "new"
          ? initializedTech
            ? lbl(
                `تم إضافة الطائرة ${savedReg} وتهيئة إعداداتها الفنية تلقائياً ومزامنتها مع CAMO`,
                `Aircraft ${savedReg} added with auto-initialized technical settings & synced with CAMO`
              )
            : lbl("تم إضافة الطائرة ومزامنتها مع CAMO بنجاح", "Aircraft added & synced with CAMO")
          : initializedTech
          ? lbl(
              `تم تحديث ${savedReg} وإعادة تهيئة إعداداتها الفنية حسب الطراز`,
              `Updated ${savedReg} & initialized technical settings for selected model`
            )
          : lbl("تم تحديث بيانات الطائرة وحفظ السجل بنجاح", "Aircraft data updated & history logged"),
        "success"
      );
    } catch (e) {
      setSyncStatus?.("error");
      showToast((lbl("فشل الحفظ", "Save failed")) + ": " + e.message, "error");
    } finally {
      setSaving(false);
    }
  };

  const removeAircraft = async (acft) => {
    if (!canDelete) {
      showToast(lbl("لا توجد صلاحية حذف طائرة", "No permission to delete aircraft"), "warning");
      return;
    }
    const ok = await confirmAction(
      `${lbl("هل تريد حذف هذه الطائرة نهائياً من الأسطول و CAMO؟", "Permanently delete aircraft from Fleet & CAMO?")} (${acft.reg})`
    );
    if (!ok) return;
    setSyncStatus?.("syncing");
    try {
      await deleteAircraftBothWays({
        reg: acft.reg,
        fleet: sourceFleet,
        setFleet,
        camoList,
        setCamoList,
      });
      logSafe(user, "DELETE", "Settings:Fleet+CAMO", acft.id, acft.reg || "", {});
      setSyncStatus?.("synced");
      showToast(
        lbl("تم حذف الطائرة من الأسطول و CAMO بنجاح", "Aircraft deleted from Fleet & CAMO"),
        "success"
      );
    } catch (e) {
      setSyncStatus?.("error");
      showToast((lbl("فشل الحذف", "Delete failed")) + ": " + e.message, "error");
    }
  };

  const handleManualSync = async () => {
    setSyncing(true);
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
      showToast(lbl("تمت المزامنة مع CAMO بنجاح", "Fleet-CAMO Sync completed"), "success");
    } catch (e) {
      setSyncStatus?.("error");
      showToast(e.message, "error");
    } finally {
      setSyncing(false);
    }
  };

  const openDocs = (a) => {
    setDocsAcft(a);
    setDocsDraft(parseDocsList(a.attachments));
    setDocsUpdateReason("");
    setCertDatesDraft({
      coaExpiry: a.coaExpiry ? String(a.coaExpiry).slice(0, 10) : "",
      insuranceExpiry: a.insuranceExpiry ? String(a.insuranceExpiry).slice(0, 10) : "",
      noiseCertExpiry: a.noiseCertExpiry ? String(a.noiseCertExpiry).slice(0, 10) : "",
    });
  };

  const saveDocs = async () => {
    if (!canDocsEdit || !docsAcft) return;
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
          sourceModule: "Settings:Fleet (Docs)",
          reason: docsUpdateReason,
        },
      });
      setDocsAcft(null);
      setDocsDraft([]);
      setDocsUpdateReason("");
      setSyncStatus?.("synced");
      showToast(lbl("تم تحديث الشهادات والمستندات وحفظ السجل", "Certificates & docs updated"), "success");
    } catch (e) {
      setSyncStatus?.("error");
      showToast(e.message, "error");
    } finally {
      setDocsSaving(false);
    }
  };

  const expiryBadgeColor = (d) => {
    if (!d) return "var(--text-muted)";
    const left = daysUntil(d);
    if (left === null) return "var(--text-muted)";
    if (left < 0) return "#ef4444";
    if (left <= 30) return "#f59e0b";
    return "#10b981";
  };

  return (
    <div className="space-y-2 fade-in">
      {/* Compact Toolbar */}
      <div
        className="rounded-lg p-2 flex flex-wrap items-center justify-between gap-2"
        style={cardStyle}
      >
        <div className="flex items-center gap-2 min-w-0">
          <div
            className="w-7 h-7 rounded-md flex items-center justify-center shrink-0"
            style={{ backgroundColor: "rgba(14,165,233,0.12)", color: "#0284c7" }}
          >
            <Plane className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold flex items-center gap-1.5" style={{ color: "var(--text-primary)" }}>
              <span>{lbl("إدارة سجل الأسطول المركزي (إضافة / حذف / المواصفات)", "Master Fleet Setup (Add / Delete / Technical Specs)")}</span>
              <span className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-sky-500/10 text-sky-600 dark:text-sky-400">
                {filtered.length}/{fleet.length}
              </span>
            </div>
            <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>
              {lbl(
                "الإضافة والحذف متاحان من الإعدادات فقط · جميع التحديثات في الأسطول و CAMO تحفظ سجل التغييرات والقائم بالتحديث",
                "Add & Delete exclusively in Settings · All updates track actor & field diff history"
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="relative w-44">
            <Search
              className="w-3 h-3 absolute top-1/2 -translate-y-1/2 start-2"
              style={{ color: "var(--text-muted)" }}
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.search || lbl("بحث...", "Search...")}
              className="ps-6 h-7 text-[11px]"
            />
          </div>
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-auto h-7 text-[11px] py-0"
          >
            <option value="">{lbl("كل الحالات", "All Statuses")}</option>
            {AIRCRAFT_STATUSES.map((s) => (
              <option key={s.key} value={s.key}>
                {lbl(s.ar, s.en)}
              </option>
            ))}
          </Select>
          {canCreate && (
            <button
              type="button"
              onClick={openNew}
              className="h-7 px-2.5 rounded-md text-[11px] font-bold text-white inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              style={{ background: "var(--brand-gradient)" }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{lbl("إضافة طائرة جديدة", "Add Aircraft")}</span>
            </button>
          )}
        </div>
      </div>

      {!canCreate && !canDelete && !canEdit && (
        <div className="p-2 rounded-lg text-[11px] font-bold bg-amber-500/15 border border-amber-500/35 text-amber-500 flex items-center gap-1.5">
          <Lock className="w-3.5 h-3.5" />
          <span>{lbl("صلاحية عرض فقط لإعدادات الأسطول", "Read-only Fleet Setup view")}</span>
        </div>
      )}

      {/* Compact PC Data Table */}
      <div className="rounded-lg overflow-x-auto" style={cardStyle}>
        <table className="w-full text-[11px]">
          <thead
            style={{
              backgroundColor: "var(--bg-app)",
              borderBottom: "1px solid var(--border-default)",
            }}
          >
            <tr>
              {[
                "#",
                lbl("التسجيل", "Reg"),
                lbl("الطراز / ICAO", "Type / ICAO"),
                lbl("الشركة المصنعة · MSN", "Mfr · MSN"),
                lbl("القاعدة / السعة / الوزن", "Base · Pax · MTOW"),
                lbl("الساعات TAH/TAC", "TAH / TAC"),
                lbl("الفحص القادم", "Next Check"),
                lbl("الشهادات", "Certificates"),
                lbl("الحالة", "Status"),
                lbl("آخر تحديث / المسؤول", "Last Update / By"),
                lbl("إجراءات", "Actions"),
              ].map((h, i) => (
                <th
                  key={i}
                  className="px-2.5 py-2 text-start font-bold whitespace-nowrap"
                  style={{ color: "var(--text-primary)" }}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={11} className="text-center py-6 text-xs" style={{ color: "var(--text-muted)" }}>
                  {lbl("لا توجد طائرات مطابقة", "No matching aircraft")}
                </td>
              </tr>
            ) : (
              filtered.map((a, idx) => {
                const docs = parseDocsList(a.attachments);
                const openMel = (melList || []).filter(
                  (m) => normalizeReg(m.reg) === normalizeReg(a.reg) && m.status === "OPEN"
                ).length;
                return (
                  <tr
                    key={a.id || a.reg}
                    className="hover:bg-black/[0.02] dark:hover:bg-white/[0.02]"
                    style={{ borderTop: "1px solid var(--border-default)" }}
                  >
                    <td className="px-2.5 py-1.5 font-mono tabular-nums" style={{ color: "var(--text-muted)" }}>
                      {idx + 1}
                    </td>
                    <td className="px-2.5 py-1.5 font-mono font-bold whitespace-nowrap" style={{ color: "var(--text-primary)" }}>
                      <div>{a.reg}</div>
                      {a.operatorName && (
                        <div className="text-[9.5px] font-normal truncate max-w-[110px]" style={{ color: "var(--text-muted)" }}>
                          {a.operatorName}
                        </div>
                      )}
                    </td>
                    <td className="px-2.5 py-1.5 whitespace-nowrap">
                      <div className="font-semibold" style={{ color: "var(--text-primary)" }}>{a.type || "—"}</div>
                      <div className="text-[9.5px] font-mono" style={{ color: "var(--text-muted)" }}>
                        {a.icaoCode || "—"} {a.yearBuilt ? `· ${a.yearBuilt}` : ""}
                      </div>
                    </td>
                    <td className="px-2.5 py-1.5 whitespace-nowrap" style={{ color: "var(--text-muted)" }}>
                      <div>{a.manufacturer || "—"}</div>
                      <div className="text-[9.5px] font-mono">MSN: {a.msn || a.serialNo || "—"}</div>
                    </td>
                    <td className="px-2.5 py-1.5 font-mono text-[10.5px] whitespace-nowrap" style={{ color: "var(--text-muted)" }}>
                      <div>
                        {a.homeBase || "—"} · {a.maxPax ? `${a.maxPax} PAX` : "—"}
                      </div>
                      <div className="text-[9.5px]">
                        {a.mtowKg ? `${a.mtowKg} kg` : "—"} {a.rangeNm ? `· ${a.rangeNm} NM` : ""}
                      </div>
                    </td>
                    <td className="px-2.5 py-1.5 font-mono tabular-nums whitespace-nowrap">
                      <div style={{ color: "var(--text-primary)" }}>{(a.tah || 0).toLocaleString()} h</div>
                      <div className="text-[9.5px]" style={{ color: "var(--text-muted)" }}>{(a.tac || 0).toLocaleString()} c</div>
                    </td>
                    <td className="px-2.5 py-1.5 font-mono text-[10.5px] whitespace-nowrap" style={{ color: "var(--text-muted)" }}>
                      <div>{a.nextCheck ? fmtDate(a.nextCheck) : "—"}</div>
                      {openMel > 0 && (
                        <div className="text-[9.5px] text-amber-500 font-bold flex items-center gap-0.5">
                          <AlertTriangle className="w-2.5 h-2.5" /> {openMel} MEL
                        </div>
                      )}
                    </td>
                    <td className="px-2.5 py-1.5 font-mono text-[10px] whitespace-nowrap">
                      <div>COA: <b style={{ color: expiryBadgeColor(a.coaExpiry) }}>{a.coaExpiry ? fmtDate(a.coaExpiry).slice(2) : "—"}</b></div>
                      <div>INS: <b style={{ color: expiryBadgeColor(a.insuranceExpiry) }}>{a.insuranceExpiry ? fmtDate(a.insuranceExpiry).slice(2) : "—"}</b></div>
                    </td>
                    <td className="px-2.5 py-1.5 whitespace-nowrap">
                      <AircraftStatusBadge status={a.status} lang={effLang} />
                    </td>
                    <td className="px-2.5 py-1.5 whitespace-nowrap">
                      {a.lastUpdatedBy || a.lastUpdatedAt ? (
                        canViewHistory ? (
                          <button
                            type="button"
                            onClick={() => setHistoryAcft(a)}
                            className="text-start hover:opacity-80 cursor-pointer"
                            title={lbl("عرض سجل التحديثات", "View Update History")}
                          >
                            <div className="font-semibold text-[10.5px] flex items-center gap-1" style={{ color: "var(--text-primary)" }}>
                              <span className="truncate max-w-[120px]">{a.lastUpdatedBy || "—"}</span>
                              {a.lastUpdatedSource && (
                                <span className="text-[9px] font-mono px-1 rounded bg-sky-500/10 text-sky-600 dark:text-sky-400">
                                  {a.lastUpdatedSource}
                                </span>
                              )}
                            </div>
                            <div className="text-[9.5px] font-mono tabular-nums" style={{ color: "var(--text-muted)" }}>
                              {a.lastUpdatedAt ? fmtDateTime(a.lastUpdatedAt) : "—"}
                            </div>
                          </button>
                        ) : (
                          <div className="text-start">
                            <div className="font-semibold text-[10.5px] flex items-center gap-1" style={{ color: "var(--text-primary)" }}>
                              <span className="truncate max-w-[120px]">{a.lastUpdatedBy || "—"}</span>
                              {a.lastUpdatedSource && (
                                <span className="text-[9px] font-mono px-1 rounded bg-sky-500/10 text-sky-600 dark:text-sky-400">
                                  {a.lastUpdatedSource}
                                </span>
                              )}
                            </div>
                            <div className="text-[9.5px] font-mono tabular-nums" style={{ color: "var(--text-muted)" }}>
                              {a.lastUpdatedAt ? fmtDateTime(a.lastUpdatedAt) : "—"}
                            </div>
                          </div>
                        )
                      ) : (
                        <span className="text-[10px]" style={{ color: "var(--text-muted)" }}>—</span>
                      )}
                    </td>
                    <td className="px-2.5 py-1.5 whitespace-nowrap">
                      <div className="flex items-center gap-1">
                        {(() => {
                          const regKey = String(a.reg || "").toUpperCase().trim();
                          const hasTech =
                            Boolean(fpAircraftProfiles[regKey] || fpAircraftProfiles[a.reg]) ||
                            Boolean(configsMap[regKey] || configsMap[a.reg]);
                          return (
                            <button
                              type="button"
                              onClick={() => setTechAcft(a)}
                              className={`h-6 px-2 rounded text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer transition whitespace-nowrap ${
                                hasTech
                                  ? "bg-[#16325c]/12 text-[#16325c] dark:bg-sky-500/20 dark:text-sky-300 hover:bg-[#16325c]/20 dark:hover:bg-sky-500/30"
                                  : "bg-slate-500/12 text-slate-600 dark:text-slate-300 hover:bg-slate-500/20"
                              }`}
                              title={lbl(
                                "الإعدادات الفنية (خطة الطيران / الوزن والاتزان / RTOW)",
                                "Technical Settings (Flight Plan Perf / W&B / RTOW)"
                              )}
                            >
                              <Settings className="w-3 h-3" />
                              <span>{lbl("الإعداد الفني", "Tech Settings")}</span>
                              {hasTech && <CheckCircle2 className="w-2.5 h-2.5 text-emerald-500 shrink-0" />}
                            </button>
                          );
                        })()}
                        <button
                          type="button"
                          onClick={() => openDocs(a)}
                          className="h-6 px-1.5 rounded bg-purple-500/12 text-purple-500 hover:bg-purple-500/20 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          title={lbl("المستندات والشهادات", "Documents & Certificates")}
                        >
                          <Paperclip className="w-3 h-3" />
                          <span>{docs.length}</span>
                        </button>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => openEdit(a)}
                            className="h-6 px-1.5 rounded bg-amber-500/12 text-amber-500 hover:bg-amber-500/20 flex items-center justify-center gap-1 text-[10px] font-bold cursor-pointer"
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
                            className="h-6 px-1.5 rounded bg-sky-500/12 text-sky-500 hover:bg-sky-500/20 text-[10px] font-bold inline-flex items-center gap-0.5 cursor-pointer"
                            title={lbl("سجل التحديثات", "Update History")}
                          >
                            <History className="w-3 h-3" />
                            {(a.updateHistory || []).length > 0 && (
                              <span className="font-mono">{(a.updateHistory || []).length}</span>
                            )}
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => removeAircraft(a)}
                            className="h-6 w-6 rounded bg-rose-500/12 text-rose-500 hover:bg-rose-500/20 flex items-center justify-center cursor-pointer"
                            title={lbl("حذف الطائرة", "Delete Aircraft")}
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Full-Page Ultra-Compact Aircraft Add / Update Screen */}
      <Modal
        open={!!editing}
        title={
          editing === "new"
            ? lbl("إضافة طائرة جديدة للأسطول", "Add New Aircraft")
            : `${lbl("تحديث بيانات الطائرة الشاملة", "Update Aircraft Master Profile")} — ${draft.reg || ""}`
        }
        onClose={() => setEditing(null)}
        size="screen"
        footer={
          <>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="px-3.5 py-1.5 rounded-lg text-xs font-bold border cursor-pointer"
              style={{ borderColor: "var(--border-default)", color: "var(--text-muted)" }}
            >
              {t.cancel || lbl("إلغاء", "Cancel")}
            </button>
            <button
              type="button"
              onClick={saveAircraft}
              disabled={saving}
              className="px-4 py-1.5 rounded-lg text-xs font-bold text-white flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              style={{ background: "var(--brand-gradient)" }}
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? "…" : t.save || lbl("حفظ", "Save")}</span>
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
                  {editing === "new" ? lbl("طائرة جديدة", "NEW AIRCRAFT") : draft.reg || "EDIT"}
                </span>
              </div>

              {/* Manufacturer & Aircraft Type/Model Auto-Configurator */}
              <div
                className="p-2 rounded-lg border space-y-1.5"
                style={{
                  backgroundColor: "rgba(14,165,233,0.06)",
                  borderColor: "rgba(14,165,233,0.28)",
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="text-[10.5px] font-bold flex items-center gap-1 text-[#16325c] dark:text-sky-300">
                    <Sparkles className="w-3.5 h-3.5 text-sky-500" />
                    <span>
                      {lbl(
                        "اختيار المصنع والطراز (تهيئة تلقائية للإعدادات الفنية والأداء)",
                        "Select Manufacturer & Type (Auto-Initialize Technical & Performance Profile)"
                      )}
                    </span>
                  </div>
                  {activeCatalogModel && (
                    <span className="text-[9.5px] font-mono font-bold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                      {autoInitTechOnSave
                        ? lbl("جاهز للتهيئة عند الحفظ", "Will auto-init on save")
                        : lbl("مطابق للطراز", "Matched model")}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  <Field label={lbl("الشركة المصنعة (Manufacturer)", "Manufacturer")} compact>
                    <Select
                      value={selectedManufacturer}
                      onChange={(e) => handleSelectManufacturer(e.target.value)}
                      className="h-7 text-[11px] py-0"
                    >
                      <option value="">{lbl("— اختر المصنع —", "— Select Manufacturer —")}</option>
                      {AIRCRAFT_MANUFACTURERS.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                      <option value="__CUSTOM__">{lbl("أخرى (إدخال يدوي)", "Other (Custom)")}</option>
                    </Select>
                  </Field>

                  <Field label={lbl("نوع / طراز الطائرة (Type / Model)", "Aircraft Type / Model")} compact>
                    <Select
                      value={selectedModelId}
                      onChange={(e) => handleSelectCatalogModel(e.target.value)}
                      className="h-7 text-[11px] py-0"
                    >
                      <option value="">{lbl("— اختر الطراز لتهيئة الأداء —", "— Select Model to Auto-Init —")}</option>
                      {availableModels.map((m) => (
                        <option key={m.id} value={m.id}>
                          {selectedManufacturer ? `${m.type} (${m.icaoCode})` : `${m.manufacturer} ${m.type} (${m.icaoCode})`}
                        </option>
                      ))}
                      <option value="__CUSTOM__">{lbl("أخرى (إدخال يدوي)", "Other (Custom)")}</option>
                    </Select>
                  </Field>
                </div>

                {techPreview && (
                  <div
                    className="rounded px-2 py-1 text-[10px] font-mono flex flex-wrap items-center gap-x-3 gap-y-0.5 border"
                    style={{
                      backgroundColor: "var(--bg-card)",
                      borderColor: "var(--border-default)",
                      color: "var(--text-muted)",
                    }}
                  >
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                      {lbl("تهيئة تلقائية:", "Auto-Init:")}
                    </span>
                    <span>TAS: <b style={{ color: "var(--text-primary)" }}>{techPreview.fpProfile.cruiseTas}kt</b></span>
                    <span>Burn: <b style={{ color: "var(--text-primary)" }}>{techPreview.fpProfile.hourlyBurnKg}kg/h</b></span>
                    <span>FL: <b style={{ color: "var(--text-primary)" }}>FL{techPreview.fpProfile.defaultFl}/{techPreview.fpProfile.maxCeilingFl}</b></span>
                    <span>BEW: <b style={{ color: "var(--text-primary)" }}>{techPreview.wbConfig.bew.toLocaleString()}kg</b></span>
                    <span>MZFW: <b style={{ color: "var(--text-primary)" }}>{techPreview.wbConfig.mzfw.toLocaleString()}kg</b></span>
                    <span>MTOW: <b style={{ color: "var(--text-primary)" }}>{techPreview.wbConfig.mtow.toLocaleString()}kg</b></span>
                    <span>Fuel: <b style={{ color: "var(--text-primary)" }}>{techPreview.wbConfig.maxFuelKg.toLocaleString()}kg</b></span>
                    <span>Flaps: <b style={{ color: "var(--text-primary)" }}>{techPreview.rtowSpec.defaultFlaps}</b></span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1.5">
                <Field label={lbl("رقم التسجيل *", "Registration *")} compact>
                  <Input
                    value={draft.reg || ""}
                    onChange={(e) => setDraft({ ...draft, reg: e.target.value.toUpperCase() })}
                    placeholder="5A-..."
                    className="font-mono h-7 text-[11px] px-2"
                  />
                </Field>
                <Field label={lbl("طراز الطائرة", "Aircraft Type")} compact>
                  <Input
                    value={draft.type || ""}
                    onChange={(e) => setDraft({ ...draft, type: e.target.value })}
                    placeholder="ERJ-145 / CRJ-900"
                    className="h-7 text-[11px] px-2"
                  />
                </Field>
                <Field label={lbl("رمز الإيكاو (ICAO)", "ICAO Type")} compact>
                  <Input
                    value={draft.icaoCode || ""}
                    onChange={(e) => setDraft({ ...draft, icaoCode: e.target.value.toUpperCase().slice(0, 6) })}
                    placeholder="E145 / CRJ9"
                    className="font-mono h-7 text-[11px] px-2"
                  />
                </Field>
                <Field label={lbl("الشركة المصنعة", "Manufacturer")} compact>
                  <Input
                    value={draft.manufacturer || ""}
                    onChange={(e) => setDraft({ ...draft, manufacturer: e.target.value })}
                    placeholder="Embraer / Boeing"
                    className="h-7 text-[11px] px-2"
                  />
                </Field>
                <Field label={lbl("الرقم التسلسلي MSN", "MSN")} compact>
                  <Input
                    value={draft.msn || ""}
                    onChange={(e) => setDraft({ ...draft, msn: e.target.value })}
                    placeholder="MSN 14500..."
                    className="font-mono h-7 text-[11px] px-2"
                  />
                </Field>
                <Field label={lbl("سنة الصنع", "Year")} compact>
                  <Input
                    type="number"
                    value={draft.yearBuilt || ""}
                    onChange={(e) => setDraft({ ...draft, yearBuilt: e.target.value })}
                    placeholder="2012"
                    className="font-mono h-7 text-[11px] px-2 tabular-nums"
                  />
                </Field>
                <Field label={lbl("القاعدة (Base)", "Home Base")} compact>
                  <Input
                    value={draft.homeBase || ""}
                    onChange={(e) => setDraft({ ...draft, homeBase: e.target.value.toUpperCase().slice(0, 4) })}
                    placeholder="HLLM / HLLT"
                    className="font-mono h-7 text-[11px] px-2"
                  />
                </Field>
                <Field label={lbl("المشغل / المالك", "Operator")} compact>
                  <Input
                    value={draft.operatorName || ""}
                    onChange={(e) => setDraft({ ...draft, operatorName: e.target.value })}
                    placeholder="Operator"
                    className="h-7 text-[11px] px-2"
                  />
                </Field>
                <Field label="TAH (Hours)" compact>
                  <Input
                    type="number"
                    value={draft.tah || 0}
                    onChange={(e) => setDraft({ ...draft, tah: +e.target.value })}
                    className="font-mono h-7 text-[11px] px-2 tabular-nums"
                  />
                </Field>
                <Field label="TAC (Cycles)" compact>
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
                  {lbl("حالة الطائرة (Status)", "Aircraft Status")}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1">
                  {AIRCRAFT_STATUSES.map((s) => {
                    const active = draft.status === s.key;
                    return (
                      <button
                        key={s.key}
                        type="button"
                        onClick={() => setDraft({ ...draft, status: s.key })}
                        className="flex items-center gap-1.5 px-2 py-1 rounded border text-[10.5px] font-semibold cursor-pointer transition"
                        style={{
                          backgroundColor: active ? "var(--bg-card)" : "transparent",
                          borderColor: active ? "var(--brand-primary)" : "var(--border-default)",
                        }}
                      >
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ background: s.dot }} />
                        <span className="truncate flex-1 text-start" style={{ color: "var(--text-primary)" }}>
                          {lbl(s.ar, s.en)}
                        </span>
                        {active && <Check className="w-3 h-3 shrink-0" style={{ color: "var(--brand-primary)" }} />}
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
              <div className="text-[11px] font-bold flex items-center gap-1.5 pb-1 border-b" style={{ color: "var(--text-primary)", borderColor: "var(--border-default)" }}>
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                <span>{lbl("المواصفات الفنية والأداء والملاحظات", "Technical Specs, Performance & Notes")}</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1.5">
                <Field label={lbl("سعة الركاب Max PAX", "Max PAX")} compact>
                  <Input
                    type="number"
                    value={draft.maxPax || ""}
                    onChange={(e) => setDraft({ ...draft, maxPax: e.target.value })}
                    placeholder="50"
                    className="font-mono h-7 text-[11px] px-2 tabular-nums"
                  />
                </Field>
                <Field label={lbl("أقصى وزن MTOW kg", "MTOW (kg)")} compact>
                  <Input
                    type="number"
                    value={draft.mtowKg || ""}
                    onChange={(e) => setDraft({ ...draft, mtowKg: e.target.value })}
                    placeholder="22000"
                    className="font-mono h-7 text-[11px] px-2 tabular-nums"
                  />
                </Field>
                <Field label={lbl("المدى Range NM", "Range (NM)")} compact>
                  <Input
                    type="number"
                    value={draft.rangeNm || ""}
                    onChange={(e) => setDraft({ ...draft, rangeNm: e.target.value })}
                    placeholder="1550"
                    className="font-mono h-7 text-[11px] px-2 tabular-nums"
                  />
                </Field>
                <Field label={lbl("سعة الوقود", "Fuel Capacity")} compact>
                  <Input
                    value={draft.fuelCapacity || ""}
                    onChange={(e) => setDraft({ ...draft, fuelCapacity: e.target.value })}
                    placeholder="5136 kg"
                    className="font-mono h-7 text-[11px] px-2"
                  />
                </Field>
                <Field label={lbl("سرعة الطيران", "Cruise Speed")} compact>
                  <Input
                    value={draft.cruiseSpeed || ""}
                    onChange={(e) => setDraft({ ...draft, cruiseSpeed: e.target.value })}
                    placeholder="450 kts / M0.78"
                    className="font-mono h-7 text-[11px] px-2"
                  />
                </Field>
                <div className="col-span-2 sm:col-span-3 lg:col-span-5">
                  <Field label={lbl("ملاحظات فنية وتشغيلية", "Technical & Operational Notes (RVSM / ETOPS / Equipment)")} compact>
                    <Input
                      value={draft.notes || ""}
                      onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                      placeholder={lbl("معدات خاصة، RVSM، ETOPS...", "Equipment codes, RVSM, ETOPS...")}
                      className="h-7 text-[11px] px-2"
                    />
                  </Field>
                </div>
              </div>

              {/* Engines, APU & LLP Counters (Synced with CAMO) */}
              <div className="pt-1 border-t grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-1.5" style={{ borderColor: "var(--border-default)" }}>
                <Field label="ENG 1 (h)" compact>
                  <Input
                    type="number"
                    value={draft.engine1Hours || 0}
                    onChange={(e) => setDraft({ ...draft, engine1Hours: +e.target.value })}
                    className="font-mono h-7 text-[11px] px-2 tabular-nums"
                  />
                </Field>
                <Field label="ENG 1 (c)" compact>
                  <Input
                    type="number"
                    value={draft.engine1Cycles || 0}
                    onChange={(e) => setDraft({ ...draft, engine1Cycles: +e.target.value })}
                    className="font-mono h-7 text-[11px] px-2 tabular-nums"
                  />
                </Field>
                <Field label="ENG 2 (h)" compact>
                  <Input
                    type="number"
                    value={draft.engine2Hours || 0}
                    onChange={(e) => setDraft({ ...draft, engine2Hours: +e.target.value })}
                    className="font-mono h-7 text-[11px] px-2 tabular-nums"
                  />
                </Field>
                <Field label="ENG 2 (c)" compact>
                  <Input
                    type="number"
                    value={draft.engine2Cycles || 0}
                    onChange={(e) => setDraft({ ...draft, engine2Cycles: +e.target.value })}
                    className="font-mono h-7 text-[11px] px-2 tabular-nums"
                  />
                </Field>
                <Field label="APU (h)" compact>
                  <Input
                    type="number"
                    value={draft.apuHours || 0}
                    onChange={(e) => setDraft({ ...draft, apuHours: +e.target.value })}
                    className="font-mono h-7 text-[11px] px-2 tabular-nums"
                  />
                </Field>
                <Field label="APU (c)" compact>
                  <Input
                    type="number"
                    value={draft.apuCycles || 0}
                    onChange={(e) => setDraft({ ...draft, apuCycles: +e.target.value })}
                    className="font-mono h-7 text-[11px] px-2 tabular-nums"
                  />
                </Field>
                <Field label="LLP (h)" compact>
                  <Input
                    type="number"
                    value={draft.llpHours || 0}
                    onChange={(e) => setDraft({ ...draft, llpHours: +e.target.value })}
                    className="font-mono h-7 text-[11px] px-2 tabular-nums"
                  />
                </Field>
                <Field label="LLP (c)" compact>
                  <Input
                    type="number"
                    value={draft.llpCycles || 0}
                    onChange={(e) => setDraft({ ...draft, llpCycles: +e.target.value })}
                    className="font-mono h-7 text-[11px] px-2 tabular-nums"
                  />
                </Field>
              </div>
            </section>
          </div>

          {/* Right Column: Maintenance Checks, Certificates & Update History */}
          <div className="xl:col-span-5 space-y-2">
            <section
              className="p-2.5 rounded-lg border space-y-1.5"
              style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
            >
              <div className="text-[11px] font-bold flex items-center justify-between gap-1.5 pb-1 border-b" style={{ color: "var(--text-primary)", borderColor: "var(--border-default)" }}>
                <span>{lbl("الفحوصات والشهادات الرسمية (متزامن مع CAMO)", "Maintenance Checks & Statutory Certificates")}</span>
                <span className="text-[9.5px] font-mono text-emerald-500">CAMO SYNC</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {[
                  { key: "lastCheck", ar: "آخر فحص", en: "Last Check", showDays: false },
                  { key: "nextCheck", ar: "الفحص القادم", en: "Next Check", showDays: true },
                  { key: "coaExpiry", ar: "انتهاء COA", en: "COA Expiry", showDays: true },
                  { key: "insuranceExpiry", ar: "التأمين (INS)", en: "Insurance Expiry", showDays: true },
                  { key: "noiseCertExpiry", ar: "شهادة الضوضاء", en: "Noise Cert Expiry", showDays: true },
                  { key: "arcExpiry", ar: "مراجعة ARC", en: "ARC Expiry", showDays: true },
                  { key: "radioLicenseExpiry", ar: "رخصة اللاسلكي", en: "Radio License", showDays: true },
                ].map((cf) => {
                  const left = cf.showDays && draft[cf.key] ? daysUntil(draft[cf.key]) : null;
                  return (
                    <Field
                      key={cf.key}
                      label={lbl(cf.ar, cf.en)}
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
                <Field label={lbl("نوع آخر فحص", "Last Type")} compact>
                  <Select
                    value={draft.lastCheckType || "A"}
                    onChange={(e) => setDraft({ ...draft, lastCheckType: e.target.value })}
                    className="h-7 text-[11px] py-0"
                  >
                    {["A", "B", "C", "D"].map((ct) => (
                      <option key={ct} value={ct}>{ct}</option>
                    ))}
                  </Select>
                </Field>
                <Field label={lbl("نوع الفحص القادم", "Next Type")} compact>
                  <Select
                    value={draft.nextCheckType || "A"}
                    onChange={(e) => setDraft({ ...draft, nextCheckType: e.target.value })}
                    className="h-7 text-[11px] py-0"
                  >
                    {["A", "B", "C", "D"].map((ct) => (
                      <option key={ct} value={ct}>{ct}</option>
                    ))}
                  </Select>
                </Field>
              </div>
            </section>

            {/* Sync Info & Audit Reason */}
            <section
              className="p-2.5 rounded-lg border space-y-1.5"
              style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
            >
              {editing !== "new" && (draft.lastUpdatedBy || draft.lastUpdatedAt) && (
                <div
                  className="p-2 rounded border text-[11px] flex flex-wrap items-center justify-between gap-2"
                  style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)" }}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <User className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                    <span style={{ color: "var(--text-muted)" }}>{lbl("آخر تحديث:", "Last updated:")}</span>
                    <b style={{ color: "var(--text-primary)" }}>{draft.lastUpdatedBy || "—"}</b>
                    {draft.lastUpdatedSource && (
                      <span className="px-1.5 py-0.2 rounded bg-sky-500/12 text-sky-600 dark:text-sky-400 font-mono text-[9.5px] font-bold">
                        {draft.lastUpdatedSource}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-3 h-3 text-slate-400" />
                    <span className="font-mono text-[10px] tabular-nums" style={{ color: "var(--text-primary)" }}>
                      {fmtDateTime(draft.lastUpdatedAt)}
                    </span>
                    {canViewHistory && (
                      <button
                        type="button"
                        onClick={() => setHistoryAcft(draft)}
                        className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-600 dark:text-sky-400 text-[10px] font-bold cursor-pointer"
                      >
                        {lbl("السجل", "History")}
                      </button>
                    )}
                  </div>
                </div>
              )}
              <div className="text-[10.5px] font-semibold text-emerald-600 dark:text-emerald-400">
                ⇄ {lbl(
                  "تُحفظ البيانات وتُزامن تلقائياً مع قسم CAMO واللودشيت وخطة الطيران مع توثيق سجل التغييرات وتاريخ التحديث والمسؤول.",
                  "Auto-synced with CAMO, Loadsheet & Flight Plan with full actor, timestamp & diff audit trail."
                )}
              </div>
              {editing && editing !== "new" && (
                <Field label={lbl("سبب / ملاحظة التحديث (يُحفظ في السجل)", "Update Reason / Note (Saved to history)")} compact>
                  <Input
                    value={updateReason}
                    onChange={(e) => setUpdateReason(e.target.value)}
                    placeholder={lbl("مثال: تحديث الساعات أو المواصفات أو الشهادات", "e.g. Updated hours, specs, or certificates")}
                    className="h-7 text-[11px] px-2"
                  />
                </Field>
              )}
            </section>
          </div>
        </div>
      </Modal>

      {/* Docs Modal */}
      {docsAcft && (
        <Modal
          open={!!docsAcft}
          title={`${lbl("تحديث مستندات وشهادات الطائرة", "Update Aircraft Docs & Certs")} — ${docsAcft.reg}`}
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
                className="px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer"
                style={{ borderColor: "var(--border-default)", color: "var(--text-muted)" }}
              >
                {t.close || lbl("إغلاق", "Close")}
              </button>
              {canDocsEdit && (
                <button
                  type="button"
                  onClick={saveDocs}
                  disabled={docsSaving}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-bold text-white flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  style={{ background: "var(--brand-gradient)" }}
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{docsSaving ? "…" : lbl("حفظ التحديثات", "Save Updates")}</span>
                </button>
              )}
            </>
          }
        >
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <Field label={lbl("انتهاء شهادة الصلاحية (COA)", "COA Expiry")}>
                <Input
                  type="date"
                  disabled={!canDocsEdit}
                  value={certDatesDraft.coaExpiry || ""}
                  onChange={(e) => setCertDatesDraft({ ...certDatesDraft, coaExpiry: e.target.value })}
                  className="h-8 text-xs"
                />
              </Field>
              <Field label={lbl("انتهاء التأمين", "Insurance Expiry")}>
                <Input
                  type="date"
                  disabled={!canDocsEdit}
                  value={certDatesDraft.insuranceExpiry || ""}
                  onChange={(e) => setCertDatesDraft({ ...certDatesDraft, insuranceExpiry: e.target.value })}
                  className="h-8 text-xs"
                />
              </Field>
              <Field label={lbl("انتهاء شهادة الضوضاء", "Noise Cert Expiry")}>
                <Input
                  type="date"
                  disabled={!canDocsEdit}
                  value={certDatesDraft.noiseCertExpiry || ""}
                  onChange={(e) => setCertDatesDraft({ ...certDatesDraft, noiseCertExpiry: e.target.value })}
                  className="h-8 text-xs"
                />
              </Field>
            </div>
            {canDocsEdit && (
              <Field label={lbl("سبب / ملاحظة تحديث المستندات (اختياري)", "Document Update Reason (Optional)")}>
                <Input
                  value={docsUpdateReason}
                  onChange={(e) => setDocsUpdateReason(e.target.value)}
                  placeholder={lbl("مثال: تجديد شهادة أو رفع مستند", "e.g. Certificate renewal or doc upload")}
                  className="h-8 text-xs"
                />
              </Field>
            )}
            <AttachmentsEditor
              value={docsDraft}
              onChange={(v) => setDocsDraft(v)}
              folder="aircraft-docs"
            />
          </div>
        </Modal>
      )}

      {/* Per-Aircraft Technical Settings Modal (Flight Plan Perf + Loadsheet W&B + RTOW) */}
      {techAcft && (
        <Modal
          open={!!techAcft}
          title={`${lbl("الإعدادات الفنية للطائرة", "Aircraft Technical Settings")} — ${techAcft.reg}${techAcft.type ? ` (${techAcft.type})` : ""}`}
          onClose={() => setTechAcft(null)}
          size="screen"
          footer={
            <button
              type="button"
              onClick={() => setTechAcft(null)}
              className="px-4 py-1.5 rounded-lg text-xs font-bold border cursor-pointer"
              style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
            >
              {t.close || lbl("إغلاق", "Close")}
            </button>
          }
        >
          <PpsAircraftSettingsPage
            fleet={fleet}
            selectedReg={techAcft.reg}
            onSelectReg={(reg) => {
              const found = fleet.find((x) => x.reg === reg);
              if (found) setTechAcft(found);
            }}
            configsMap={configsMap}
            onSaveWbConfigMap={setConfigsMap}
            fpAircraftProfiles={fpAircraftProfiles}
            onSaveFpProfiles={setFpAircraftProfiles}
            user={user}
            setSyncStatus={setSyncStatus}
            hideSidebar={true}
            hideBackButton={true}
            canEditSettings={canEdit}
            CgEnvelopeChartComponent={CgEnvelopeChart}
            lbl={lbl}
          />
        </Modal>
      )}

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

export default SettingsFleetManager;
